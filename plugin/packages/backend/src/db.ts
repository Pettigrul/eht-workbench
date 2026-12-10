import path from "path";
import { open, type Database } from "sqlite";
import type {
  ChecklistExecution,
  EndpointRecord,
  Engagement,
  EvidenceRecord,
  FindingRecord,
  RequestQueueItem,
  WorkspaceSnapshot,
} from "@eht/shared";
import type { BackendSDK } from "./types.ts";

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

export async function getDb(sdk: BackendSDK): Promise<Database> {
  if (dbInstance !== undefined) return dbInstance;
  const dbPath = path.join(sdk.meta.path(), "eht-workbench.sqlite");
  try {
    dbInstance = await open({
      filename: dbPath,
      maxConnections: 1,
      foreignKeys: true,
      wal: true,
      busyTimeout: 5000,
    });
  } catch {
    dbInstance = await sdk.meta.db();
    await dbInstance.exec("PRAGMA foreign_keys = ON;");
  }

  await dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS engagements (
      caido_project_id TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      caido_project_name TEXT NOT NULL,
      work_name TEXT NOT NULL,
      system_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      lead_auditor TEXT NOT NULL,
      reviewer TEXT NOT NULL,
      modality TEXT NOT NULL,
      authorization_ref TEXT NOT NULL,
      classification TEXT NOT NULL,
      methodology_version TEXT NOT NULL,
      hosts_json TEXT NOT NULL,
      surfaces_json TEXT NOT NULL,
      profiles_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS endpoints (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      composite_key TEXT NOT NULL,
      scheme TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      method TEXT NOT NULL,
      normalized_path TEXT NOT NULL,
      operation_discriminator TEXT NOT NULL,
      sample_url TEXT NOT NULL,
      origin_source TEXT NOT NULL,
      scope_class TEXT NOT NULL,
      is_static_noise INTEGER NOT NULL DEFAULT 0,
      hit_count INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT NOT NULL,
      UNIQUE (caido_project_id, composite_key)
    );

    CREATE TABLE IF NOT EXISTS request_queue (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      caido_request_id TEXT NOT NULL,
      method TEXT NOT NULL,
      host TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER,
      profile_name TEXT NOT NULL,
      queue_status TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (caido_project_id, caido_request_id)
    );

    CREATE TABLE IF NOT EXISTS evidences (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      origin_type TEXT NOT NULL,
      caido_request_id TEXT,
      profile_name TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      sanitized_text TEXT NOT NULL,
      sanitized_sha256 TEXT NOT NULL,
      redactions_count INTEGER NOT NULL DEFAULT 0,
      captured_by TEXT NOT NULL,
      captured_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checklist_executions (
      caido_project_id TEXT NOT NULL,
      catalog_item_id TEXT NOT NULL,
      applicability TEXT NOT NULL,
      execution_status TEXT NOT NULL,
      outcome TEXT NOT NULL,
      justification TEXT NOT NULL,
      limitations TEXT NOT NULL,
      evidence_notes TEXT NOT NULL,
      linked_evidence_ids_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (caido_project_id, catalog_item_id)
    );

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      sequence_no INTEGER NOT NULL,
      audit_issue_ref TEXT NOT NULL,
      title TEXT NOT NULL,
      owasp_classification TEXT NOT NULL,
      cwe TEXT NOT NULL,
      criticality TEXT NOT NULL,
      cvss_score TEXT NOT NULL,
      cvss_vector TEXT NOT NULL,
      status TEXT NOT NULL,
      description TEXT NOT NULL,
      impact TEXT NOT NULL,
      recommendation TEXT NOT NULL,
      affected_assets TEXT NOT NULL,
      linked_test_ids_json TEXT NOT NULL,
      linked_evidence_ids_json TEXT NOT NULL,
      caido_finding_id TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_checkpoints (
      caido_project_id TEXT PRIMARY KEY,
      last_cursor TEXT,
      last_synced_at TEXT NOT NULL
    );
  `);

  return dbInstance;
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
    modality: "Caixa cinza",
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
      schemaVersion: "1.0",
      activeProjectId: null,
      activeProjectName: null,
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
        modality: (String(engRow.modality) as Engagement["modality"]) || "Caixa cinza",
        authorizationRef: String(engRow.authorization_ref),
        classification: (String(engRow.classification) as Engagement["classification"]) || "CONFIDENCIAL",
        methodologyVersion: String(engRow.methodology_version),
        hosts: safeJsonParse(String(engRow.hosts_json), []),
        surfaces: safeJsonParse(String(engRow.surfaces_json), []),
        profiles: safeJsonParse(String(engRow.profiles_json), []),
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
      "SELECT id, caido_project_id, title, caption, origin_type, caido_request_id, profile_name, sanitized_text, sanitized_sha256, redactions_count, captured_by, captured_at FROM evidences WHERE caido_project_id = ? ORDER BY captured_at DESC;",
    )
  ).all<Record<string, unknown>>(projectId);

  const evidences: EvidenceRecord[] = evRows.map((r) => ({
    id: String(r.id),
    caidoProjectId: String(r.caido_project_id),
    title: String(r.title),
    caption: String(r.caption),
    originType: (String(r.origin_type) as EvidenceRecord["originType"]) || "caido_http",
    caidoRequestId: r.caido_request_id ? String(r.caido_request_id) : null,
    profileName: String(r.profile_name),
    sanitizedText: String(r.sanitized_text),
    sanitizedSha256: String(r.sanitized_sha256),
    redactionsCount: Number(r.redactions_count),
    capturedBy: String(r.captured_by),
    capturedAt: String(r.captured_at),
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
    linkedTestIds: safeJsonParse(String(r.linked_test_ids_json), []),
    linkedEvidenceIds: safeJsonParse(String(r.linked_evidence_ids_json), []),
    caidoFindingId: r.caido_finding_id ? String(r.caido_finding_id) : null,
    updatedAt: String(r.updated_at),
  }));

  return {
    schemaVersion: "1.0",
    activeProjectId: projectId,
    activeProjectName: projectName,
    engagement,
    endpoints,
    queue,
    evidences,
    executions,
    findings,
  };
}
