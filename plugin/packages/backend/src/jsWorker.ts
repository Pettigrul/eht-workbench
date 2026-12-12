// Leitura de JavaScript do tráfego em segundo plano.
//
// O gancho de interceptação só confere caminho e Content-Type e guarda o ID da requisição
// (nada de leitura pesada ali, por causa do caido#2211). A leitura do arquivo acontece aqui,
// fora do gancho, em lotes pequenos, com pausas entre um arquivo e outro.

import crypto from "crypto";
import {
  analyzeJavaScript,
  hostInDeclaredScope,
  sourceMapSources,
  type JsClientSignals,
  isJavaScriptResponse,
  type JsAnalysisState,
  type JsAssetRecord,
} from "@eht/shared";
import {
  applyDeclaredScope,
  getDb,
  getSetting,
  insertDiscoveredEndpoints,
  loadDeclaredScope,
  setSetting,
  withSerializedWrite,
  withTransaction,
  type DiscoveredEndpoint,
} from "./db.ts";
import type { BackendSDK } from "./types.ts";

const JS_AUTO_SETTING_KEY = "js_auto_analysis";
const MAX_QUEUE = 3000;
const MAX_BODY_CHARS = 6 * 1024 * 1024;
const MAX_MAP_BYTES = 8 * 1024 * 1024;

// force: lê de novo um arquivo já guardado e atualiza o registro no lugar (Reanalisar).
type Job = { projectId: string; requestId: string; attempts: number; force?: boolean };

let sdkRef: BackendSDK | undefined;
let getActiveProject: () => string | null = () => null;
let autoEnabled = true;
const queue: Job[] = [];
const queued = new Set<string>();
let running = false;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export async function initJsWorker(sdk: BackendSDK, activeProject: () => string | null): Promise<void> {
  sdkRef = sdk;
  getActiveProject = activeProject;
  try {
    const db = await getDb(sdk);
    const v = await getSetting(db, JS_AUTO_SETTING_KEY);
    autoEnabled = v !== "0";
  } catch {
    autoEnabled = true;
  }
}

export function isJsAutoEnabled(): boolean {
  return autoEnabled;
}

export async function setJsAuto(enabled: boolean): Promise<void> {
  autoEnabled = enabled;
  if (!sdkRef) return;
  const db = await getDb(sdkRef);
  await withSerializedWrite(() => setSetting(db, JS_AUTO_SETTING_KEY, enabled ? "1" : "0"));
}

export function pendingFor(projectId: string): number {
  return queue.filter((j) => j.projectId === projectId).length;
}

// Chamado do gancho de interceptação e da sincronização: só confere e enfileira.
export function considerForJs(projectId: string | null, requestId: string, path: string, contentType: string | undefined, status: number | undefined): boolean {
  if (!projectId) return false;
  if (status !== undefined && (status < 200 || status >= 300)) return false;
  if (!isJavaScriptResponse(path, contentType)) return false;
  return enqueueJs(projectId, requestId);
}

export function enqueueJs(projectId: string, requestId: string, attempts = 0, force = false): boolean {
  const key = `${projectId}:${requestId}`;
  if (queued.has(key)) {
    if (force) {
      const j = queue.find((x) => x.projectId === projectId && x.requestId === requestId);
      if (j) j.force = true;
      return true;
    }
    return false;
  }
  if (queue.length >= MAX_QUEUE) return false;
  queued.add(key);
  queue.push({ projectId, requestId, attempts, force });
  schedule();
  return true;
}

function schedule(): void {
  if (running) return;
  running = true;
  // Pequena espera para a requisição interceptada já estar gravada no histórico.
  setTimeout(() => void drain(), 400);
}

async function drain(): Promise<void> {
  const sdk = sdkRef;
  let addedEndpoints = 0;
  let newAssets = 0;
  try {
    if (!sdk) return;
    let processed = 0;
    while (queue.length > 0) {
      const job = queue.shift()!;
      queued.delete(`${job.projectId}:${job.requestId}`);
      // Projeto trocou: o trabalho de outro projeto é descartado.
      if (job.projectId !== getActiveProject()) continue;
      try {
        const r = await processOne(sdk, job);
        addedEndpoints += r.addedEndpoints;
        newAssets += r.newAsset ? 1 : 0;
      } catch (e) {
        sdk.console.warn(`EHT Workbench: falha ao ler JavaScript da requisição ${job.requestId}: ${String(e)}`);
      }
      processed++;
      if (processed % 3 === 0) await sleep(20);
    }
  } finally {
    running = false;
    // Só avisa a tela quando o inventário mudou; a sub-aba JavaScript atualiza a própria lista.
    if (sdk && addedEndpoints > 0) sdk.api.send("eht:workspace-updated", "javascript");
    if (queue.length > 0) schedule();
  }
}

function resolveRelative(baseUrl: string, ref: string): string {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(ref) || ref.startsWith("embutido")) return ref;
  const m = /^([a-z][a-z0-9+.-]*:\/\/[^/]+)(\/[^?#]*)?/i.exec(baseUrl);
  if (!m) return ref;
  if (ref.startsWith("/")) return `${m[1]}${ref}`;
  const dir = (m[2] ?? "/").replace(/[^/]*$/, "");
  return `${m[1]}${dir}${ref}`;
}

// Procura o .map no histórico do Caido. Nunca busca o arquivo no alvo.
async function sourceMapFromHistory(sdk: BackendSDK, mapUrl: string): Promise<{ sources: string[]; vendorCount: number } | null> {
  const m = /^(https?):\/\/([^/:]+)(?::\d+)?(\/[^?#]*)/i.exec(mapUrl);
  if (!m) return null;
  const host = m[2]!.toLowerCase();
  const path = m[3]!;
  if (/["\\]/.test(host + path)) return null;
  try {
    const res = await sdk.requests.query().filter(`req.host.eq:"${host}" AND req.path.eq:"${path}"`).descending("req", "id").first(5).execute();
    for (const item of res.items) {
      const resp = item.response;
      if (!resp || resp.getCode() < 200 || resp.getCode() >= 300) continue;
      const body = resp.getBody();
      if (!body || body.toRaw().length > MAX_MAP_BYTES) continue;
      const parsed = sourceMapSources(body.toText());
      if (parsed) return parsed;
    }
  } catch (e) {
    sdk.console.warn(`EHT Workbench: busca do source map no histórico falhou: ${String(e)}`);
  }
  return null;
}

async function processOne(sdk: BackendSDK, job: Job): Promise<{ addedEndpoints: number; newAsset: boolean }> {
  const db = await getDb(sdk);
  const done = await (
    await db.prepare("SELECT 1 AS x FROM js_assets WHERE caido_project_id = ? AND caido_request_id = ? LIMIT 1;")
  ).get(job.projectId, job.requestId);
  if (done && !job.force) return { addedEndpoints: 0, newAsset: false };

  const pair = await sdk.requests.get(job.requestId);
  if (!pair || !pair.response) {
    // A resposta pode ainda não ter sido gravada; tenta mais uma vez depois.
    // Na releitura, sem resposta no histórico, o registro antigo fica como está.
    if (job.attempts < 1 && !job.force) setTimeout(() => enqueueJs(job.projectId, job.requestId, job.attempts + 1), 3000);
    return { addedEndpoints: 0, newAsset: false };
  }
  const req = pair.request;
  const res = pair.response;
  const code = res.getCode();
  if (code < 200 || code >= 300) return { addedEndpoints: 0, newAsset: false };
  const ct = res.getHeader("content-type")?.[0];
  if (!isJavaScriptResponse(req.getPath(), ct)) return { addedEndpoints: 0, newAsset: false };
  const bodyObj = res.getBody();
  if (!bodyObj) return { addedEndpoints: 0, newAsset: false };
  const byteLength = bodyObj.toRaw().length;
  if (byteLength > MAX_BODY_CHARS * 2) {
    sdk.console.warn(`EHT Workbench: JavaScript de ${byteLength} bytes ignorado por tamanho (requisição ${job.requestId}).`);
    return { addedEndpoints: 0, newAsset: false };
  }
  const body = bodyObj.toText();
  if (!body.trim()) return { addedEndpoints: 0, newAsset: false };
  const text = body.length > MAX_BODY_CHARS ? body.slice(0, MAX_BODY_CHARS) : body;

  const sha = crypto.createHash("sha256").update(text).digest("hex");
  const same = await (
    await db.prepare("SELECT 1 AS x FROM js_assets WHERE caido_project_id = ? AND content_sha256 = ? LIMIT 1;")
  ).get(job.projectId, sha);
  if (same && !job.force) return { addedEndpoints: 0, newAsset: false };

  const scheme = req.getTls() ? "https" : "http";
  const host = req.getHost().toLowerCase();
  const port = req.getPort();
  const portSuffix = (scheme === "https" && port === 443) || (scheme === "http" && port === 80) ? "" : `:${port}`;
  const url = `${scheme}://${host}${portSuffix}${req.getPath()}`;

  // O arquivo inteiro vai para a leitura: ela corta sozinha, mas procura o source map embutido no fim.
  const analysis = analyzeJavaScript(body);
  const patterns = await loadDeclaredScope(db, job.projectId);

  // Rota relativa pertence ao host do próprio arquivo. URL absoluta só entra no inventário
  // se for do mesmo host ou de host declarado no escopo; as demais ficam só listadas.
  const resolved: DiscoveredEndpoint[] = analysis.endpoints.map((e) =>
    e.host ? { method: e.method, scheme: e.scheme, host: e.host, port: e.port, path: e.path } : { method: e.method, scheme, host, port, path: e.path },
  );
  const toInventory = resolved.filter((e) => e.host === host || hostInDeclaredScope(e.host, patterns));

  const sourceMapUrl = analysis.sourceMapUrl ? resolveRelative(url, analysis.sourceMapUrl) : "";
  const client = analysis.client;
  if (client.sourceMap.status === "fora do histórico" && sourceMapUrl) {
    const fromHistory = await sourceMapFromHistory(sdk, sourceMapUrl);
    if (fromHistory) client.sourceMap = { status: "no histórico", ...fromHistory };
  }

  const record: JsAssetRecord = {
    id: `js-${sha.slice(0, 16)}-${job.projectId.slice(0, 8)}`,
    caidoRequestId: job.requestId,
    url,
    host,
    bytes: byteLength,
    truncated: analysis.truncated || body.length > MAX_BODY_CHARS,
    endpoints: resolved,
    externalUrls: analysis.externalUrls,
    secrets: analysis.secrets,
    sourceMapUrl,
    analyzedAt: new Date().toISOString(),
    client,
  };

  // Projeto pode ter mudado durante a leitura.
  if (job.projectId !== getActiveProject()) return { addedEndpoints: 0, newAsset: false };

  let addedEndpoints = 0;
  await withSerializedWrite(() =>
    withTransaction(db, async () => {
      if (job.force && done) {
        await (
          await db.prepare(`
            UPDATE js_assets SET bytes = ?, truncated = ?, endpoints_json = ?, external_urls_json = ?, secrets_json = ?,
              source_map_url = ?, analyzed_at = ?, extras_json = ?
            WHERE caido_project_id = ? AND caido_request_id = ?;
          `)
        ).run(
          record.bytes,
          record.truncated ? 1 : 0,
          JSON.stringify(record.endpoints),
          JSON.stringify(record.externalUrls),
          JSON.stringify(record.secrets),
          record.sourceMapUrl,
          record.analyzedAt,
          JSON.stringify(client),
          job.projectId,
          job.requestId,
        );
      } else await (
        await db.prepare(`
          INSERT OR IGNORE INTO js_assets (
            id, caido_project_id, caido_request_id, url, host, content_sha256, bytes, truncated,
            endpoints_json, external_urls_json, secrets_json, source_map_url, analyzed_at, extras_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `)
      ).run(
        record.id,
        job.projectId,
        record.caidoRequestId,
        record.url,
        record.host,
        sha,
        record.bytes,
        record.truncated ? 1 : 0,
        JSON.stringify(record.endpoints),
        JSON.stringify(record.externalUrls),
        JSON.stringify(record.secrets),
        record.sourceMapUrl,
        record.analyzedAt,
        JSON.stringify(client),
      );
      if (toInventory.length > 0) {
        const r = await insertDiscoveredEndpoints(db, job.projectId, "javascript", toInventory, record.analyzedAt);
        addedEndpoints = r.added;
        if (r.added > 0) await applyDeclaredScope(db, job.projectId);
      }
    }),
  );
  return { addedEndpoints, newAsset: true };
}

function parseArr<T>(raw: unknown): T[] {
  try {
    const v = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

function parseClient(raw: unknown): JsClientSignals | null {
  try {
    const v = JSON.parse(String(raw ?? "{}")) as Partial<JsClientSignals>;
    if (!v || !Array.isArray(v.sinks) || !v.sourceMap) return null;
    return v as JsClientSignals;
  } catch {
    return null;
  }
}

// Lê de novo cada arquivo já guardado, pela própria requisição, e atualiza o registro.
// Nada é apagado: arquivo que não está mais no histórico mantém a leitura anterior.
// Depois procura no histórico arquivos ainda não lidos.
export async function reanalyzeJs(sdk: BackendSDK, projectId: string): Promise<{ reread: number; scanned: number; enqueued: number }> {
  const db = await getDb(sdk);
  const rows = await (
    await db.prepare("SELECT caido_request_id AS r FROM js_assets WHERE caido_project_id = ? ORDER BY analyzed_at DESC;")
  ).all<{ r: string }>(projectId);
  let reread = 0;
  for (const row of rows) if (enqueueJs(projectId, String(row.r), 0, true)) reread++;
  const r = await scanHistoryForJs(sdk, projectId);
  return { reread, ...r };
}

export async function loadJsState(sdk: BackendSDK, projectId: string): Promise<JsAnalysisState> {
  const db = await getDb(sdk);
  const rows = await (
    await db.prepare("SELECT * FROM js_assets WHERE caido_project_id = ? ORDER BY analyzed_at DESC LIMIT 500;")
  ).all<Record<string, unknown>>(projectId);
  const assets: JsAssetRecord[] = rows.map((r) => ({
    id: String(r.id),
    caidoRequestId: String(r.caido_request_id),
    url: String(r.url),
    host: String(r.host),
    bytes: Number(r.bytes ?? 0),
    truncated: Number(r.truncated ?? 0) === 1,
    endpoints: parseArr(r.endpoints_json),
    externalUrls: parseArr(r.external_urls_json),
    secrets: parseArr(r.secrets_json),
    sourceMapUrl: String(r.source_map_url ?? ""),
    analyzedAt: String(r.analyzed_at),
    client: parseClient(r.extras_json),
  }));
  return { autoEnabled, pending: pendingFor(projectId), assets };
}

// Varre o histórico (das requisições mais recentes para as mais antigas) atrás de JavaScript.
export async function scanHistoryForJs(sdk: BackendSDK, projectId: string, maxPages = 20): Promise<{ scanned: number; enqueued: number }> {
  let cursor: string | undefined;
  let scanned = 0;
  let enqueued = 0;
  for (let page = 0; page < maxPages; page++) {
    let q = sdk.requests.query().descending("req", "id").first(250);
    if (cursor !== undefined) q = q.after(cursor);
    const res = await q.execute();
    for (const item of res.items) {
      scanned++;
      const ct = item.response?.getHeader("content-type")?.[0];
      if (considerForJs(projectId, item.request.getId(), item.request.getPath(), ct, item.response?.getCode())) enqueued++;
    }
    if (!res.pageInfo.hasNextPage || !res.pageInfo.endCursor) break;
    cursor = res.pageInfo.endCursor;
    if (getActiveProject() !== projectId) break;
  }
  return { scanned, enqueued };
}
