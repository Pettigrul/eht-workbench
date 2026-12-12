// Análise passiva do histórico, disparada pelo auditor. Lê em páginas, com pausas, fora do
// gancho de interceptação (caido#2211). Não envia nada ao alvo.

import { PassiveAccumulator, hostInDeclaredScope, type HttpSample, type PassiveReport } from "@eht/shared";
import { getDb, loadDeclaredScope, withSerializedWrite } from "./db.ts";
import type { BackendSDK } from "./types.ts";

const PAGE_SIZE = 200;
const MAX_PAGES = 50; // até 10 mil requisições, das mais recentes para as mais antigas
const MAX_REQ_BODY = 64 * 1024;
const MAX_RESP_BODY = 256 * 1024;
const RESP_KEEP = 32 * 1024;
const TEXT_CT_RE = /json|xml|html|text|javascript|x-www-form-urlencoded|graphql/i;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

type Body = { toText: () => string; toRaw: () => Uint8Array } | undefined;

function bodyText(body: Body, contentType: string, max: number, keep: number): string {
  if (!body) return "";
  if (contentType && !TEXT_CT_RE.test(contentType)) return "";
  const raw = body.toRaw();
  if (raw.length === 0 || raw.length > max) return "";
  const t = body.toText();
  return t.length > keep ? t.slice(0, keep) : t;
}

export async function runPassiveAnalysis(
  sdk: BackendSDK,
  projectId: string,
  stillActive: () => boolean,
): Promise<PassiveReport> {
  const db = await getDb(sdk);
  const patterns = await loadDeclaredScope(db, projectId);
  const authorizedRows = await (
    await db.prepare("SELECT DISTINCT host FROM endpoints WHERE caido_project_id = ? AND scope_class = 'authorized';")
  ).all<{ host: string }>(projectId);
  const authorizedHosts = new Set(authorizedRows.map((r) => String(r.host).toLowerCase()));
  // Com escopo declarado ou endpoints autorizados, só esses hosts entram. Sem nada disso, entra tudo.
  const filterByScope = patterns.length > 0 || authorizedHosts.size > 0;
  const inScope = (host: string): boolean => !filterByScope || authorizedHosts.has(host) || hostInDeclaredScope(host, patterns);

  const acc = new PassiveAccumulator();
  let cursor: string | undefined;
  let truncated = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    let q = sdk.requests.query().descending("req", "id").first(PAGE_SIZE);
    if (cursor !== undefined) q = q.after(cursor);
    const res = await q.execute();
    let n = 0;
    for (const item of res.items) {
      const req = item.request;
      const host = req.getHost().toLowerCase();
      if (!inScope(host)) continue;
      const resp = item.response;
      const reqCt = req.getHeader("content-type")?.[0] ?? "";
      const respCt = resp?.getHeader("content-type")?.[0] ?? "";
      const sample: HttpSample = {
        method: req.getMethod(),
        scheme: req.getTls() ? "https" : "http",
        host,
        path: req.getPath(),
        query: req.getQuery(),
        reqHeaders: req.getHeaders(),
        reqBody: bodyText(req.getBody(), reqCt, MAX_REQ_BODY, MAX_REQ_BODY),
        status: resp ? resp.getCode() : null,
        respHeaders: resp ? resp.getHeaders() : {},
        respBody: resp ? bodyText(resp.getBody(), respCt, MAX_RESP_BODY, RESP_KEEP) : "",
      };
      acc.add(sample);
      if (++n % 40 === 0) await sleep(5);
    }
    if (!stillActive()) throw new Error("O projeto do Caido mudou durante a análise. Nada foi gravado.");
    if (!res.pageInfo.hasNextPage || !res.pageInfo.endCursor) break;
    cursor = res.pageInfo.endCursor;
    if (page === MAX_PAGES - 1) truncated = true;
    await sleep(10);
  }

  const report = acc.result(new Date().toISOString(), truncated);
  await withSerializedWrite(async () => {
    await (
      await db.prepare(`
        INSERT INTO passive_reports (caido_project_id, report_json, created_at) VALUES (?, ?, ?)
        ON CONFLICT(caido_project_id) DO UPDATE SET report_json = excluded.report_json, created_at = excluded.created_at;
      `)
    ).run(projectId, JSON.stringify(report), report.createdAt);
  });
  return report;
}

export async function loadPassiveReport(sdk: BackendSDK, projectId: string): Promise<PassiveReport | null> {
  const db = await getDb(sdk);
  const row = await (
    await db.prepare("SELECT report_json FROM passive_reports WHERE caido_project_id = ?;")
  ).get<{ report_json: string }>(projectId);
  if (!row) return null;
  try {
    return JSON.parse(String(row.report_json)) as PassiveReport;
  } catch {
    return null;
  }
}
