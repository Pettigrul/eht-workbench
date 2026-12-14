// Operação direta do SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md, seção 11).
// Entrada não confiável, como o arquivo de propostas: objetos estritos, chave proibida em
// qualquer nível, limpeza de texto e a mesma tabela 6.6 para a checklist. Este módulo só
// valida e decide. Gravar fica com o backend (agentCore.ts).
import { z } from "zod";
import {
  PLUGIN_VERSION,
  ScopeClassSchema,
  catalogItemsFor,
  declaredScopePatterns,
  deriveSpreadsheetStatus,
  type ChecklistExecution,
  type WorkspaceSnapshot,
} from "./index.ts";
import {
  ChecklistPayloadSchema,
  MAX_JSON_DEPTH,
  RunIdSchema,
  cleanDeep,
  findForbiddenKeys,
} from "./synapseProposals.ts";

z.config({ jitless: true });

export const AGENT_CONTRACT_VERSION = "2.0";

const longText = z.string().max(8000);
const refId = z.string().min(1).max(200);
const refList = z.array(refId).max(50);
const uuidV4 = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

// Pedido do operador para substituir o que o auditor preencheu. O plugin não confere a
// conversa; só guarda o registro junto da alteração.
export const OverwriteConsentSchema = z.strictObject({
  consentId: refId,
  grantedAt: z.iso.datetime(),
  operatorWords: z.string().min(1).max(500),
});
export type OverwriteConsent = z.infer<typeof OverwriteConsentSchema>;

const envelope = {
  contractVersion: z.literal(AGENT_CONTRACT_VERSION),
  caidoProjectId: z.string().min(1).max(200),
  runId: RunIdSchema,
  investigationId: z.string().regex(/^[A-Za-z0-9._:/-]{1,200}$/),
  idempotencyKey: uuidV4,
  activeTrafficUsed: z.boolean(),
  rationale: longText.min(1),
  overwriteConsent: OverwriteConsentSchema.optional(),
};

export const AgentStateInputSchema = z.strictObject({
  contractVersion: z.literal(AGENT_CONTRACT_VERSION),
  caidoProjectId: z.string().min(1).max(200),
});

export const AgentChecklistInputSchema = z.strictObject({
  ...envelope,
  item: ChecklistPayloadSchema,
  limitations: longText.optional(),
  evidenceNotes: longText.optional(),
  evidenceIds: refList.optional(),
  caidoRequestIds: refList.optional(),
});

export const AgentFindingInputSchema = z.strictObject({
  ...envelope,
  findingId: refId.optional(),
  finding: z.strictObject({
    title: z.string().min(1).max(200),
    description: longText.min(1),
    impact: longText.min(1),
    recommendation: longText.min(1),
    suggestedCriticality: z.enum(["Crítica", "Alta", "Média", "Baixa", "Informativa"]),
    owaspClassification: z.string().max(200).optional(),
    cwe: z.union([z.string().regex(/^CWE-\d{1,5}$/), z.literal("")]).optional(),
    cvssVector: z.union([z.string().max(200).regex(/^CVSS:3\.1\//), z.literal("")]).optional(),
    affectedAssets: z.string().max(2000).optional(),
    linkedCatalogItemIds: z.array(refId).max(20).optional(),
    evidenceIds: z.array(refId).min(1).max(50),
  }),
});

export const AgentEvidenceInputSchema = z.strictObject({
  ...envelope,
  evidence: z.discriminatedUnion("source", [
    z.strictObject({
      source: z.literal("caido_request"),
      caidoRequestId: refId,
      title: z.string().max(200).optional(),
      caption: z.string().max(2000).optional(),
      profileName: z.string().max(100).optional(),
    }),
    z.strictObject({
      source: z.literal("text"),
      textOrigin: z.enum(["caido_replay", "browser", "other"]),
      title: z.string().min(1).max(200),
      caption: z.string().max(2000).optional(),
      text: z.string().min(1).max(64000),
      profileName: z.string().max(100).optional(),
    }),
  ]),
});

export const AgentEndpointInputSchema = z.strictObject({
  ...envelope,
  endpoint: z.strictObject({
    scheme: z.enum(["http", "https"]),
    host: z
      .string()
      .min(1)
      .max(253)
      .regex(/^[A-Za-z0-9.-]+$|^\[[0-9A-Fa-f:.]+\]$/),
    port: z.number().int().min(1).max(65535).optional(),
    method: z.string().regex(/^[A-Z]{1,16}$/),
    path: z.string().max(2000).regex(/^\/[^?#]*$/),
    observedVia: z.enum(["caido_history", "caido_replay", "browser", "javascript", "documentation", "other"]),
    caidoRequestId: refId.optional(),
  }),
});

export const AgentScopeInputSchema = z.strictObject({
  ...envelope,
  endpointId: refId,
  scopeClass: ScopeClassSchema,
});

export type AgentChecklistInput = z.infer<typeof AgentChecklistInputSchema>;
export type AgentFindingInput = z.infer<typeof AgentFindingInputSchema>;
export type AgentEvidenceInput = z.infer<typeof AgentEvidenceInputSchema>;
export type AgentEndpointInput = z.infer<typeof AgentEndpointInputSchema>;
export type AgentScopeInput = z.infer<typeof AgentScopeInputSchema>;
export type AgentEnvelope = Pick<
  AgentChecklistInput,
  "contractVersion" | "caidoProjectId" | "runId" | "investigationId" | "idempotencyKey" | "activeTrafficUsed" | "rationale" | "overwriteConsent"
>;

export const AGENT_FUNCTIONS = [
  "agent_getState",
  "agent_setChecklistResult",
  "agent_saveFindingDraft",
  "agent_addEvidence",
  "agent_addEndpoint",
  "agent_setEndpointScope",
] as const;
export type AgentFunctionName = (typeof AGENT_FUNCTIONS)[number];

// Resposta de toda função de escrita. Recusa por regra volta como Ok com status "refused" ou
// "needs_consent", para o SYNAPSE ler sem depender do texto. Entrada inválida volta como Error.
export type AgentOutcome = {
  status: "applied" | "unchanged" | "replayed" | "refused" | "needs_consent";
  changeId: string | null;
  targetId: string | null;
  message: string;
  // Em needs_consent: o que o auditor preencheu e seria substituído.
  current?: unknown;
};

export type AgentChangeTarget = "checklist" | "finding" | "evidence" | "endpoint";

// Linha do registro de alterações do SYNAPSE, como a tela mostra.
export type AgentChange = {
  id: string;
  createdAt: string;
  runId: string;
  investigationId: string;
  functionName: string;
  targetKind: AgentChangeTarget | "";
  targetId: string;
  targetLabel: string;
  status: AgentOutcome["status"];
  message: string;
  rationale: string;
  activeTrafficUsed: boolean;
  consent: OverwriteConsent | null;
  before: unknown;
  after: unknown;
  undoOf: string | null;
  undoneBy: string | null;
};

export type AgentHistory = { enabled: boolean; changes: AgentChange[]; pendingReview: number };

export type ParsedAgentInput<T> = { ok: true; value: T; removedChars: number } | { ok: false; error: string };

function zodMessage(e: z.ZodError): string {
  return e.issues
    .slice(0, 5)
    .map((i) => `${i.path.length ? i.path.join(".") : "(raiz)"}: ${i.message}`)
    .join("; ");
}

// Mesmas defesas do arquivo de propostas: profundidade, chave proibida, limpeza antes do esquema.
export function parseAgentInput<T>(schema: z.ZodType<T>, raw: unknown): ParsedAgentInput<T> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "O argumento precisa ser um objeto." };
  const forbidden = findForbiddenKeys(raw);
  if (forbidden.tooDeep) return { ok: false, error: `O pedido tem estrutura com mais de ${MAX_JSON_DEPTH} níveis.` };
  if (forbidden.keys.length > 0) {
    return {
      ok: false,
      error: `O pedido tenta registrar decisão, e decisão é só do auditor (${forbidden.keys.slice(0, 5).join(", ")}).`,
    };
  }
  const counter = { n: 0 };
  const parsed = schema.safeParse(cleanDeep(raw, counter));
  if (!parsed.success) return { ok: false, error: `Pedido inválido: ${zodMessage(parsed.error)}` };
  return { ok: true, value: parsed.data, removedChars: counter.n };
}

// Quem é dono do registro. Item do SYNAPSE ainda não revisado continua dele; depois da
// revisão, ou se nasceu à mão, só muda com o pedido do operador.
export type Ownership = "none" | "agent" | "auditor";

export function ownershipOf(rec: { agentOrigin?: string; reviewState?: string } | null | undefined): Ownership {
  if (!rec) return "none";
  if (rec.agentOrigin === "synapse" && rec.reviewState === "pending") return "agent";
  return "auditor";
}

// Linha da checklist que só existe porque alguém abriu o item e salvou sem preencher nada.
export function isBlankExecution(ex: ChecklistExecution): boolean {
  return (
    ex.applicability === "to_evaluate" &&
    ex.executionStatus === "not_started" &&
    ex.outcome === "none" &&
    !ex.justification.trim() &&
    !ex.limitations.trim() &&
    !ex.evidenceNotes.trim() &&
    ex.linkedEvidenceIds.length === 0
  );
}

// ---------- Leitura do estado (agent_getState) ----------

export const AGENT_STATE_ENDPOINT_LIMIT = 5000;

// O que o SYNAPSE precisa para decidir o próximo passo. Sem texto de evidência, sem descrição de
// vulnerabilidade, sem nota do analista nem referência interna do apontamento.
export function buildAgentState(snapshot: WorkspaceSnapshot, enabled: boolean) {
  const eng = snapshot.engagement;
  const kinds = eng?.checklists ?? ["web", "api"];
  const execByItem = new Map(snapshot.executions.map((x) => [x.catalogItemId, x]));
  const endpoints = snapshot.endpoints.slice(0, AGENT_STATE_ENDPOINT_LIMIT);
  return {
    contractVersion: AGENT_CONTRACT_VERSION,
    pluginVersion: PLUGIN_VERSION,
    caidoProjectId: snapshot.activeProjectId,
    caidoProjectName: snapshot.activeProjectName,
    agentEnabled: enabled,
    engagement: eng
      ? {
          systemName: eng.systemName,
          modality: eng.modality,
          checklists: kinds,
          profiles: eng.profiles.map((p) => p.role.trim()).filter(Boolean),
          declaredScope: declaredScopePatterns(eng),
        }
      : null,
    checklist: catalogItemsFor(kinds).map((item) => {
      const ex = execByItem.get(item.id);
      return {
        catalogItemId: item.id,
        code: item.code,
        title: item.title,
        sheetStatus: deriveSpreadsheetStatus(ex),
        applicability: ex?.applicability ?? "to_evaluate",
        executionStatus: ex?.executionStatus ?? "not_started",
        outcome: ex?.outcome ?? "none",
        owner: ex && !isBlankExecution(ex) ? ownershipOf(ex) : "none",
        linkedEvidenceIds: ex?.linkedEvidenceIds ?? [],
        updatedAt: ex?.updatedAt || null,
      };
    }),
    findings: snapshot.findings.map((f) => ({
      findingId: f.id,
      sequenceNo: f.sequenceNo,
      title: f.title,
      status: f.status,
      criticality: f.criticality,
      cwe: f.cwe,
      owaspClassification: f.owaspClassification,
      cvssVector: f.cvssVector,
      cvssScore: f.cvssScore,
      owner: ownershipOf(f),
      linkedCatalogItemIds: f.linkedTestIds,
      linkedEvidenceIds: f.linkedEvidenceIds,
      updatedAt: f.updatedAt || null,
    })),
    evidences: snapshot.evidences.map((e) => ({
      evidenceId: e.id,
      title: e.title,
      profileName: e.profileName,
      originType: e.originType,
      caidoRequestId: e.caidoRequestId,
      fromSynapse: e.agentOrigin === "synapse",
      capturedAt: e.capturedAt,
    })),
    endpoints: endpoints.map((e) => ({
      endpointId: e.id,
      method: e.method,
      scheme: e.scheme,
      host: e.host,
      port: e.port,
      path: e.normalizedPath,
      scopeClass: e.scopeClass,
      isStaticNoise: e.isStaticNoise,
      hitCount: e.hitCount,
    })),
    endpointsTruncated: snapshot.endpoints.length > endpoints.length,
  };
}
export type AgentState = ReturnType<typeof buildAgentState>;
