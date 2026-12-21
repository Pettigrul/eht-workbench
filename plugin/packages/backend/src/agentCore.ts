// Gravação da operação direta do SYNAPSE (contrato 2.0, seção 11).
//
// Regras da conversa com o auditor (14/12/2026):
// - nada é apagado pelo SYNAPSE;
// - vulnerabilidade nasce e continua Rascunho; status e referência do apontamento são do auditor;
// - o que o auditor preencheu, ou o que ele já revisou, só muda com o pedido do operador
//   (overwriteConsent), que fica guardado no registro;
// - tudo o que o SYNAPSE grava fica marcado como não revisado até o auditor salvar pela tela
//   ou marcar como revisado;
// - cada pedido, atendido ou recusado, vira uma linha só de inclusão em agent_changes.
//
// Este módulo não conhece o SDK do Caido. O backend passa o banco e as dependências.

import crypto from "crypto";
import {
  OWASP_CLASSIFICATIONS,
  FindingRecordSchema,
  buildEndpointKey,
  catalogItemsFor,
  hostInDeclaredScope,
  joinHttpPair,
  normalizeExecution,
  parseCvss31,
  sanitizeAndTruncate,
  sanitizeHttpText,
  truncateWithMarker,
  type ChecklistExecution,
  type ChecklistKind,
  type EvidenceRecord,
  type FindingRecord,
  type Result,
  type ScopeClass,
} from "@eht/shared";
import {
  isBlankExecution,
  ownershipOf,
  type AgentChange,
  type AgentChangeTarget,
  type AgentChecklistInput,
  type AgentEndpointInput,
  type AgentEnvelope,
  type AgentEvidenceInput,
  type AgentFindingInput,
  type AgentFunctionName,
  type AgentHistory,
  type AgentOutcome,
  type AgentScopeInput,
} from "@eht/shared/agent";
import { deriveExecutionFromPayload } from "@eht/shared/synapseProposals";
import type { MiniDb, Stmt } from "./importer.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface AgentStmt extends Stmt {
  all<T extends object = object>(...params: any[]): Promise<T[]>;
}
export interface AgentDb extends MiniDb {
  prepare(sql: string): Promise<AgentStmt>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export type CapturedRequest = { raw: string; method: string; host: string; path: string };

export type AgentDeps = {
  db: AgentDb;
  projectId: string;
  // Projeto ativo do Caido agora. A conferência se repete dentro da fila de gravação.
  activeProjectId: () => string | null;
  nowIso: () => string;
  newId: (prefix: string) => string;
  // Fila de gravação do plugin com transação. Tudo do pedido acontece dentro dela.
  withWrite: <T>(fn: () => Promise<T>) => Promise<T>;
  declaredScope: () => Promise<string[]>;
  // Lê a requisição no histórico do projeto ativo do Caido. null se não existir.
  // Lança ProjectChanged se o projeto ativo mudou durante a leitura.
  readRequest: (requestId: string) => Promise<CapturedRequest | null>;
};

export const AGENT_AUTHOR = "SYNAPSE";

export class ProjectChanged extends Error {
  constructor() {
    super("O projeto ativo do Caido mudou durante o pedido. Nada foi gravado.");
  }
}
export const AGENT_SETTING_PREFIX = "agent_enabled:";
const EVIDENCE_MAX_CHARS = 64_000;

type OpResult = {
  status: AgentOutcome["status"];
  message: string;
  targetKind: AgentChangeTarget | "";
  targetId: string;
  targetLabel: string;
  before: unknown;
  after: unknown;
  current?: unknown;
  // A regra pedia autorização do operador, mesmo sem registro do auditor (escopo Autorizado).
  consentRequired?: boolean;
};

const ok = <T>(value: T): Result<T> => ({ kind: "Ok", value });
const err = (error: string): Result<never> => ({ kind: "Error", error });

function refusal(message: string, targetKind: OpResult["targetKind"] = "", targetId = "", targetLabel = ""): OpResult {
  return { status: "refused", message, targetKind, targetId, targetLabel, before: null, after: null };
}

function json(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function parseJson<T>(raw: unknown, fallback: T): T {
  try {
    const v = JSON.parse(String(raw ?? ""));
    return (v ?? fallback) as T;
  } catch {
    return fallback;
  }
}

// ---------- Leitura das linhas ----------

function rowToExecution(r: Record<string, unknown>): ChecklistExecution {
  return {
    catalogItemId: String(r.catalog_item_id),
    applicability: String(r.applicability) as ChecklistExecution["applicability"],
    executionStatus: String(r.execution_status) as ChecklistExecution["executionStatus"],
    outcome: String(r.outcome) as ChecklistExecution["outcome"],
    justification: String(r.justification ?? ""),
    limitations: String(r.limitations ?? ""),
    evidenceNotes: String(r.evidence_notes ?? ""),
    linkedEvidenceIds: parseJson<string[]>(r.linked_evidence_ids_json, []),
    updatedAt: String(r.updated_at ?? ""),
    updatedBy: String(r.updated_by ?? ""),
    agentOrigin: String(r.agent_origin ?? "") === "synapse" ? "synapse" : "",
    reviewState: String(r.review_state ?? "") === "pending" ? "pending" : "reviewed",
  };
}

function rowToFinding(r: Record<string, unknown>): FindingRecord {
  return {
    id: String(r.id),
    caidoProjectId: String(r.caido_project_id),
    sequenceNo: Number(r.sequence_no),
    auditIssueRef: String(r.audit_issue_ref ?? ""),
    title: String(r.title ?? ""),
    owaspClassification: String(r.owasp_classification ?? ""),
    cwe: String(r.cwe ?? ""),
    criticality: String(r.criticality) as FindingRecord["criticality"],
    cvssScore: String(r.cvss_score ?? ""),
    cvssVector: String(r.cvss_vector ?? ""),
    status: String(r.status) as FindingRecord["status"],
    description: String(r.description ?? ""),
    impact: String(r.impact ?? ""),
    recommendation: String(r.recommendation ?? ""),
    affectedAssets: String(r.affected_assets ?? ""),
    analystNote: String(r.analyst_note ?? ""),
    linkedTestIds: parseJson<string[]>(r.linked_test_ids_json, []),
    linkedEvidenceIds: parseJson<string[]>(r.linked_evidence_ids_json, []),
    caidoFindingId: r.caido_finding_id ? String(r.caido_finding_id) : null,
    updatedAt: String(r.updated_at ?? ""),
    updatedBy: String(r.updated_by ?? ""),
    agentOrigin: String(r.agent_origin ?? "") === "synapse" ? "synapse" : "",
    reviewState: String(r.review_state ?? "") === "pending" ? "pending" : "reviewed",
  };
}

async function loadExecution(db: AgentDb, projectId: string, catalogItemId: string): Promise<ChecklistExecution | null> {
  const r = await (
    await db.prepare("SELECT * FROM checklist_executions WHERE caido_project_id = ? AND catalog_item_id = ?;")
  ).get<Record<string, unknown>>(projectId, catalogItemId);
  return r ? rowToExecution(r) : null;
}

async function loadFinding(db: AgentDb, projectId: string, id: string): Promise<FindingRecord | null> {
  const r = await (await db.prepare("SELECT * FROM findings WHERE id = ? AND caido_project_id = ?;")).get<Record<string, unknown>>(
    id,
    projectId,
  );
  return r ? rowToFinding(r) : null;
}

type EndpointRow = { id: string; method: string; host: string; normalizedPath: string; scopeClass: ScopeClass; lastSeenAt: string; hitCount: number };

async function loadEndpoint(db: AgentDb, projectId: string, id: string): Promise<EndpointRow | null> {
  const r = await (
    await db.prepare(
      "SELECT id, method, host, normalized_path, scope_class, last_seen_at, hit_count FROM endpoints WHERE id = ? AND caido_project_id = ?;",
    )
  ).get<Record<string, unknown>>(id, projectId);
  if (!r) return null;
  return {
    id: String(r.id),
    method: String(r.method),
    host: String(r.host),
    normalizedPath: String(r.normalized_path),
    scopeClass: String(r.scope_class) as ScopeClass,
    lastSeenAt: String(r.last_seen_at),
    hitCount: Number(r.hit_count),
  };
}

async function engagementInfo(db: AgentDb, projectId: string): Promise<{ checklists: ChecklistKind[]; roles: string[] } | null> {
  const r = await (
    await db.prepare("SELECT checklists_json, profiles_json FROM engagements WHERE caido_project_id = ?;")
  ).get<Record<string, unknown>>(projectId);
  if (!r) return null;
  const kinds = parseJson<unknown[]>(r.checklists_json, []).filter((k): k is ChecklistKind => k === "web" || k === "api");
  const roles = parseJson<Array<{ role?: unknown }>>(r.profiles_json, [])
    .map((p) => String(p?.role ?? "").trim())
    .filter(Boolean);
  return { checklists: kinds.length > 0 ? kinds : ["web", "api"], roles };
}

async function missingEvidence(db: AgentDb, projectId: string, ids: string[]): Promise<string | null> {
  const stmt = await db.prepare("SELECT id FROM evidences WHERE id = ? AND caido_project_id = ?;");
  for (const id of ids) {
    if (!(await stmt.get(id, projectId))) return id;
  }
  return null;
}

async function missingRequest(deps: AgentDeps, ids: string[]): Promise<string | null> {
  for (const id of ids) {
    if (!(await deps.readRequest(id))) return id;
  }
  return null;
}

// ---------- Liga e desliga, por projeto ----------

export async function isAgentEnabled(db: AgentDb, projectId: string): Promise<boolean> {
  const r = await (await db.prepare("SELECT value FROM settings WHERE key = ?;")).get<{ value: string }>(AGENT_SETTING_PREFIX + projectId);
  return String(r?.value ?? "") === "1";
}

export async function setAgentEnabled(db: AgentDb, projectId: string, enabled: boolean): Promise<void> {
  await (
    await db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;")
  ).run(AGENT_SETTING_PREFIX + projectId, enabled ? "1" : "0");
}

// ---------- Registro ----------

async function insertChange(
  db: AgentDb,
  row: {
    id: string;
    projectId: string;
    createdAt: string;
    runId: string;
    investigationId: string;
    idempotencyKey: string;
    requestHash: string;
    functionName: string;
    op: OpResult;
    rationale: string;
    activeTrafficUsed: boolean;
    consent: unknown;
    undoOf: string | null;
  },
): Promise<void> {
  await (
    await db.prepare(`
      INSERT INTO agent_changes (
        id, caido_project_id, created_at, run_id, investigation_id, idempotency_key, request_hash, function_name,
        target_kind, target_id, target_label, status, message, rationale, active_traffic_used,
        consent_json, before_json, after_json, undo_of
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `)
  ).run(
    row.id,
    row.projectId,
    row.createdAt,
    row.runId,
    row.investigationId,
    row.idempotencyKey,
    row.requestHash,
    row.functionName,
    row.op.targetKind,
    row.op.targetId,
    row.op.targetLabel.slice(0, 300),
    row.op.status,
    row.op.message,
    row.rationale,
    row.activeTrafficUsed ? 1 : 0,
    json(row.consent),
    json(row.op.before),
    json(row.op.after),
    row.undoOf,
  );
}

// Passos comuns a toda escrita: projeto, repetição do pedido, chave ligada, registro.
async function runWrite<I extends AgentEnvelope>(
  deps: AgentDeps,
  fn: AgentFunctionName,
  input: I,
  removedChars: number,
  op: (input: I) => Promise<OpResult>,
): Promise<Result<AgentOutcome>> {
  if (input.caidoProjectId !== deps.projectId) {
    return err("O projeto ativo do Caido não é o do pedido. Nada foi gravado.");
  }
  const requestHash = crypto.createHash("sha256").update(`${fn}\n${JSON.stringify(input)}`).digest("hex");
  try {
    return await deps.withWrite(async () => {
      // O auditor pode ter trocado de projeto enquanto o pedido esperava na fila.
      if (deps.activeProjectId() !== deps.projectId) throw new ProjectChanged();
      const prior = await (
        await deps.db.prepare(
          "SELECT id, status, message, target_id, function_name, request_hash, before_json FROM agent_changes WHERE caido_project_id = ? AND idempotency_key = ?;",
        )
      ).get<Record<string, unknown>>(deps.projectId, input.idempotencyKey);
      if (prior) {
        if (String(prior.function_name) !== fn || String(prior.request_hash) !== requestHash) {
          return err("Esta idempotencyKey já foi usada com outro pedido. Gere uma chave nova.");
        }
        const st = String(prior.status) as AgentOutcome["status"];
        return ok<AgentOutcome>({
          status: st === "applied" ? "replayed" : st,
          changeId: String(prior.id),
          targetId: String(prior.target_id ?? "") || null,
          message:
            st === "applied" ? "Pedido já atendido com esta chave. Nada foi gravado de novo." : String(prior.message ?? ""),
          ...(st === "needs_consent" ? { current: parseJson(prior.before_json, null) } : {}),
        });
      }
      let res: OpResult;
      if (!(await isAgentEnabled(deps.db, deps.projectId))) {
        res = refusal("O SYNAPSE está desligado neste projeto. O auditor liga na aba SYNAPSE do plugin.");
      } else {
        res = await op(input);
        if (removedChars > 0 && (res.status === "applied" || res.status === "unchanged")) {
          res.message += ` ${removedChars} caractere(s) invisível(is) ou de controle removido(s) do texto.`;
        }
      }
      // Pedido aceito sem substituir nada não guarda a autorização de sobrescrita.
      const consentUsed = res.status === "applied" && (ownedByAuditor(res.before) || res.consentRequired) ? input.overwriteConsent ?? null : null;
      const changeId = deps.newId("chg");
      await insertChange(deps.db, {
        id: changeId,
        projectId: deps.projectId,
        createdAt: deps.nowIso(),
        runId: input.runId,
        investigationId: input.investigationId,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        functionName: fn,
        op: res,
        rationale: input.rationale,
        activeTrafficUsed: input.activeTrafficUsed,
        consent: consentUsed,
        undoOf: null,
      });
      return ok<AgentOutcome>({
        status: res.status,
        changeId,
        targetId: res.targetId || null,
        message: res.message.trim(),
        ...(res.current !== undefined ? { current: res.current } : {}),
      });
    });
  } catch (e) {
    if (e instanceof ProjectChanged) return err(e.message);
    return err(`Falha ao gravar o pedido do SYNAPSE: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// O valor de antes pertencia ao auditor? Vale para checklist, vulnerabilidade e escopo.
function ownedByAuditor(before: unknown): boolean {
  if (!before || typeof before !== "object") return false;
  const b = before as { agentOrigin?: string; reviewState?: string; scopeClass?: string };
  if (b.scopeClass !== undefined) return b.scopeClass !== "pending";
  if (b.reviewState === undefined) return false;
  return ownershipOf(b) === "auditor";
}

function needsConsent(what: string, targetKind: AgentChangeTarget, targetId: string, label: string, current: unknown): OpResult {
  return {
    status: "needs_consent",
    message: `${what} foi preenchido ou revisado pelo auditor. Para substituir, pergunte ao operador e repita o pedido com overwriteConsent e uma idempotencyKey nova.`,
    targetKind,
    targetId,
    targetLabel: label,
    // Guardado no registro para a mesma chave devolver o mesmo valor atual.
    before: current,
    after: null,
    current,
  };
}

// O que volta em needs_consent: o que seria substituído, sem nota do analista nem referência
// interna do apontamento, como em agent_getState.
function findingForConsent(f: FindingRecord): Record<string, unknown> {
  const { analystNote: _n, auditIssueRef: _r, caidoFindingId: _c, ...rest } = f;
  return rest;
}

// ---------- Checklist ----------

export function agentSetChecklistResult(deps: AgentDeps, input: AgentChecklistInput, removedChars = 0): Promise<Result<AgentOutcome>> {
  return runWrite(deps, "agent_setChecklistResult", input, removedChars, async (inp) => {
    const { db, projectId } = deps;
    const eng = await engagementInfo(db, projectId);
    if (!eng) return refusal("O projeto ainda não tem o cadastro do alvo. O auditor precisa salvar a aba Alvo e escopo.");
    const itemId = inp.item.catalogItemId;
    const item = catalogItemsFor(eng.checklists).find((i) => i.id === itemId);
    if (!item) return refusal(`Item de checklist desconhecido ou fora das checklists deste trabalho: ${itemId}.`, "checklist", itemId);
    const label = `${item.code} ${item.title}`;
    const derived = deriveExecutionFromPayload(inp.item, inp.limitations ?? "", inp.caidoRequestIds?.length ?? 0);
    if (!derived.ok) return refusal(derived.error, "checklist", itemId, label);
    const evidenceIds = Array.from(new Set(inp.evidenceIds ?? []));
    const missingEv = await missingEvidence(db, projectId, evidenceIds);
    if (missingEv) return refusal(`Evidência desconhecida neste projeto: ${missingEv}.`, "checklist", itemId, label);
    const missingReq = await missingRequest(deps, inp.caidoRequestIds ?? []);
    if (missingReq) return refusal(`Requisição não encontrada no histórico do Caido deste projeto: ${missingReq}.`, "checklist", itemId, label);

    const before = await loadExecution(db, projectId, itemId);
    if (before && ownershipOf(before) === "auditor" && !isBlankExecution(before) && !inp.overwriteConsent) {
      return needsConsent(`O item ${item.code}`, "checklist", itemId, label, before);
    }
    const next: ChecklistExecution = {
      catalogItemId: itemId,
      applicability: derived.value.applicability,
      executionStatus: derived.value.executionStatus,
      outcome: derived.value.outcome,
      justification: inp.item.justification.trim(),
      limitations: (inp.limitations ?? "").trim(),
      evidenceNotes: (inp.evidenceNotes ?? "").trim(),
      linkedEvidenceIds: evidenceIds,
      updatedAt: deps.nowIso(),
      updatedBy: AGENT_AUTHOR,
      agentOrigin: "synapse",
      reviewState: "pending",
    };
    if (!next.justification) return refusal("A justificativa ficou vazia depois da limpeza do texto.", "checklist", itemId, label);
    const norm = normalizeExecution(next);
    if (!norm.ok) return refusal(norm.error, "checklist", itemId, label);
    await upsertExecution(db, projectId, next);
    const note = derived.value.needsFindingLink ? " O item ficou NOK: vincule uma vulnerabilidade quando registrar o rascunho." : "";
    return {
      status: "applied",
      message: `Item ${item.code} gravado, aguardando revisão do auditor.${note}`,
      targetKind: "checklist",
      targetId: itemId,
      targetLabel: label,
      before,
      after: next,
    };
  });
}

async function upsertExecution(db: AgentDb, projectId: string, ex: ChecklistExecution): Promise<void> {
  await (
    await db.prepare(`
      INSERT INTO checklist_executions (
        caido_project_id, catalog_item_id, applicability, execution_status, outcome, justification,
        limitations, evidence_notes, linked_evidence_ids_json, updated_at, updated_by, agent_origin, review_state
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(caido_project_id, catalog_item_id) DO UPDATE SET
        applicability = excluded.applicability, execution_status = excluded.execution_status,
        outcome = excluded.outcome, justification = excluded.justification,
        limitations = excluded.limitations, evidence_notes = excluded.evidence_notes,
        linked_evidence_ids_json = excluded.linked_evidence_ids_json,
        updated_at = excluded.updated_at, updated_by = excluded.updated_by,
        agent_origin = excluded.agent_origin, review_state = excluded.review_state;
    `)
  ).run(
    projectId,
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
    ex.agentOrigin ?? "",
    ex.reviewState ?? "reviewed",
  );
}

// ---------- Vulnerabilidade ----------

export function agentSaveFindingDraft(deps: AgentDeps, input: AgentFindingInput, removedChars = 0): Promise<Result<AgentOutcome>> {
  return runWrite(deps, "agent_saveFindingDraft", input, removedChars, async (inp) => {
    const { db, projectId } = deps;
    const f = inp.finding;
    const label = f.title;
    const targetId = inp.findingId ?? "";
    const eng = await engagementInfo(db, projectId);
    if (!eng) return refusal("O projeto ainda não tem o cadastro do alvo. O auditor precisa salvar a aba Alvo e escopo.");
    const evidenceIds = Array.from(new Set(f.evidenceIds));
    const missingEv = await missingEvidence(db, projectId, evidenceIds);
    if (missingEv) return refusal(`Evidência desconhecida neste projeto: ${missingEv}. Inclua a evidência antes.`, "finding", targetId, label);
    if (f.linkedCatalogItemIds) {
      const known = new Set(catalogItemsFor(eng.checklists).map((i) => i.id));
      const bad = f.linkedCatalogItemIds.find((id) => !known.has(id));
      if (bad) return refusal(`Item de checklist desconhecido: ${bad}.`, "finding", targetId, label);
    }
    if (f.owaspClassification && !(OWASP_CLASSIFICATIONS as readonly string[]).includes(f.owaspClassification)) {
      return refusal(`Classificação OWASP desconhecida: ${f.owaspClassification}.`, "finding", targetId, label);
    }
    let cvss: { vector: string; score: string } | null | undefined;
    if (f.cvssVector === undefined) cvss = undefined;
    else if (!f.cvssVector) cvss = null;
    else {
      const parsed = parseCvss31(f.cvssVector);
      if (!parsed.ok) return refusal(`Vetor CVSS: ${parsed.error}`, "finding", targetId, label);
      cvss = { vector: parsed.vector, score: parsed.score.toFixed(1) };
    }

    const nowIso = deps.nowIso();
    let before: FindingRecord | null = null;
    let base: FindingRecord;
    if (inp.findingId) {
      before = await loadFinding(db, projectId, inp.findingId);
      if (!before) return refusal(`Vulnerabilidade não encontrada neste projeto: ${inp.findingId}.`, "finding", targetId, label);
      if (before.status !== "Rascunho") {
        return refusal(
          `A vulnerabilidade ${before.sequenceNo} está como ${before.status}. O SYNAPSE só altera rascunho; o auditor volta para Rascunho se quiser a alteração.`,
          "finding",
          before.id,
          before.title,
        );
      }
      if (ownershipOf(before) === "auditor" && !inp.overwriteConsent) {
        return needsConsent(`A vulnerabilidade ${before.sequenceNo}`, "finding", before.id, before.title, findingForConsent(before));
      }
      base = before;
    } else {
      const maxRow = await (
        await db.prepare("SELECT COALESCE(MAX(sequence_no), 0) AS m FROM findings WHERE caido_project_id = ?;")
      ).get<{ m: number }>(projectId);
      base = {
        id: deps.newId("fnd"),
        caidoProjectId: projectId,
        sequenceNo: Number(maxRow?.m ?? 0) + 1,
        auditIssueRef: "",
        title: "",
        owaspClassification: "",
        cwe: "",
        criticality: "A definir",
        cvssScore: "",
        cvssVector: "",
        status: "Rascunho",
        description: "",
        impact: "",
        recommendation: "",
        affectedAssets: "",
        analystNote: "",
        linkedTestIds: [],
        linkedEvidenceIds: [],
        caidoFindingId: null,
        updatedAt: "",
        updatedBy: "",
        agentOrigin: "synapse",
        reviewState: "pending",
      };
    }
    // Campo omitido mantém o valor atual. Status, referência do apontamento e nota do analista
    // nunca mudam por aqui.
    const candidate: FindingRecord = {
      ...base,
      title: f.title.trim(),
      description: f.description.trim(),
      impact: f.impact.trim(),
      recommendation: f.recommendation.trim(),
      criticality: f.suggestedCriticality,
      owaspClassification: f.owaspClassification ?? base.owaspClassification,
      cwe: f.cwe ?? base.cwe,
      cvssVector: cvss === undefined ? base.cvssVector : cvss === null ? "" : cvss.vector,
      cvssScore: cvss === undefined ? base.cvssScore : cvss === null ? "" : cvss.score,
      affectedAssets: f.affectedAssets !== undefined ? f.affectedAssets.trim() : base.affectedAssets,
      linkedTestIds: f.linkedCatalogItemIds ? Array.from(new Set(f.linkedCatalogItemIds)) : base.linkedTestIds,
      linkedEvidenceIds: evidenceIds,
      updatedAt: nowIso,
      updatedBy: AGENT_AUTHOR,
      agentOrigin: "synapse",
      reviewState: "pending",
    };
    if (!candidate.title || !candidate.description || !candidate.impact || !candidate.recommendation) {
      return refusal("Título, descrição, impacto e recomendação não podem ficar vazios depois da limpeza do texto.", "finding", targetId, label);
    }
    const parsed = FindingRecordSchema.safeParse(candidate);
    if (!parsed.success) return refusal(`Vulnerabilidade inválida: ${parsed.error.issues[0]?.message ?? "erro"}.`, "finding", targetId, label);
    const next = parsed.data;
    await upsertFinding(db, next);
    return {
      status: "applied",
      message: before
        ? `Vulnerabilidade ${next.sequenceNo} atualizada, aguardando revisão do auditor.`
        : `Rascunho da vulnerabilidade ${next.sequenceNo} criado, aguardando revisão do auditor.`,
      targetKind: "finding",
      targetId: next.id,
      targetLabel: next.title,
      before,
      after: next,
    };
  });
}

async function upsertFinding(db: AgentDb, f: FindingRecord): Promise<void> {
  const res = await (
    await db.prepare(`
      INSERT INTO findings (
        id, caido_project_id, sequence_no, audit_issue_ref, title, owasp_classification, cwe, criticality,
        cvss_score, cvss_vector, status, description, impact, recommendation, affected_assets,
        linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at, updated_by, analyst_note,
        agent_origin, review_state
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        sequence_no = excluded.sequence_no, audit_issue_ref = excluded.audit_issue_ref, title = excluded.title,
        owasp_classification = excluded.owasp_classification, cwe = excluded.cwe, criticality = excluded.criticality,
        cvss_score = excluded.cvss_score, cvss_vector = excluded.cvss_vector, status = excluded.status,
        description = excluded.description, impact = excluded.impact, recommendation = excluded.recommendation,
        affected_assets = excluded.affected_assets, linked_test_ids_json = excluded.linked_test_ids_json,
        linked_evidence_ids_json = excluded.linked_evidence_ids_json, caido_finding_id = excluded.caido_finding_id,
        updated_at = excluded.updated_at, updated_by = excluded.updated_by, analyst_note = excluded.analyst_note,
        agent_origin = excluded.agent_origin, review_state = excluded.review_state
      WHERE findings.caido_project_id = excluded.caido_project_id;
    `)
  ).run(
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
    f.agentOrigin ?? "",
    f.reviewState ?? "reviewed",
  );
  if (res.changes === 0) throw new Error("Conflito de identificador da vulnerabilidade com outro projeto.");
}

// ---------- Evidência ----------

// O registro guarda a evidência sem o texto, para o histórico não duplicar conteúdo.
function evidenceMeta(ev: EvidenceRecord): Omit<EvidenceRecord, "sanitizedText"> {
  const { sanitizedText: _omit, ...meta } = ev;
  return meta;
}

export function agentAddEvidence(deps: AgentDeps, input: AgentEvidenceInput, removedChars = 0): Promise<Result<AgentOutcome>> {
  return runWrite(deps, "agent_addEvidence", input, removedChars, async (inp) => {
    const { db, projectId } = deps;
    const e = inp.evidence;
    const profileName = (e.profileName ?? "").trim();
    if (profileName) {
      const eng = await engagementInfo(db, projectId);
      if (!eng || !eng.roles.includes(profileName)) return refusal(`Perfil desconhecido no cadastro do alvo: ${profileName}.`, "evidence", "", e.title ?? "");
    }
    let full: string;
    let title: string;
    let originType: EvidenceRecord["originType"];
    let caidoRequestId: string | null = null;
    let textOrigin: string | null = null;
    if (e.source === "caido_request") {
      const req = await deps.readRequest(e.caidoRequestId);
      if (!req) return refusal(`Requisição não encontrada no histórico do Caido deste projeto: ${e.caidoRequestId}.`, "evidence", "", e.title ?? "");
      full = req.raw;
      title = (e.title ?? "").trim() || `${req.method} ${req.host}${req.path}`;
      originType = "caido_http";
      caidoRequestId = e.caidoRequestId;
    } else {
      full = e.text;
      title = e.title.trim();
      originType = "manual";
      textOrigin = e.textOrigin;
    }
    if (!title) return refusal("O título da evidência ficou vazio depois da limpeza do texto.", "evidence");
    if (!full.trim()) return refusal("O texto da evidência ficou vazio.", "evidence", "", title);
    // Sanitiza antes de cortar, para o corte não partir um segredo no meio.
    const raw = truncateWithMarker(full, EVIDENCE_MAX_CHARS).text;
    const { sanitized, redactionsCount } = sanitizeAndTruncate(full, EVIDENCE_MAX_CHARS, projectId);
    title = sanitizeHttpText(title, projectId).sanitized;
    const record: EvidenceRecord = {
      id: deps.newId("ev"),
      caidoProjectId: projectId,
      title,
      caption: sanitizeHttpText((e.caption ?? "").trim(), projectId).sanitized,
      originType,
      caidoRequestId,
      caidoRequestIds: caidoRequestId ? [caidoRequestId] : [],
      profileName,
      sanitizedText: sanitized,
      sanitizedSha256: crypto.createHash("sha256").update(sanitized).digest("hex"),
      redactionsCount,
      capturedBy: AGENT_AUTHOR,
      capturedAt: deps.nowIso(),
      agentOrigin: "synapse",
    };
    await (
      await db.prepare(`
        INSERT INTO evidences (
          id, caido_project_id, title, caption, origin_type, caido_request_id, caido_request_ids_json, profile_name, raw_text,
          sanitized_text, sanitized_sha256, redactions_count, captured_by, captured_at, agent_origin
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synapse');
      `)
    ).run(
      record.id,
      projectId,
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
    const redacted = redactionsCount > 0 ? ` O plugin ocultou ${redactionsCount} dado(s) sensível(is).` : "";
    return {
      status: "applied",
      message: `Evidência incluída.${redacted}`,
      targetKind: "evidence",
      targetId: record.id,
      targetLabel: record.title,
      before: null,
      after: { ...evidenceMeta(record), textOrigin },
    };
  });
}

// ---------- Endpoints ----------

export function endpointIdFor(projectId: string, compositeKey: string): string {
  return `ep-${crypto.createHash("sha256").update(`${projectId}:${compositeKey}`).digest("hex").slice(0, 16)}`;
}

export function agentAddEndpoint(deps: AgentDeps, input: AgentEndpointInput, removedChars = 0): Promise<Result<AgentOutcome>> {
  return runWrite(deps, "agent_addEndpoint", input, removedChars, async (inp) => {
    const { db, projectId } = deps;
    const e = inp.endpoint;
    const port = e.port ?? (e.scheme === "http" ? 80 : 443);
    const key = buildEndpointKey({ scheme: e.scheme, host: e.host, port, method: e.method, path: e.path });
    const id = endpointIdFor(projectId, key.compositeKey);
    const label = `${key.method} ${key.host}${key.normalizedPath}`;
    const existing = await (
      await db.prepare("SELECT id FROM endpoints WHERE caido_project_id = ? AND composite_key = ?;")
    ).get<{ id: string }>(projectId, key.compositeKey);
    if (existing) {
      return {
        status: "unchanged",
        message: "O endpoint já estava cadastrado. Nada mudou.",
        targetKind: "endpoint",
        targetId: String(existing.id),
        targetLabel: label,
        before: null,
        after: null,
      };
    }
    const scopeClass: ScopeClass = hostInDeclaredScope(key.host, await deps.declaredScope()) ? "authorized" : "pending";
    // Documentado ou lido no JavaScript ainda não apareceu no tráfego: entra com zero ocorrências.
    const hitCount = e.observedVia === "documentation" || e.observedVia === "javascript" ? 0 : 1;
    const nowIso = deps.nowIso();
    const portPart = (key.scheme === "https" && key.port === 443) || (key.scheme === "http" && key.port === 80) ? "" : `:${key.port}`;
    await (
      await db.prepare(`
        INSERT INTO endpoints (
          id, caido_project_id, composite_key, scheme, host, port, method, normalized_path,
          operation_discriminator, sample_url, origin_source, scope_class, is_static_noise, hit_count, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?);
      `)
    ).run(
      id,
      projectId,
      key.compositeKey,
      key.scheme,
      key.host,
      key.port,
      key.method,
      key.normalizedPath,
      key.operationDiscriminator,
      `${key.scheme}://${key.host}${portPart}${e.path}`,
      scopeClass,
      key.isStaticNoise ? 1 : 0,
      hitCount,
      nowIso,
    );
    const after = { id, scopeClass, lastSeenAt: nowIso, hitCount, observedVia: e.observedVia, caidoRequestId: e.caidoRequestId ?? null };
    return {
      status: "applied",
      message: scopeClass === "authorized" ? "Endpoint incluído, dentro do escopo declarado." : "Endpoint incluído como Pendente: o host não está no escopo declarado.",
      targetKind: "endpoint",
      targetId: id,
      targetLabel: label,
      before: null,
      after,
    };
  });
}

export function agentSetEndpointScope(deps: AgentDeps, input: AgentScopeInput, removedChars = 0): Promise<Result<AgentOutcome>> {
  return runWrite(deps, "agent_setEndpointScope", input, removedChars, async (inp) => {
    const { db, projectId } = deps;
    const ep = await loadEndpoint(db, projectId, inp.endpointId);
    if (!ep) return refusal(`Endpoint não encontrado neste projeto: ${inp.endpointId}.`, "endpoint", inp.endpointId);
    const label = `${ep.method} ${ep.host}${ep.normalizedPath}`;
    if (ep.scopeClass === inp.scopeClass) {
      return { status: "unchanged", message: "O endpoint já tinha essa classificação.", targetKind: "endpoint", targetId: ep.id, targetLabel: label, before: null, after: null };
    }
    if (ep.scopeClass !== "pending" && !inp.overwriteConsent) {
      return needsConsent("A classificação de escopo deste endpoint", "endpoint", ep.id, label, { scopeClass: ep.scopeClass });
    }
    // Autorizado amplia o escopo que o próprio SYNAPSE recebe no bundle: sempre com o operador.
    const widening = inp.scopeClass === "authorized";
    if (widening && !inp.overwriteConsent) {
      return {
        status: "needs_consent",
        message:
          "Marcar como Autorizado amplia o escopo do SYNAPSE. Pergunte ao operador e repita o pedido com overwriteConsent e uma idempotencyKey nova.",
        targetKind: "endpoint",
        targetId: ep.id,
        targetLabel: label,
        before: { scopeClass: ep.scopeClass },
        after: null,
        current: { scopeClass: ep.scopeClass },
      };
    }
    await (await db.prepare("UPDATE endpoints SET scope_class = ? WHERE id = ? AND caido_project_id = ?;")).run(inp.scopeClass, ep.id, projectId);
    return {
      status: "applied",
      message: `Escopo do endpoint mudou para ${SCOPE_LABEL[inp.scopeClass]}.`,
      targetKind: "endpoint",
      targetId: ep.id,
      targetLabel: label,
      before: { id: ep.id, scopeClass: ep.scopeClass },
      after: { id: ep.id, scopeClass: inp.scopeClass },
      consentRequired: widening,
    };
  });
}

const SCOPE_LABEL: Record<ScopeClass, string> = {
  authorized: "Autorizado",
  dependency: "Dependência",
  excluded: "Excluído",
  pending: "Pendente",
};

// ---------- Tela: histórico, revisão e desfazer ----------

function rowToChange(r: Record<string, unknown>): AgentChange {
  return {
    id: String(r.id),
    createdAt: String(r.created_at),
    runId: String(r.run_id),
    investigationId: String(r.investigation_id),
    functionName: String(r.function_name),
    targetKind: String(r.target_kind ?? "") as AgentChange["targetKind"],
    targetId: String(r.target_id ?? ""),
    targetLabel: String(r.target_label ?? ""),
    status: String(r.status) as AgentChange["status"],
    message: String(r.message ?? ""),
    rationale: String(r.rationale ?? ""),
    activeTrafficUsed: Number(r.active_traffic_used ?? 0) === 1,
    consent: parseJson(r.consent_json, null),
    before: parseJson(r.before_json, null),
    after: parseJson(r.after_json, null),
    undoOf: r.undo_of ? String(r.undo_of) : null,
    undoneBy: null,
  };
}

export async function loadAgentHistory(db: AgentDb, projectId: string, limit = 500): Promise<AgentHistory> {
  const rows = await (
    await db.prepare("SELECT * FROM agent_changes WHERE caido_project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?;")
  ).all<Record<string, unknown>>(projectId, limit);
  const changes = rows.map(rowToChange);
  const undoRows = await (
    await db.prepare("SELECT id, undo_of FROM agent_changes WHERE caido_project_id = ? AND undo_of IS NOT NULL;")
  ).all<Record<string, unknown>>(projectId);
  const undone = new Map(undoRows.map((r) => [String(r.undo_of), String(r.id)]));
  for (const c of changes) c.undoneBy = undone.get(c.id) ?? null;
  const pend = await (
    await db.prepare(
      "SELECT (SELECT COUNT(*) FROM checklist_executions WHERE caido_project_id = ? AND review_state = 'pending') + (SELECT COUNT(*) FROM findings WHERE caido_project_id = ? AND review_state = 'pending') AS n;",
    )
  ).get<{ n: number }>(projectId, projectId);
  return { enabled: await isAgentEnabled(db, projectId), changes, pendingReview: Number(pend?.n ?? 0) };
}

// Só marca a versão que o auditor viu: se o SYNAPSE gravou de novo depois, nada muda.
export async function markReviewed(
  db: AgentDb,
  projectId: string,
  kind: "checklist" | "finding",
  id: string,
  seenUpdatedAt: string,
): Promise<boolean> {
  const sql =
    kind === "checklist"
      ? "UPDATE checklist_executions SET review_state = 'reviewed' WHERE caido_project_id = ? AND catalog_item_id = ? AND review_state = 'pending' AND updated_at = ?;"
      : "UPDATE findings SET review_state = 'reviewed' WHERE caido_project_id = ? AND id = ? AND review_state = 'pending' AND updated_at = ?;";
  const res = await (await db.prepare(sql)).run(projectId, id, seenUpdatedAt);
  return res.changes > 0;
}

// Desfazer é ação do auditor. Só vale se o registro ainda está como o SYNAPSE deixou.
export async function undoAgentChange(
  deps: Pick<AgentDeps, "db" | "projectId" | "activeProjectId" | "nowIso" | "newId" | "withWrite">,
  changeId: string,
): Promise<Result<{ message: string }>> {
  const { db, projectId } = deps;
  try {
    return await deps.withWrite(async () => {
      if (deps.activeProjectId() !== projectId) return err("O projeto ativo do Caido mudou. Nada foi desfeito.");
      const r = await (
        await db.prepare("SELECT * FROM agent_changes WHERE id = ? AND caido_project_id = ?;")
      ).get<Record<string, unknown>>(changeId, projectId);
      if (!r) return err("Alteração não encontrada neste projeto.");
      const ch = rowToChange(r);
      if (ch.status !== "applied" || ch.undoOf) return err("Só dá para desfazer alteração gravada pelo SYNAPSE.");
      const already = await (await db.prepare("SELECT id FROM agent_changes WHERE undo_of = ? AND caido_project_id = ?;")).get(changeId, projectId);
      if (already) return err("Esta alteração já foi desfeita.");
      const changedSince = "O registro mudou depois desta alteração. Desfaça antes as alterações mais recentes ou ajuste à mão.";
      let current: unknown = null;
      let restored: unknown = null;
      let message: string;

      if (ch.targetKind === "checklist") {
        const after = ch.after as ChecklistExecution;
        const cur = await loadExecution(db, projectId, ch.targetId);
        if (!cur || cur.updatedAt !== after.updatedAt) return err(changedSince);
        current = cur;
        if (ch.before) {
          await upsertExecution(db, projectId, ch.before as ChecklistExecution);
          restored = ch.before;
          message = "Item da checklist voltou ao valor anterior.";
        } else {
          await (await db.prepare("DELETE FROM checklist_executions WHERE caido_project_id = ? AND catalog_item_id = ?;")).run(projectId, ch.targetId);
          message = "Item da checklist voltou a Pendente.";
        }
      } else if (ch.targetKind === "finding") {
        const after = ch.after as FindingRecord;
        const cur = await loadFinding(db, projectId, ch.targetId);
        if (!cur || cur.updatedAt !== after.updatedAt) return err(changedSince);
        if (cur.caidoFindingId !== after.caidoFindingId) {
          return err("A vulnerabilidade foi marcada nos Findings do Caido depois desta alteração. Ajuste à mão.");
        }
        current = cur;
        if (ch.before) {
          await upsertFinding(db, ch.before as FindingRecord);
          restored = ch.before;
          message = "Vulnerabilidade voltou ao valor anterior.";
        } else {
          await (await db.prepare("DELETE FROM findings WHERE id = ? AND caido_project_id = ?;")).run(ch.targetId, projectId);
          message = "Rascunho de vulnerabilidade removido.";
        }
      } else if (ch.targetKind === "evidence") {
        const needle = `%${JSON.stringify(ch.targetId)}%`;
        const inEx = await (
          await db.prepare("SELECT catalog_item_id FROM checklist_executions WHERE caido_project_id = ? AND linked_evidence_ids_json LIKE ?;")
        ).get(projectId, needle);
        const inF = await (
          await db.prepare("SELECT id FROM findings WHERE caido_project_id = ? AND linked_evidence_ids_json LIKE ?;")
        ).get(projectId, needle);
        if (inEx || inF) return err("A evidência está vinculada a um item ou a uma vulnerabilidade. Remova os vínculos antes de desfazer.");
        const res = await (await db.prepare("DELETE FROM evidences WHERE id = ? AND caido_project_id = ?;")).run(ch.targetId, projectId);
        if (res.changes === 0) return err("A evidência já não existe.");
        current = ch.after;
        message = "Evidência removida.";
      } else if (ch.targetKind === "endpoint") {
        const after = ch.after as { scopeClass: ScopeClass; lastSeenAt?: string };
        const cur = await loadEndpoint(db, projectId, ch.targetId);
        if (!cur || cur.scopeClass !== after.scopeClass) return err(changedSince);
        current = cur;
        if (ch.before) {
          const before = ch.before as { scopeClass: ScopeClass };
          await (await db.prepare("UPDATE endpoints SET scope_class = ? WHERE id = ? AND caido_project_id = ?;")).run(before.scopeClass, ch.targetId, projectId);
          restored = before;
          message = "Escopo do endpoint voltou ao valor anterior.";
        } else {
          // Endpoint incluído pelo SYNAPSE: se o tráfego já passou por ele, fica.
          if (after.lastSeenAt !== undefined && cur.lastSeenAt !== after.lastSeenAt) return err("O endpoint apareceu no tráfego depois de incluído. Ele fica no inventário.");
          await (await db.prepare("DELETE FROM endpoints WHERE id = ? AND caido_project_id = ?;")).run(ch.targetId, projectId);
          message = "Endpoint removido do inventário.";
        }
      } else {
        return err("Esta alteração não tem o que desfazer.");
      }

      await insertChange(db, {
        id: deps.newId("chg"),
        projectId,
        createdAt: deps.nowIso(),
        runId: ch.runId,
        investigationId: ch.investigationId,
        idempotencyKey: `undo:${ch.id}`,
        requestHash: "",
        functionName: "undo",
        op: { status: "applied", message, targetKind: ch.targetKind, targetId: ch.targetId, targetLabel: ch.targetLabel, before: current, after: restored },
        rationale: "Desfeito pelo auditor na tela do plugin.",
        activeTrafficUsed: false,
        consent: null,
        undoOf: ch.id,
      });
      return ok({ message });
    });
  } catch (e) {
    return err(`Falha ao desfazer: ${e instanceof Error ? e.message : String(e)}`);
  }
}
