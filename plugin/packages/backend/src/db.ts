import path from "path";
import { mkdir } from "fs/promises";
import { open, type Database } from "sqlite";
import crypto from "crypto";
import {
  buildEndpointKey,
  declaredScopePatterns,
  hostInDeclaredScope,
  normalizeModality,
  SNAPSHOT_SCHEMA_VERSION,
  type ChecklistExecution,
  type EndpointRecord,
  type Engagement,
  type EvidenceRecord,
  type FindingRecord,
  type RequestQueueItem,
  type SyncStatus,
  type WorkspaceSnapshot,
} from "@eht/shared";
import type { BackendSDK } from "./types.ts";
import { ensureSchema, LATEST_SCHEMA_VERSION, setTransactionsEnabled } from "./schema.ts";

export { withTransaction } from "./schema.ts";

let dbInstance: Database | undefined;
let writeQueue: Promise<unknown> = Promise.resolve();

export function withSerializedWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export let dbLocationLabel = "";

// Abre o arquivo próprio do plugin. Cria a pasta de dados antes, porque em algumas instalações
// ela ainda não existe na primeira execução. Se as opções completas forem recusadas, tenta de
// novo só com o nome do arquivo, que todas as versões do Caido aceitam.
async function openOwnFile(dbPath: string): Promise<Database> {
  try {
    await mkdir(path.dirname(dbPath), { recursive: true });
  } catch {
    // A pasta pode já existir ou não aceitar criação; a abertura logo abaixo mostra o erro real.
  }
  try {
    return await open({ filename: dbPath, maxConnections: 1, foreignKeys: true, wal: true, busyTimeout: 5000 });
  } catch (first) {
    try {
      const db = await open({ filename: dbPath, maxConnections: 1 });
      await db.exec("PRAGMA foreign_keys = ON");
      return db;
    } catch {
      throw first;
    }
  }
}

export async function getDb(sdk: BackendSDK): Promise<Database> {
  if (dbInstance !== undefined) return dbInstance;
  const dbPath = path.join(sdk.meta.path(), "eht-workbench.sqlite");
  let opened: Database;
  try {
    opened = await openOwnFile(dbPath);
    setTransactionsEnabled(true);
    dbLocationLabel = dbPath;
  } catch (e) {
    opened = await sdk.meta.db();
    await opened.exec("PRAGMA foreign_keys = ON");
    dbLocationLabel = "banco padrão do plugin (sdk.meta.db)";
    setTransactionsEnabled(false);
    sdk.console.warn(
      `EHT Workbench: não foi possível abrir ${dbPath} (${String(e)}). Usando o banco padrão do plugin, sem transações explícitas; uma falha no meio de uma importação pode deixar gravação parcial.`,
    );
  }
  let result: Awaited<ReturnType<typeof ensureSchema>>;
  try {
    result = await ensureSchema(opened);
  } catch (e) {
    sdk.console.error(`EHT Workbench: falha ao preparar as tabelas em ${dbLocationLabel}: ${String(e)}`);
    throw new Error(`EHT Workbench: falha ao preparar as tabelas em ${dbLocationLabel}: ${String(e)}`);
  }
  if (result.repaired.length > 0) {
    sdk.console.warn(
      `EHT Workbench: o banco em ${dbLocationLabel} marcava a versão ${result.versionBefore} do esquema, mas faltavam ${result.repaired.length} itens (${result.repaired.slice(0, 8).join(", ")}). As tabelas foram recriadas sem apagar dados.`,
    );
  }
  sdk.console.log(`EHT Workbench: banco em ${dbLocationLabel}, esquema versão ${LATEST_SCHEMA_VERSION}.`);
  dbInstance = opened;
  return dbInstance;
}

export async function getSetting(db: Database, key: string): Promise<string> {
  const row = await (await db.prepare("SELECT value FROM settings WHERE key = ?;")).get<{ value: string }>(key);
  return row ? String(row.value) : "";
}

export async function setSetting(db: Database, key: string, value: string): Promise<void> {
  const stmt = await db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;",
  );
  await stmt.run(key, value);
}

export const AUDITOR_SETTING_KEY = "auditor_name";

// Marcas da operação direta do SYNAPSE, lidas de uma linha de checklist_executions ou findings.
export function agentMarks(r: Record<string, unknown>): { agentOrigin: "" | "synapse"; reviewState: "reviewed" | "pending" } {
  return {
    agentOrigin: String(r.agent_origin ?? "") === "synapse" ? "synapse" : "",
    reviewState: String(r.review_state ?? "") === "pending" ? "pending" : "reviewed",
  };
}

function parseJsonArray<T>(raw: unknown): T[] {
  try {
    const v = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

function endpointTestStatus(raw: unknown): EndpointRecord["testStatus"] {
  const v = String(raw ?? "");
  return v === "testing" || v === "tested" || v === "not_applicable" ? v : "not_tested";
}

// Evidência gravada antes da 0.4.3 não tem a lista; vale a requisição única que ela já tinha.
function evidenceRequestIds(rawList: unknown, single: unknown): string[] {
  const list = parseJsonArray<unknown>(rawList).map(String).filter(Boolean);
  if (list.length > 0) return list;
  return single ? [String(single)] : [];
}

// Escopo que o auditor declarou no cadastro do alvo (hosts e superfícies aplicáveis).
function parseChecklists(raw: unknown): Engagement["checklists"] {
  const list = safeJsonParse<unknown[]>(String(raw ?? ""), []);
  const valid = (Array.isArray(list) ? list : []).filter((k): k is "web" | "api" => k === "web" || k === "api");
  return valid.length > 0 ? Array.from(new Set(valid)) : ["web", "api"];
}

export async function loadDeclaredScope(db: Database, projectId: string): Promise<string[]> {
  const row = await (
    await db.prepare("SELECT hosts_json, surfaces_json FROM engagements WHERE caido_project_id = ?;")
  ).get<{ hosts_json: string; surfaces_json: string }>(projectId);
  if (!row) return [];
  return declaredScopePatterns({
    hosts: parseJsonArray<{ domainOrIp: string }>(row.hosts_json),
    surfaces: parseJsonArray<{ applicable: string; specificScope: string }>(row.surfaces_json),
  });
}

// Promove a Autorizado os endpoints Pendentes cujo host está no escopo declarado.
// Nunca rebaixa nem mexe em classificação feita à mão (Dependência, Excluído ou Autorizado).
// Deve rodar dentro de withSerializedWrite.
export async function applyDeclaredScope(db: Database, projectId: string): Promise<number> {
  const patterns = await loadDeclaredScope(db, projectId);
  if (patterns.length === 0) return 0;
  const rows = await (
    await db.prepare("SELECT DISTINCT host FROM endpoints WHERE caido_project_id = ? AND scope_class = 'pending';")
  ).all<{ host: string }>(projectId);
  const upd = await db.prepare(
    "UPDATE endpoints SET scope_class = 'authorized' WHERE caido_project_id = ? AND scope_class = 'pending' AND host = ?;",
  );
  let promoted = 0;
  for (const r of rows) {
    if (!hostInDeclaredScope(String(r.host), patterns)) continue;
    const res = await upd.run(projectId, String(r.host));
    promoted += Number(res.changes ?? 0);
  }
  return promoted;
}

export function buildDefaultEngagement(projectId: string, projectName: string): Engagement {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return {
    id: `eng-${projectId}`,
    caidoProjectId: projectId,
    caidoProjectName: projectName,
    workName: "",
    systemName: projectName || "",
    startDate: `${dd}/${mm}/${yyyy}`,
    endDate: "",
    leadAuditor: "",
    reviewer: "",
    modality: "Graybox",
    authorizationRef: "",
    classification: "CONFIDENCIAL",
    methodologyVersion: "owasp-wstg-4.2+inst-api",
    hosts: [{ id: "host-1", asset: "", domainOrIp: "", environment: "HML", notes: "" }],
    surfaces: [
      { id: "surf-web", surface: "Web", applicable: "Sim", specificScope: "", notes: "" },
      { id: "surf-api", surface: "API", applicable: "Sim", specificScope: "", notes: "" },
      { id: "surf-mob", surface: "Mobile", applicable: "Não", specificScope: "", notes: "" },
      { id: "surf-wifi", surface: "Wi-Fi", applicable: "Não", specificScope: "", notes: "" },
      { id: "surf-ad", surface: "Active Directory", applicable: "Não", specificScope: "", notes: "" },
    ],
    profiles: [{ id: "prof-1", role: "", username: "", credentialOrigin: "", privilegeLevel: "" }],
    reportStatus: "Rascunho",
    checklists: ["web", "api"],
    updatedAt: now.toISOString(),
  };
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadWorkspaceSnapshot(
  sdk: BackendSDK,
  projectId: string | null,
  projectName: string | null,
): Promise<WorkspaceSnapshot> {
  if (!projectId) {
    return {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      activeProjectId: null,
      activeProjectName: null,
      auditorName: "",
      syncStatus: null,
      engagement: null,
      endpoints: [],
      queue: [],
      evidences: [],
      executions: [],
      findings: [],
    };
  }

  const db = await getDb(sdk);

  const engRow = await (await db.prepare("SELECT * FROM engagements WHERE caido_project_id = ?;")).get<Record<string, unknown>>(projectId);
  const engagement: Engagement = engRow
    ? {
        id: String(engRow.id),
        caidoProjectId: String(engRow.caido_project_id),
        caidoProjectName: String(engRow.caido_project_name),
        workName: String(engRow.work_name),
        systemName: String(engRow.system_name),
        startDate: String(engRow.start_date),
        endDate: String(engRow.end_date),
        leadAuditor: String(engRow.lead_auditor),
        reviewer: String(engRow.reviewer),
        modality: normalizeModality(engRow.modality),
        authorizationRef: String(engRow.authorization_ref),
        classification: (String(engRow.classification) as Engagement["classification"]) || "CONFIDENCIAL",
        methodologyVersion: String(engRow.methodology_version),
        hosts: safeJsonParse(String(engRow.hosts_json), []),
        surfaces: safeJsonParse(String(engRow.surfaces_json), []),
        profiles: safeJsonParse(String(engRow.profiles_json), []),
        reportStatus: String(engRow.report_status) === "Final" ? "Final" : "Rascunho",
        checklists: parseChecklists(engRow.checklists_json),
        updatedAt: String(engRow.updated_at),
      }
    : buildDefaultEngagement(projectId, projectName ?? "");

  const epRows = await (
    await db.prepare("SELECT * FROM endpoints WHERE caido_project_id = ? ORDER BY host ASC, normalized_path ASC, method ASC;")
  ).all<Record<string, unknown>>(projectId);

  const endpoints: EndpointRecord[] = epRows.map((r) => ({
    id: String(r.id),
    caidoProjectId: String(r.caido_project_id),
    scheme: String(r.scheme),
    host: String(r.host),
    port: Number(r.port),
    method: String(r.method),
    normalizedPath: String(r.normalized_path),
    operationDiscriminator: String(r.operation_discriminator),
    sampleUrl: String(r.sample_url),
    originSource: (String(r.origin_source) as EndpointRecord["originSource"]) || "history",
    scopeClass: (String(r.scope_class) as EndpointRecord["scopeClass"]) || "pending",
    isStaticNoise: Number(r.is_static_noise) === 1,
    hitCount: Number(r.hit_count),
    lastSeenAt: String(r.last_seen_at),
    testStatus: endpointTestStatus(r.test_status),
  }));

  const qRows = await (
    await db.prepare("SELECT * FROM request_queue WHERE caido_project_id = ? ORDER BY created_at DESC;")
  ).all<Record<string, unknown>>(projectId);

  const queue: RequestQueueItem[] = qRows.map((r) => ({
    id: String(r.id),
    caidoProjectId: String(r.caido_project_id),
    caidoRequestId: String(r.caido_request_id),
    method: String(r.method),
    host: String(r.host),
    path: String(r.path),
    statusCode: r.status_code === null || r.status_code === undefined ? null : Number(r.status_code),
    profileName: String(r.profile_name),
    queueStatus: (String(r.queue_status) as RequestQueueItem["queueStatus"]) || "queued",
    notes: String(r.notes),
    createdAt: String(r.created_at),
  }));

  const evRows = await (
    await db.prepare(
      "SELECT id, caido_project_id, title, caption, origin_type, caido_request_id, caido_request_ids_json, profile_name, sanitized_text, sanitized_sha256, redactions_count, captured_by, captured_at, agent_origin FROM evidences WHERE caido_project_id = ? ORDER BY captured_at DESC;",
    )
  ).all<Record<string, unknown>>(projectId);

  const evidences: EvidenceRecord[] = evRows.map((r) => ({
    id: String(r.id),
    caidoProjectId: String(r.caido_project_id),
    title: String(r.title),
    caption: String(r.caption),
    originType: (String(r.origin_type) as EvidenceRecord["originType"]) || "caido_http",
    caidoRequestId: r.caido_request_id ? String(r.caido_request_id) : null,
    caidoRequestIds: evidenceRequestIds(r.caido_request_ids_json, r.caido_request_id),
    profileName: String(r.profile_name),
    sanitizedText: String(r.sanitized_text),
    sanitizedSha256: String(r.sanitized_sha256),
    redactionsCount: Number(r.redactions_count),
    capturedBy: String(r.captured_by),
    capturedAt: String(r.captured_at),
    agentOrigin: String(r.agent_origin ?? "") === "synapse" ? "synapse" : "",
  }));

  const exRows = await (
    await db.prepare("SELECT * FROM checklist_executions WHERE caido_project_id = ?;")
  ).all<Record<string, unknown>>(projectId);

  const executions: ChecklistExecution[] = exRows.map((r) => ({
    catalogItemId: String(r.catalog_item_id),
    applicability: String(r.applicability) as ChecklistExecution["applicability"],
    executionStatus: String(r.execution_status) as ChecklistExecution["executionStatus"],
    outcome: String(r.outcome) as ChecklistExecution["outcome"],
    justification: String(r.justification),
    limitations: String(r.limitations),
    evidenceNotes: String(r.evidence_notes),
    linkedEvidenceIds: safeJsonParse(String(r.linked_evidence_ids_json), []),
    updatedAt: String(r.updated_at),
    updatedBy: String(r.updated_by ?? ""),
    ...agentMarks(r),
  }));

  const fRows = await (
    await db.prepare("SELECT * FROM findings WHERE caido_project_id = ? ORDER BY sequence_no ASC;")
  ).all<Record<string, unknown>>(projectId);

  const findings: FindingRecord[] = fRows.map((r) => ({
    id: String(r.id),
    caidoProjectId: String(r.caido_project_id),
    sequenceNo: Number(r.sequence_no),
    auditIssueRef: String(r.audit_issue_ref),
    title: String(r.title),
    owaspClassification: String(r.owasp_classification),
    cwe: String(r.cwe),
    criticality: String(r.criticality) as FindingRecord["criticality"],
    cvssScore: String(r.cvss_score),
    cvssVector: String(r.cvss_vector),
    status: String(r.status) as FindingRecord["status"],
    description: String(r.description),
    impact: String(r.impact),
    recommendation: String(r.recommendation),
    affectedAssets: String(r.affected_assets),
    analystNote: String(r.analyst_note ?? ""),
    linkedTestIds: safeJsonParse(String(r.linked_test_ids_json), []),
    linkedEvidenceIds: safeJsonParse(String(r.linked_evidence_ids_json), []),
    caidoFindingId: r.caido_finding_id ? String(r.caido_finding_id) : null,
    updatedAt: String(r.updated_at),
    updatedBy: String(r.updated_by ?? ""),
    ...agentMarks(r),
  }));

  const cpRow = await (
    await db.prepare("SELECT last_synced_at, requests_scanned_total, history_complete FROM sync_checkpoints WHERE caido_project_id = ?;")
  ).get<Record<string, unknown>>(projectId);
  const syncStatus: SyncStatus | null = cpRow
    ? {
        lastSyncedAt: String(cpRow.last_synced_at),
        requestsScannedTotal: Number(cpRow.requests_scanned_total ?? 0),
        historyComplete: Number(cpRow.history_complete ?? 0) === 1,
      }
    : null;
  const auditorName = await getSetting(db, AUDITOR_SETTING_KEY);

  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    activeProjectId: projectId,
    activeProjectName: projectName,
    auditorName,
    syncStatus,
    engagement,
    endpoints,
    queue,
    evidences,
    executions,
    findings,
  };
}


export type DiscoveredEndpoint = { method: string; scheme: string; host: string; port: number; path: string };

// Inclui endpoints vindos de OpenAPI ou de JavaScript. Endpoint já conhecido não muda.
// Para JavaScript, rota já presente no mesmo host com qualquer método conta como conhecida,
// porque o método costuma não aparecer no código. Novo entra Pendente e com zero ocorrências.
// Deve rodar dentro de withSerializedWrite e de uma transação.
export async function insertDiscoveredEndpoints(
  db: Database,
  projectId: string,
  source: "openapi" | "javascript",
  list: DiscoveredEndpoint[],
  nowIso: string,
): Promise<{ added: number; alreadyKnown: number }> {
  const stmt = await db.prepare(`
    INSERT OR IGNORE INTO endpoints (
      id, caido_project_id, composite_key, scheme, host, port, method,
      normalized_path, operation_discriminator, sample_url, origin_source,
      scope_class, is_static_noise, hit_count, last_seen_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?);
  `);
  const samePath = await db.prepare(
    "SELECT 1 AS x FROM endpoints WHERE caido_project_id = ? AND host = ? AND normalized_path = ? LIMIT 1;",
  );
  let added = 0;
  let alreadyKnown = 0;
  for (const e of list.slice(0, 5000)) {
    const host = String(e.host ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/:].*$/, "");
    const rawPath = String(e.path ?? "").trim();
    if (!host || !rawPath.startsWith("/") || host.length > 253 || rawPath.length > 2000) continue;
    const scheme = String(e.scheme ?? "https").toLowerCase() === "http" ? "http" : "https";
    const port = Number.isInteger(e.port) && e.port > 0 && e.port < 65536 ? e.port : scheme === "http" ? 80 : 443;
    const method = String(e.method ?? "GET").toUpperCase().slice(0, 16) || "ANY";
    const key = buildEndpointKey({ scheme, host, port, method, path: rawPath });
    if (source === "javascript" && (await samePath.get(projectId, key.host, key.normalizedPath))) {
      alreadyKnown++;
      continue;
    }
    const id = `ep-${crypto.createHash("sha256").update(`${projectId}:${key.compositeKey}`).digest("hex").slice(0, 16)}`;
    const portSuffix = port === 80 || port === 443 ? "" : `:${port}`;
    const res = await stmt.run(
      id,
      projectId,
      key.compositeKey,
      key.scheme,
      key.host,
      key.port,
      key.method,
      key.normalizedPath,
      key.operationDiscriminator,
      `${key.scheme}://${key.host}${portSuffix}${rawPath}`,
      source,
      key.isStaticNoise ? 1 : 0,
      nowIso,
    );
    if (Number(res.changes ?? 0) > 0) added++;
    else alreadyKnown++;
  }
  if (source === "openapi") await collapseJsAnyDuplicates(db, projectId);
  return { added, alreadyKnown };
}

// Rota vinda de JavaScript com método desconhecido ("ANY") é substituída pela mesma rota com
// método conhecido. Se o auditor já tinha classificado a rota "ANY", a classificação passa
// para as rotas que ainda estão Pendentes. Deve rodar dentro de withSerializedWrite.
export async function collapseJsAnyDuplicates(db: Database, projectId: string): Promise<void> {
  const sameRoute = `
    FROM endpoints a
    WHERE a.caido_project_id = endpoints.caido_project_id
      AND a.host = endpoints.host
      AND a.normalized_path = endpoints.normalized_path
  `;
  await (
    await db.prepare(`
      UPDATE endpoints SET scope_class = (
        SELECT a.scope_class ${sameRoute} AND a.method = 'ANY' AND a.origin_source = 'javascript' AND a.scope_class <> 'pending' LIMIT 1
      )
      WHERE caido_project_id = ? AND method <> 'ANY' AND scope_class = 'pending'
        AND EXISTS (SELECT 1 ${sameRoute} AND a.method = 'ANY' AND a.origin_source = 'javascript' AND a.scope_class <> 'pending');
    `)
  ).run(projectId);
  // A situação do teste passa também, mas "Testado" chega como "Em teste": a rota sem método
  // virou várias operações, e cada uma precisa ser conferida antes de contar como testada.
  await (
    await db.prepare(`
      UPDATE endpoints SET test_status = (
        SELECT CASE a.test_status WHEN 'tested' THEN 'testing' ELSE a.test_status END ${sameRoute} AND a.method = 'ANY' AND a.origin_source = 'javascript' AND a.test_status <> 'not_tested' LIMIT 1
      )
      WHERE caido_project_id = ? AND method <> 'ANY' AND test_status = 'not_tested'
        AND EXISTS (SELECT 1 ${sameRoute} AND a.method = 'ANY' AND a.origin_source = 'javascript' AND a.test_status <> 'not_tested');
    `)
  ).run(projectId);
  await (
    await db.prepare(`
      DELETE FROM endpoints
      WHERE caido_project_id = ? AND method = 'ANY' AND origin_source = 'javascript'
        AND EXISTS (SELECT 1 ${sameRoute} AND a.method <> 'ANY');
    `)
  ).run(projectId);
}
