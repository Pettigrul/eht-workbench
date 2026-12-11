// Regressão de P0-2 (sanitização) e P1-5 (coerência e conferências). Dados 100% sintéticos.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  evaluateQualityGates,
  normalizeExecution,
  sanitizeHttpText,
  truncateWithMarker,
  type ChecklistExecution,
  type WorkspaceSnapshot,
} from "../packages/shared/src/index.ts";

const RAW = [
  "POST /login?next=/home&access_token=abc123def456ghi&page=2 HTTP/1.1",
  "Host: app.exemplo.test",
  "Cookie: SESSIONID=s3cr3tvalue; theme=dark",
  "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEFghiJKL",
  "X-Custom-Token: tok_live_9f8e7d6c5b4a",
  "",
  "username=joao&password=Hunter2%21&client_secret=cs_abc_123&amount=1702300000000",
  "",
  "HTTP/1.1 200 OK",
  "Set-Cookie: sid=zz99yy88; Path=/; HttpOnly; SameSite=Lax",
  "",
  '{"email":"joao.silva@exemplo.test","doc":"52998224725","phone":"11987654321","cnpj":"11.222.333/0001-81",' +
    '"card":"4111 1111 1111 1111","refresh_token":"rt_abcdef","ts":1702300000000,"jwt_cut":"eyJhbGciOiJSUzI1NiIsInR5cCI6"}',
].join("\r\n");

test("sanitização oculta segredos e dados pessoais conhecidos", () => {
  const r = sanitizeHttpText(RAW, "proj");
  for (const secret of [
    "abc123def456ghi",
    "s3cr3tvalue",
    "eyJhbGciOiJIUzI1NiJ9",
    "tok_live_9f8e7d6c5b4a",
    "Hunter2",
    "cs_abc_123",
    "zz99yy88",
    "joao.silva@exemplo.test",
    "52998224725",
    "11.222.333/0001-81",
    "4111 1111 1111 1111",
    "rt_abcdef",
    "eyJhbGciOiJSUzI1NiIsInR5cCI6",
  ]) {
    assert.ok(!r.sanitized.includes(secret), `deveria ocultar ${secret}`);
  }
  assert.ok(r.redactionsCount >= 13);
});

test("sanitização preserva o que é evidência e não é segredo", () => {
  const r = sanitizeHttpText(RAW, "proj");
  assert.ok(r.sanitized.includes("Host: app.exemplo.test"));
  assert.ok(r.sanitized.includes("Path=/; HttpOnly; SameSite=Lax"), "atributos do cookie ficam visíveis");
  assert.ok(r.sanitized.includes("Cookie: SESSIONID=[OCULTADO"), "nome do cookie fica visível");
  assert.ok(r.sanitized.includes("11987654321"), "telefone com 11 dígitos não é tratado como CPF");
  assert.ok(r.sanitized.includes("1702300000000"), "carimbo de tempo não é tratado como cartão");
  assert.ok(r.sanitized.includes("page=2"));
});

test("sanitizar de novo um texto já sanitizado não muda nada", () => {
  const once = sanitizeHttpText(RAW, "proj");
  const twice = sanitizeHttpText(once.sanitized, "proj");
  assert.equal(twice.sanitized, once.sanitized);
  assert.equal(twice.redactionsCount, 0);
});

test("texto revisado com segredo colado volta a ser sanitizado", () => {
  const once = sanitizeHttpText(RAW, "proj");
  const edited = `${once.sanitized}\r\napi_key=chave-colada-depois-123`;
  const again = sanitizeHttpText(edited, "proj");
  assert.ok(!again.sanitized.includes("chave-colada-depois-123"));
  assert.equal(again.redactionsCount, 1);
});

test("corte da captura deixa marcador visível", () => {
  const t = truncateWithMarker("x".repeat(120), 100);
  assert.equal(t.truncated, true);
  assert.match(t.text, /\[TRUNCADO: 20 caractere\(s\) omitido\(s\) da captura\]$/);
  assert.equal(truncateWithMarker("curto", 100).truncated, false);
});

const base: ChecklistExecution = {
  catalogItemId: "WSTG-INFO-01",
  applicability: "to_evaluate",
  executionStatus: "not_started",
  outcome: "none",
  justification: "",
  limitations: "",
  evidenceNotes: "",
  linkedEvidenceIds: [],
  updatedAt: "",
  updatedBy: "",
};

test("coerência: estados contraditórios são recusados", () => {
  assert.equal(normalizeExecution({ ...base, applicability: "not_applicable", outcome: "issue_found" }).ok, false);
  assert.equal(normalizeExecution({ ...base, applicability: "applicable", outcome: "no_issue_observed" }).ok, false);
  assert.equal(normalizeExecution({ ...base, applicability: "applicable", executionStatus: "completed" }).ok, false);
});

test("coerência: atalhos da tela continuam válidos", () => {
  assert.equal(normalizeExecution({ ...base, applicability: "not_applicable", executionStatus: "completed" }).ok, true);
  assert.equal(normalizeExecution({ ...base, applicability: "out_of_scope", executionStatus: "completed" }).ok, true);
  assert.equal(
    normalizeExecution({ ...base, applicability: "applicable", executionStatus: "completed", outcome: "issue_found" }).ok,
    true,
  );
});

test("coerência: item a avaliar com execução iniciada passa a aplicável", () => {
  const r = normalizeExecution({ ...base, executionStatus: "completed", outcome: "no_issue_observed" });
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.value.applicability, "applicable");
});

function snap(partial: Partial<WorkspaceSnapshot>): WorkspaceSnapshot {
  return {
    schemaVersion: "1.1",
    activeProjectId: "p",
    activeProjectName: "p",
    auditorName: "Auditor Sintético",
    syncStatus: null,
    engagement: null,
    endpoints: [],
    queue: [],
    evidences: [],
    executions: [],
    findings: [],
    ...partial,
  };
}

test("conferências: falha sem vulnerabilidade, bloqueio sem limitação e vínculo órfão", () => {
  const warnings = evaluateQualityGates(
    snap({
      executions: [
        { ...base, catalogItemId: "WSTG-ATHZ-04", applicability: "applicable", executionStatus: "completed", outcome: "issue_found" },
        { ...base, catalogItemId: "WSTG-ATHN-01", applicability: "applicable", executionStatus: "blocked" },
        { ...base, catalogItemId: "WSTG-INFO-02", linkedEvidenceIds: ["ev-que-nao-existe"] },
      ],
    }),
  ).map((w) => w.message);
  assert.ok(warnings.some((m) => m.includes("falha identificada sem vulnerabilidade")));
  assert.ok(warnings.some((m) => m.includes("sem a limitação descrita")));
  assert.ok(warnings.some((m) => m.includes("vínculo(s) apontam")));
});

test("conferências: autoria não declarada gera aviso", () => {
  const warnings = evaluateQualityGates(snap({ auditorName: "" })).map((w) => w.section);
  assert.ok(warnings.includes("Autoria"));
});

test("sanitização cobre fragmento de URL, JSON escapado, JSON em URL, atributo XML e CDATA", () => {
  const casos = [
    "Location: https://app.exemplo.test/cb#access_token=opacoABC123xyz&token_type=bearer",
    '{"body":"{\\"password\\":\\"segredo-escapado\\"}"}',
    "data=%7B%22password%22%3A%22segredo-url%22%7D",
    '<login password="segredo-atributo" user="ana"/>',
    "<senha><![CDATA[segredo-cdata]]></senha>",
  ];
  for (const c of casos) {
    const r = sanitizeHttpText(c, "teste");
    assert.ok(r.redactionsCount >= 1, `nada ocultado em: ${c}`);
    assert.doesNotMatch(r.sanitized, /opacoABC123xyz|segredo-/, `segredo à mostra em: ${r.sanitized}`);
    assert.equal(sanitizeHttpText(r.sanitized, "teste").sanitized, r.sanitized, "idempotente");
  }
});
