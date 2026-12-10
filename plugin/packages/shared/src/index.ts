import type { DefinePluginPackageSpec } from "@caido/sdk-shared";
import { z } from "zod";
import rawCatalog from "./catalog.json" with { type: "json" };

// Desabilita probe eval/new Function no Zod v4 para compatibilidade estrita com CSP.
z.config({ jitless: true });

export { z };
export * from "./sanitize.ts";
export * from "./normalize.ts";

export type Result<T> = { kind: "Ok"; value: T } | { kind: "Error"; error: string };
export const ok = <T>(value: T): Result<T> => ({ kind: "Ok", value });
export const err = (error: string): Result<never> => ({ kind: "Error", error });

export const CatalogItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  standard: z.string(),
  platform: z.string(),
  categoryCode: z.string(),
  categoryName: z.string(),
  title: z.string(),
  description: z.string(),
  objectives: z.array(z.string()),
});

export const CatalogSchema = z.object({
  catalogId: z.string(),
  version: z.string(),
  license: z.string(),
  items: z.array(CatalogItemSchema),
});

export type CatalogItem = z.infer<typeof CatalogItemSchema>;
export type MethodologyCatalog = z.infer<typeof CatalogSchema>;

export const DEFAULT_CATALOG: MethodologyCatalog = CatalogSchema.parse(rawCatalog);

export const OWASP_CLASSIFICATIONS = [
  "A01:2021 - Broken Access Control",
  "A02:2021 - Cryptographic Failures",
  "A03:2021 - Injection",
  "A04:2021 - Insecure Design",
  "A05:2021 - Security Misconfiguration",
  "A06:2021 - Vulnerable and Outdated Components",
  "A07:2021 - Identification and Authentication Failures",
  "A08:2021 - Software and Data Integrity Failures",
  "A09:2021 - Security Logging and Monitoring Failures",
  "A10:2021 - Server-Side Request Forgery (SSRF)",
  "A01:2025 - Broken Access Control",
  "A02:2025 - Security Misconfiguration",
  "A03:2025 - Software Supply Chain Failures",
  "A04:2025 - Cryptographic Failures",
  "A05:2025 - Injection",
  "A06:2025 - Insecure Design",
  "A07:2025 - Authentication Failures",
  "A08:2025 - Software or Data Integrity Failures",
  "A09:2025 - Security Logging and Alerting Failures",
  "A10:2025 - Mishandling of Exceptional Conditions",
  "API1:2023 - Broken Object Level Authorization",
  "API2:2023 - Broken Authentication",
  "API3:2023 - Broken Object Property Level Authorization",
  "API4:2023 - Unrestricted Resource Consumption",
  "API5:2023 - Broken Function Level Authorization",
  "API6:2023 - Unrestricted Access to Sensitive Business Flows",
  "API7:2023 - Server Side Request Forgery",
  "API8:2023 - Security Misconfiguration",
  "API9:2023 - Improper Inventory Management",
  "API10:2023 - Unsafe Consumption of APIs",
] as const;

export const TargetHostSchema = z.object({
  id: z.string(),
  asset: z.string(),
  domainOrIp: z.string(),
  environment: z.string(),
  notes: z.string(),
});

export const TargetSurfaceSchema = z.object({
  id: z.string(),
  surface: z.string(),
  applicable: z.enum(["Sim", "Não"]),
  specificScope: z.string(),
  notes: z.string(),
});

export const AccessProfileSchema = z.object({
  id: z.string(),
  role: z.string(),
  username: z.string(),
  credentialOrigin: z.string(),
  privilegeLevel: z.string(),
});

export const EngagementSchema = z.object({
  id: z.string(),
  caidoProjectId: z.string(),
  caidoProjectName: z.string(),
  workName: z.string(),
  systemName: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  leadAuditor: z.string(),
  reviewer: z.string(),
  modality: z.enum(["Caixa preta", "Caixa cinza", "Caixa branca"]),
  authorizationRef: z.string(),
  classification: z.enum(["INTERNO", "CONFIDENCIAL"]),
  methodologyVersion: z.string(),
  hosts: z.array(TargetHostSchema),
  surfaces: z.array(TargetSurfaceSchema),
  profiles: z.array(AccessProfileSchema),
  updatedAt: z.string(),
});

export type TargetHost = z.infer<typeof TargetHostSchema>;
export type TargetSurface = z.infer<typeof TargetSurfaceSchema>;
export type AccessProfile = z.infer<typeof AccessProfileSchema>;
export type Engagement = z.infer<typeof EngagementSchema>;

export const ScopeClassSchema = z.enum(["authorized", "dependency", "excluded", "pending"]);
export type ScopeClass = z.infer<typeof ScopeClassSchema>;

export const EndpointRecordSchema = z.object({
  id: z.string(),
  caidoProjectId: z.string(),
  scheme: z.string(),
  host: z.string(),
  port: z.number(),
  method: z.string(),
  normalizedPath: z.string(),
  operationDiscriminator: z.string(),
  sampleUrl: z.string(),
  originSource: z.enum(["history", "manual"]),
  scopeClass: ScopeClassSchema,
  isStaticNoise: z.boolean(),
  hitCount: z.number(),
  lastSeenAt: z.string(),
});
export type EndpointRecord = z.infer<typeof EndpointRecordSchema>;

export const QueueStatusSchema = z.enum(["queued", "in_analysis", "analyzed", "archived"]);
export type QueueStatus = z.infer<typeof QueueStatusSchema>;

export const RequestQueueItemSchema = z.object({
  id: z.string(),
  caidoProjectId: z.string(),
  caidoRequestId: z.string(),
  method: z.string(),
  host: z.string(),
  path: z.string(),
  statusCode: z.number().nullable(),
  profileName: z.string(),
  queueStatus: QueueStatusSchema,
  notes: z.string(),
  createdAt: z.string(),
});
export type RequestQueueItem = z.infer<typeof RequestQueueItemSchema>;

export const EvidenceRecordSchema = z.object({
  id: z.string(),
  caidoProjectId: z.string(),
  title: z.string(),
  caption: z.string(),
  originType: z.enum(["caido_http", "manual"]),
  caidoRequestId: z.string().nullable(),
  profileName: z.string(),
  sanitizedText: z.string(),
  sanitizedSha256: z.string(),
  redactionsCount: z.number(),
  capturedBy: z.string(),
  capturedAt: z.string(),
});
export type EvidenceRecord = z.infer<typeof EvidenceRecordSchema>;

export const ApplicabilitySchema = z.enum(["to_evaluate", "applicable", "not_applicable", "out_of_scope"]);
export const ExecutionStatusSchema = z.enum(["not_started", "in_progress", "partial", "completed", "blocked"]);
export const OutcomeSchema = z.enum(["none", "no_issue_observed", "issue_found", "inconclusive"]);

export const ChecklistExecutionSchema = z.object({
  catalogItemId: z.string(),
  applicability: ApplicabilitySchema,
  executionStatus: ExecutionStatusSchema,
  outcome: OutcomeSchema,
  justification: z.string(),
  limitations: z.string(),
  evidenceNotes: z.string(),
  linkedEvidenceIds: z.array(z.string()),
  updatedAt: z.string(),
});
export type ChecklistExecution = z.infer<typeof ChecklistExecutionSchema>;

export type SpreadsheetChecklistStatus = "Ok" | "Falha" | "N/A" | "OOS" | "Parcial" | "Pendente";

export function deriveSpreadsheetStatus(exec: ChecklistExecution | undefined): SpreadsheetChecklistStatus {
  if (!exec) return "Pendente";
  if (exec.applicability === "out_of_scope") return "OOS";
  if (exec.applicability === "not_applicable") return "N/A";
  if (exec.outcome === "issue_found") return "Falha";
  if (exec.executionStatus === "completed" && exec.outcome === "no_issue_observed") return "Ok";
  if (
    exec.executionStatus === "in_progress" ||
    exec.executionStatus === "partial" ||
    exec.executionStatus === "blocked" ||
    exec.outcome === "inconclusive"
  ) {
    return "Parcial";
  }
  return "Pendente";
}

export const CriticalitySchema = z.enum(["Crítica", "Alta", "Média", "Baixa", "Informativa"]);
export type Criticality = z.infer<typeof CriticalitySchema>;

export const FindingStatusSchema = z.enum(["Rascunho", "Confirmada", "Falso positivo", "Rejeitada"]);
export type FindingStatus = z.infer<typeof FindingStatusSchema>;

export const FindingRecordSchema = z.object({
  id: z.string(),
  caidoProjectId: z.string(),
  sequenceNo: z.number(),
  auditIssueRef: z.string(),
  title: z.string(),
  owaspClassification: z.string(),
  cwe: z.string(),
  criticality: CriticalitySchema,
  cvssScore: z.string(),
  cvssVector: z.string(),
  status: FindingStatusSchema,
  description: z.string(),
  impact: z.string(),
  recommendation: z.string(),
  affectedAssets: z.string(),
  linkedTestIds: z.array(z.string()),
  linkedEvidenceIds: z.array(z.string()),
  caidoFindingId: z.string().nullable(),
  updatedAt: z.string(),
});
export type FindingRecord = z.infer<typeof FindingRecordSchema>;

export const WorkspaceSnapshotSchema = z.object({
  schemaVersion: z.string(),
  activeProjectId: z.string().nullable(),
  activeProjectName: z.string().nullable(),
  engagement: EngagementSchema.nullable(),
  endpoints: z.array(EndpointRecordSchema),
  queue: z.array(RequestQueueItemSchema),
  evidences: z.array(EvidenceRecordSchema),
  executions: z.array(ChecklistExecutionSchema),
  findings: z.array(FindingRecordSchema),
});
export type WorkspaceSnapshot = z.infer<typeof WorkspaceSnapshotSchema>;

export type SyncSurfaceResult = {
  pagesFetched: number;
  requestsScanned: number;
  endpointsTotal: number;
  newEndpoints: number;
  durationMs: number;
};

export type QualityGateWarning = {
  level: "aviso" | "info";
  section: string;
  message: string;
};

export function evaluateQualityGates(snapshot: WorkspaceSnapshot): QualityGateWarning[] {
  const warnings: QualityGateWarning[] = [];
  const eng = snapshot.engagement;
  if (!eng || !eng.workName.trim() || !eng.systemName.trim()) {
    warnings.push({
      level: "aviso",
      section: "Alvo e escopo",
      message: "Preencha o nome do trabalho e o sistema avaliado antes da entrega final.",
    });
  }
  if (eng && (!eng.leadAuditor.trim() || !eng.reviewer.trim())) {
    warnings.push({
      level: "aviso",
      section: "Alvo e escopo",
      message: "Informe o responsável técnico e o revisor designado.",
    });
  }

  let missingJustifications = 0;
  let evaluatedCount = 0;
  for (const ex of snapshot.executions) {
    const st = deriveSpreadsheetStatus(ex);
    if (st !== "Pendente") evaluatedCount++;
    if ((ex.applicability === "not_applicable" || ex.applicability === "out_of_scope") && !ex.justification.trim()) {
      missingJustifications++;
    }
  }
  if (missingJustifications > 0) {
    warnings.push({
      level: "aviso",
      section: "Checklist OWASP",
      message: `${missingJustifications} item(ns) marcado(s) como Não aplicável ou Fora de escopo sem justificativa preenchida.`,
    });
  }
  if (evaluatedCount === 0) {
    warnings.push({
      level: "info",
      section: "Checklist OWASP",
      message: "Nenhum cenário da checklist foi preenchido até o momento.",
    });
  }

  const activeFindings = snapshot.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada");
  const findingsNoAsset = activeFindings.filter((f) => !f.affectedAssets.trim()).length;
  if (findingsNoAsset > 0) {
    warnings.push({
      level: "aviso",
      section: "Vulnerabilidades",
      message: `${findingsNoAsset} vulnerabilidade(s) ativa(s) sem endpoint ou ativo afetado informado.`,
    });
  }

  return warnings;
}

export type API = {
  getWorkspace: () => Promise<Result<WorkspaceSnapshot>>;
  saveEngagement: (input: Engagement) => Promise<Result<Engagement>>;
  syncSurfaceFromHistory: (maxPages?: number) => Promise<Result<SyncSurfaceResult>>;
  addManualEndpoint: (input: { method: string; host: string; path: string; scheme?: string; scopeClass?: ScopeClass }) => Promise<Result<EndpointRecord>>;
  updateEndpointScope: (endpointId: string, scopeClass: ScopeClass) => Promise<Result<boolean>>;
  deleteEndpoint: (endpointId: string) => Promise<Result<boolean>>;
  addRequestsToQueue: (requestIds: string[]) => Promise<Result<{ added: number }>>;
  updateQueueItem: (input: { id: string; queueStatus: QueueStatus; profileName: string; notes: string }) => Promise<Result<boolean>>;
  deleteQueueItem: (id: string) => Promise<Result<boolean>>;
  captureEvidenceFromRequest: (input: { requestId: string; title?: string; caption?: string; profileName?: string }) => Promise<Result<EvidenceRecord>>;
  addManualEvidence: (input: { title: string; caption: string; profileName: string; rawText: string }) => Promise<Result<EvidenceRecord>>;
  deleteEvidence: (id: string) => Promise<Result<boolean>>;
  saveChecklistExecution: (input: ChecklistExecution) => Promise<Result<ChecklistExecution>>;
  saveFinding: (input: FindingRecord) => Promise<Result<FindingRecord>>;
  deleteFinding: (id: string) => Promise<Result<boolean>>;
  createNativeCaidoFinding: (findingId: string, requestId: string) => Promise<Result<{ caidoFindingId: string }>>;
  importWorkspaceJson: (jsonText: string) => Promise<Result<WorkspaceSnapshot>>;
  saveFileFallback: (fileName: string, base64Content: string) => Promise<Result<{ savedPath: string; bytes: number }>>;
};

export type Events = {
  "eht:project-changed": (projectId: string | null, projectName: string | null) => void;
  "eht:workspace-updated": (reason: string) => void;
};

export type Spec = DefinePluginPackageSpec<{
  manifestId: "eht-workbench";
  api: API;
  events: Events;
}>;
