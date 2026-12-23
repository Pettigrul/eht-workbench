import type { DefinePluginPackageSpec } from "@caido/sdk-shared";
import { z } from "zod";
import rawCatalog from "./catalog.json" with { type: "json" };
import rawCatalogPtBr from "./catalog-ptbr.json" with { type: "json" };
import { qtd } from "./scope.ts";

// Desabilita probe eval/new Function no Zod v4 para compatibilidade estrita com CSP.
z.config({ jitless: true });

export { z };
export * from "./sanitize.ts";
export * from "./normalize.ts";
export * from "./scope.ts";
export * from "./openapi.ts";
export * from "./jsextract.ts";
export * from "./assist.ts";
export * from "./passive.ts";
export * from "./cvss.ts";
export * from "./evidenceSteps.ts";

// Versão do plugin; acompanha caido.config.ts.
export const PLUGIN_VERSION = "0.4.5";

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
  titleOriginal: z.string().optional(),
});

export const CatalogSchema = z.object({
  catalogId: z.string(),
  version: z.string(),
  license: z.string(),
  items: z.array(CatalogItemSchema),
});

export type CatalogItem = z.infer<typeof CatalogItemSchema>;
export type MethodologyCatalog = z.infer<typeof CatalogSchema>;

// Título, descrição e objetivos do WSTG em pt-BR (tradução livre, CC BY-SA 4.0, em catalog-ptbr.json).
// O original em inglês fica em titleOriginal, para quem precisar citar o guia.
const PtBrSchema = z.object({
  items: z.record(z.string(), z.object({ title: z.string(), description: z.string(), objectives: z.array(z.string()) })),
});
const PT_BR = PtBrSchema.parse(rawCatalogPtBr).items;

export const DEFAULT_CATALOG: MethodologyCatalog = (() => {
  const c = CatalogSchema.parse(rawCatalog);
  return {
    ...c,
    items: c.items.map((it) => {
      const t = PT_BR[it.id];
      return t ? { ...it, titleOriginal: it.title, title: t.title, description: t.description, objectives: t.objectives } : it;
    }),
  };
})();

// Classificações aceitas. As de 2021 continuam válidas para dados antigos, mas não aparecem
// como opção nova: o banco adota a versão mais atual do OWASP Top 10.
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
export const OWASP_CLASSIFICATION_OPTIONS = OWASP_CLASSIFICATIONS.filter((c) => !c.includes(":2021"));

// ---------- Checklists ----------
// Web: os 97 itens do WSTG. API: os itens complementares de API e os itens do WSTG que valem
// para API sem navegador. Mobile, Wi-Fi e Active Directory estão planejados.
export type ChecklistKind = "web" | "api";
// Mobile aparece desabilitada, em construção. Wi-Fi e Active Directory ficam só no roteiro
// (docs/roadmap/LEAN_ROADMAP.md).
export const CHECKLIST_KINDS: Array<{ id: ChecklistKind | "mobile"; label: string; available: boolean }> = [
  { id: "web", label: "Web", available: true },
  { id: "api", label: "API", available: true },
  { id: "mobile", label: "Mobile", available: false },
];
const WSTG_ALSO_API = new Set(
  (
    "INFO-02 INFO-06 INFO-08 INFO-10 CONF-02 CONF-05 CONF-06 CONF-07 CONF-11 IDNT-01 IDNT-04 " +
    "ATHN-01 ATHN-02 ATHN-03 ATHN-04 ATHN-07 ATHN-09 ATHZ-01 ATHZ-02 ATHZ-03 ATHZ-04 " +
    "SESS-01 SESS-04 SESS-07 SESS-09 INPV-03 INPV-04 INPV-05 INPV-06 INPV-07 INPV-09 INPV-11 INPV-12 " +
    "INPV-15 INPV-17 INPV-18 INPV-19 ERRH-01 ERRH-02 CRYP-01 CRYP-02 CRYP-03 CRYP-04 " +
    "BUSL-01 BUSL-02 BUSL-03 BUSL-04 BUSL-05 BUSL-06 BUSL-07 BUSL-08 BUSL-09 CLNT-07 APIT-01"
  )
    .split(" ")
    .map((c) => `WSTG-${c}`),
);
export function itemChecklists(item: CatalogItem): ChecklistKind[] {
  if (item.platform === "api") return ["api"];
  return WSTG_ALSO_API.has(item.code) ? ["web", "api"] : ["web"];
}
export function checklistLabel(kinds: readonly ChecklistKind[] | undefined | null): string {
  const k = kinds && kinds.length > 0 ? kinds : ["web", "api"];
  if (k.includes("web") && k.includes("api")) return "OWASP WSTG v4.2 e API";
  return k.includes("api") ? "API (OWASP API Top 10:2023 e WSTG)" : "OWASP WSTG v4.2";
}

// Nome da aba da checklist na planilha. O Excel aceita até 31 caracteres.
export function checklistSheetName(kinds: readonly ChecklistKind[] | undefined | null): string {
  const k = kinds && kinds.length > 0 ? kinds : ["web", "api"];
  if (k.includes("web") && k.includes("api")) return "Checklist Web e API";
  return k.includes("api") ? "Checklist API" : "Checklist Web";
}

export function catalogItemsFor(kinds: readonly ChecklistKind[] | undefined | null): CatalogItem[] {
  const want = kinds && kinds.length > 0 ? kinds : (["web", "api"] as ChecklistKind[]);
  return DEFAULT_CATALOG.items.filter((it) => itemChecklists(it).some((k) => want.includes(k)));
}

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

export const MODALITIES = ["Blackbox", "Graybox", "Whitebox"] as const;
export type Modality = (typeof MODALITIES)[number];

export function normalizeModality(v: unknown): Modality {
  const s = String(v ?? "").trim().toLowerCase();
  if (s === "whitebox" || s === "caixa branca") return "Whitebox";
  if (s === "blackbox" || s === "caixa preta") return "Blackbox";
  return "Graybox";
}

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
  // Backups antigos trazem "Caixa preta", "Caixa cinza" ou "Caixa branca".
  modality: z.preprocess(normalizeModality, z.enum(MODALITIES)),
  authorizationRef: z.string(),
  classification: z.enum(["INTERNO", "CONFIDENCIAL"]),
  methodologyVersion: z.string(),
  hosts: z.array(TargetHostSchema),
  surfaces: z.array(TargetSurfaceSchema),
  profiles: z.array(AccessProfileSchema),
  // Situação declarada do relatório. Enquanto for "Rascunho", os entregáveis saem marcados como rascunho.
  reportStatus: z.enum(["Rascunho", "Final"]).default("Rascunho"),
  // Checklists aplicáveis ao trabalho. Backups antigos entram com as duas.
  checklists: z.array(z.enum(["web", "api"])).min(1).default(["web", "api"]),
  updatedAt: z.string(),
});

export type TargetHost = z.infer<typeof TargetHostSchema>;
export type TargetSurface = z.infer<typeof TargetSurfaceSchema>;
export type AccessProfile = z.infer<typeof AccessProfileSchema>;
export type Engagement = z.infer<typeof EngagementSchema>;

export const ScopeClassSchema = z.enum(["authorized", "dependency", "excluded", "pending"]);
export type ScopeClass = z.infer<typeof ScopeClassSchema>;

// Situação do teste em cada endpoint. É o que o auditor marca; o plugin não deduz.
export const EndpointTestStatusSchema = z.enum(["not_tested", "testing", "tested", "not_applicable"]);
export type EndpointTestStatus = z.infer<typeof EndpointTestStatusSchema>;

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
  testStatus: EndpointTestStatusSchema.default("not_tested"),
});
export type EndpointRecord = z.infer<typeof EndpointRecordSchema>;

export const ENDPOINT_TEST_LABELS: Record<EndpointTestStatus, string> = {
  not_tested: "Não testado",
  testing: "Em teste",
  tested: "Testado",
  not_applicable: "Não se aplica",
};

// Cobertura do teste: conta só endpoints autorizados e funcionais. "Não se aplica" sai da conta.
export function endpointCoverage(endpoints: EndpointRecord[]): { tested: number; testing: number; total: number } {
  const counted = endpoints.filter((e) => e.scopeClass === "authorized" && !e.isStaticNoise && e.testStatus !== "not_applicable");
  return {
    tested: counted.filter((e) => e.testStatus === "tested").length,
    testing: counted.filter((e) => e.testStatus === "testing").length,
    total: counted.length,
  };
}

export const QueueStatusSchema = z.enum(["queued", "in_analysis", "analyzed", "archived"]);
export type QueueStatus = z.infer<typeof QueueStatusSchema>;

// Alteração de um item da fila vinda da tela ou da API. Perfil e notas têm limite de tamanho.
export const QueueItemUpdateSchema = z.object({
  id: z.string().min(1).max(200),
  queueStatus: QueueStatusSchema,
  profileName: z.string().max(200),
  notes: z.string().max(20000),
});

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
  // Todas as requisições da evidência, na ordem dos passos. A primeira é a de caidoRequestId.
  caidoRequestIds: z.array(z.string()).default([]),
  profileName: z.string(),
  sanitizedText: z.string(),
  sanitizedSha256: z.string(),
  redactionsCount: z.number(),
  capturedBy: z.string(),
  capturedAt: z.string(),
  agentOrigin: z.enum(["", "synapse"]).default(""),
});
export type EvidenceRecord = z.infer<typeof EvidenceRecordSchema>;

export const AgentOriginSchema = z.enum(["", "synapse"]);
export const ReviewStateSchema = z.enum(["reviewed", "pending"]);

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
  // Operação direta do SYNAPSE (contrato 2.0). Só o backend grava estes dois campos.
  agentOrigin: AgentOriginSchema.default(""),
  reviewState: ReviewStateSchema.default("reviewed"),
});
export type ChecklistExecution = z.infer<typeof ChecklistExecutionSchema>;

// OK, NOK, N/A e OOS são as situações que o auditor escolhe. "Parcial" só aparece em registro
// de versão anterior (em andamento, parcial, bloqueado ou inconclusivo).
export type SpreadsheetChecklistStatus = "OK" | "NOK" | "N/A" | "OOS" | "Parcial" | "Pendente";

export function deriveSpreadsheetStatus(exec: ChecklistExecution | undefined): SpreadsheetChecklistStatus {
  if (!exec) return "Pendente";
  if (exec.applicability === "out_of_scope") return "OOS";
  if (exec.applicability === "not_applicable") return "N/A";
  if (exec.outcome === "issue_found") return "NOK";
  if (exec.executionStatus === "completed" && exec.outcome === "no_issue_observed") return "OK";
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

// "A definir": vulnerabilidade registrada no formulário rápido, antes de o analista fechar a criticidade.
export const CriticalitySchema = z.enum(["Crítica", "Alta", "Média", "Baixa", "Informativa", "A definir"]);
export const CRITICALITY_ORDER = ["Crítica", "Alta", "Média", "Baixa", "Informativa", "A definir"] as const;
export type Criticality = z.infer<typeof CriticalitySchema>;

export const FindingStatusSchema = z.enum(["Rascunho", "Confirmada", "Falso positivo", "Rejeitada"]);
export type FindingStatus = z.infer<typeof FindingStatusSchema>;

// Texto do Finding nativo do Caido. Usado ao criar e a cada vez que a vulnerabilidade é salva,
// para os dois lados dizerem a mesma coisa. Falso positivo e rejeitada ficam ocultos no Caido.
export function caidoFindingText(f: {
  criticality: string;
  title: string;
  owaspClassification: string;
  cwe: string;
  description: string;
  status?: string;
}): { title: string; description: string; hidden: boolean } {
  return {
    title: `[${f.criticality}] ${f.title}`,
    description: `${f.owaspClassification} · ${f.cwe}\n\n${f.description}`,
    hidden: f.status === "Falso positivo" || f.status === "Rejeitada",
  };
}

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
  // Nota curta do analista no formulário rápido: o que fez, com qual perfil, o que viu.
  analystNote: z.string().default(""),
  linkedTestIds: z.array(z.string()),
  linkedEvidenceIds: z.array(z.string()),
  caidoFindingId: z.string().nullable(),
  updatedAt: z.string(),
  updatedBy: z.string().default(""),
  agentOrigin: AgentOriginSchema.default(""),
  reviewState: ReviewStateSchema.default("reviewed"),
});
export type FindingRecord = z.infer<typeof FindingRecordSchema>;

export const SyncStatusSchema = z.object({
  lastSyncedAt: z.string(),
  requestsScannedTotal: z.number(),
  historyComplete: z.boolean(),
});
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const SNAPSHOT_SCHEMA_VERSION = "1.4";

// Confere se um backup pode ser importado por esta versão do plugin. Aceita a mesma versão
// principal e versões menores até a atual. Retorna o motivo da recusa, ou null.
export function snapshotVersionProblem(version: string): string | null {
  const parse = (v: string) => /^(\d+)\.(\d+)$/.exec(String(v).trim());
  const got = parse(version);
  const cur = parse(SNAPSHOT_SCHEMA_VERSION)!;
  if (!got) return `Versão de backup não reconhecida: "${String(version).slice(0, 20)}".`;
  if (got[1] !== cur[1]) {
    return `Este backup usa o formato ${got[1]}.x, e esta versão do plugin lê só o formato ${cur[1]}.x.`;
  }
  if (Number(got[2]) > Number(cur[2])) {
    return `Este backup foi gerado por uma versão mais nova do plugin (formato ${version}). Atualize o plugin antes de importar. Esta versão lê até o formato ${SNAPSHOT_SCHEMA_VERSION}.`;
  }
  return null;
}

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
  // Hosts e curingas declarados em Alvo e escopo, já salvos. Zero explica por que nada virou Autorizado.
  declaredHosts: number;
  durationMs: number;
};

export type EvidencePreview = {
  suggestedTitle: string;
  sanitizedText: string;
  redactionsCount: number;
  byKind: Record<string, number>;
  truncated: boolean;
};

// Prévia de uma evidência em cadeia: um passo por requisição, na ordem em que aconteceram.
export type EvidenceChainPreview = {
  suggestedTitle: string;
  steps: Array<{ requestId: string; label: string; sanitizedText: string; truncated: boolean }>;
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
  // Ausente em arquivos lidos antes da versão com leitura do lado do cliente.
  client: import("./jsextract.ts").JsClientSignals | null;
};

export type JsAnalysisState = {
  autoEnabled: boolean;
  pending: number;
  assets: JsAssetRecord[];
};

// Exportação para o SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md).
export type SynapseExportInput = {
  evidenceIds: string[];
  internalScopeConfirmed: boolean;
  includeFindings?: boolean;
  includeSignals?: boolean;
};
export type SynapseBundleCounts = {
  endpoints: number;
  endpointsOmittedStaticNoise: number;
  checklistItems: number;
  evidences: number;
  findings: number;
};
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
  // Nota curta do analista (anotações da fila). A descrição técnica vai em description.
  analystNote?: string;
};

export type ImportInspection = {
  schemaVersion: string;
  sourceProjectId: string | null;
  sourceProjectName: string | null;
  sameProject: boolean;
  counts: { executions: number; findings: number; evidences: number; endpoints: number; queue: number };
};

// Regras de coerência de uma execução da checklist. Devolve a execução normalizada
// ou a mensagem que explica a contradição. "A avaliar" com execução iniciada passa
// a "Aplicável", porque o auditor já decidiu testar o item.
// ---------- Situação do item ----------
// Um campo na tela com OK, NOK, N/A ou OOS. Aplicabilidade, execução e resultado continuam
// guardados como antes; a situação é a mesma que sai na planilha.
export const CHECKLIST_SITUATIONS = ["Pendente", "OK", "NOK", "N/A", "OOS"] as const;
export type ChecklistSituation = (typeof CHECKLIST_SITUATIONS)[number];

export const SITUATION_LABELS: Record<SpreadsheetChecklistStatus, string> = {
  Pendente: "Pendente",
  OK: "OK",
  NOK: "NOK",
  "N/A": "N/A",
  OOS: "OOS",
  Parcial: "Parcial",
};

export function situationOf(ex: ChecklistExecution | undefined): SpreadsheetChecklistStatus {
  return deriveSpreadsheetStatus(ex);
}

const SITUATION_FIELDS: Record<ChecklistSituation, Pick<ChecklistExecution, "applicability" | "executionStatus" | "outcome">> = {
  Pendente: { applicability: "to_evaluate", executionStatus: "not_started", outcome: "none" },
  OK: { applicability: "applicable", executionStatus: "completed", outcome: "no_issue_observed" },
  NOK: { applicability: "applicable", executionStatus: "completed", outcome: "issue_found" },
  "N/A": { applicability: "not_applicable", executionStatus: "not_started", outcome: "none" },
  OOS: { applicability: "out_of_scope", executionStatus: "not_started", outcome: "none" },
};

export function applySituation(ex: ChecklistExecution, situation: ChecklistSituation): ChecklistExecution {
  // Mesma situação e combinação válida: mantém os campos como estão (por exemplo, NOK achado
  // no meio da execução por versão anterior). Combinação inconsistente é refeita.
  if (situationOf(ex) === situation && normalizeExecution(ex).ok) return { ...ex };
  return { ...ex, ...SITUATION_FIELDS[situation] };
}

// ---------- Confirmação de vulnerabilidade ----------
// O formulário rápido aceita rascunho só com título, evidência e nota. Para confirmar, o
// relatório precisa do resto.
export function findingConfirmationProblems(f: FindingRecord): string[] {
  if (f.status !== "Confirmada") return [];
  const missing: string[] = [];
  if (f.criticality === "A definir") missing.push("criticidade");
  if (!f.owaspClassification.trim()) missing.push("classificação OWASP");
  if (!f.description.trim()) missing.push("descrição técnica");
  if (!f.impact.trim()) missing.push("impacto");
  if (!f.recommendation.trim()) missing.push("recomendação");
  if (!f.affectedAssets.trim()) missing.push("endpoint ou ativo afetado");
  if (f.linkedEvidenceIds.length === 0) missing.push("evidência vinculada");
  return missing;
}

export function normalizeExecution(ex: ChecklistExecution): { ok: true; value: ChecklistExecution } | { ok: false; error: string } {
  const value: ChecklistExecution = { ...ex };
  const excluded = value.applicability === "not_applicable" || value.applicability === "out_of_scope";
  if (excluded) {
    if (value.outcome !== "none") {
      return {
        ok: false,
        error: "Situação inconsistente: item N/A ou fora de escopo com resultado de teste. Escolha a situação de novo e salve.",
      };
    }
    return { ok: true, value };
  }
  if (value.applicability === "to_evaluate" && (value.executionStatus !== "not_started" || value.outcome !== "none")) {
    value.applicability = "applicable";
  }
  if (value.executionStatus === "not_started" && value.outcome !== "none") {
    return { ok: false, error: "Situação inconsistente: há resultado para item não iniciado. Escolha a situação de novo e salve." };
  }
  if (value.executionStatus === "completed" && value.outcome === "none") {
    return { ok: false, error: "Situação inconsistente: item concluído sem resultado. Escolha a situação de novo e salve." };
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

  // Itens de checklist desmarcada não contam: não aparecem na tela nem nos relatórios.
  // Identificador fora do catálogo continua contando, para o vínculo órfão aparecer.
  const allItems = new Set(DEFAULT_CATALOG.items.map((i) => i.id));
  const inChecklists = new Set(catalogItemsFor(eng?.checklists).map((i) => i.id));
  const executions = snapshot.executions.filter(
    (ex) => !allItems.has(ex.catalogItemId) || inChecklists.has(ex.catalogItemId),
  );

  let missingJustifications = 0;
  let evaluatedCount = 0;
  for (const ex of executions) {
    const st = deriveSpreadsheetStatus(ex);
    if (st !== "Pendente") evaluatedCount++;
    if (st === "NOK" && !ex.justification.trim()) missingJustifications++;
  }
  if (missingJustifications > 0) {
    warnings.push({
      level: "aviso",
      section: "Checklist OWASP",
      message: `${qtd(missingJustifications, "item marcado", "itens marcados")} como NOK sem justificativa.`,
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
  const failNoFinding = executions.filter((ex) => ex.outcome === "issue_found" && !linkedTests.has(ex.catalogItemId)).length;
  if (failNoFinding > 0) {
    warnings.push({
      level: "aviso",
      section: "Checklist OWASP",
      message: `${qtd(failNoFinding, "item com falha identificada", "itens com falha identificada")} sem vulnerabilidade vinculada.`,
    });
  }

  // Bloqueio ou execução parcial sem limitação descrita.
  const blockedNoLimit = executions.filter(
    (ex) => (ex.executionStatus === "blocked" || ex.executionStatus === "partial") && !ex.limitations.trim(),
  ).length;
  if (blockedNoLimit > 0) {
    warnings.push({
      level: "aviso",
      section: "Checklist OWASP",
      message: `${qtd(blockedNoLimit, "item bloqueado ou parcial", "itens bloqueados ou parciais")} sem a limitação descrita.`,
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
      message: `${qtd(orphanLinks, "vínculo aponta", "vínculos apontam")} para evidência ou teste que não existe mais. Revise os itens e salve de novo.`,
    });
  }

  const activeFindings = snapshot.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada");

  // Vulnerabilidade confirmada sem evidência.
  const confirmedNoEvidence = activeFindings.filter((f) => f.status === "Confirmada" && f.linkedEvidenceIds.length === 0).length;
  if (confirmedNoEvidence > 0) {
    warnings.push({
      level: "aviso",
      section: "Vulnerabilidades",
      message: `${qtd(confirmedNoEvidence, "vulnerabilidade confirmada", "vulnerabilidades confirmadas")} sem evidência vinculada.`,
    });
  }

  // Confirmada antes da regra de confirmação: continua editável, mas aparece aqui.
  const confirmedIncomplete = activeFindings.filter((f) => findingConfirmationProblems(f).length > 0).length;
  if (confirmedIncomplete > 0) {
    warnings.push({
      level: "aviso",
      section: "Vulnerabilidades",
      message: `${qtd(confirmedIncomplete, "vulnerabilidade confirmada está", "vulnerabilidades confirmadas estão")} com detalhes faltando. Abra "Detalhes para confirmar" em cada uma.`,
    });
  }

  const undefinedCrit = activeFindings.filter((f) => f.criticality === "A definir").length;
  if (undefinedCrit > 0) {
    warnings.push({
      level: "aviso",
      section: "Vulnerabilidades",
      message:
        undefinedCrit === 1
          ? "Uma vulnerabilidade está com criticidade a definir."
          : `${undefinedCrit} vulnerabilidades estão com criticidade a definir.`,
    });
  }

  const drafts = activeFindings.filter((f) => f.status === "Rascunho").length;
  if (drafts > 0) {
    warnings.push({
      level: "info",
      section: "Vulnerabilidades",
      message: `${qtd(drafts, "vulnerabilidade ainda em rascunho", "vulnerabilidades ainda em rascunho")}. Confirme ou descarte antes da versão final.`,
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
      message: `A leitura do histórico do Caido ainda não chegou ao fim (${qtd(snapshot.syncStatus.requestsScannedTotal, "requisição lida", "requisições lidas")}). Sincronize de novo para continuar.`,
    });
  }

  const findingsNoAsset = activeFindings.filter((f) => !f.affectedAssets.trim()).length;
  if (findingsNoAsset > 0) {
    warnings.push({
      level: "aviso",
      section: "Vulnerabilidades",
      message: `${qtd(findingsNoAsset, "vulnerabilidade ativa", "vulnerabilidades ativas")} sem endpoint ou ativo afetado informado.`,
    });
  }

  // Preenchido pelo SYNAPSE e ainda sem revisão: aparece antes dos outros avisos.
  const pendingItems = snapshot.executions.filter((ex) => ex.reviewState === "pending").length;
  const pendingFindings = snapshot.findings.filter((f) => f.reviewState === "pending").length;
  if (pendingItems + pendingFindings > 0) {
    const parts: string[] = [];
    if (pendingItems > 0) parts.push(qtd(pendingItems, "item da checklist", "itens da checklist"));
    if (pendingFindings > 0) parts.push(qtd(pendingFindings, "vulnerabilidade", "vulnerabilidades"));
    warnings.unshift({
      level: "aviso",
      section: "SYNAPSE",
      message: `O SYNAPSE preencheu ${parts.join(" e ")} que você ainda não revisou. Revise antes da entrega final.`,
    });
  }

  return warnings;
}

import type { PassiveReport } from "./passive.ts";
import type { AgentHistory } from "./agent.ts";

export type API = {
  getWorkspace: () => Promise<Result<WorkspaceSnapshot>>;
  saveEngagement: (input: Engagement) => Promise<Result<Engagement>>;
  syncSurfaceFromHistory: (options?: { maxPages?: number; restart?: boolean }) => Promise<Result<SyncSurfaceResult>>;
  addManualEndpoint: (input: { method: string; host: string; path: string; scheme?: string; scopeClass?: ScopeClass }) => Promise<Result<EndpointRecord>>;
  updateEndpointScope: (endpointId: string, scopeClass: ScopeClass) => Promise<Result<boolean>>;
  updateEndpointTestStatus: (endpointId: string, testStatus: EndpointTestStatus) => Promise<Result<boolean>>;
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
  previewEvidenceChain: (requestIds: string[]) => Promise<Result<EvidenceChainPreview>>;
  captureEvidenceChain: (input: {
    requestIds: string[];
    title?: string;
    caption?: string;
    profileName?: string;
    steps?: Array<{ label: string; reviewedText: string }>;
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
  reanalyzeJs: () => Promise<Result<{ reread: number; scanned: number; enqueued: number }>>;
  runPassiveAnalysis: () => Promise<Result<PassiveReport>>;
  getPassiveReport: () => Promise<Result<PassiveReport | null>>;
  getAnalysisSignals: () => Promise<Result<import("./assist.ts").AnalysisSignals>>;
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
  // Operação direta do SYNAPSE (contrato 2.0, seção 11). Recebem um objeto não confiável.
  agent_getState: (input: unknown) => Promise<Result<unknown>>;
  agent_setChecklistResult: (input: unknown) => Promise<Result<import("./agent.ts").AgentOutcome>>;
  agent_saveFindingDraft: (input: unknown) => Promise<Result<import("./agent.ts").AgentOutcome>>;
  agent_addEvidence: (input: unknown) => Promise<Result<import("./agent.ts").AgentOutcome>>;
  agent_addEndpoint: (input: unknown) => Promise<Result<import("./agent.ts").AgentOutcome>>;
  agent_setEndpointScope: (input: unknown) => Promise<Result<import("./agent.ts").AgentOutcome>>;
  // Usadas pela tela do plugin.
  getAgentHistory: () => Promise<Result<AgentHistory>>;
  setAgentEnabled: (enabled: boolean) => Promise<Result<boolean>>;
  // Devolve false se o registro mudou depois da versão que o auditor viu (seenUpdatedAt).
  markReviewed: (kind: "checklist" | "finding", id: string, seenUpdatedAt: string) => Promise<Result<boolean>>;
  undoAgentChange: (changeId: string) => Promise<Result<{ message: string }>>;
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
