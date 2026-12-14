// Arquivo de propostas do SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md, seção 6).
// Entrada não confiável: objetos estritos, chave proibida em qualquer nível, limites sem
// truncar e mapeamento de status da seção 6.6. Este módulo só valida. Gravar na fila e
// decidir são passos do backend e do auditor.
import { z } from "zod";
import { OWASP_CLASSIFICATIONS, normalizeExecution, type ChecklistExecution } from "./index.ts";

z.config({ jitless: true });

export const PROPOSALS_SCHEMA_VERSION = "1.0";
export const PROPOSALS_LIMITS = { fileBytes: 2 * 1024 * 1024, proposals: 200, pendingPerProject: 1000 };

export const FORBIDDEN_KEYS = [
  "approved",
  "approval",
  "approvedBy",
  "approvedAt",
  "confirmed",
  "reviewed",
  "validated",
  "validationState",
  "decision",
  "decidedBy",
  "decidedAt",
  "final",
  "status",
  "findingStatus",
] as const;

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const isoDateTime = z.iso.datetime();
const longText = z.string().max(8000);
const refList = z.array(z.string().min(1).max(200)).max(50);

export const RunIdSchema = z.string().regex(/^syn-\d{8}-\d{6}-[0-9a-f]{6}$/);

const EvidenceRefsSchema = z.strictObject({
  bundleEvidenceIds: refList,
  caidoRequestIds: refList,
  proposalIds: refList.describe("proposalId de propostas evidence_text do mesmo arquivo"),
});

const common = {
  proposalId: z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    .describe("UUID v4 em minúsculas"),
  createdAt: isoDateTime,
  activeTrafficUsed: z.boolean(),
  kbTechniques: z
    .array(z.string().regex(/^[a-z0-9-]+#T\d{1,3}$/))
    .max(10)
    .optional()
    .describe("Técnicas da base do SYNAPSE, ex.: web-testing#T5"),
  rationale: longText.min(1),
  limitations: longText.optional(),
  evidenceRefs: EvidenceRefsSchema.optional(),
};

const FindingDraftSchema = z.strictObject({
  ...common,
  evidenceRefs: EvidenceRefsSchema.describe("Obrigatório, com ao menos uma referência nas três listas somadas"),
  type: z.literal("finding_draft"),
  payload: z.strictObject({
    title: z.string().min(1).max(200),
    description: longText.min(1),
    impact: longText.min(1),
    recommendation: longText.min(1),
    suggestedCriticality: z.enum(["Crítica", "Alta", "Média", "Baixa", "Informativa"]),
    owaspClassification: z.union([z.enum(OWASP_CLASSIFICATIONS as unknown as [string, ...string[]]), z.literal("")]).optional(),
    cwe: z.union([z.string().regex(/^CWE-\d{1,5}$/), z.literal("")]).optional(),
    cvssVector: z.union([z.string().max(200).regex(/^CVSS:(3\.1|4\.0)\//), z.literal("")]).optional(),
    affectedEndpointIds: refList.optional(),
    affectedAssets: z.string().max(500).optional(),
    linkedCatalogItemIds: z.array(z.string().min(1)).max(20).optional(),
  }),
});

const InvestigationSchema = z.strictObject({
  recordStatus: z.enum(["conforme", "anomalia", "inconclusivo", "bloqueado", "incompleto"]),
  validator: z.union([z.enum(["authz-matrix", "race-validator"]), z.null()]),
  validatorClassification: z.union([z.string().max(100), z.null()]),
  coversWholeItem: z.boolean(),
});

// Também usado pela operação direta (agent.ts), para os dois caminhos seguirem a mesma tabela 6.6.
export const ChecklistPayloadSchema = z.discriminatedUnion("suggestedApplicability", [
  z.strictObject({
    catalogItemId: z.string().min(1),
    suggestedApplicability: z.literal("applicable"),
    investigation: InvestigationSchema,
    justification: longText.min(1),
  }),
  z.strictObject({
    catalogItemId: z.string().min(1),
    suggestedApplicability: z.literal("not_applicable"),
    justification: longText.min(1),
  }),
]);
export type ChecklistPayload = z.infer<typeof ChecklistPayloadSchema>;

const ChecklistResultSchema = z.strictObject({
  ...common,
  type: z.literal("checklist_result"),
  payload: ChecklistPayloadSchema,
});

const NewEndpointSchema = z.strictObject({
  ...common,
  type: z.literal("new_endpoint"),
  payload: z.strictObject({
    scheme: z.enum(["http", "https"]),
    host: z
      .string()
      .min(1)
      .max(253)
      .regex(/^[A-Za-z0-9.-]+$|^\[[0-9A-Fa-f:.]+\]$/)
      .describe("Nome DNS ou IP. Sem esquema, porta ou caminho"),
    port: z.number().int().min(1).max(65535).optional(),
    method: z.string().regex(/^[A-Z]{1,16}$/),
    path: z.string().max(2000).regex(/^\/[^?#]*$/),
    operationDiscriminator: z.string().max(200).optional(),
    observedVia: z.enum(["caido_history", "caido_replay", "browser", "javascript", "documentation", "other"]),
    caidoRequestId: z.string().min(1).max(200).optional(),
  }),
});

const EvidenceTextSchema = z.strictObject({
  ...common,
  type: z.literal("evidence_text"),
  payload: z.strictObject({
    title: z.string().min(1).max(200),
    caption: z.string().max(2000).optional(),
    text: z.string().min(1).max(64000),
    profileName: z.string().max(100).optional(),
    source: z.enum(["caido_request", "caido_replay", "browser", "other"]),
    caidoRequestId: z.string().min(1).max(200).optional(),
  }),
});

export const ProposalSchema = z.discriminatedUnion("type", [
  FindingDraftSchema,
  ChecklistResultSchema,
  NewEndpointSchema,
  EvidenceTextSchema,
]);
export type Proposal = z.infer<typeof ProposalSchema>;

const count = z.number().int().min(0);

export const BasisSchema = z.strictObject({
  bundleId: z.string().regex(/^eht-\d{8}-\d{6}-[0-9a-f]{6}$/),
  bundleHash: sha256,
  activeTrafficUsed: z.boolean(),
  activeOperations: z.strictObject({
    caidoReplay: count,
    caidoFindingsCreate: count,
    browserStateChanging: count,
    httpStateChanging: count,
  }),
  approvalIds: z.array(z.string().min(1).max(200)).max(200),
  investigationRecords: z
    .array(
      z.strictObject({
        path: z
          .string()
          .min(1)
          .max(500)
          .regex(/^(?![/\\])(?![A-Za-z]:)(?!(?:.*\/)?\.\.(?:\/|$))[^\\]+$/)
          .describe("Relativo à pasta do engagement, com /, sem .. e sem caminho absoluto"),
        sha256,
      }),
    )
    .max(200),
});

// Envelope com as propostas validadas uma a uma (cada proposta pode ser recusada sozinha).
export const ProposalsEnvelopeSchema = z.strictObject({
  schemaVersion: z.literal(PROPOSALS_SCHEMA_VERSION),
  kind: z.literal("eht-synapse-proposals"),
  runId: RunIdSchema,
  generatedAt: isoDateTime,
  caidoProjectId: z.string().min(1),
  source: z.strictObject({
    harness: z.literal("SYNAPSE"),
    harnessRevision: z.string().min(1).max(64),
    runtime: z.enum(["claude-code", "pi", "antigravity", "other"]),
  }),
  basis: BasisSchema,
  proposals: z.array(z.unknown()).min(1).max(PROPOSALS_LIMITS.proposals),
});

// Arquivo completo, com as propostas tipadas. É o que vira o esquema JSON publicado.
export const ProposalsFileSchema = ProposalsEnvelopeSchema.extend({
  proposals: z.array(ProposalSchema).min(1).max(PROPOSALS_LIMITS.proposals),
});

// ---------- Chaves proibidas (6.7) ----------

export const MAX_JSON_DEPTH = 64;

// Percorre sem recursão. Estrutura mais funda que MAX_JSON_DEPTH é recusada na mesma etapa.
export function findForbiddenKeys(value: unknown): { keys: string[]; tooDeep: boolean } {
  const keys: string[] = [];
  const stack: Array<{ v: unknown; path: string; depth: number }> = [{ v: value, path: "$", depth: 0 }];
  while (stack.length > 0) {
    const { v, path, depth } = stack.pop()!;
    if (!v || typeof v !== "object") continue;
    if (depth >= MAX_JSON_DEPTH) return { keys, tooDeep: true };
    if (Array.isArray(v)) {
      for (let i = v.length - 1; i >= 0; i -= 1) stack.push({ v: v[i], path: `${path}[${i}]`, depth: depth + 1 });
      continue;
    }
    const entries = Object.entries(v as Record<string, unknown>);
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const [k, child] = entries[i]!;
      if ((FORBIDDEN_KEYS as readonly string[]).includes(k) && keys.length < 20) keys.push(`${path}.${k}`);
      stack.push({ v: child, path: `${path}.${k}`, depth: depth + 1 });
    }
  }
  keys.sort();
  return { keys, tooDeep: false };
}

// ---------- Texto não confiável (6.11) ----------

// Controles C0/C1 (fora \n e \t), bidirecionais e de largura zero.
const UNSAFE_RANGES: Array<[number, number]> = [
  [0x00, 0x08],
  [0x0b, 0x1f],
  [0x7f, 0x9f],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2066, 0x2069],
  [0xfeff, 0xfeff],
];
const UNSAFE_CHARS = new RegExp(
  `[${UNSAFE_RANGES.map(([a, b]) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`).join("")}]`,
  "g",
);

export function cleanUntrustedText(text: string): { text: string; removed: number } {
  const nfc = text.normalize("NFC");
  let removed = 0;
  const cleaned = nfc.replace(UNSAFE_CHARS, () => {
    removed += 1;
    return "";
  });
  return { text: cleaned, removed };
}

export function cleanDeep<T>(value: T, counter: { n: number }): T {
  if (typeof value === "string") {
    const r = cleanUntrustedText(value);
    counter.n += r.removed;
    return r.text as T;
  }
  if (Array.isArray(value)) return value.map((v) => cleanDeep(v, counter)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = cleanDeep(v, counter);
    return out as T;
  }
  return value;
}

// ---------- Mapeamento de status (6.6) ----------

// Classificações que cada validador do SYNAPSE emite (authz-matrix.mjs e race-validator.mjs).
export const VALIDATOR_CLASSIFICATIONS: Record<"authz-matrix" | "race-validator", readonly string[]> = {
  "authz-matrix": ["conforme", "anomalia-de-autorizacao", "violacao-confirmada", "inconclusivo"],
  "race-validator": ["conforme", "anomalia", "violacao-observada", "violacao-reproduzida", "inconclusivo"],
};
export const CONFIRMED_CLASSIFICATIONS = ["violacao-confirmada", "violacao-reproduzida"] as const;
export const OBSERVED_CLASSIFICATIONS = ["violacao-observada", "anomalia", "anomalia-de-autorizacao"] as const;

export type DerivedExecution = Pick<ChecklistExecution, "applicability" | "executionStatus" | "outcome"> & {
  needsFindingLink: boolean;
};

export function deriveChecklistExecution(
  p: Extract<Proposal, { type: "checklist_result" }>,
): { ok: true; value: DerivedExecution } | { ok: false; error: string } {
  return deriveExecutionFromPayload(p.payload, p.limitations ?? "", p.evidenceRefs?.caidoRequestIds.length ?? 0);
}

// Núcleo da tabela 6.6, sem o envelope da proposta.
export function deriveExecutionFromPayload(
  pl: ChecklistPayload,
  rawLimitations: string,
  caidoRequestCount: number,
): { ok: true; value: DerivedExecution } | { ok: false; error: string } {
  const limitations = rawLimitations.trim();
  const need = (what: string) => ({ ok: false as const, error: `limitations é obrigatório quando ${what}.` });
  let d: DerivedExecution;
  if (pl.suggestedApplicability === "not_applicable") {
    d = { applicability: "not_applicable", executionStatus: "not_started", outcome: "none", needsFindingLink: false };
  } else {
    const inv = pl.investigation;
    const cls = inv.validatorClassification;
    // A classificação do validador, quando houver, vale antes de recordStatus.
    let status: string = inv.recordStatus;
    if (cls !== null) {
      if (inv.validator === null) return { ok: false, error: "validatorClassification exige validator." };
      if (!VALIDATOR_CLASSIFICATIONS[inv.validator].includes(cls)) {
        return { ok: false, error: `Classificação de validador desconhecida para ${inv.validator}: ${cls}.` };
      }
      status = cls;
    }
    if ((CONFIRMED_CLASSIFICATIONS as readonly string[]).includes(status)) {
      if (caidoRequestCount === 0) {
        return { ok: false, error: `${status} exige ao menos um item em caidoRequestIds.` };
      }
      d = { applicability: "applicable", executionStatus: "partial", outcome: "issue_found", needsFindingLink: true };
    } else if ((OBSERVED_CLASSIFICATIONS as readonly string[]).includes(status)) {
      if (!limitations) return need(`a classificação é ${status}`);
      d = { applicability: "applicable", executionStatus: "partial", outcome: "inconclusive", needsFindingLink: false };
    } else if (status === "conforme") {
      d = {
        applicability: "applicable",
        executionStatus: inv.coversWholeItem ? "completed" : "partial",
        outcome: "no_issue_observed",
        needsFindingLink: false,
      };
    } else if (status === "inconclusivo") {
      if (!limitations) return need("o resultado é inconclusivo");
      d = { applicability: "applicable", executionStatus: "partial", outcome: "inconclusive", needsFindingLink: false };
    } else if (status === "bloqueado") {
      if (!limitations) return need("recordStatus é bloqueado");
      d = { applicability: "applicable", executionStatus: "blocked", outcome: "none", needsFindingLink: false };
    } else {
      if (!limitations) return need("recordStatus é incompleto");
      d = { applicability: "applicable", executionStatus: "in_progress", outcome: "none", needsFindingLink: false };
    }
  }
  const norm = normalizeExecution({
    catalogItemId: pl.catalogItemId,
    applicability: d.applicability,
    executionStatus: d.executionStatus,
    outcome: d.outcome,
    justification: pl.justification,
    limitations,
    evidenceNotes: "",
    linkedEvidenceIds: [],
    updatedAt: "",
    updatedBy: "",
    agentOrigin: "",
    reviewState: "reviewed",
  });
  if (!norm.ok) return { ok: false, error: norm.error };
  return { ok: true, value: d };
}

// ---------- Validação do arquivo (6.9) ----------

// O que o plugin sabe do projeto ativo. Sem contexto, só as etapas I1 a I4 e I8 sem referências.
export type ProposalsContext = {
  activeProjectId: string;
  knownBundles: Array<{ bundleId: string; bundleHash: string }>;
  importedRunIds: string[];
  knownProposalIds: string[];
  endpointIds: string[];
  catalogItemIds: string[];
  evidenceIds: string[];
  profileRoles: string[];
  // Nome do arquivo escolhido pelo auditor; o runId tem de ser igual (seção 6.1).
  fileName?: string;
  // Propostas pendentes no projeto antes desta importação (limite da seção 6.8).
  pendingCount?: number;
};

export type AcceptedProposal = { index: number; proposal: Proposal; derived: DerivedExecution | null; removedChars: number };
export type RejectedProposal = { index: number; proposalId: string; reason: string };

export type ProposalsValidation =
  | { ok: false; stage: "I1" | "I2" | "I3" | "I4" | "I5" | "I6" | "I7" | "I9"; error: string }
  | {
      ok: true;
      runId: string;
      envelope: z.infer<typeof ProposalsEnvelopeSchema>;
      accepted: AcceptedProposal[];
      rejected: RejectedProposal[];
    };

function zodMessage(e: z.ZodError): string {
  return e.issues
    .slice(0, 5)
    .map((i) => `${i.path.length ? i.path.join(".") : "(raiz)"}: ${i.message}`)
    .join("; ");
}

export function utf8Bytes(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i += 1;
    } else n += 3;
  }
  return n;
}

export function validateProposalsFile(text: string, ctx: ProposalsContext | null): ProposalsValidation {
  if (utf8Bytes(text) > PROPOSALS_LIMITS.fileBytes) {
    return { ok: false, stage: "I1", error: "O arquivo passa de 2 MiB." };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    return { ok: false, stage: "I2", error: "O arquivo não é JSON válido." };
  }
  const forbidden = findForbiddenKeys(raw);
  if (forbidden.tooDeep) {
    return { ok: false, stage: "I3", error: `O arquivo tem estrutura com mais de ${MAX_JSON_DEPTH} níveis.` };
  }
  if (forbidden.keys.length > 0) {
    return {
      ok: false,
      stage: "I3",
      error: `O arquivo tenta registrar decisão, e decisão é só do auditor (${forbidden.keys.slice(0, 5).join(", ")}).`,
    };
  }
  const env = ProposalsEnvelopeSchema.safeParse(raw);
  if (!env.success) return { ok: false, stage: "I4", error: `Envelope inválido: ${zodMessage(env.error)}` };
  const e = env.data;
  if (ctx?.fileName !== undefined && ctx.fileName !== `${e.runId}.json`) {
    return { ok: false, stage: "I4", error: `O nome do arquivo precisa ser ${e.runId}.json.` };
  }
  const ops = e.basis.activeOperations;
  const opsTotal = ops.caidoReplay + ops.caidoFindingsCreate + ops.browserStateChanging + ops.httpStateChanging;
  if (opsTotal > 0 && !e.basis.activeTrafficUsed) {
    return { ok: false, stage: "I4", error: "basis.activeOperations soma mais que zero, mas basis.activeTrafficUsed é false." };
  }
  const anyActive = e.proposals.some(
    (p) => !!p && typeof p === "object" && (p as { activeTrafficUsed?: unknown }).activeTrafficUsed === true,
  );
  if (anyActive && !e.basis.activeTrafficUsed) {
    return { ok: false, stage: "I4", error: "Há proposta com activeTrafficUsed true, mas basis.activeTrafficUsed é false." };
  }
  if (ctx) {
    if (e.caidoProjectId !== ctx.activeProjectId) {
      return { ok: false, stage: "I5", error: "O arquivo é de outro projeto do Caido." };
    }
    if (!ctx.knownBundles.some((b) => b.bundleId === e.basis.bundleId && b.bundleHash === e.basis.bundleHash)) {
      return { ok: false, stage: "I6", error: "O bundle de base não consta nas exportações deste projeto." };
    }
    if (ctx.importedRunIds.includes(e.runId)) {
      return { ok: false, stage: "I7", error: "Este arquivo já foi importado." };
    }
  }

  const accepted: AcceptedProposal[] = [];
  const rejected: RejectedProposal[] = [];
  const seen = new Set<string>(ctx?.knownProposalIds ?? []);
  // Só evidence_text aceita pode servir de referência: elas são conferidas primeiro.
  const acceptedEvidenceText = new Set<string>();
  const has = (list: string[] | undefined, id: string) => !list || list.includes(id);
  const isEvidenceText = (p: unknown) => !!p && typeof p === "object" && (p as { type?: unknown }).type === "evidence_text";
  const order = e.proposals.map((p, index) => ({ p, index }));
  const passes = [order.filter((x) => isEvidenceText(x.p)), order.filter((x) => !isEvidenceText(x.p))];

  for (const { p, index } of passes.flat()) {
    const rawId = p && typeof p === "object" ? String((p as { proposalId?: unknown }).proposalId ?? "") : "";
    const reject = (reason: string) => rejected.push({ index, proposalId: rawId, reason });
    // A limpeza vem antes do esquema: campo obrigatório que só tinha caractere invisível fica vazio e é recusado.
    const counter = { n: 0 };
    const pr = ProposalSchema.safeParse(cleanDeep(p, counter));
    if (!pr.success) {
      reject(zodMessage(pr.error));
      continue;
    }
    const prop = pr.data;
    if (seen.has(prop.proposalId)) {
      reject("proposalId repetido.");
      continue;
    }
    seen.add(prop.proposalId);
    const problem = checkProposal(prop, ctx, acceptedEvidenceText, has);
    if (typeof problem === "string") {
      reject(problem);
      continue;
    }
    if (prop.type === "evidence_text") acceptedEvidenceText.add(prop.proposalId);
    accepted.push({ index, proposal: prop, derived: problem.derived, removedChars: counter.n });
  }
  accepted.sort((a, b) => a.index - b.index);
  rejected.sort((a, b) => a.index - b.index);

  if (ctx?.pendingCount !== undefined && ctx.pendingCount + accepted.length > PROPOSALS_LIMITS.pendingPerProject) {
    return {
      ok: false,
      stage: "I9",
      error: `A fila passaria de ${PROPOSALS_LIMITS.pendingPerProject} propostas pendentes. Decida as pendentes antes de importar.`,
    };
  }
  return { ok: true, runId: e.runId, envelope: e, accepted, rejected };
}

// Regras da etapa I8 que o esquema não expressa. Devolve o motivo da recusa ou a execução derivada.
function checkProposal(
  prop: Proposal,
  ctx: ProposalsContext | null,
  acceptedEvidenceText: Set<string>,
  has: (list: string[] | undefined, id: string) => boolean,
): string | { derived: DerivedExecution | null } {
  const refs = prop.evidenceRefs;
  if (refs) {
    const missingEv = refs.bundleEvidenceIds.find((id) => !has(ctx?.evidenceIds, id));
    if (missingEv) return `Evidência desconhecida: ${missingEv}.`;
    const missingProp = refs.proposalIds.find((id) => !acceptedEvidenceText.has(id));
    if (missingProp) return `evidenceRefs.proposalIds aponta para proposta que não é evidence_text aceita deste arquivo: ${missingProp}.`;
  }
  switch (prop.type) {
    case "finding_draft": {
      const r = prop.evidenceRefs;
      if (r.bundleEvidenceIds.length + r.caidoRequestIds.length + r.proposalIds.length === 0) {
        return "finding_draft exige ao menos uma referência de evidência.";
      }
      const ep = (prop.payload.affectedEndpointIds ?? []).find((id) => !has(ctx?.endpointIds, id));
      if (ep) return `Endpoint desconhecido: ${ep}.`;
      const item = (prop.payload.linkedCatalogItemIds ?? []).find((id) => !has(ctx?.catalogItemIds, id));
      if (item) return `Item de checklist desconhecido: ${item}.`;
      return { derived: null };
    }
    case "checklist_result": {
      if (!has(ctx?.catalogItemIds, prop.payload.catalogItemId)) return `Item de checklist desconhecido: ${prop.payload.catalogItemId}.`;
      const r = deriveChecklistExecution(prop);
      return r.ok ? { derived: r.value } : r.error;
    }
    case "evidence_text": {
      const role = prop.payload.profileName;
      if (role && ctx && !ctx.profileRoles.includes(role)) return `Perfil desconhecido: ${role}.`;
      return { derived: null };
    }
    case "new_endpoint":
      return { derived: null };
  }
}
