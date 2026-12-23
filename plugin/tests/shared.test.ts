// Regressão de P0-2 (sanitização) e P1-5 (coerência e conferências). Dados 100% sintéticos.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  declaredScopePatterns,
  analyzeJavaScript,
  evaluateQualityGates,
  isJavaScriptResponse,
  maskSecret,
  extractOpenApiOperations,
  hostInDeclaredScope,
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
  assert.match(t.text, /\[TRUNCADO: 20 caracteres omitidos da captura\]$/);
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
  assert.ok(warnings.some((m) => m.includes("para evidência ou teste que não existe mais")));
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

test("escopo declarado: host exato e curinga de subdomínio", () => {
  const patterns = declaredScopePatterns({
    hosts: [{ domainOrIp: "https://app.exemplo.test/login" }, { domainOrIp: "*.api.exemplo.test" }, { domainOrIp: "10.0.0.5:8443" }],
    surfaces: [
      { applicable: "Sim", specificScope: "portal.exemplo.test, /caminho" },
      { applicable: "Não", specificScope: "fora.exemplo.test" },
    ],
  });
  assert.ok(hostInDeclaredScope("app.exemplo.test", patterns));
  assert.ok(hostInDeclaredScope("APP.exemplo.test:443", patterns));
  assert.ok(hostInDeclaredScope("v1.api.exemplo.test", patterns));
  assert.ok(hostInDeclaredScope("10.0.0.5", patterns));
  assert.ok(hostInDeclaredScope("portal.exemplo.test", patterns));
  assert.ok(!hostInDeclaredScope("api.exemplo.test", patterns), "curinga não cobre o domínio-base");
  assert.ok(!hostInDeclaredScope("outro.app.exemplo.test", patterns), "host exato não cobre subdomínio");
  assert.ok(!hostInDeclaredScope("fora.exemplo.test", patterns), "superfície não aplicável fica fora");
  assert.ok(!hostInDeclaredScope("app.exemplo.test.atacante.test", patterns));
});

test("OpenAPI 3: servidores com variável, caminho-base e parâmetro viram rotas do inventário", () => {
  const r = extractOpenApiOperations({
    openapi: "3.0.3",
    info: { title: "API sintética", version: "1.0" },
    servers: [
      { url: "https://{ambiente}.exemplo.test/v1", variables: { ambiente: { default: "api" } } },
      { url: "/relativo" },
    ],
    paths: {
      "/contratos/{contratoId}": { get: { summary: "Detalhe" }, delete: {} },
      "/saude": { get: {} },
    },
  });
  assert.equal(r.specKind, "openapi3");
  assert.ok(r.hasRelativeServer);
  const abs = r.operations.filter((o) => o.host);
  assert.deepEqual(
    abs.map((o) => `${o.method} ${o.scheme}://${o.host}:${o.port}${o.path}`).sort(),
    [
      "DELETE https://api.exemplo.test:443/v1/contratos/{id}",
      "GET https://api.exemplo.test:443/v1/contratos/{id}",
      "GET https://api.exemplo.test:443/v1/saude",
    ],
  );
  assert.ok(r.operations.some((o) => !o.host && o.path === "/relativo/saude"));
});

test("Swagger 2.0: host, basePath e esquemas", () => {
  const r = extractOpenApiOperations({
    swagger: "2.0",
    host: "legado.exemplo.test:8443",
    basePath: "/api",
    schemes: ["https"],
    paths: { "/clientes": { post: {} } },
  });
  assert.deepEqual(r.operations, [
    { method: "POST", scheme: "https", host: "legado.exemplo.test", port: 8443, path: "/api/clientes", summary: "" },
  ]);
});

test("arquivo que não é OpenAPI é recusado com mensagem clara", () => {
  assert.throws(() => extractOpenApiOperations({ nome: "qualquer" }), /OpenAPI 3.x nem Swagger 2.0/);
});

test("JavaScript: rotas, método inferido, URL absoluta, segredo mascarado e source map", () => {
  const js = [
    'var a="/api/v1/contratos";axios.post("/api/v2/pagamentos",{});',
    "const u=`/api/v1/usuarios/${uid}/perfil`; var img=\"/static/logo.png\"; var root=\"/\";",
    'var api="https://api.exemplo.test/v1/saldo"; r({url:"/auth/token",method:"POST"});',
    'var k="AKIAABCDEFGHIJKLMNOP"; var apiKey="valor_sintetico_123456"; var t={token:"YOUR_TOKEN"};',
    "//# sourceMappingURL=app.min.js.map",
  ].join("\n");
  const r = analyzeJavaScript(js);
  const rotas = r.endpoints.map((e) => `${e.method} ${e.host}${e.path}`);
  assert.ok(rotas.includes("ANY /api/v1/contratos"));
  assert.ok(rotas.includes("POST /api/v2/pagamentos"));
  assert.ok(rotas.includes("ANY /api/v1/usuarios/{id}/perfil"));
  assert.ok(rotas.includes("ANY api.exemplo.test/v1/saldo"));
  assert.ok(rotas.includes("POST /auth/token"));
  assert.ok(!rotas.some((x) => x.includes("logo.png")), "estático fica fora");
  assert.deepEqual(r.secrets.map((s) => s.kind).sort(), ["Atribuição de segredo", "Chave AWS"]);
  assert.ok(!JSON.stringify(r.secrets).includes("AKIAABCDEFGHIJKLMNOP"), "segredo nunca em claro");
  assert.ok(!JSON.stringify(r.secrets).includes("valor_sintetico_123456"));
  assert.equal(r.sourceMapUrl, "app.min.js.map");
  assert.ok(isJavaScriptResponse("/static/app.js?v=3", undefined));
  assert.ok(isJavaScriptResponse("/bundle", "application/javascript; charset=utf-8"));
  assert.ok(!isJavaScriptResponse("/api/dados", "application/json"));
});

test("JavaScript: segredo curto não deixa caractere visível e segredo em caminho não vai para a rota", () => {
  assert.equal(maskSecret("Zq7xKp2Lm"), "oculto (9 caracteres)");
  assert.ok(!maskSecret("ghp_" + "a".repeat(36)).includes("a".repeat(5)));
  const r = analyzeJavaScript(
    'var a="https://app.exemplo.test/api/hook/AKIAABCDEFGHIJKLMNOP/run"; var b="/api/t/ghp_' + "b".repeat(36) + '/x"; var s={senha:"Zq7xKp2Lm"};',
  );
  const tudo = JSON.stringify(r);
  assert.ok(!tudo.includes("AKIAABCDEFGHIJKLMNOP"), "chave AWS não pode sobrar em rota");
  assert.ok(!tudo.includes("b".repeat(36)), "token não pode sobrar em rota");
  assert.ok(!tudo.includes("Zq7x"), "nada do valor curto aparece");
  assert.ok(r.endpoints.some((e) => e.path === "/api/hook/{segredo}/run"));
});

test("escopo declarado: vários hosts no mesmo campo e exclusão em texto livre", () => {
  const p = declaredScopePatterns({
    hosts: [{ domainOrIp: "app.exemplo.test, api.exemplo.test" }],
    surfaces: [{ applicable: "Sim", specificScope: "portal.exemplo.test, tudo exceto admin.outro.test." }],
  });
  assert.ok(hostInDeclaredScope("app.exemplo.test", p));
  assert.ok(hostInDeclaredScope("api.exemplo.test", p));
  assert.ok(hostInDeclaredScope("portal.exemplo.test", p));
  assert.ok(!hostInDeclaredScope("admin.outro.test", p), "o que vem depois de 'exceto' não é escopo");
});

test("OpenAPI: servidor sem esquema e servidor com credenciais embutidas", () => {
  const r = extractOpenApiOperations({
    openapi: "3.1.0",
    servers: [{ url: "//api.exemplo.test/v1" }, { url: "https://usuario:senha@cred.exemplo.test" }],
    paths: { "/x": { get: {} } },
  });
  const ops = r.operations.map((o) => `${o.host}${o.path}`).sort();
  assert.deepEqual(ops, ["api.exemplo.test/v1/x", "cred.exemplo.test/x"]);
  assert.ok(!JSON.stringify(r).includes("senha"));
});

test("host digitado com ou sem protocolo, porta e caminho", async () => {
  const { parseHostInput, resolveHostInput } = await import("../packages/shared/src/index.ts");
  assert.deepEqual(parseHostInput(" App.Exemplo.test "), { host: "app.exemplo.test", scheme: null, port: null, path: null });
  assert.deepEqual(parseHostInput("https://app.exemplo.test/"), { host: "app.exemplo.test", scheme: "https", port: null, path: null });
  assert.deepEqual(parseHostInput("http://app.exemplo.test:8080/api/v1?x=1"), {
    host: "app.exemplo.test",
    scheme: "http",
    port: 8080,
    path: "/api/v1",
  });
  assert.deepEqual(parseHostInput("https://user:senha@[::1]:8443"), { host: "[::1]", scheme: "https", port: 8443, path: null });
  const known = [
    { host: "app.exemplo.test", scheme: "http", port: 8080, hitCount: 9 },
    { host: "app.exemplo.test", scheme: "https", port: 443, hitCount: 1 },
  ];
  // Sem protocolo nem porta: segue o que o tráfego mais mostrou para o host.
  assert.deepEqual(resolveHostInput(parseHostInput("app.exemplo.test"), known), { host: "app.exemplo.test", scheme: "http", port: 8080 });
  // Escrito vale mais que o visto.
  assert.deepEqual(resolveHostInput(parseHostInput("https://app.exemplo.test"), known), {
    host: "app.exemplo.test",
    scheme: "https",
    port: 443,
  });
  assert.deepEqual(resolveHostInput(parseHostInput("novo.exemplo.test"), known), { host: "novo.exemplo.test", scheme: "https", port: 443 });
  assert.deepEqual(resolveHostInput(parseHostInput("novo.exemplo.test:80"), []), { host: "novo.exemplo.test", scheme: "http", port: 80 });
});

test("situação OK, NOK, N/A e OOS e registro parcial de versão anterior", async () => {
  const { CHECKLIST_SITUATIONS, applySituation, situationOf, deriveSpreadsheetStatus, normalizeExecution } = await import(
    "../packages/shared/src/index.ts"
  );
  assert.deepEqual([...CHECKLIST_SITUATIONS], ["Pendente", "OK", "NOK", "N/A", "OOS"]);
  for (const st of CHECKLIST_SITUATIONS) {
    const ex = applySituation({ ...base }, st);
    assert.equal(situationOf(ex), st, st);
    assert.equal(deriveSpreadsheetStatus(ex), st, st);
    assert.ok(normalizeExecution(ex).ok, `combinação recusada: ${st}`);
  }
  // Registro antigo em andamento ou bloqueado aparece como Parcial e vira OK ao escolher OK.
  const bloqueado: ChecklistExecution = { ...base, applicability: "applicable", executionStatus: "blocked", outcome: "none" };
  assert.equal(situationOf(bloqueado), "Parcial");
  assert.equal(situationOf(applySituation(bloqueado, "OK")), "OK");
  // NOK achado no meio da execução continua como estava ao escolher NOK de novo.
  const antigo: ChecklistExecution = { ...base, applicability: "applicable", executionStatus: "partial", outcome: "issue_found" };
  assert.deepEqual(applySituation(antigo, "NOK"), antigo);
});

test("checklists Web e API escolhem os itens do catálogo", async () => {
  const { catalogItemsFor } = await import("../packages/shared/src/index.ts");
  const web = catalogItemsFor(["web"]);
  const api = catalogItemsFor(["api"]);
  assert.equal(web.length, 97);
  assert.ok(api.every((i) => i.platform === "api" || i.code.startsWith("WSTG-")));
  assert.equal(api.filter((i) => i.platform === "api").length, 10);
  assert.ok(!api.some((i) => i.code === "WSTG-CLNT-01"), "XSS em DOM fica só na Web");
  assert.ok(api.some((i) => i.code === "WSTG-ATHZ-04"), "IDOR vale para API");
  assert.equal(catalogItemsFor(["web", "api"]).length, 107);
  assert.equal(catalogItemsFor([]).length, 107, "lista vazia volta ao padrão");
});

test("confirmar vulnerabilidade exige os campos do relatório", async () => {
  const { findingConfirmationProblems } = await import("../packages/shared/src/index.ts");
  const rascunho = {
    id: "f1",
    caidoProjectId: "p",
    sequenceNo: 1,
    auditIssueRef: "",
    title: "Acesso a contrato de outro cliente",
    owaspClassification: "",
    cwe: "",
    criticality: "A definir" as const,
    cvssScore: "",
    cvssVector: "",
    status: "Rascunho" as const,
    description: "",
    impact: "",
    recommendation: "",
    affectedAssets: "",
    analystNote: "Troquei o id do contrato com o perfil Cliente e vi dados de outro cliente.",
    linkedTestIds: [],
    linkedEvidenceIds: ["ev-1"],
    caidoFindingId: null,
    updatedAt: "",
    updatedBy: "",
  };
  assert.deepEqual(findingConfirmationProblems(rascunho), [], "rascunho não exige nada além do formulário rápido");
  const faltas = findingConfirmationProblems({ ...rascunho, status: "Confirmada" });
  assert.deepEqual(faltas, ["criticidade", "classificação OWASP", "descrição técnica", "impacto", "recomendação", "endpoint ou ativo afetado"]);
  const completa = {
    ...rascunho,
    status: "Confirmada" as const,
    criticality: "Alta" as const,
    owaspClassification: "A01:2025 - Broken Access Control",
    description: "d",
    impact: "i",
    recommendation: "r",
    affectedAssets: "GET https://app.exemplo.test/api/v1/contratos/{id}",
  };
  assert.deepEqual(findingConfirmationProblems(completa), []);
});

test("situação repara combinação inconsistente gravada por versão antiga", async () => {
  const { applySituation, normalizeExecution, situationOf } = await import("../packages/shared/src/index.ts");
  const ruins: ChecklistExecution[] = [
    { ...base, applicability: "applicable", executionStatus: "not_started", outcome: "issue_found" },
    { ...base, applicability: "not_applicable", executionStatus: "not_started", outcome: "issue_found" },
    { ...base, applicability: "applicable", executionStatus: "completed", outcome: "none" },
  ];
  for (const ex of ruins) {
    assert.equal(normalizeExecution(ex).ok, false);
    const fixed = applySituation(ex, situationOf(ex));
    assert.ok(normalizeExecution(fixed).ok, `continua inconsistente: ${JSON.stringify(ex)}`);
  }
});

test("conferências contam só os itens das checklists escolhidas", async () => {
  const engagement = {
    id: "e",
    caidoProjectId: "p",
    caidoProjectName: "p",
    workName: "Trabalho sintético",
    systemName: "Sistema sintético",
    startDate: "",
    endDate: "",
    leadAuditor: "Auditor Sintético",
    reviewer: "",
    modality: "Graybox" as const,
    authorizationRef: "",
    classification: "INTERNO" as const,
    methodologyVersion: "",
    hosts: [],
    surfaces: [],
    profiles: [],
    reportStatus: "Rascunho" as const,
    checklists: ["api" as const],
    updatedAt: "",
  };
  const executions: ChecklistExecution[] = [
    // XSS em DOM é só da Web: não deve gerar aviso num trabalho só de API.
    { ...base, catalogItemId: "WSTG-v42-CLNT-01", applicability: "applicable", executionStatus: "completed", outcome: "issue_found" },
  ];
  const soApi = evaluateQualityGates(snap({ engagement, executions })).map((w) => w.message);
  assert.ok(!soApi.some((m) => m.includes("falha identificada sem vulnerabilidade")));
  const ambas = evaluateQualityGates(snap({ executions })).map((w) => w.message);
  assert.ok(ambas.some((m) => m.includes("falha identificada sem vulnerabilidade")));
});

test("vulnerabilidade confirmada com detalhes faltando aparece na conferência", () => {
  const confirmada = {
    id: "f1",
    caidoProjectId: "p",
    sequenceNo: 1,
    auditIssueRef: "",
    title: "Acesso a contrato de outro cliente",
    owaspClassification: "",
    cwe: "",
    criticality: "Alta" as const,
    cvssScore: "",
    cvssVector: "",
    status: "Confirmada" as const,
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
  };
  const msgs = evaluateQualityGates(snap({ findings: [confirmada] })).map((w) => w.message);
  assert.ok(msgs.some((m) => m.includes("1 vulnerabilidade confirmada está com detalhes faltando")));
});

test("requisição e resposta: separar e juntar devolve o mesmo texto", async () => {
  const { joinHttpPair, splitHttpPair } = await import("../packages/shared/src/index.ts");
  const req = "GET / HTTP/1.1\r\nHost: app.exemplo.test\r\n\r\n";
  const resp = "HTTP/1.1 200 OK\r\n\r\ncorpo\n";
  const text = joinHttpPair(req, resp);
  const p = splitHttpPair(text);
  assert.deepEqual([p.request, p.response, p.hasResponse], [req, resp, true]);
  assert.equal(joinHttpPair(p.request, p.response), text);
  assert.equal(splitHttpPair("texto manual").hasResponse, false);
});

test("justificativa: conferência cobra só em NOK", () => {
  const nok: ChecklistExecution = { ...base, catalogItemId: "WSTG-v42-ATHZ-04", applicability: "applicable", executionStatus: "completed", outcome: "issue_found" };
  const na: ChecklistExecution = { ...base, catalogItemId: "WSTG-v42-INFO-01", applicability: "not_applicable" };
  const msgs = evaluateQualityGates(snap({ executions: [nok, na] })).map((w) => w.message);
  assert.ok(msgs.includes("1 item marcado como NOK sem justificativa."));
  const ok = evaluateQualityGates(snap({ executions: [{ ...nok, justification: "Contrato de outro cliente retornado." }, na] })).map((w) => w.message);
  assert.ok(!ok.some((m) => m.includes("sem justificativa")), "N/A sem justificativa não gera aviso");
});

// Evidência em cadeia: passos numerados num texto só. Dados 100% sintéticos.
import { cleanStepLabel, joinEvidenceSteps, joinHttpPair, sanitizeAndTruncate, splitEvidenceSteps } from "../packages/shared/src/index.ts";

test("evidência em cadeia: juntar e separar devolve os mesmos passos", () => {
  const a = joinHttpPair("POST /v1/login HTTP/1.1\r\nHost: api.exemplo.test\r\n\r\n{}", "HTTP/1.1 204 No Content\r\n\r\n");
  const b = joinHttpPair("GET /v1/contratos/2 HTTP/1.1\r\nHost: api.exemplo.test\r\n\r\n", "HTTP/1.1 200 OK\r\n\r\n{\"id\":2}");
  const steps = [
    { label: "login como perfil A", text: a },
    { label: "", text: b },
  ];
  const joined = joinEvidenceSteps(steps);
  assert.ok(joined.startsWith("=== Passo 1 de 2 · login como perfil A ===\r\n\r\n"));
  assert.deepEqual(splitEvidenceSteps(joined), steps);
});

test("evidência de uma requisição continua no formato antigo", () => {
  const a = joinHttpPair("GET / HTTP/1.1\r\n\r\n", "HTTP/1.1 200 OK\r\n\r\nok");
  assert.equal(joinEvidenceSteps([{ label: "", text: a }]), a);
  assert.deepEqual(splitEvidenceSteps(a), [{ label: "", text: a }]);
});

test("linha parecida com título de passo dentro da resposta não quebra a evidência", () => {
  const body = "=== Passo 1 de 3 ===\r\nconteúdo qualquer";
  assert.deepEqual(splitEvidenceSteps(body), [{ label: "", text: body }]);
  // Título falso que casaria com o passo seguinte: a linha ganha um espaço e não vira passo.
  const steps = [
    { label: "x", text: "GET /a HTTP/1.1\r\n\r\n\r\n\r\n=== Passo 2 de 2 ===\r\nfalso" },
    { label: "y", text: "HTTP/1.1 200 OK\r\n\r\n=== Passo 1 de 2 ===\r\n=== Passo 9 de 9 ===" },
  ];
  const back = splitEvidenceSteps(joinEvidenceSteps(steps));
  assert.equal(back.length, 2);
  assert.deepEqual(back.map((s) => s.label), ["x", "y"]);
  assert.equal(back[0]!.text, "GET /a HTTP/1.1\r\n\r\n\r\n\r\n === Passo 2 de 2 ===\r\nfalso");
  assert.equal(back[1]!.text, "HTTP/1.1 200 OK\r\n\r\n === Passo 1 de 2 ===\r\n === Passo 9 de 9 ===");
});

test("sanitizar antes de cortar não deixa pedaço de segredo em claro", () => {
  const raw = `POST /token HTTP/1.1\r\n\r\n{"access_token":"s3cr3tTokenValue1234567890abcdefghijklmnop"}`;
  const cut = raw.indexOf("s3cr3t") + 12;
  const r = sanitizeAndTruncate(raw, cut, "salt");
  assert.ok(!r.sanitized.includes("s3cr3t"), r.sanitized);
  assert.ok(r.redactionsCount >= 1);
  assert.equal(sanitizeAndTruncate("curto", 100, "salt").truncated, false);
});

test("legenda do passo vai numa linha só e sem a marcação do título", () => {
  assert.equal(cleanStepLabel("  troca do id\r\n=== do contrato  "), "troca do id do contrato");
  assert.equal(cleanStepLabel("a".repeat(300)).length, 120);
});

import { endpointCoverage, type EndpointRecord } from "../packages/shared/src/index.ts";

test("cobertura do teste conta só endpoints autorizados e funcionais", () => {
  const base = { caidoProjectId: "p", scheme: "https", host: "api.exemplo.test", port: 443, method: "GET", operationDiscriminator: "", sampleUrl: "", originSource: "history", hitCount: 1, lastSeenAt: "" } as const;
  const ep = (id: string, extra: Partial<EndpointRecord>): EndpointRecord => ({ ...base, id, normalizedPath: `/${id}`, scopeClass: "authorized", isStaticNoise: false, testStatus: "not_tested", ...extra });
  const c = endpointCoverage([
    ep("a", { testStatus: "tested" }),
    ep("b", { testStatus: "testing" }),
    ep("c", {}),
    ep("d", { testStatus: "not_applicable" }),
    ep("e", { scopeClass: "pending", testStatus: "tested" }),
    ep("f", { isStaticNoise: true }),
  ]);
  assert.deepEqual(c, { tested: 1, testing: 1, total: 3 });
});

import { checklistSheetName, QueueItemUpdateSchema, snapshotVersionProblem, SNAPSHOT_SCHEMA_VERSION } from "../packages/shared/src/index.ts";

test("backup de versão anterior ou atual é aceito; mais nova ou de outra família, recusada", () => {
  for (const v of ["1.0", "1.1", "1.3", SNAPSHOT_SCHEMA_VERSION]) assert.equal(snapshotVersionProblem(v), null, v);
  assert.match(snapshotVersionProblem("1.9") ?? "", /versão mais nova do plugin/);
  assert.match(snapshotVersionProblem("2.0") ?? "", /formato 2\.x/);
  assert.match(snapshotVersionProblem("abc") ?? "", /não reconhecida/);
});

test("nome da aba da checklist segue as checklists do trabalho e cabe no limite do Excel", () => {
  assert.equal(checklistSheetName(["web"]), "Checklist Web");
  assert.equal(checklistSheetName(["api"]), "Checklist API");
  assert.equal(checklistSheetName(["web", "api"]), "Checklist Web e API");
  assert.equal(checklistSheetName(undefined), "Checklist Web e API");
  for (const k of [["web"], ["api"], ["web", "api"]] as const) assert.ok(checklistSheetName(k).length <= 31);
});

test("alteração da fila recusa situação fora da lista e campos de outro tipo", () => {
  assert.ok(QueueItemUpdateSchema.safeParse({ id: "rq-1", queueStatus: "analyzed", profileName: "", notes: "" }).success);
  assert.ok(!QueueItemUpdateSchema.safeParse({ id: "rq-1", queueStatus: "feito", profileName: "", notes: "" }).success);
  assert.ok(!QueueItemUpdateSchema.safeParse({ id: "rq-1", queueStatus: "queued", profileName: 3, notes: "" }).success);
  assert.ok(!QueueItemUpdateSchema.safeParse({ id: "", queueStatus: "queued", profileName: "", notes: "" }).success);
});
