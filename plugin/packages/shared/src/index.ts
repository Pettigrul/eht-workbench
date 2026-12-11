import type { DefinePluginPackageSpec } from "@caido/sdk-shared";
import { z } from "zod";
import rawCatalog from "./catalog.json" with { type: "json" };

// Desabilita probe eval/new Function no Zod v4 para compatibilidade estrita com CSP.
z.config({ jitless: true });

export { z };
export * from "./sanitize.ts";
export * from "./normalize.ts";
export * from "./scope.ts";
export * from "./openapi.ts";
export * from "./jsextract.ts";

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
  // Situação declarada do relatório. Enquanto for "Rascunho", os entregáveis saem marcados como rascunho.
  reportStatus: z.enum(["Rascunho", "Final"]).default("Rascunho"),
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
  // openapi: veio de especificação importada; javascript: rota encontrada em arquivo JS do tráfego.
  originSource: z.enum(["history", "manual", "openapi", "javascript"]),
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
  updatedBy: z.string().default(""),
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
  updatedBy: z.string().default(""),
});
export type FindingRecord = z.infer<typeof FindingRecordSchema>;

export const SyncStatusSchema = z.object({
  lastSyncedAt: z.string(),
  requestsScannedTotal: z.number(),
  historyComplete: z.boolean(),
});
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const SNAPSHOT_SCHEMA_VERSION = "1.1";

export const WorkspaceSnapshotSchema = z.object({
  schemaVersion: z.string(),
  activeProjectId: z.string().nullable(),
  activeProjectName: z.string().nullable(),
  // Nome declarado por quem usa o plugin nesta instalação; carimbado nos registros pelo backend.
  auditorName: z.string().default(""),
  syncStatus: SyncStatusSchema.nullable().default(null),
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
  requestsScannedTotal: number;
  historyComplete: boolean;
  restarted: boolean;
  endpointsTotal: number;
  newEndpoints: number;
  authorizedByScope: number;
  durationMs: number;
};

export type EvidencePreview = {
  suggestedTitle: string;
  sanitizedText: string;
  redactionsCount: number;
  byKind: Record<string, number>;
  truncated: boolean;
};

// Resultado da leitura de um arquivo JavaScript do tráfego. Rotas já resolvidas para o host do arquivo.
export type JsAssetRecord = {
  id: string;
  caidoRequestId: string;
  url: string;
  host: string;
  bytes: number;
  truncated: boolean;
  endpoints: Array<{ method: string; scheme: string; host: string; port: number; path: string }>;
  externalUrls: string[];
  secrets: Array<{ kind: string; masked: string; line: number }>;
  sourceMapUrl: string;
  analyzedAt: string;
};

export type JsAnalysisState = {
  autoEnabled: boolean;
  pending: number;
  assets: JsAssetRecord[];
};

// Exportação para o SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md).
export type SynapseExportInput = { evidenceIds: string[]; internalScopeConfirmed: boolean };
export type SynapseBundleCounts = { endpoints: number; endpointsOmittedStaticNoise: number; checklistItems: number; evidences: number };
export type SynapseExportState = {
  engagementDir: string;
  dirProblem: string; // vazio quando a pasta salva passa na conferência
  lastBundle: { bundleId: string; bundleHash: string; createdAt: string; location: string; fallback: boolean } | null;
};
export type SynapseBundlePreview = {
  counts: SynapseBundleCounts;
  allowHosts: string[];
  internalHosts: string[];
  allowPrivate: boolean;
  warnings: string[];
};
export type SynapseExportOutcome = {
  allowHosts: string[];
  bundleId: string;
  bundleHash: string;
  location: string;
  fallback: boolean;
  fallbackReason: string;
  counts: SynapseBundleCounts;
  warnings: string[];
};

// Rascunho de vulnerabilidade aberto a partir de outra tela (checklist, fila ou evidência).
export type FindingSeed = {
  title: string;
  testId?: string;
  evidenceIds?: string[];
  affectedAssets?: string;
  description?: string;
};

export type ImportInspection = {
  schemaVersion: string;
  sourceProjectId: string | null;
  sourceProjectName: string | null;
  sameProject: boolean;
  counts: { executions: number; findings: number; evidences: number };
};

// Regras de coerência de uma execução da checklist. Devolve a execução normalizada
// ou a mensagem que explica a contradição. "A avaliar" com execução iniciada passa
// a "Aplicável", porque o auditor já decidiu testar o item.
export function normalizeExecution(ex: ChecklistExecution): { ok: true; value: ChecklistExecution } | { ok: false; error: string } {
  const value: ChecklistExecution = { ...ex };
  const excluded = value.applicability === "not_applicable" || value.applicability === "out_of_scope";
  if (excluded) {
    if (value.outcome !== "none") {
      return {
        ok: false,
        error: "Item não aplicável ou fora de escopo não pode ter resultado de teste. Volte o resultado para Sem veredito ou mude a aplicabilidade.",
      };
    }
    return { ok: true, value };
  }
  if (value.applicability === "to_evaluate" && (value.executionStatus !== "not_started" || value.outcome !== "none")) {
    value.applicability = "applicable";
  }
  if (value.executionStatus === "not_started" && value.outcome !== "none") {
    return { ok: false, error: "Há resultado registrado para um item não iniciado. Informe a execução antes do resultado." };
  }
  if (value.executionStatus === "completed" && value.outcome === "none") {
    return { ok: false, error: "Item concluído precisa de resultado: sem falha observada, falha identificada ou inconclusivo." };
  }
  return { ok: true, value };
}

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

  // Falha identificada sem vulnerabilidade registrada.
  const linkedTests = new Set<string>();
  for (const f of snapshot.findings) {
    if (f.status === "Falso positivo" || f.status === "Rejeitada") continue;
    for (const t of f.linkedTestIds) linkedTests.add(t);
  }
  const failNoFinding = snapshot.executions.filter((ex) => ex.outcome === "issue_found" && !linkedTests.has(ex.catalogItemId)).length;
  if (failNoFinding > 0) {
    warnings.push({
      level: "aviso",
      section: "Checklist OWASP",
      message: `${failNoFinding} item(ns) com falha identificada sem vulnerabilidade vinculada.`,
    });
  }

  // Bloqueio ou execução parcial sem limitação descrita.
  const blockedNoLimit = snapshot.executions.filter(
    (ex) => (ex.executionStatus === "blocked" || ex.executionStatus === "partial") && !ex.limitations.trim(),
  ).length;
  if (blockedNoLimit > 0) {
    warnings.push({
      level: "aviso",
      section: "Checklist OWASP",
      message: `${blockedNoLimit} item(ns) bloqueado(s) ou parcial(is) sem a limitação descrita.`,
    });
  }

  // Vínculos órfãos: evidência ou teste que não existe mais.
  const evidenceIds = new Set(snapshot.evidences.map((e) => e.id));
  const catalogIds = new Set(DEFAULT_CATALOG.items.map((i) => i.id));
  let orphanLinks = 0;
  for (const ex of snapshot.executions) orphanLinks += ex.linkedEvidenceIds.filter((id) => !evidenceIds.has(id)).length;
  for (const f of snapshot.findings) {
    orphanLinks += f.linkedEvidenceIds.filter((id) => !evidenceIds.has(id)).length;
    orphanLinks += f.linkedTestIds.filter((id) => !catalogIds.has(id)).length;
  }
  if (orphanLinks > 0) {
    warnings.push({
      level: "aviso",
      section: "Vínculos",
      message: `${orphanLinks} vínculo(s) apontam para evidência ou teste que não existe mais. Revise os itens e salve de novo.`,
    });
  }

  const activeFindings = snapshot.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada");

  // Vulnerabilidade confirmada sem evidência.
  const confirmedNoEvidence = activeFindings.filter((f) => f.status === "Confirmada" && f.linkedEvidenceIds.length === 0).length;
  if (confirmedNoEvidence > 0) {
    warnings.push({
      level: "aviso",
      section: "Vulnerabilidades",
      message: `${confirmedNoEvidence} vulnerabilidade(s) confirmada(s) sem evidência vinculada.`,
    });
  }

  const drafts = activeFindings.filter((f) => f.status === "Rascunho").length;
  if (drafts > 0) {
    warnings.push({
      level: "info",
      section: "Vulnerabilidades",
      message: `${drafts} vulnerabilidade(s) ainda em rascunho. Confirme ou descarte antes da versão final.`,
    });
  }

  if (!snapshot.auditorName.trim()) {
    warnings.push({
      level: "aviso",
      section: "Autoria",
      message: "Declare seu nome em Alvo e escopo para que evidências e itens salvos registrem a autoria.",
    });
  }

  if (snapshot.syncStatus && !snapshot.syncStatus.historyComplete) {
    warnings.push({
      level: "info",
      section: "Endpoints",
      message: `A leitura do histórico do Caido ainda não chegou ao fim (${snapshot.syncStatus.requestsScannedTotal} requisição(ões) lidas). Sincronize de novo para continuar.`,
    });
  }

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
  syncSurfaceFromHistory: (options?: { maxPages?: number; restart?: boolean }) => Promise<Result<SyncSurfaceResult>>;
  addManualEndpoint: (input: { method: string; host: string; path: string; scheme?: string; scopeClass?: ScopeClass }) => Promise<Result<EndpointRecord>>;
  updateEndpointScope: (endpointId: string, scopeClass: ScopeClass) => Promise<Result<boolean>>;
  deleteEndpoint: (endpointId: string) => Promise<Result<boolean>>;
  addRequestsToQueue: (requestIds: string[]) => Promise<Result<{ added: number }>>;
  updateQueueItem: (input: { id: string; queueStatus: QueueStatus; profileName: string; notes: string }) => Promise<Result<boolean>>;
  deleteQueueItem: (id: string) => Promise<Result<boolean>>;
  setAuditorName: (name: string) => Promise<Result<string>>;
  previewSanitization: (rawText: string) => Promise<Result<EvidencePreview>>;
  previewEvidenceFromRequest: (requestId: string) => Promise<Result<EvidencePreview>>;
  captureEvidenceFromRequest: (input: {
    requestId: string;
    title?: string;
    caption?: string;
    profileName?: string;
    reviewedText?: string;
  }) => Promise<Result<EvidenceRecord>>;
  addManualEvidence: (input: { title: string; caption: string; profileName: string; rawText: string }) => Promise<Result<EvidenceRecord>>;
  deleteEvidence: (id: string) => Promise<Result<boolean>>;
  saveChecklistExecution: (input: ChecklistExecution) => Promise<Result<ChecklistExecution>>;
  saveFinding: (input: FindingRecord) => Promise<Result<FindingRecord>>;
  deleteFinding: (id: string) => Promise<Result<boolean>>;
  createNativeCaidoFinding: (findingId: string, requestId: string) => Promise<Result<{ caidoFindingId: string }>>;
  importEndpointsBatch: (input: {
    source: "openapi" | "javascript";
    endpoints: Array<{ method: string; scheme: string; host: string; port: number; path: string }>;
  }) => Promise<Result<{ received: number; added: number; alreadyKnown: number; authorizedByScope: number }>>;
  getJsAnalysisState: () => Promise<Result<JsAnalysisState>>;
  setJsAutoAnalysis: (enabled: boolean) => Promise<Result<boolean>>;
  analyzeJsFromHistory: () => Promise<Result<{ scanned: number; enqueued: number }>>;
  getSynapseExportState: () => Promise<Result<SynapseExportState>>;
  setSynapseEngagementDir: (dir: string) => Promise<Result<{ dir: string }>>;
  previewSynapseBundle: (input: SynapseExportInput) => Promise<Result<SynapseBundlePreview>>;
  exportSynapseBundle: (input: SynapseExportInput) => Promise<Result<SynapseExportOutcome>>;
  linkEvidenceToFinding: (evidenceId: string, findingId: string, linked: boolean) => Promise<Result<FindingRecord>>;
  inspectImportJson: (jsonText: string) => Promise<Result<ImportInspection>>;
  importWorkspaceJson: (jsonText: string, confirmCrossProject?: boolean) => Promise<Result<WorkspaceSnapshot>>;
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
