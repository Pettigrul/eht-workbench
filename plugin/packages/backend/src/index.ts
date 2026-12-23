import { Buffer } from "buffer";
import crypto from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import {
  summarizeJs,
  type AnalysisSignals,
  ChecklistExecutionSchema,
  EngagementSchema,
  FindingRecordSchema,
  findingConfirmationProblems,
  parseCvss31,
  WorkspaceSnapshotSchema,
  buildEndpointKey,
  hostInDeclaredScope,
  EVIDENCE_MAX_STEPS,
  caidoFindingText,
  joinEvidenceSteps,
  joinHttpPair,
  parseHostInput,
  splitHttpPair,
  resolveHostInput,
  err,
  normalizeExecution,
  ok,
  sanitizeAndTruncate,
  sanitizeHttpText,
  truncateWithMarker,
  type ChecklistExecution,
  type EvidenceChainPreview,
  type EndpointTestStatus,
  EndpointTestStatusSchema,
  QueueItemUpdateSchema,
  ScopeClassSchema,
  snapshotVersionProblem,
  type EvidencePreview,
  type ImportInspection,
  type EndpointRecord,
  type Engagement,
  type EvidenceRecord,
  type FindingRecord,
  type QueueStatus,
  type Result,
  type ScopeClass,
  type SyncSurfaceResult,
  type WorkspaceSnapshot,
} from "@eht/shared";
import {
  agentMarks,
  applyDeclaredScope,
  AUDITOR_SETTING_KEY,
  collapseJsAnyDuplicates,
  insertDiscoveredEndpoints,
  getDb,
  loadDeclaredScope,
  getSetting,
  loadWorkspaceSnapshot,
  setSetting,
  withSerializedWrite,
  withTransaction,
} from "./db.ts";
import { writeImportedSnapshot, type MiniDb } from "./importer.ts";
import {
  BundleRefusal,
  ExportFailure,
  buildBundle,
  checkEngagementDir,
  exportBundle,
  type BundleInput,
  getEngagementDir,
  lastBundle,
  saveEngagementDir,
} from "./synapseExport.ts";
import { loadPassiveReport, runPassiveAnalysis } from "./passiveWorker.ts";
import { considerForJs, initJsWorker, isJsAutoEnabled, loadJsState, reanalyzeJs, scanHistoryForJs, setJsAuto } from "./jsWorker.ts";
import type { BackendSDK } from "./types.ts";
import { registerAgentApi } from "./agentApi.ts";

let activeProjectId: string | null = null;
let activeProjectName: string | null = null;

function sanitizeFileName(raw: string): string | null {
  if (!raw || raw.length > 140) return null;
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..") || raw.includes("\0")) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(raw)) return null;
  return raw;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
}

const EVIDENCE_MAX_CHARS = 64_000;
const IMPORT_MAX_CHARS = 50_000_000;

// Monta o texto bruto da evidência (requisição e resposta), inteiro. Quem chama sanitiza antes
// de cortar (sanitizeAndTruncate); o original guardado no banco local é cortado à parte.
function buildEvidenceRaw(pair: { request: { getRaw: () => { toText: () => string } }; response?: { getRaw: () => { toText: () => string } } | null }): string {
  const reqRaw = pair.request.getRaw().toText();
  const respRaw = pair.response ? pair.response.getRaw().toText() : "(Sem resposta registrada)";
  return joinHttpPair(reqRaw, respRaw);
}

// Título, legenda e rótulo de passo saem do plugin junto com a evidência. Um caminho com e-mail
// ou CPF não pode passar em claro só porque está no título.
function cleanLine(text: string, projectId: string): { text: string; redactions: number } {
  const r = sanitizeHttpText(text, projectId);
  return { text: r.sanitized, redactions: r.redactionsCount };
}

// Lista os itens que apontam para uma evidência. Usado para impedir exclusão com vínculo.
async function evidenceReferences(sdk: BackendSDK, projectId: string, evidenceId: string): Promise<string[]> {
  const db = await getDb(sdk);
  const needle = `%${JSON.stringify(evidenceId)}%`;
  const refs: string[] = [];
  const exRows = await (
    await db.prepare("SELECT catalog_item_id FROM checklist_executions WHERE caido_project_id = ? AND linked_evidence_ids_json LIKE ?;")
  ).all<{ catalog_item_id: string }>(projectId, needle);
  for (const r of exRows) refs.push(`item ${String(r.catalog_item_id)} da checklist`);
  const fRows = await (
    await db.prepare("SELECT title FROM findings WHERE caido_project_id = ? AND linked_evidence_ids_json LIKE ?;")
  ).all<{ title: string }>(projectId, needle);
  for (const r of fRows) refs.push(`vulnerabilidade "${String(r.title)}"`);
  return refs;
}

// Grava a evidência. O texto original fica só no banco local; o sanitizado é o que sai do plugin.
async function insertEvidence(sdk: BackendSDK, record: EvidenceRecord, raw: string): Promise<void> {
  const db = await getDb(sdk);
  await withSerializedWrite(async () => {
    const stmt = await db.prepare(`
      INSERT INTO evidences (
        id, caido_project_id, title, caption, origin_type, caido_request_id, caido_request_ids_json,
        profile_name, raw_text, sanitized_text, sanitized_sha256, redactions_count,
        captured_by, captured_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `);
    await stmt.run(
      record.id,
      record.caidoProjectId,
      record.title,
      record.caption,
      record.originType,
      record.caidoRequestId,
      JSON.stringify(record.caidoRequestIds),
      record.profileName,
      raw,
      record.sanitizedText,
      record.sanitizedSha256,
      record.redactionsCount,
      record.capturedBy,
      record.capturedAt,
    );
  });
}

// Cada passo da cadeia cabe numa fatia do limite total. Um ou dois passos ficam com o limite inteiro.
function chainStepLimit(steps: number): number {
  return Math.min(EVIDENCE_MAX_CHARS, Math.floor((EVIDENCE_MAX_CHARS * 2) / Math.max(1, steps)));
}

// Junta as contagens por tipo de dado ocultado de vários passos.
function addKinds(into: Record<string, number>, from: Record<string, number>): void {
  for (const [k, n] of Object.entries(from)) into[k] = (into[k] ?? 0) + n;
}

export async function init(sdk: BackendSDK): Promise<void> {
  const initialProject = await sdk.projects.getCurrent();
  activeProjectId = initialProject ? initialProject.getId() : null;
  activeProjectName = initialProject ? initialProject.getName() : null;

  await getDb(sdk);

  await initJsWorker(sdk, () => activeProjectId);

  // Detecção passiva de JavaScript: só confere caminho, status e Content-Type e guarda o ID.
  // A leitura do arquivo acontece fora do gancho (ver jsWorker.ts).
  sdk.events.onInterceptResponse((_sdk, request, response) => {
    if (!isJsAutoEnabled() || !activeProjectId) return;
    considerForJs(activeProjectId, request.getId(), request.getPath(), response.getHeader("content-type")?.[0], response.getCode());
  });

  sdk.events.onProjectChange((_sdk, project) => {
    activeProjectId = project ? project.getId() : null;
    activeProjectName = project ? project.getName() : null;
    sdk.api.send("eht:project-changed", activeProjectId, activeProjectName);
  });

  sdk.api.register("getWorkspace", async (): Promise<Result<WorkspaceSnapshot>> => {
    try {
      const current = await sdk.projects.getCurrent();
      activeProjectId = current ? current.getId() : null;
      activeProjectName = current ? current.getName() : null;
      const snapshot = await loadWorkspaceSnapshot(sdk, activeProjectId, activeProjectName);
      return ok(snapshot);
    } catch (e) {
      return err(`Não foi possível carregar o trabalho atual: ${String(e)}`);
    }
  });

  sdk.api.register("saveEngagement", async (_sdk, rawInput: Engagement): Promise<Result<Engagement>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido antes de salvar.");
    const parsed = EngagementSchema.safeParse({
      ...rawInput,
      caidoProjectId: activeProjectId,
      caidoProjectName: activeProjectName ?? rawInput.caidoProjectName,
      updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) {
      return err(`Dados inválidos no cadastro do alvo: ${parsed.error.message}`);
    }
    const eng = parsed.data;
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO engagements (
          caido_project_id, id, caido_project_name, work_name, system_name,
          start_date, end_date, lead_auditor, reviewer, modality, authorization_ref,
          classification, methodology_version, hosts_json, surfaces_json, profiles_json, report_status, checklists_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(caido_project_id) DO UPDATE SET
          caido_project_name = excluded.caido_project_name,
          work_name = excluded.work_name,
          system_name = excluded.system_name,
          start_date = excluded.start_date,
          end_date = excluded.end_date,
          lead_auditor = excluded.lead_auditor,
          reviewer = excluded.reviewer,
          modality = excluded.modality,
          authorization_ref = excluded.authorization_ref,
          classification = excluded.classification,
          hosts_json = excluded.hosts_json,
          surfaces_json = excluded.surfaces_json,
          profiles_json = excluded.profiles_json,
          report_status = excluded.report_status,
          checklists_json = excluded.checklists_json,
          updated_at = excluded.updated_at;
      `);
      await stmt.run(
        eng.caidoProjectId,
        eng.id,
        eng.caidoProjectName,
        eng.workName,
        eng.systemName,
        eng.startDate,
        eng.endDate,
        eng.leadAuditor,
        eng.reviewer,
        eng.modality,
        eng.authorizationRef,
        eng.classification,
        eng.methodologyVersion,
        JSON.stringify(eng.hosts),
        JSON.stringify(eng.surfaces),
        JSON.stringify(eng.profiles),
        eng.reportStatus,
        JSON.stringify(eng.checklists),
        eng.updatedAt,
      );
    });
    // Hosts declarados no alvo passam a valer para os endpoints que ainda estão Pendentes.
    const promoted = await withSerializedWrite(() => applyDeclaredScope(db, eng.caidoProjectId));
    if (promoted > 0) sdk.api.send("eht:workspace-updated", "scope");
    return ok(eng);
  });

  let syncInFlight = false;
  sdk.api.register(
    "syncSurfaceFromHistory",
    async (_sdk, options?: { maxPages?: number; restart?: boolean }): Promise<Result<SyncSurfaceResult>> => {
      if (!activeProjectId) return err("Selecione um projeto no Caido antes de sincronizar o histórico.");
      // Uma leitura por vez. Duas leituras ao mesmo tempo partiriam do mesmo cursor e
      // somariam as ocorrências duas vezes.
      if (syncInFlight) return err("Já há uma leitura do histórico em andamento. Espere terminar e tente de novo.");
      syncInFlight = true;
      try {
        return await syncSurfaceOnce(options);
      } finally {
        syncInFlight = false;
      }
    },
  );

  async function syncSurfaceOnce(options?: { maxPages?: number; restart?: boolean }): Promise<Result<SyncSurfaceResult>> {
      if (!activeProjectId) return err("Selecione um projeto no Caido antes de sincronizar o histórico.");
      const started = Date.now();
      const db = await getDb(sdk);
      const projectId = activeProjectId;
      const boundedMaxPages = Math.max(1, Math.min(options?.maxPages ?? 10, 30));

      const beforeRow = await (
        await db.prepare("SELECT COUNT(*) as c FROM endpoints WHERE caido_project_id = ?;")
      ).get<{ c: number }>(projectId);
      const beforeCount = Number(beforeRow?.c ?? 0);

      // Retoma do ponto onde a última leitura parou, salvo pedido explícito de recomeçar.
      const cp = await (
        await db.prepare("SELECT last_cursor, requests_scanned_total FROM sync_checkpoints WHERE caido_project_id = ?;")
      ).get<{ last_cursor: string | null; requests_scanned_total: number }>(projectId);
      let restarted = options?.restart === true || !cp?.last_cursor;
      let cursor: string | undefined = restarted ? undefined : String(cp?.last_cursor);
      let previousTotal = restarted ? 0 : Number(cp?.requests_scanned_total ?? 0);

      let pagesFetched = 0;
      let requestsScanned = 0;
      let historyComplete = false;

      const aggregated = new Map<
        string,
        {
          scheme: string;
          host: string;
          port: number;
          method: string;
          normalizedPath: string;
          operationDiscriminator: string;
          sampleUrl: string;
          isStaticNoise: boolean;
          hits: number;
        }
      >();

      while (pagesFetched < boundedMaxPages) {
        let query = sdk.requests.query().ascending("req", "id").first(250);
        if (cursor !== undefined) query = query.after(cursor);
        let page: Awaited<ReturnType<typeof query.execute>>;
        try {
          page = await query.execute();
        } catch (e) {
          // Cursor salvo pode deixar de valer (histórico apagado, por exemplo). Recomeça uma vez.
          if (cursor !== undefined && pagesFetched === 0 && !restarted) {
            sdk.console.warn(`EHT Workbench: cursor de sincronização inválido (${String(e)}). Recomeçando a leitura.`);
            cursor = undefined;
            restarted = true;
            previousTotal = 0;
            continue;
          }
          throw e;
        }
        pagesFetched++;

        for (const item of page.items) {
          requestsScanned++;
          const req = item.request;
          if (isJsAutoEnabled() && item.response) {
            considerForJs(projectId, req.getId(), req.getPath(), item.response.getHeader("content-type")?.[0], item.response.getCode());
          }
          const bodyObj = req.getBody();
          const bodyText = bodyObj ? bodyObj.toText() : undefined;
          const scheme = req.getTls() ? "https" : "http";
          const host = req.getHost();
          const port = req.getPort();
          const rawPath = req.getPath();
          const rawQuery = req.getQuery();
          const sampleUrl = `${scheme}://${host}${port === 80 || port === 443 ? "" : `:${port}`}${rawPath}${rawQuery ? `?${rawQuery}` : ""}`;

          const normalized = buildEndpointKey({
            scheme,
            host,
            port,
            method: req.getMethod(),
            path: rawPath,
            requestBody: bodyText && bodyText.length <= 8192 ? bodyText : undefined,
          });

          const existing = aggregated.get(normalized.compositeKey);
          if (existing) {
            existing.hits++;
          } else {
            aggregated.set(normalized.compositeKey, {
              scheme: normalized.scheme,
              host: normalized.host,
              port: normalized.port,
              method: normalized.method,
              normalizedPath: normalized.normalizedPath,
              operationDiscriminator: normalized.operationDiscriminator,
              sampleUrl,
              isStaticNoise: normalized.isStaticNoise,
              hits: 1,
            });
          }
        }

        if (page.pageInfo.endCursor) cursor = page.pageInfo.endCursor;
        if (!page.pageInfo.hasNextPage) {
          historyComplete = true;
          break;
        }
      }

      // Se o usuário trocou de projeto durante a leitura, nada é gravado.
      if (activeProjectId !== projectId) {
        return err("O projeto do Caido mudou durante a sincronização. Nada foi gravado; sincronize de novo.");
      }

      const nowIso = new Date().toISOString();
      const requestsScannedTotal = previousTotal + requestsScanned;
      let authorizedByScope = 0;
      await withSerializedWrite(() =>
        withTransaction(db, async () => {
          // Ao recomeçar do zero, as contagens vindas do histórico voltam a zero antes da soma,
          // para que endpoints vistos só nas páginas seguintes não fiquem com a contagem antiga.
          if (restarted) {
            await (
              await db.prepare("UPDATE endpoints SET hit_count = 0 WHERE caido_project_id = ? AND origin_source <> 'manual';")
            ).run(projectId);
          }
          // Endpoint novo nasce "Pendente": a classificação de escopo é decisão do auditor.
          const upsert = await db.prepare(`
            INSERT INTO endpoints (
              id, caido_project_id, composite_key, scheme, host, port, method,
              normalized_path, operation_discriminator, sample_url, origin_source,
              scope_class, is_static_noise, hit_count, last_seen_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'history', 'pending', ?, ?, ?)
            ON CONFLICT(caido_project_id, composite_key) DO UPDATE SET
              hit_count = endpoints.hit_count + excluded.hit_count,
              last_seen_at = excluded.last_seen_at;
          `);
          for (const [compositeKey, ep] of aggregated.entries()) {
            const id = `ep-${crypto.createHash("sha256").update(`${projectId}:${compositeKey}`).digest("hex").slice(0, 16)}`;
            await upsert.run(
              id,
              projectId,
              compositeKey,
              ep.scheme,
              ep.host,
              ep.port,
              ep.method,
              ep.normalizedPath,
              ep.operationDiscriminator,
              ep.sampleUrl,
              ep.isStaticNoise ? 1 : 0,
              ep.hits,
              nowIso,
            );
          }

          // Rota vinda de JavaScript sem método some quando a mesma rota aparece no tráfego.
          await collapseJsAnyDuplicates(db, projectId);
          // Endpoint de host declarado no cadastro do alvo entra como Autorizado.
          authorizedByScope = await applyDeclaredScope(db, projectId);

          const cpStmt = await db.prepare(`
            INSERT INTO sync_checkpoints (caido_project_id, last_cursor, last_synced_at, requests_scanned_total, history_complete)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(caido_project_id) DO UPDATE SET
              last_cursor = excluded.last_cursor,
              last_synced_at = excluded.last_synced_at,
              requests_scanned_total = excluded.requests_scanned_total,
              history_complete = excluded.history_complete;
          `);
          await cpStmt.run(projectId, cursor ?? null, nowIso, requestsScannedTotal, historyComplete ? 1 : 0);
        }),
      );

      const afterRow = await (
        await db.prepare("SELECT COUNT(*) as c FROM endpoints WHERE caido_project_id = ?;")
      ).get<{ c: number }>(projectId);
      const afterCount = Number(afterRow?.c ?? 0);

      return ok({
        pagesFetched,
        requestsScanned,
        requestsScannedTotal,
        historyComplete,
        restarted,
        endpointsTotal: afterCount,
        newEndpoints: Math.max(0, afterCount - beforeCount),
        authorizedByScope,
        declaredHosts: (await loadDeclaredScope(db, projectId)).length,
        durationMs: Date.now() - started,
      });
  }

  sdk.api.register("addManualEndpoint", async (_sdk, input): Promise<Result<EndpointRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const parsed = parseHostInput(input.host);
    if (!parsed.host) return err("Informe o domínio ou IP do endpoint.");
    if (input.scheme && !parsed.scheme) parsed.scheme = input.scheme.toLowerCase() === "http" ? "http" : "https";
    const dbForKnown = await getDb(sdk);
    const known = await (
      await dbForKnown.prepare("SELECT host, scheme, port, hit_count AS hitCount FROM endpoints WHERE caido_project_id = ? AND host = ?;")
    ).all<{ host: string; scheme: string; port: number; hitCount: number }>(activeProjectId, parsed.host);
    const { host: hostClean, scheme, port } = resolveHostInput(parsed, known.map((k) => ({ ...k, port: Number(k.port), hitCount: Number(k.hitCount) })));
    // URL inteira colada no campo do host: o caminho dela vale quando o campo de caminho ficou no padrão.
    const typedPath = input.path.trim();
    const pathSource = parsed.path && (!typedPath || typedPath === "/") ? parsed.path : typedPath;
    const rawPath = pathSource.startsWith("/") ? pathSource : `/${pathSource}`;
    const key = buildEndpointKey({ scheme, host: hostClean, port, method: input.method || "GET", path: rawPath });
    const nowIso = new Date().toISOString();
    const id = `ep-${crypto.createHash("sha256").update(`${activeProjectId}:${key.compositeKey}`).digest("hex").slice(0, 16)}`;
    const dbForScope = await getDb(sdk);
    // Sem classificação escolhida, vale o escopo declarado no cadastro do alvo.
    const autoScope: ScopeClass = hostInDeclaredScope(key.host, await loadDeclaredScope(dbForScope, activeProjectId))
      ? "authorized"
      : "pending";
    const record: EndpointRecord = {
      id,
      caidoProjectId: activeProjectId,
      scheme: key.scheme,
      host: key.host,
      port: key.port,
      method: key.method,
      normalizedPath: key.normalizedPath,
      operationDiscriminator: key.operationDiscriminator,
      sampleUrl: `${key.scheme}://${key.host}${rawPath}`,
      originSource: "manual",
      scopeClass: input.scopeClass ?? autoScope,
      isStaticNoise: key.isStaticNoise,
      hitCount: 1,
      lastSeenAt: nowIso,
      testStatus: "not_tested",
    };
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO endpoints (
          id, caido_project_id, composite_key, scheme, host, port, method,
          normalized_path, operation_discriminator, sample_url, origin_source,
          scope_class, is_static_noise, hit_count, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, 1, ?)
        ON CONFLICT(caido_project_id, composite_key) DO UPDATE SET
          scope_class = ${
            input.scopeClass
              ? "excluded.scope_class"
              : // Sem escolha explícita, só um endpoint Pendente recebe a classificação automática.
                "CASE WHEN endpoints.scope_class = 'pending' THEN excluded.scope_class ELSE endpoints.scope_class END"
          },
          last_seen_at = excluded.last_seen_at;
      `);
      await stmt.run(
        record.id,
        record.caidoProjectId,
        key.compositeKey,
        record.scheme,
        record.host,
        record.port,
        record.method,
        record.normalizedPath,
        record.operationDiscriminator,
        record.sampleUrl,
        record.scopeClass,
        record.isStaticNoise ? 1 : 0,
        record.lastSeenAt,
      );
    });
    return ok(record);
  });

  // Inclusão em lote de endpoints vindos de especificação OpenAPI ou de análise de JavaScript.
  // Endpoint já conhecido não muda de origem nem de escopo. Novo entra com zero ocorrências:
  // está documentado, mas ainda não apareceu no tráfego.
  sdk.api.register("importEndpointsBatch", async (_sdk, input) => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const projectId = activeProjectId;
    const source = input?.source === "javascript" ? "javascript" : "openapi";
    const list = Array.isArray(input?.endpoints) ? input.endpoints.slice(0, 5000) : [];
    if (list.length === 0) return err("Nenhum endpoint para incluir.");
    const db = await getDb(sdk);
    const nowIso = new Date().toISOString();
    let added = 0;
    let alreadyKnown = 0;
    let authorizedByScope = 0;
    await withSerializedWrite(() =>
      withTransaction(db, async () => {
        const r = await insertDiscoveredEndpoints(db, projectId, source, list, nowIso);
        added = r.added;
        alreadyKnown = r.alreadyKnown;
        authorizedByScope = await applyDeclaredScope(db, projectId);
      }),
    );
    return ok({ received: list.length, added, alreadyKnown, authorizedByScope });
  });

  sdk.api.register("getSynapseExportState", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const dir = await getEngagementDir(sdk, activeProjectId);
    let dirProblem = "";
    if (dir) {
      const check = await checkEngagementDir(dir, activeProjectId);
      if (!check.ok) dirProblem = check.reason;
    }
    return ok({ engagementDir: dir, dirProblem, lastBundle: await lastBundle(sdk, activeProjectId) });
  });

  sdk.api.register("setSynapseEngagementDir", async (_sdk, dir: string) => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const check = await saveEngagementDir(sdk, activeProjectId, String(dir ?? ""));
    return check.ok ? ok({ dir: check.dir }) : err(check.reason);
  });

  const loadSignals = async (projectId: string): Promise<AnalysisSignals> => {
    const [passive, js] = await Promise.all([loadPassiveReport(sdk, projectId), loadJsState(sdk, projectId)]);
    return { passive, js: summarizeJs(js.assets) };
  };

  const synapseInput = async (
    projectId: string,
    input: { evidenceIds?: unknown; internalScopeConfirmed?: unknown; includeFindings?: unknown; includeSignals?: unknown },
  ): Promise<BundleInput> => ({
    evidenceIds: Array.isArray(input?.evidenceIds) ? input.evidenceIds.map(String).slice(0, 1000) : [],
    internalScopeConfirmed: input?.internalScopeConfirmed === true,
    includeFindings: input?.includeFindings === true,
    signals: input?.includeSignals === true ? await loadSignals(projectId) : null,
  });

  sdk.api.register("previewSynapseBundle", async (_sdk, input) => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    try {
      const snap = await loadWorkspaceSnapshot(sdk, activeProjectId, activeProjectName);
      const b = buildBundle(snap, await synapseInput(activeProjectId, input), null);
      return ok({ counts: b.counts, allowHosts: b.allowHosts, internalHosts: b.internalHosts, allowPrivate: b.allowPrivate, warnings: b.warnings });
    } catch (e) {
      return err(e instanceof BundleRefusal ? e.message : `Não foi possível montar o bundle: ${String(e)}`);
    }
  });

  sdk.api.register("exportSynapseBundle", async (_sdk, input) => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const projectId = activeProjectId;
    try {
      const snap = await loadWorkspaceSnapshot(sdk, projectId, activeProjectName);
      return ok(await exportBundle(sdk, projectId, snap, await synapseInput(projectId, input)));
    } catch (e) {
      if (e instanceof BundleRefusal || e instanceof ExportFailure) return err(e.message);
      return err(`A exportação falhou antes de gravar o bundle: ${String(e)}`);
    }
  });

  sdk.api.register("getJsAnalysisState", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    return ok(await loadJsState(sdk, activeProjectId));
  });

  let passiveRunning = false;
  sdk.api.register("runPassiveAnalysis", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    if (passiveRunning) return err("A análise do histórico já está em andamento.");
    const projectId = activeProjectId;
    passiveRunning = true;
    try {
      return ok(await runPassiveAnalysis(sdk, projectId, () => activeProjectId === projectId));
    } catch (e) {
      return err(e instanceof Error ? e.message : `Não foi possível analisar o histórico: ${String(e)}`);
    } finally {
      passiveRunning = false;
    }
  });

  sdk.api.register("getPassiveReport", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    return ok(await loadPassiveReport(sdk, activeProjectId));
  });

  sdk.api.register("getAnalysisSignals", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    return ok(await loadSignals(activeProjectId));
  });

  sdk.api.register("setJsAutoAnalysis", async (_sdk, enabled: boolean) => {
    await setJsAuto(enabled === true);
    return ok(isJsAutoEnabled());
  });

  sdk.api.register("analyzeJsFromHistory", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    try {
      return ok(await scanHistoryForJs(sdk, activeProjectId));
    } catch (e) {
      return err(`Não foi possível ler o histórico: ${String(e)}`);
    }
  });

  sdk.api.register("reanalyzeJs", async () => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    try {
      return ok(await reanalyzeJs(sdk, activeProjectId));
    } catch (e) {
      return err(`Não foi possível reanalisar o JavaScript: ${String(e)}`);
    }
  });

  sdk.api.register("updateEndpointScope", async (_sdk, endpointId: string, scopeClass: ScopeClass): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const parsed = ScopeClassSchema.safeParse(scopeClass);
    if (!parsed.success) return err("Classificação de escopo inválida.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("UPDATE endpoints SET scope_class = ? WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(parsed.data, String(endpointId), activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("updateEndpointTestStatus", async (_sdk, endpointId: string, testStatus: EndpointTestStatus): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const parsed = EndpointTestStatusSchema.safeParse(testStatus);
    if (!parsed.success) return err("Situação de teste inválida.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("UPDATE endpoints SET test_status = ? WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(parsed.data, endpointId, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("deleteEndpoint", async (_sdk, endpointId: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM endpoints WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(endpointId, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("addRequestsToQueue", async (_sdk, requestIds: string[]): Promise<Result<{ added: number }>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const unique = Array.from(new Set(requestIds.filter((id) => typeof id === "string" && id.length > 0))).slice(0, 100);
    const db = await getDb(sdk);
    const projectId = activeProjectId;
    const nowIso = new Date().toISOString();
    let added = 0;

    for (const reqId of unique) {
      const pair = await sdk.requests.get(reqId);
      if (!pair) continue;
      const req = pair.request;
      const resp = pair.response;
      await withSerializedWrite(async () => {
        const stmt = await db.prepare(`
          INSERT OR IGNORE INTO request_queue (
            id, caido_project_id, caido_request_id, method, host, path,
            status_code, profile_name, queue_status, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'queued', '', ?);
        `);
        const res = await stmt.run(
          makeId("rq"),
          projectId,
          reqId,
          req.getMethod(),
          req.getHost(),
          req.getPath(),
          resp ? resp.getCode() : null,
          nowIso,
        );
        if (res.changes > 0) added++;
      });
    }
    sdk.api.send("eht:workspace-updated", "queue");
    return ok({ added });
  });

  sdk.api.register(
    "updateQueueItem",
    async (_sdk, input: { id: string; queueStatus: QueueStatus; profileName: string; notes: string }): Promise<Result<boolean>> => {
      if (!activeProjectId) return err("Nenhum projeto ativo.");
      const parsed = QueueItemUpdateSchema.safeParse(input);
      if (!parsed.success) return err("Dados da fila inválidos.");
      const item = parsed.data;
      const db = await getDb(sdk);
      await withSerializedWrite(async () => {
        const stmt = await db.prepare(
          "UPDATE request_queue SET queue_status = ?, profile_name = ?, notes = ? WHERE id = ? AND caido_project_id = ?;",
        );
        await stmt.run(item.queueStatus, item.profileName, item.notes, item.id, activeProjectId!);
      });
      return ok(true);
    },
  );

  sdk.api.register("deleteQueueItem", async (_sdk, id: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM request_queue WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(id, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("setAuditorName", async (_sdk, name: string): Promise<Result<string>> => {
    const clean = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const db = await getDb(sdk);
    await withSerializedWrite(() => setSetting(db, AUDITOR_SETTING_KEY, clean));
    return ok(clean);
  });

  const auditorName = async (): Promise<string> => getSetting(await getDb(sdk), AUDITOR_SETTING_KEY);

  sdk.api.register("previewSanitization", async (_sdk, rawText: string): Promise<Result<EvidencePreview>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const r = sanitizeAndTruncate(String(rawText ?? ""), EVIDENCE_MAX_CHARS, activeProjectId);
    return ok({ suggestedTitle: "", sanitizedText: r.sanitized, redactionsCount: r.redactionsCount, byKind: r.byKind, truncated: r.truncated });
  });

  sdk.api.register("previewEvidenceFromRequest", async (_sdk, requestId: string): Promise<Result<EvidencePreview>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const pair = await sdk.requests.get(requestId);
    if (!pair) return err("Requisição não encontrada no histórico atual do Caido.");
    const r = sanitizeAndTruncate(buildEvidenceRaw(pair), EVIDENCE_MAX_CHARS, activeProjectId);
    const req = pair.request;
    return ok({
      suggestedTitle: cleanLine(`${req.getMethod()} ${req.getHost()}${req.getPath()}`, activeProjectId).text,
      sanitizedText: r.sanitized,
      redactionsCount: r.redactionsCount,
      byKind: r.byKind,
      truncated: r.truncated,
    });
  });

  sdk.api.register("captureEvidenceFromRequest", async (_sdk, input): Promise<Result<EvidenceRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const projectId = activeProjectId;
    const pair = await sdk.requests.get(input.requestId);
    if (!pair) return err("Requisição não encontrada no histórico atual do Caido.");

    const req = pair.request;
    const full = buildEvidenceRaw(pair);
    const raw = truncateWithMarker(full, EVIDENCE_MAX_CHARS).text;
    const base = sanitizeAndTruncate(full, EVIDENCE_MAX_CHARS, projectId);
    let sanitized = base.sanitized;
    let redactionsCount = base.redactionsCount;
    if (typeof input.reviewedText === "string") {
      // Texto vazio é engano na prévia, não pedido para usar a captura inteira.
      const parts = splitHttpPair(input.reviewedText);
      if (!parts.request.trim() && !parts.response.trim()) {
        return err("O texto da evidência ficou vazio. Restaure o conteúdo ou cancele a captura.");
      }
      // Texto revisado na prévia: passa de novo pelo sanitizador, que não mexe no que já foi ocultado
      // e pega o que o auditor tenha colado ou deixado à mostra. O limite considera que a
      // sanitização alonga o texto, para não cortar a captura nem a marca de truncamento.
      const limit = Math.max(EVIDENCE_MAX_CHARS, base.sanitized.length) + 2_000;
      const reviewed = truncateWithMarker(input.reviewedText, limit).text;
      const again = sanitizeHttpText(reviewed, projectId);
      sanitized = again.sanitized;
      redactionsCount += again.redactionsCount;
    }
    const sanitizedSha256 = crypto.createHash("sha256").update(sanitized).digest("hex");

    const record: EvidenceRecord = {
      id: makeId("ev"),
      caidoProjectId: projectId,
      title: cleanLine(input.title?.trim() || `${req.getMethod()} ${req.getHost()}${req.getPath()}`, projectId).text,
      caption: cleanLine(input.caption?.trim() || "", projectId).text,
      originType: "caido_http",
      caidoRequestId: input.requestId,
      caidoRequestIds: [input.requestId],
      profileName: input.profileName?.trim() || "",
      sanitizedText: sanitized,
      sanitizedSha256,
      redactionsCount,
      capturedBy: await auditorName(),
      capturedAt: new Date().toISOString(),
      agentOrigin: "",
    };

    await insertEvidence(sdk, record, raw);
    sdk.api.send("eht:workspace-updated", "evidence");
    return ok(record);
  });

  sdk.api.register("previewEvidenceChain", async (_sdk, requestIds: string[]): Promise<Result<EvidenceChainPreview>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const ids = Array.from(new Set((Array.isArray(requestIds) ? requestIds : []).map(String)));
    if (ids.length === 0) return err("Selecione ao menos uma requisição.");
    if (ids.length > EVIDENCE_MAX_STEPS) return err(`Uma evidência em cadeia aceita até ${EVIDENCE_MAX_STEPS} requisições. Foram selecionadas ${ids.length}.`);
    const pairs: Array<{ id: string; at: number; pair: NonNullable<Awaited<ReturnType<typeof sdk.requests.get>>> }> = [];
    for (const id of ids) {
      const pair = await sdk.requests.get(id);
      if (!pair) return err(`Requisição ${id} não encontrada no histórico atual do Caido.`);
      pairs.push({ id, at: pair.request.getCreatedAt().getTime(), pair });
    }
    // Ordem em que aconteceram, não a ordem do clique.
    pairs.sort((x, y) => x.at - y.at || Number(x.id) - Number(y.id));
    const limit = chainStepLimit(pairs.length);
    const byKind: Record<string, number> = {};
    let redactionsCount = 0;
    let truncatedAny = false;
    const steps = pairs.map(({ id, pair }) => {
      const reqRaw = pair.request.getRaw().toText();
      const respRaw = pair.response ? pair.response.getRaw().toText() : "(Sem resposta registrada)";
      const r = sanitizeAndTruncate(joinHttpPair(reqRaw, respRaw), limit, activeProjectId!);
      redactionsCount += r.redactionsCount;
      addKinds(byKind, r.byKind);
      truncatedAny ||= r.truncated;
      const req = pair.request;
      const label = cleanLine(`${req.getMethod()} ${req.getPath()}`, activeProjectId!).text;
      return { requestId: id, label, sanitizedText: r.sanitized, truncated: r.truncated };
    });
    const first = pairs[0]!.pair.request;
    const suggestedTitle = cleanLine(
      pairs.length === 1 ? `${first.getMethod()} ${first.getHost()}${first.getPath()}` : `Sequência de ${pairs.length} requisições em ${first.getHost()}`,
      activeProjectId,
    ).text;
    return ok({ suggestedTitle, steps, redactionsCount, byKind, truncated: truncatedAny });
  });

  sdk.api.register("captureEvidenceChain", async (_sdk, input): Promise<Result<EvidenceRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const projectId = activeProjectId;
    const ids = (Array.isArray(input?.requestIds) ? input.requestIds : []).map(String);
    if (ids.length === 0) return err("A evidência ficou sem passos. Cancele a captura ou selecione as requisições de novo.");
    if (ids.length > EVIDENCE_MAX_STEPS) return err(`Uma evidência em cadeia aceita até ${EVIDENCE_MAX_STEPS} requisições.`);
    if (new Set(ids).size !== ids.length) return err("A mesma requisição aparece duas vezes na cadeia.");
    const reviewed = Array.isArray(input.steps) ? input.steps : null;
    if (reviewed && reviewed.length !== ids.length) return err("Os passos revisados não batem com as requisições da cadeia. Abra a captura de novo.");
    const limit = chainStepLimit(ids.length);
    const rawSteps: Array<{ label: string; text: string }> = [];
    const savedSteps: Array<{ label: string; text: string }> = [];
    let redactionsCount = 0;
    let firstReq: { method: string; host: string; path: string } | null = null;
    for (let i = 0; i < ids.length; i++) {
      const pair = await sdk.requests.get(ids[i]!);
      if (!pair) return err(`Requisição ${ids[i]} não encontrada no histórico atual do Caido.`);
      const req = pair.request;
      if (!firstReq) firstReq = { method: req.getMethod(), host: req.getHost(), path: req.getPath() };
      const respRaw = pair.response ? pair.response.getRaw().toText() : "(Sem resposta registrada)";
      const full = joinHttpPair(req.getRaw().toText(), respRaw);
      const raw = truncateWithMarker(full, limit).text;
      const label = String(reviewed?.[i]?.label ?? `${req.getMethod()} ${req.getPath()}`);
      rawSteps.push({ label, text: raw });
      const base = sanitizeAndTruncate(full, limit, projectId);
      let text = base.sanitized;
      redactionsCount += base.redactionsCount;
      const edited = reviewed?.[i]?.reviewedText;
      if (typeof edited === "string") {
        const parts = splitHttpPair(edited);
        if (!parts.request.trim() && !parts.response.trim()) {
          return err(`O texto do passo ${i + 1} ficou vazio. Restaure o conteúdo ou remova o passo.`);
        }
        // Mesmo cuidado da captura simples: o texto revisado passa de novo pelo sanitizador.
        const cut = truncateWithMarker(edited, Math.max(limit, base.sanitized.length) + 2_000).text;
        const again = sanitizeHttpText(cut, projectId);
        text = again.sanitized;
        redactionsCount += again.redactionsCount;
      }
      // A legenda também sai do plugin; passa pelo sanitizador como o resto.
      const cleanLabel = sanitizeHttpText(label, projectId);
      redactionsCount += cleanLabel.redactionsCount;
      savedSteps.push({ label: cleanLabel.sanitized, text });
    }
    // Com um passo só, a evidência fica no formato simples; a legenda do passo não entra.
    if (savedSteps.length === 1) {
      savedSteps[0]!.label = "";
      rawSteps[0]!.label = "";
    }
    const sanitized = joinEvidenceSteps(savedSteps);
    const f = firstReq!;
    const record: EvidenceRecord = {
      id: makeId("ev"),
      caidoProjectId: projectId,
      title: cleanLine(
        input.title?.trim() || (ids.length === 1 ? `${f.method} ${f.host}${f.path}` : `Sequência de ${ids.length} requisições em ${f.host}`),
        projectId,
      ).text,
      caption: cleanLine(input.caption?.trim() || "", projectId).text,
      originType: "caido_http",
      caidoRequestId: ids[0]!,
      caidoRequestIds: ids,
      profileName: input.profileName?.trim() || "",
      sanitizedText: sanitized,
      sanitizedSha256: crypto.createHash("sha256").update(sanitized).digest("hex"),
      redactionsCount,
      capturedBy: await auditorName(),
      capturedAt: new Date().toISOString(),
      agentOrigin: "",
    };
    await insertEvidence(sdk, record, joinEvidenceSteps(rawSteps));
    sdk.api.send("eht:workspace-updated", "evidence");
    return ok(record);
  });

  sdk.api.register("addManualEvidence", async (_sdk, input): Promise<Result<EvidenceRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    if (!input.title.trim() || !input.rawText.trim()) return err("Informe o título e o conteúdo da evidência.");
    const { text: raw } = truncateWithMarker(input.rawText, EVIDENCE_MAX_CHARS);
    const { sanitized, redactionsCount } = sanitizeAndTruncate(input.rawText, EVIDENCE_MAX_CHARS, activeProjectId);
    const sanitizedSha256 = crypto.createHash("sha256").update(sanitized).digest("hex");
    const record: EvidenceRecord = {
      id: makeId("ev"),
      caidoProjectId: activeProjectId,
      title: cleanLine(input.title.trim(), activeProjectId).text,
      caption: cleanLine(input.caption.trim(), activeProjectId).text,
      originType: "manual",
      caidoRequestId: null,
      caidoRequestIds: [],
      profileName: input.profileName.trim(),
      sanitizedText: sanitized,
      sanitizedSha256,
      redactionsCount,
      capturedBy: await auditorName(),
      capturedAt: new Date().toISOString(),
      agentOrigin: "",
    };
    await insertEvidence(sdk, record, raw);
    return ok(record);
  });

  sdk.api.register("deleteEvidence", async (_sdk, id: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const projectId = activeProjectId;
    const refs = await evidenceReferences(sdk, projectId, id);
    if (refs.length > 0) {
      return err(`A evidência está vinculada a: ${refs.slice(0, 5).join("; ")}${refs.length > 5 ? " e outros" : ""}. Remova os vínculos antes de excluir.`);
    }
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM evidences WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(id, projectId);
    });
    return ok(true);
  });

  sdk.api.register("saveChecklistExecution", async (_sdk, rawInput: ChecklistExecution): Promise<Result<ChecklistExecution>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const parsed = ChecklistExecutionSchema.safeParse({
      ...rawInput,
      updatedAt: new Date().toISOString(),
      updatedBy: await auditorName(),
    });
    if (!parsed.success) return err(`Dados inválidos na checklist: ${parsed.error.message}`);
    const coherent = normalizeExecution(parsed.data);
    if (!coherent.ok) return err(coherent.error);
    const ex = coherent.value;
    // NOK é falha identificada: a justificativa explica o que não está ok. Nas outras situações é opcional.
    if (ex.outcome === "issue_found" && !ex.justification.trim()) {
      return err("Item NOK precisa de justificativa. Explique o que não está ok.");
    }
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO checklist_executions (
          caido_project_id, catalog_item_id, applicability, execution_status,
          outcome, justification, limitations, evidence_notes, linked_evidence_ids_json, updated_at, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(caido_project_id, catalog_item_id) DO UPDATE SET
          applicability = excluded.applicability,
          execution_status = excluded.execution_status,
          outcome = excluded.outcome,
          justification = excluded.justification,
          limitations = excluded.limitations,
          evidence_notes = excluded.evidence_notes,
          linked_evidence_ids_json = excluded.linked_evidence_ids_json,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by,
          review_state = 'reviewed';
      `);
      await stmt.run(
        activeProjectId!,
        ex.catalogItemId,
        ex.applicability,
        ex.executionStatus,
        ex.outcome,
        ex.justification,
        ex.limitations,
        ex.evidenceNotes,
        JSON.stringify(ex.linkedEvidenceIds),
        ex.updatedAt,
        ex.updatedBy,
      );
    });
    // Salvar pela tela conta como revisão. A origem fica a que o banco tem.
    const marks = await (
      await db.prepare("SELECT agent_origin, review_state FROM checklist_executions WHERE caido_project_id = ? AND catalog_item_id = ?;")
    ).get<Record<string, unknown>>(activeProjectId!, ex.catalogItemId);
    return ok({ ...ex, ...agentMarks(marks ?? {}) });
  });

  sdk.api.register("saveFinding", async (_sdk, rawInput: FindingRecord): Promise<Result<FindingRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const id = rawInput.id && rawInput.id.trim() ? rawInput.id : makeId("fnd");
    const db = await getDb(sdk);
    const owner = await (
      await db.prepare("SELECT caido_project_id AS p, status FROM findings WHERE id = ?;")
    ).get<{ p: string; status: string }>(id);
    if (owner && String(owner.p) !== activeProjectId) {
      return err("Esta vulnerabilidade pertence a outro projeto do Caido. Recarregue a tela antes de salvar.");
    }

    let seqNo = rawInput.sequenceNo;
    if (!seqNo || seqNo <= 0) {
      const maxRow = await (
        await db.prepare("SELECT COALESCE(MAX(sequence_no), 0) as m FROM findings WHERE caido_project_id = ?;")
      ).get<{ m: number }>(activeProjectId);
      seqNo = Number(maxRow?.m ?? 0) + 1;
    }

    const parsed = FindingRecordSchema.safeParse({
      ...rawInput,
      id,
      caidoProjectId: activeProjectId,
      sequenceNo: seqNo,
      updatedAt: new Date().toISOString(),
      updatedBy: await auditorName(),
    });
    if (!parsed.success) return err(`Dados inválidos na vulnerabilidade: ${parsed.error.message}`);
    const f = parsed.data;
    // Com vetor, a nota sai do vetor (CVSS 3.1). Sem vetor, vale a nota informada.
    if (f.cvssVector.trim()) {
      const cvss = parseCvss31(f.cvssVector);
      if (!cvss.ok) return err(`Vetor CVSS: ${cvss.error} Corrija o vetor ou apague-o e informe só a nota.`);
      f.cvssVector = cvss.vector;
      f.cvssScore = cvss.score.toFixed(1);
    }
    // A regra vale na passagem para Confirmada. Vulnerabilidade confirmada antes dela continua
    // editável; a conferência pré-entrega aponta o que falta.
    const alreadyConfirmed = owner && String(owner.status) === "Confirmada";
    const missing = alreadyConfirmed ? [] : findingConfirmationProblems(f);
    if (missing.length > 0) {
      return err(`Para confirmar a vulnerabilidade, preencha: ${missing.join(", ")}. Enquanto isso, salve como rascunho.`);
    }

    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO findings (
          id, caido_project_id, sequence_no, audit_issue_ref, title,
          owasp_classification, cwe, criticality, cvss_score, cvss_vector,
          status, description, impact, recommendation, affected_assets,
          linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at, updated_by, analyst_note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          sequence_no = excluded.sequence_no,
          audit_issue_ref = excluded.audit_issue_ref,
          title = excluded.title,
          owasp_classification = excluded.owasp_classification,
          cwe = excluded.cwe,
          criticality = excluded.criticality,
          cvss_score = excluded.cvss_score,
          cvss_vector = excluded.cvss_vector,
          status = excluded.status,
          description = excluded.description,
          impact = excluded.impact,
          recommendation = excluded.recommendation,
          affected_assets = excluded.affected_assets,
          linked_test_ids_json = excluded.linked_test_ids_json,
          linked_evidence_ids_json = excluded.linked_evidence_ids_json,
          caido_finding_id = excluded.caido_finding_id,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by,
          analyst_note = excluded.analyst_note,
          review_state = 'reviewed'
        WHERE findings.caido_project_id = excluded.caido_project_id;
      `);
      await stmt.run(
        f.id,
        f.caidoProjectId,
        f.sequenceNo,
        f.auditIssueRef,
        f.title,
        f.owaspClassification,
        f.cwe,
        f.criticality,
        f.cvssScore,
        f.cvssVector,
        f.status,
        f.description,
        f.impact,
        f.recommendation,
        f.affectedAssets,
        JSON.stringify(f.linkedTestIds),
        JSON.stringify(f.linkedEvidenceIds),
        f.caidoFindingId,
        f.updatedAt,
        f.updatedBy,
        f.analystNote,
      );
    });
    const marks = await (
      await db.prepare("SELECT agent_origin, review_state FROM findings WHERE id = ? AND caido_project_id = ?;")
    ).get<Record<string, unknown>>(f.id, f.caidoProjectId);
    return ok({ ...f, ...agentMarks(marks ?? {}) });
  });

  sdk.api.register(
    "linkEvidenceToFinding",
    async (_sdk, evidenceId: string, findingId: string, linked: boolean): Promise<Result<FindingRecord>> => {
      if (!activeProjectId) return err("Selecione um projeto no Caido.");
      const projectId = activeProjectId;
      const db = await getDb(sdk);
      const ev = await (
        await db.prepare("SELECT id FROM evidences WHERE id = ? AND caido_project_id = ?;")
      ).get<{ id: string }>(evidenceId, projectId);
      if (!ev) return err("Evidência não encontrada neste projeto.");
      const nowIso = new Date().toISOString();
      const by = await auditorName();
      // Leitura e gravação dentro da mesma vez na fila, para dois cliques rápidos não perderem vínculo.
      const found = await withSerializedWrite(async () => {
        const row = await (
          await db.prepare("SELECT linked_evidence_ids_json AS l FROM findings WHERE id = ? AND caido_project_id = ?;")
        ).get<{ l: string }>(findingId, projectId);
        if (!row) return false;
        let ids: string[] = [];
        try {
          const parsed = JSON.parse(String(row.l ?? "[]"));
          if (Array.isArray(parsed)) ids = parsed.map(String);
        } catch {
          ids = [];
        }
        const next = linked ? Array.from(new Set([...ids, evidenceId])) : ids.filter((x) => x !== evidenceId);
        await (
          await db.prepare(
            "UPDATE findings SET linked_evidence_ids_json = ?, updated_at = ?, updated_by = ? WHERE id = ? AND caido_project_id = ?;",
          )
        ).run(JSON.stringify(next), nowIso, by, findingId, projectId);
        return true;
      });
      if (!found) return err("Vulnerabilidade não encontrada neste projeto.");
      const snap = await loadWorkspaceSnapshot(sdk, projectId, activeProjectName);
      const updated = snap.findings.find((f) => f.id === findingId);
      if (!updated) return err("Vulnerabilidade não encontrada depois da gravação.");
      return ok(updated);
    },
  );

  sdk.api.register("deleteFinding", async (_sdk, id: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM findings WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(id, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("createNativeCaidoFinding", async (_sdk, findingId: string, requestId: string): Promise<Result<{ caidoFindingId: string }>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    const fRow = await (
      await db.prepare("SELECT * FROM findings WHERE id = ? AND caido_project_id = ?;")
    ).get<Record<string, unknown>>(findingId, activeProjectId);
    if (!fRow) return err("Vulnerabilidade não encontrada.");

    const pair = await sdk.requests.get(requestId);
    if (!pair) return err("Requisição de referência não encontrada no histórico do Caido.");

    const text = caidoFindingText({
      criticality: String(fRow.criticality),
      title: String(fRow.title),
      owaspClassification: String(fRow.owasp_classification),
      cwe: String(fRow.cwe),
      description: String(fRow.description),
    });
    const created = await sdk.findings.create({
      title: text.title,
      description: text.description,
      reporter: "EHT Workbench",
      dedupeKey: `eht:${activeProjectId}:${findingId}`,
      request: pair.request,
    });

    await withSerializedWrite(async () => {
      const upd = await db.prepare("UPDATE findings SET caido_finding_id = ? WHERE id = ? AND caido_project_id = ?;");
      await upd.run(created.getId(), findingId, activeProjectId!);
    });

    return ok({ caidoFindingId: created.getId() });
  });

  const parseSnapshot = (jsonText: string): Result<WorkspaceSnapshot> => {
    if (typeof jsonText !== "string" || jsonText.length > IMPORT_MAX_CHARS) return err("Arquivo de backup grande demais.");
    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(jsonText);
    } catch {
      return err("Arquivo JSON inválido.");
    }
    const parsed = WorkspaceSnapshotSchema.safeParse(parsedRaw);
    if (!parsed.success) return err(`Estrutura de backup incompatível: ${parsed.error.message}`);
    const versionProblem = snapshotVersionProblem(parsed.data.schemaVersion);
    if (versionProblem) return err(versionProblem);
    return ok(parsed.data);
  };

  sdk.api.register("inspectImportJson", async (_sdk, jsonText: string): Promise<Result<ImportInspection>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido antes de importar.");
    const res = parseSnapshot(jsonText);
    if (res.kind === "Error") return res;
    const snap = res.value;
    return ok({
      schemaVersion: snap.schemaVersion,
      sourceProjectId: snap.activeProjectId,
      sourceProjectName: snap.activeProjectName,
      sameProject: snap.activeProjectId === activeProjectId,
      counts: {
        executions: snap.executions.length,
        findings: snap.findings.length,
        evidences: snap.evidences.length,
        endpoints: snap.endpoints.length,
        queue: snap.queue.length,
      },
    });
  });

  sdk.api.register(
    "importWorkspaceJson",
    async (_sdk, jsonText: string, confirmCrossProject?: boolean): Promise<Result<WorkspaceSnapshot>> => {
      if (!activeProjectId) return err("Selecione um projeto no Caido antes de importar.");
      const res = parseSnapshot(jsonText);
      if (res.kind === "Error") return res;
      const snap = res.value;
      const projectId = activeProjectId;
      const projectName = activeProjectName;
      if (snap.activeProjectId !== projectId && confirmCrossProject !== true) {
        return err(
          `Este backup é de outro projeto do Caido (${snap.activeProjectName ?? "sem nome"}). Confirme a importação para copiar os dados para o projeto atual.`,
        );
      }
      const db = await getDb(sdk);
      try {
        const report = await withSerializedWrite(() =>
          withTransaction(db, () =>
            writeImportedSnapshot(db, snap, {
              projectId,
              projectName,
              nowIso: new Date().toISOString(),
              newId: makeId,
              sanitize: (text) => {
                const r = sanitizeHttpText(text, projectId);
                return { text: r.sanitized, added: r.redactionsCount };
              },
            }),
          ),
        );
        sdk.console.log(
          `EHT Workbench: importação concluída (itens: ${report.executions}, vulnerabilidades: ${report.findings}, evidências: ${report.evidences}, endpoints: ${report.endpoints}, fila: ${report.queue}, identificadores renovados: ${report.remappedIds}, evidências com texto ocultado de novo: ${report.resanitized}).`,
        );
      } catch (e) {
        return err(`A importação foi desfeita e nada foi gravado: ${e instanceof Error ? e.message : String(e)}`);
      }
      const refreshed = await loadWorkspaceSnapshot(sdk, projectId, projectName);
      return ok(refreshed);
    },
  );

  sdk.api.register("saveFileFallback", async (_sdk, fileName: string, base64Content: string): Promise<Result<{ savedPath: string; bytes: number }>> => {
    const safeName = sanitizeFileName(fileName);
    if (!safeName) return err("Nome de arquivo inválido.");
    const exportDir = path.join(sdk.meta.path(), "exports");
    await mkdir(exportDir, { recursive: true });
    const bytes = Buffer.from(base64Content, "base64");
    const savedPath = path.join(exportDir, safeName);
    await writeFile(savedPath, bytes);
    return ok({ savedPath, bytes: bytes.length });
  });

  registerAgentApi(sdk, () => ({ id: activeProjectId, name: activeProjectName }));
}
