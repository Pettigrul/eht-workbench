// Operação direta do SYNAPSE (contrato 2.0, seção 11). SQLite em memória, dados sintéticos.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  agentAddEndpoint,
  agentAddEvidence,
  agentSaveFindingDraft,
  agentSetChecklistResult,
  agentSetEndpointScope,
  loadAgentHistory,
  markReviewed,
  setAgentEnabled,
  undoAgentChange,
  type AgentDb,
  type AgentDeps,
} from "../packages/backend/src/agentCore.ts";
import { runMigrations } from "../packages/backend/src/schema.ts";
import {
  AgentChecklistInputSchema,
  AgentFindingInputSchema,
  buildAgentState,
  parseAgentInput,
} from "../packages/shared/src/agent.ts";
import type { AgentOutcome } from "../packages/shared/src/agent.ts";
import type { Result, WorkspaceSnapshot } from "../packages/shared/src/index.ts";
import { evaluateQualityGates } from "../packages/shared/src/index.ts";

const P = "proj-sintetico-a";
const ITEM = "WSTG-v42-INFO-02";
const ITEM2 = "WSTG-v42-INFO-01";

function adapt(db: DatabaseSync): AgentDb {
  return {
    async prepare(sql: string) {
      const st = db.prepare(sql);
      return {
        async run(...p: unknown[]) {
          const r = st.run(...(p as never[]));
          return { changes: Number(r.changes) };
        },
        async get<T extends object = object>(...p: unknown[]) {
          return st.get(...(p as never[])) as T | undefined;
        },
        async all<T extends object = object>(...p: unknown[]) {
          return st.all(...(p as never[])) as T[];
        },
      };
    },
    async exec(sql: string) {
      db.exec(sql);
    },
  };
}

let seq = 0;
async function setup(opts: { enabled?: boolean } = {}): Promise<{ raw: DatabaseSync; deps: AgentDeps & { active: string | null } }> {
  const raw = new DatabaseSync(":memory:");
  const db = adapt(raw);
  await runMigrations(db);
  raw
    .prepare(
      `INSERT INTO engagements (caido_project_id, id, caido_project_name, work_name, system_name, start_date, end_date,
        lead_auditor, reviewer, modality, authorization_ref, classification, methodology_version, hosts_json,
        surfaces_json, profiles_json, updated_at, checklists_json)
       VALUES (?, 'eng-1', 'Projeto sintético', 'Trabalho', 'Sistema', '01/12/2026', '', '', '', 'Graybox', '', '', '',
        '[{"domainOrIp":"app.exemplo.test"}]', '[]', '[{"role":"cliente-comum"}]', 'x', '["web"]');`,
    )
    .run(P);
  if (opts.enabled !== false) await setAgentEnabled(db, P, true);
  let clock = 0;
  const deps: AgentDeps & { active: string | null } = {
    active: P,
    db,
    projectId: P,
    activeProjectId: () => deps.active,
    nowIso: () => new Date(Date.UTC(2026, 11, 14, 12, 0, clock++)).toISOString(),
    newId: (prefix) => `${prefix}-${++seq}`,
    withWrite: (fn) => fn(),
    declaredScope: async () => ["app.exemplo.test"],
    readRequest: async (id) =>
      id === "req-1"
        ? { raw: "GET /conta HTTP/1.1\r\nHost: app.exemplo.test\r\nAuthorization: Bearer abc.def.ghi\r\n\r\n", method: "GET", host: "app.exemplo.test", path: "/conta" }
        : null,
  };
  return { raw, deps };
}

let keyN = 0;
function key(): string {
  keyN += 1;
  return `00000000-0000-4000-8000-${String(keyN).padStart(12, "0")}`;
}

function env(over: Record<string, unknown> = {}) {
  return {
    contractVersion: "2.0" as const,
    caidoProjectId: P,
    runId: "syn-20261214-120000-abcdef",
    investigationId: "inv-0001",
    idempotencyKey: key(),
    activeTrafficUsed: false,
    rationale: "Motivo sintético.",
    ...over,
  };
}

function value(r: Result<AgentOutcome>): AgentOutcome {
  assert.equal(r.kind, "Ok", r.kind === "Error" ? r.error : "");
  return (r as { kind: "Ok"; value: AgentOutcome }).value;
}

const conforme = (over: Record<string, unknown> = {}) => ({
  ...env(),
  item: {
    catalogItemId: ITEM,
    suggestedApplicability: "applicable" as const,
    investigation: { recordStatus: "conforme" as const, validator: null, validatorClassification: null, coversWholeItem: true },
    justification: "Cabeçalhos conferidos nos dois perfis.",
  },
  ...over,
});

function row(raw: DatabaseSync, sql: string, ...p: unknown[]): Record<string, unknown> | undefined {
  return raw.prepare(sql).get(...(p as never[])) as Record<string, unknown> | undefined;
}

test("checklist: grava marcado como SYNAPSE e não revisado, pela tabela 6.6", async () => {
  const { raw, deps } = await setup();
  const out = value(await agentSetChecklistResult(deps, conforme()));
  assert.equal(out.status, "applied");
  const r = row(raw, "SELECT * FROM checklist_executions WHERE catalog_item_id = ?;", ITEM)!;
  assert.equal(r.execution_status, "completed");
  assert.equal(r.outcome, "no_issue_observed");
  assert.equal(r.agent_origin, "synapse");
  assert.equal(r.review_state, "pending");
  assert.equal(r.updated_by, "SYNAPSE");
});

test("checklist: anomalia sem limitations é recusada e fica no registro", async () => {
  const { raw, deps } = await setup();
  const input = conforme({
    item: {
      catalogItemId: ITEM,
      suggestedApplicability: "applicable",
      investigation: { recordStatus: "anomalia", validator: null, validatorClassification: null, coversWholeItem: false },
      justification: "Resposta diferente entre perfis.",
    },
  });
  const out = value(await agentSetChecklistResult(deps, input as never));
  assert.equal(out.status, "refused");
  assert.match(out.message, /limitations é obrigatório/);
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM checklist_executions;")!.n, 0);
  assert.equal(row(raw, "SELECT status FROM agent_changes;")!.status, "refused");
});

test("projeto diferente volta como erro e não grava nada", async () => {
  const { raw, deps } = await setup();
  const r = await agentSetChecklistResult(deps, conforme({ caidoProjectId: "outro-projeto" }));
  assert.equal(r.kind, "Error");
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM agent_changes;")!.n, 0);
});

test("chave desligada recusa e registra", async () => {
  const { raw, deps } = await setup({ enabled: false });
  const out = value(await agentSetChecklistResult(deps, conforme()));
  assert.equal(out.status, "refused");
  assert.match(out.message, /desligado/);
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM checklist_executions;")!.n, 0);
});

test("mesma idempotencyKey não grava de novo", async () => {
  const { raw, deps } = await setup();
  const input = conforme();
  const first = value(await agentSetChecklistResult(deps, input));
  const again = value(await agentSetChecklistResult(deps, input));
  assert.equal(again.status, "replayed");
  assert.equal(again.changeId, first.changeId);
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM agent_changes;")!.n, 1);
});

test("item do auditor só muda com overwriteConsent, que fica no registro", async () => {
  const { raw, deps } = await setup();
  raw
    .prepare(
      `INSERT INTO checklist_executions (caido_project_id, catalog_item_id, applicability, execution_status, outcome,
        justification, limitations, evidence_notes, linked_evidence_ids_json, updated_at, updated_by)
       VALUES (?, ?, 'not_applicable', 'not_started', 'none', 'Sem login no sistema.', '', '', '[]', 'x', 'Auditor');`,
    )
    .run(P, ITEM);
  const blocked = value(await agentSetChecklistResult(deps, conforme()));
  assert.equal(blocked.status, "needs_consent");
  assert.equal((blocked.current as { justification: string }).justification, "Sem login no sistema.");
  assert.equal(row(raw, "SELECT applicability FROM checklist_executions;")!.applicability, "not_applicable");

  const consent = { consentId: "ap-sobrescrita-1", grantedAt: "2026-12-14T12:00:00Z", operatorWords: "pode sobrescrever o INFO-02" };
  const done = value(await agentSetChecklistResult(deps, conforme({ overwriteConsent: consent })));
  assert.equal(done.status, "applied");
  const ch = row(raw, "SELECT consent_json, before_json FROM agent_changes WHERE id = ?;", done.changeId)!;
  assert.equal(JSON.parse(String(ch.consent_json)).consentId, "ap-sobrescrita-1");
  assert.equal(JSON.parse(String(ch.before_json)).justification, "Sem login no sistema.");
});

test("item do SYNAPSE ainda não revisado pode ser atualizado; depois de revisado, não", async () => {
  const { deps } = await setup();
  value(await agentSetChecklistResult(deps, conforme()));
  assert.equal(value(await agentSetChecklistResult(deps, conforme())).status, "applied");
  const cur = await deps.db.prepare("SELECT updated_at FROM checklist_executions WHERE catalog_item_id = ?;");
  const updatedAt = String((await cur.get<{ updated_at: string }>(ITEM))!.updated_at);
  assert.equal(await markReviewed(deps.db, P, "checklist", ITEM, "versão antiga"), false);
  assert.equal(await markReviewed(deps.db, P, "checklist", ITEM, updatedAt), true);
  assert.equal(value(await agentSetChecklistResult(deps, conforme())).status, "needs_consent");
});

test("vulnerabilidade nasce Rascunho, sem referência do apontamento, com nota CVSS calculada", async () => {
  const { raw, deps } = await setup();
  const ev = value(await agentAddEvidence(deps, { ...env(), evidence: { source: "caido_request", caidoRequestId: "req-1" } }));
  assert.equal(ev.status, "applied");
  const out = value(
    await agentSaveFindingDraft(deps, {
      ...env(),
      finding: {
        title: "Acesso a conta de outro cliente",
        description: "Descrição sintética.",
        impact: "Impacto sintético.",
        recommendation: "Recomendação sintética.",
        suggestedCriticality: "Alta",
        cwe: "CWE-639",
        cvssVector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
        evidenceIds: [ev.targetId!],
      },
    }),
  );
  assert.equal(out.status, "applied");
  const f = row(raw, "SELECT * FROM findings WHERE id = ?;", out.targetId)!;
  assert.equal(f.status, "Rascunho");
  assert.equal(f.audit_issue_ref, "");
  assert.equal(f.cvss_score, "6.5");
  assert.equal(f.review_state, "pending");
  const evRow = row(raw, "SELECT sanitized_text, agent_origin, captured_by FROM evidences WHERE id = ?;", ev.targetId)!;
  assert.equal(evRow.agent_origin, "synapse");
  assert.equal(evRow.captured_by, "SYNAPSE");
  assert.doesNotMatch(String(evRow.sanitized_text), /abc\.def\.ghi/);
});

test("pedido com chave de decisão é recusado antes do esquema", () => {
  const r = parseAgentInput(AgentFindingInputSchema, { ...env(), finding: { status: "Confirmada" } });
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /decisão é só do auditor/);
  const extra = parseAgentInput(AgentChecklistInputSchema, { ...conforme(), auditIssueRef: "AP-1" });
  assert.equal(extra.ok, false);
});

test("texto passa pela limpeza: caractere bidirecional some", () => {
  const r = parseAgentInput(AgentChecklistInputSchema, conforme({ evidenceNotes: "ok‮abc" }));
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.evidenceNotes, "okabc");
    assert.equal(r.removedChars, 1);
  }
});

test("vulnerabilidade sem evidência do projeto é recusada", async () => {
  const { deps } = await setup();
  const out = value(
    await agentSaveFindingDraft(deps, {
      ...env(),
      finding: {
        title: "T",
        description: "D",
        impact: "I",
        recommendation: "R",
        suggestedCriticality: "Baixa",
        evidenceIds: ["ev-inexistente"],
      },
    }),
  );
  assert.equal(out.status, "refused");
});

test("endpoint: entra pelo escopo declarado; mudar classificação feita pede autorização", async () => {
  const { raw, deps } = await setup();
  const add = value(
    await agentAddEndpoint(deps, { ...env(), endpoint: { scheme: "https", host: "app.exemplo.test", method: "GET", path: "/api/contas/123", observedVia: "caido_replay" } }),
  );
  assert.equal(add.status, "applied");
  assert.equal(row(raw, "SELECT scope_class FROM endpoints WHERE id = ?;", add.targetId)!.scope_class, "authorized");
  const dup = value(
    await agentAddEndpoint(deps, { ...env(), endpoint: { scheme: "https", host: "app.exemplo.test", method: "GET", path: "/api/contas/123", observedVia: "browser" } }),
  );
  assert.equal(dup.status, "unchanged");
  const ask = value(await agentSetEndpointScope(deps, { ...env(), endpointId: add.targetId!, scopeClass: "excluded" }));
  assert.equal(ask.status, "needs_consent");
  assert.deepEqual(ask.current, { scopeClass: "authorized" });

  const other = value(
    await agentAddEndpoint(deps, { ...env(), endpoint: { scheme: "https", host: "cdn.terceiro.test", method: "GET", path: "/x.js", observedVia: "javascript" } }),
  );
  assert.equal(row(raw, "SELECT scope_class FROM endpoints WHERE id = ?;", other.targetId)!.scope_class, "pending");
  const set = value(await agentSetEndpointScope(deps, { ...env(), endpointId: other.targetId!, scopeClass: "dependency" }));
  assert.equal(set.status, "applied");
});

test("desfazer volta ao valor anterior e grava linha nova; não desfaz duas vezes", async () => {
  const { raw, deps } = await setup();
  const out = value(await agentSetChecklistResult(deps, conforme()));
  const u = await undoAgentChange(deps, out.changeId!);
  assert.equal(u.kind, "Ok");
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM checklist_executions;")!.n, 0);
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM agent_changes;")!.n, 2);
  assert.equal((await undoAgentChange(deps, out.changeId!)).kind, "Error");
  const hist = await loadAgentHistory(deps.db, P);
  assert.equal(hist.changes.find((c) => c.id === out.changeId)!.undoneBy !== null, true);
});

test("desfazer recusa quando o auditor mexeu depois", async () => {
  const { raw, deps } = await setup();
  const out = value(await agentSetChecklistResult(deps, conforme()));
  raw.prepare("UPDATE checklist_executions SET updated_at = 'depois', review_state = 'reviewed';").run();
  const u = await undoAgentChange(deps, out.changeId!);
  assert.equal(u.kind, "Error");
});

test("estado para o SYNAPSE não leva texto de evidência nem descrição", () => {
  const snap = {
    schemaVersion: "1.3",
    activeProjectId: P,
    activeProjectName: "Projeto",
    auditorName: "",
    syncStatus: null,
    engagement: null,
    endpoints: [],
    queue: [],
    evidences: [
      { id: "ev-1", caidoProjectId: P, title: "t", caption: "", originType: "manual", caidoRequestId: null, profileName: "", sanitizedText: "SEGREDO", sanitizedSha256: "h", redactionsCount: 0, capturedBy: "", capturedAt: "x", agentOrigin: "" },
    ],
    executions: [],
    findings: [],
  } as unknown as WorkspaceSnapshot;
  const st = buildAgentState(snap, true);
  assert.doesNotMatch(JSON.stringify(st), /SEGREDO/);
  assert.equal(st.checklist.length > 0, true);
});

test("conferência pré-entrega avisa itens do SYNAPSE não revisados", () => {
  const snap = {
    schemaVersion: "1.3",
    activeProjectId: P,
    activeProjectName: "Projeto",
    auditorName: "",
    syncStatus: null,
    engagement: null,
    endpoints: [],
    queue: [],
    evidences: [],
    executions: [
      { catalogItemId: ITEM, applicability: "applicable", executionStatus: "completed", outcome: "no_issue_observed", justification: "j", limitations: "", evidenceNotes: "", linkedEvidenceIds: [], updatedAt: "x", updatedBy: "SYNAPSE", agentOrigin: "synapse", reviewState: "pending" },
      { catalogItemId: ITEM2, applicability: "applicable", executionStatus: "completed", outcome: "no_issue_observed", justification: "j", limitations: "", evidenceNotes: "", linkedEvidenceIds: [], updatedAt: "x", updatedBy: "SYNAPSE", agentOrigin: "synapse", reviewState: "reviewed" },
    ],
    findings: [],
  } as unknown as WorkspaceSnapshot;
  const w = evaluateQualityGates(snap);
  assert.equal(w[0]!.section, "SYNAPSE");
  assert.match(w[0]!.message, /1 item da checklist/);
});

test("projeto trocado enquanto o pedido esperava: erro e nada gravado", async () => {
  const { raw, deps } = await setup();
  deps.active = "outro-projeto";
  const r = await agentSetChecklistResult(deps, conforme());
  assert.equal(r.kind, "Error");
  assert.equal(row(raw, "SELECT COUNT(*) AS n FROM agent_changes;")!.n, 0);
});

test("mesma idempotencyKey com outro pedido volta erro", async () => {
  const { deps } = await setup();
  const input = conforme();
  value(await agentSetChecklistResult(deps, input));
  const other = await agentSetChecklistResult(deps, { ...input, evidenceNotes: "outra coisa" });
  assert.equal(other.kind, "Error");
});

test("repetir chave de needs_consent devolve o valor atual de novo", async () => {
  const { raw, deps } = await setup();
  raw
    .prepare(
      `INSERT INTO checklist_executions (caido_project_id, catalog_item_id, applicability, execution_status, outcome,
        justification, limitations, evidence_notes, linked_evidence_ids_json, updated_at, updated_by)
       VALUES (?, ?, 'not_applicable', 'not_started', 'none', 'Feito à mão.', '', '', '[]', 'x', 'Auditor');`,
    )
    .run(P, ITEM);
  const input = conforme();
  const a = value(await agentSetChecklistResult(deps, input));
  const b = value(await agentSetChecklistResult(deps, input));
  assert.equal(b.status, "needs_consent");
  assert.equal((b.current as { justification: string }).justification, (a.current as { justification: string }).justification);
});

test("marcar como Autorizado sempre pede autorização, mesmo de Pendente", async () => {
  const { deps } = await setup();
  const add = value(
    await agentAddEndpoint(deps, { ...env(), endpoint: { scheme: "https", host: "fora.exemplo.test", method: "GET", path: "/", observedVia: "browser" } }),
  );
  const ask = value(await agentSetEndpointScope(deps, { ...env(), endpointId: add.targetId!, scopeClass: "authorized" }));
  assert.equal(ask.status, "needs_consent");
  const consent = { consentId: "ap-escopo-1", grantedAt: "2026-12-14T12:00:00Z", operatorWords: "pode autorizar esse host" };
  const done = value(await agentSetEndpointScope(deps, { ...env(), endpointId: add.targetId!, scopeClass: "authorized", overwriteConsent: consent }));
  assert.equal(done.status, "applied");
  const hist = await loadAgentHistory(deps.db, P);
  assert.equal(hist.changes.find((c) => c.id === done.changeId)!.consent?.consentId, "ap-escopo-1");
});

test("vulnerabilidade confirmada não muda pelo SYNAPSE, nem com autorização", async () => {
  const { raw, deps } = await setup();
  const ev = value(await agentAddEvidence(deps, { ...env(), evidence: { source: "text", textOrigin: "browser", title: "Tela", text: "conteúdo" } }));
  raw
    .prepare(
      `INSERT INTO findings (id, caido_project_id, sequence_no, audit_issue_ref, title, owasp_classification, cwe,
        criticality, cvss_score, cvss_vector, status, description, impact, recommendation, affected_assets,
        linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at, analyst_note)
       VALUES ('fnd-x', ?, 1, 'AP-9', 'Achado', '', '', 'Alta', '', '', 'Confirmada', 'd', 'i', 'r', '', '[]', '[]', NULL, 'x', 'nota interna');`,
    )
    .run(P);
  const consent = { consentId: "ap-1", grantedAt: "2026-12-14T12:00:00Z", operatorWords: "pode" };
  const out = value(
    await agentSaveFindingDraft(deps, {
      ...env({ overwriteConsent: consent }),
      findingId: "fnd-x",
      finding: { title: "T", description: "D", impact: "I", recommendation: "R", suggestedCriticality: "Baixa", evidenceIds: [ev.targetId!] },
    }),
  );
  assert.equal(out.status, "refused");
  assert.equal(row(raw, "SELECT status FROM findings WHERE id = 'fnd-x';")!.status, "Confirmada");
});

test("needs_consent de vulnerabilidade não devolve nota do analista nem referência interna", async () => {
  const { raw, deps } = await setup();
  const ev = value(await agentAddEvidence(deps, { ...env(), evidence: { source: "text", textOrigin: "other", title: "Tela", text: "conteúdo" } }));
  raw
    .prepare(
      `INSERT INTO findings (id, caido_project_id, sequence_no, audit_issue_ref, title, owasp_classification, cwe,
        criticality, cvss_score, cvss_vector, status, description, impact, recommendation, affected_assets,
        linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at, analyst_note)
       VALUES ('fnd-y', ?, 1, 'AP-9', 'Achado', '', '', 'Alta', '', '', 'Rascunho', 'd', 'i', 'r', '', '[]', '[]', NULL, 'x', 'nota interna');`,
    )
    .run(P);
  const out = value(
    await agentSaveFindingDraft(deps, {
      ...env(),
      findingId: "fnd-y",
      finding: { title: "T", description: "D", impact: "I", recommendation: "R", suggestedCriticality: "Baixa", evidenceIds: [ev.targetId!] },
    }),
  );
  assert.equal(out.status, "needs_consent");
  assert.doesNotMatch(JSON.stringify(out.current), /nota interna|AP-9/);
});
