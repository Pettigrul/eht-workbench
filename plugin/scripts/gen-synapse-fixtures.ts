// Gera os esquemas JSON e os exemplos sintéticos do contrato SYNAPSE.
// Uso: npm run synapse:fixtures (a partir de plugin/). Saída determinística em
// docs/integration/schemas/ e docs/integration/exemplos/. Dados 100% sintéticos.
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { EndpointRecord, EvidenceRecord, FindingRecord, ChecklistExecution, WorkspaceSnapshot } from "../packages/shared/src/index.ts";
import { HTTP_RESPONSE_SEPARATOR } from "../packages/shared/src/scope.ts";
import { PassiveAccumulator, type HttpSample } from "../packages/shared/src/passive.ts";
import { analyzeJavaScript } from "../packages/shared/src/jsextract.ts";
import { summarizeJs } from "../packages/shared/src/assist.ts";
import { buildSynapseBundle } from "../packages/shared/src/synapse.ts";
import { sanitizeHttpText } from "../packages/shared/src/sanitize.ts";
import { BUNDLE_FILE_SCHEMAS, PointerSchema, toJsonSchema } from "../packages/shared/src/synapseSchemas.ts";
import { ProposalsFileSchema } from "../packages/shared/src/synapseProposals.ts";
import {
  AgentChecklistInputSchema,
  AgentEndpointInputSchema,
  AgentEvidenceInputSchema,
  AgentFindingInputSchema,
  AgentScopeInputSchema,
  AgentStateInputSchema,
} from "../packages/shared/src/agent.ts";

const here = dirname(fileURLToPath(import.meta.url));
const docs = resolve(here, "../../docs/integration");
const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
const json = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;
const write = (path: string, content: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
};

// ---------- Esquemas JSON ----------
const schemasDir = join(docs, "schemas");
rmSync(schemasDir, { recursive: true, force: true });
// O bundle segue o contrato 1.1; o arquivo de propostas tem versão própria, 1.0.
const emit = (file: string, title: string, schema: Parameters<typeof toJsonSchema>[0], version = "bundle/1.2"): void => {
  const js = toJsonSchema(schema);
  write(join(schemasDir, file), json({ $id: `https://eht-workbench.invalid/synapse/${version}/${file}`, title, ...js }));
};
const schemaName = (path: string): string => `bundle-${path.replace(/\//g, "-").replace(/\.json$/, "")}.schema.json`;
for (const [path, schema] of Object.entries(BUNDLE_FILE_SCHEMAS)) {
  emit(schemaName(path), `Bundle EHT, arquivo ${path} (contrato 1.2)`, schema);
}
emit("bundle-ultimo-bundle.schema.json", "Ponteiro 4-Analysis/eht/ultimo-bundle.json", PointerSchema);
emit("propostas.schema.json", "Arquivo de propostas do SYNAPSE (envelope 1.0)", ProposalsFileSchema, "propostas/1.0");
// Operação direta (contrato 2.0, seção 11): argumento de cada função agent_*.
for (const [name, schema] of [
  ["agent_getState", AgentStateInputSchema],
  ["agent_setChecklistResult", AgentChecklistInputSchema],
  ["agent_saveFindingDraft", AgentFindingInputSchema],
  ["agent_addEvidence", AgentEvidenceInputSchema],
  ["agent_addEndpoint", AgentEndpointInputSchema],
  ["agent_setEndpointScope", AgentScopeInputSchema],
] as const) {
  emit(`agente-${name}.schema.json`, `Argumento de ${name} (operação direta 2.0)`, schema, "agente/2.0");
}

// ---------- Projeto sintético ----------
const PROJECT = "11111111-2222-4333-8444-555555555555";
const T0 = "2026-12-10T13:00:00.000Z";

const ep = (
  id: string,
  host: string,
  method: string,
  path: string,
  scopeClass: EndpointRecord["scopeClass"],
  extra: Partial<EndpointRecord> = {},
): EndpointRecord => ({
  id,
  caidoProjectId: PROJECT,
  scheme: "https",
  host,
  port: 443,
  method,
  normalizedPath: path,
  operationDiscriminator: "",
  sampleUrl: `https://${host}${path}`,
  originSource: "history",
  scopeClass,
  isStaticNoise: false,
  hitCount: 3,
  lastSeenAt: T0,
  ...extra,
});

const endpoints: EndpointRecord[] = [
  ep("ep-0001", "app.exemplo.test", "GET", "/", "authorized"),
  ep("ep-0002", "app.exemplo.test", "POST", "/login", "authorized"),
  ep("ep-0003", "api.exemplo.test", "GET", "/v1/contas/{id}", "authorized", { hitCount: 12 }),
  ep("ep-0004", "api.exemplo.test", "GET", "/v1/contas/{id}/extrato", "authorized", { hitCount: 8 }),
  ep("ep-0005", "api.exemplo.test", "POST", "/v1/transferencias", "authorized"),
  ep("ep-0006", "app.exemplo.test", "GET", "/admin", "excluded", { hitCount: 1 }),
  ep("ep-0007", "cdn.terceiro.test", "GET", "/lib/grafico.js", "dependency"),
  ep("ep-0008", "app.exemplo.test", "GET", "/static/app.js", "authorized", { isStaticNoise: true }),
  ep("ep-0009", "api.exemplo.test", "GET", "/v1/relatorios/{id}", "pending", { originSource: "javascript", hitCount: 0 }),
];

const b64url = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: "cliente-a", exp: 1_900_000_000, perfil: "cliente" })}.assinatura-ficticia`;
const evidenceText = (req: string, resp: string): string => `${req}\n\n${HTTP_RESPONSE_SEPARATOR}\n\n${resp}`;
// O texto passa pelo sanitizador real, como na captura do plugin.
const ev = (id: string, title: string, caption: string, raw: string, requestId: string): EvidenceRecord => {
  const s = sanitizeHttpText(raw, PROJECT);
  return evRecord(id, title, caption, s.sanitized, s.redactionsCount, requestId);
};
const evRecord = (id: string, title: string, caption: string, text: string, redactions: number, requestId: string): EvidenceRecord => ({
  id,
  caidoProjectId: PROJECT,
  title,
  caption,
  originType: "caido_http",
  caidoRequestId: requestId,
  profileName: "Cliente",
  sanitizedText: text,
  sanitizedSha256: sha256(text),
  redactionsCount: redactions,
  capturedBy: "Auditora Fictícia",
  capturedAt: T0,
});
const evidences: EvidenceRecord[] = [
  ev(
    "ev-0001",
    "Extrato de outra conta com a sessão do Cliente",
    "O Cliente A lê o extrato da conta 1002, que é do Cliente B.",
    evidenceText(
      `GET /v1/contas/1002/extrato HTTP/1.1\nHost: api.exemplo.test\nAuthorization: Bearer ${jwt}`,
      'HTTP/1.1 200 OK\nContent-Type: application/json\n\n{"conta":"1002","titular":"cliente.b@exemplo.test","lancamentos":[]}',
    ),
    "101",
  ),
  ev(
    "ev-0002",
    "Cookie de sessão sem HttpOnly",
    "Resposta do login.",
    evidenceText(
      "POST /login HTTP/1.1\nHost: app.exemplo.test\nContent-Type: application/x-www-form-urlencoded\n\nusuario=cliente.a&senha=segredo-ficticio",
      "HTTP/1.1 302 Found\nSet-Cookie: SESSAO=abc123def456; Path=/; Secure\nLocation: /",
    ),
    "57",
  ),
];

const exec = (catalogItemId: string, e: Partial<ChecklistExecution>): ChecklistExecution => ({
  catalogItemId,
  applicability: "applicable",
  executionStatus: "completed",
  outcome: "no_issue_observed",
  justification: "",
  limitations: "",
  evidenceNotes: "",
  linkedEvidenceIds: [],
  updatedAt: "2026-12-10T15:00:00.000Z",
  updatedBy: "Auditora Fictícia",
  ...e,
});
const executions: ChecklistExecution[] = [
  exec("WSTG-v42-ATHN-01", { justification: "Login e API só respondem por HTTPS; HTTP redireciona com 301." }),
  exec("WSTG-v42-ATHZ-04", {
    outcome: "issue_found",
    justification: "Troca do identificador da conta devolve dados de outro cliente.",
    linkedEvidenceIds: ["ev-0001"],
  }),
  exec("WSTG-v42-SESS-02", {
    outcome: "issue_found",
    justification: "Cookie SESSAO sem HttpOnly.",
    linkedEvidenceIds: ["ev-0002"],
  }),
  exec("WSTG-v42-CLNT-08", {
    applicability: "not_applicable",
    executionStatus: "not_started",
    outcome: "none",
    justification: "A aplicação não usa Flash.",
  }),
];

const finding = (f: Partial<FindingRecord>): FindingRecord => ({
  id: "fd-0001",
  caidoProjectId: PROJECT,
  sequenceNo: 1,
  auditIssueRef: "REF-INTERNA-FICTICIA",
  title: "",
  owaspClassification: "",
  cwe: "",
  criticality: "Alta",
  cvssScore: "",
  cvssVector: "",
  status: "Confirmada",
  description: "Descrição que nunca sai no bundle.",
  impact: "Impacto que nunca sai no bundle.",
  recommendation: "Recomendação que nunca sai no bundle.",
  affectedAssets: "",
  analystNote: "Nota que nunca sai no bundle.",
  linkedTestIds: [],
  linkedEvidenceIds: [],
  caidoFindingId: null,
  updatedAt: "2026-12-10T15:30:00.000Z",
  updatedBy: "Auditora Fictícia",
  ...f,
});
const findings: FindingRecord[] = [
  finding({
    title: "Acesso ao extrato de outra conta (IDOR)",
    owaspClassification: "API1:2023 - Broken Object Level Authorization",
    cwe: "CWE-639",
    criticality: "Alta",
    cvssScore: "7.1",
    cvssVector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
    affectedAssets: "GET api.exemplo.test/v1/contas/{id}/extrato",
    linkedTestIds: ["WSTG-v42-ATHZ-04", "INST-API-01"],
    linkedEvidenceIds: ["ev-0001"],
  }),
  finding({
    id: "fd-0002",
    sequenceNo: 2,
    title: "Cookie de sessão sem HttpOnly",
    owaspClassification: "A05:2021 - Security Misconfiguration",
    cwe: "CWE-1004",
    criticality: "Baixa",
    status: "Rascunho",
    affectedAssets: "app.exemplo.test",
    linkedTestIds: ["WSTG-v42-SESS-02"],
    linkedEvidenceIds: ["ev-0002"],
  }),
];

// Sinais: a análise passiva roda sobre amostras sintéticas, como no histórico do Caido.
const sample = (s: Partial<HttpSample>): HttpSample => ({
  method: "GET",
  scheme: "https",
  host: "api.exemplo.test",
  path: "/",
  query: "",
  reqHeaders: {},
  reqBody: "",
  status: 200,
  respHeaders: { "content-type": ["application/json"] },
  respBody: "{}",
  ...s,
});
const acc = new PassiveAccumulator();
acc.add(
  sample({
    method: "POST",
    host: "app.exemplo.test",
    path: "/login",
    reqHeaders: { "content-type": ["application/x-www-form-urlencoded"] },
    reqBody: "usuario=cliente.a&senha=segredo-ficticio",
    status: 302,
    respHeaders: { "set-cookie": ["SESSAO=abc123; Path=/; Secure"], location: ["/"] },
    respBody: "",
  }),
);
acc.add(
  sample({
    host: "app.exemplo.test",
    path: "/",
    respHeaders: { "content-type": ["text/html; charset=utf-8"] },
    respBody: "<html><body>Portal</body></html>",
  }),
);
for (const id of ["1001", "1002"]) {
  acc.add(
    sample({
      path: `/v1/contas/${id}/extrato`,
      query: "pagina=1&dataInicio=2026-11-01",
      reqHeaders: { authorization: [`Bearer ${jwt}`] },
      respHeaders: { "content-type": ["application/json"], "access-control-allow-origin": ["*"] },
      respBody: `{"conta":"${id}","lancamentos":[]}`,
    }),
  );
}
acc.add(
  sample({
    method: "POST",
    path: "/v1/transferencias",
    reqHeaders: { authorization: [`Bearer ${jwt}`], "content-type": ["application/json"] },
    reqBody: '{"contaOrigemId":"1001","contaDestinoId":"2002","valor":"10.00"}',
    respBody: '{"protocolo":"8a1f"}',
  }),
);
acc.add(sample({ host: "app.exemplo.test", path: "/admin", respHeaders: { "content-type": ["text/html"] }, respBody: "<html></html>" }));
const passive = acc.result("2026-12-10T14:00:00.000Z", false);

const appJs = [
  "const API = 'https://api.exemplo.test/v1';",
  "function abrir(id){ fetch(API + '/relatorios/' + id); }",
  "function mostrar(html){ document.getElementById('aviso').innerHTML = html; }",
  "window.addEventListener('message', function(e){ mostrar(e.data); });",
  "localStorage.setItem('tokenAcesso', sessao.token);",
  "//# sourceMappingURL=app.js.map",
].join("\n");
const js = analyzeJavaScript(appJs);
const jsSummary = summarizeJs([
  { url: "https://app.exemplo.test/static/app.js", secrets: js.secrets, sourceMapUrl: js.sourceMapUrl, client: js.client },
]);

const snapshot: WorkspaceSnapshot = {
  schemaVersion: "1.1",
  activeProjectId: PROJECT,
  activeProjectName: "Portal exemplo - homologação",
  auditorName: "Auditora Fictícia",
  syncStatus: null,
  engagement: {
    id: "eng-0001",
    caidoProjectId: PROJECT,
    caidoProjectName: "Portal exemplo - homologação",
    workName: "EHT sintético do Portal exemplo",
    systemName: "Portal exemplo",
    startDate: "2026-12-01",
    endDate: "2026-12-19",
    leadAuditor: "Auditora Fictícia",
    reviewer: "Revisor Fictício",
    modality: "Graybox",
    authorizationRef: "AUT-0000-FICTICIA",
    classification: "INTERNO",
    methodologyVersion: "1.0",
    checklists: ["web", "api"],
    hosts: [
      { id: "h1", asset: "Portal", domainOrIp: "app.exemplo.test", environment: "Homologação", notes: "nota que não sai" },
      { id: "h2", asset: "API", domainOrIp: "api.exemplo.test", environment: "Homologação", notes: "" },
    ],
    surfaces: [
      { id: "s1", surface: "Web", applicable: "Sim", specificScope: "Portal do cliente", notes: "" },
      { id: "s2", surface: "API", applicable: "Sim", specificScope: "API v1", notes: "" },
    ],
    profiles: [
      { id: "p1", role: "Cliente", username: "usuario.ficticio.a", credentialOrigin: "cofre fictício", privilegeLevel: "baixo" },
      { id: "p2", role: "Gestor", username: "usuario.ficticio.g", credentialOrigin: "cofre fictício", privilegeLevel: "alto" },
    ],
    reportStatus: "Rascunho",
    updatedAt: "2026-12-10T12:00:00.000Z",
  } as WorkspaceSnapshot["engagement"],
  endpoints,
  queue: [],
  evidences,
  executions,
  findings,
};

const BUNDLE_ID = "eht-20261210-160000-a1b2c3";
const bundle = buildSynapseBundle(snapshot, {
  bundleId: BUNDLE_ID,
  createdAt: "2026-12-10T16:00:00.000Z",
  pluginVersion: "0.3.0",
  evidenceIds: evidences.map((e) => e.id),
  internalScopeConfirmed: false,
  previousBundleHash: null,
  sha256,
  includeFindings: true,
  signals: { passive, js: jsSummary },
});

// ---------- Pasta do engagement sintético ----------
const exemplos = join(docs, "exemplos"); // LEIA.md é escrito à mão e fica
const engDir = join(exemplos, "engagement-sintetico");
rmSync(engDir, { recursive: true, force: true });
rmSync(join(exemplos, "propostas-invalidas"), { recursive: true, force: true });
const ehtDir = join(engDir, "4-Analysis", "eht");
write(
  join(engDir, ".engagement.json"),
  json({
    schema: 1,
    name: "engagement-sintetico",
    modality: "graybox",
    created: "2026-12-01T12:00:00.000Z",
    caido: { projectId: PROJECT, projectName: "Portal exemplo - homologação" },
    whitebox: { reserved: true, authorized: false, grants: [] },
  }),
);
for (const f of bundle.files) write(join(ehtDir, "bundles", BUNDLE_ID, f.path), f.content);
write(
  join(ehtDir, "ultimo-bundle.json"),
  json({
    schemaVersion: "1.0",
    bundleId: BUNDLE_ID,
    bundleHash: bundle.bundleHash,
    createdAt: "2026-12-10T16:00:00.000Z",
    path: `bundles/${BUNDLE_ID}`,
  }),
);

// ---------- Propostas ----------
const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const basis = (active: boolean) => ({
  bundleId: BUNDLE_ID,
  bundleHash: bundle.bundleHash,
  activeTrafficUsed: active,
  activeOperations: { caidoReplay: active ? 2 : 0, caidoFindingsCreate: 0, browserStateChanging: 0, httpStateChanging: 0 },
  approvalIds: active ? ["apr-0001", "apr-0002"] : [],
  investigationRecords: active
    ? [{ path: ".hackbot/investigations/inv-0001.json", sha256: sha256("registro de investigação sintético") }]
    : [],
});
const envelope = (runId: string, active: boolean, proposals: unknown[], extra: Record<string, unknown> = {}) => ({
  schemaVersion: "1.0",
  kind: "eht-synapse-proposals",
  runId,
  generatedAt: "2026-12-11T10:00:00.000Z",
  caidoProjectId: PROJECT,
  source: { harness: "SYNAPSE", harnessRevision: "6daf397", runtime: "claude-code" },
  basis: basis(active),
  proposals,
  ...extra,
});
const base = (n: number, type: string, active: boolean) => ({
  proposalId: uuid(n),
  type,
  createdAt: "2026-12-11T09:50:00.000Z",
  activeTrafficUsed: active,
});
const noRefs = { bundleEvidenceIds: [], caidoRequestIds: [], proposalIds: [] };

const validRun = "syn-20261211-100000-d4e5f6";
const valid = envelope(validRun, true, [
  {
    ...base(1, "evidence_text", true),
    rationale: "Replay com a sessão do Gestor na transferência criada pelo Cliente.",
    payload: {
      title: "Gestor cancela transferência de outro cliente",
      caption: "Replay aprovado pelo operador (apr-0001).",
      text: "POST /v1/transferencias/8a1f/cancelar HTTP/1.1\nHost: api.exemplo.test\nAuthorization: Bearer <token do Gestor, omitido>\n\n--- Resposta HTTP ---\n\nHTTP/1.1 200 OK",
      profileName: "Gestor",
      source: "caido_replay",
      caidoRequestId: "233",
    },
  },
  {
    ...base(2, "finding_draft", true),
    kbTechniques: ["web-testing#T5"],
    rationale: "O cancelamento aceita transferência de outro cliente quando a sessão é de Gestor.",
    limitations: "Testado só com uma transferência sintética.",
    evidenceRefs: { bundleEvidenceIds: [], caidoRequestIds: ["233"], proposalIds: [uuid(1)] },
    payload: {
      title: "Cancelamento de transferência sem conferir o titular",
      description: "A rota de cancelamento não confere se a transferência pertence ao cliente da sessão.",
      impact: "Um usuário com perfil Gestor cancela transferências de qualquer cliente.",
      recommendation: "Conferir no servidor o titular da transferência antes de cancelar.",
      suggestedCriticality: "Alta",
      owaspClassification: "API1:2023 - Broken Object Level Authorization",
      cwe: "CWE-639",
      cvssVector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:H/A:N",
      affectedAssets: "POST api.exemplo.test/v1/transferencias/{id}/cancelar",
      linkedCatalogItemIds: ["WSTG-v42-ATHZ-04", "INST-API-01"],
    },
  },
  {
    ...base(3, "checklist_result", true),
    kbTechniques: ["web-testing#T11"],
    rationale: "O JWT usa HS256, tem exp e o servidor recusa alg none e assinatura trocada.",
    evidenceRefs: { ...noRefs, caidoRequestIds: ["240", "241"] },
    payload: {
      catalogItemId: "WSTG-v42-SESS-01",
      suggestedApplicability: "applicable",
      investigation: { recordStatus: "conforme", validator: null, validatorClassification: null, coversWholeItem: false },
      justification: "Algoritmo, expiração e assinatura conferidos. Rotação do segredo não foi testada.",
    },
  },
  {
    ...base(4, "checklist_result", false),
    rationale: "Nenhuma requisição do histórico usa WebSocket e o JavaScript lido não abre conexão.",
    payload: {
      catalogItemId: "WSTG-v42-CLNT-10",
      suggestedApplicability: "not_applicable",
      justification: "Nas funcionalidades navegadas não há WebSocket.",
    },
  },
  {
    ...base(5, "new_endpoint", false),
    rationale: "Rota achada em app.js e confirmada no histórico do Caido.",
    payload: {
      scheme: "https",
      host: "api.exemplo.test",
      method: "POST",
      path: "/v1/transferencias/{id}/cancelar",
      observedVia: "caido_history",
      caidoRequestId: "230",
    },
  },
]);
const propostas = join(ehtDir, "propostas");
write(join(propostas, `${validRun}.json`), json(valid));

// Exemplos inválidos, um por regra. O teste tests/synapseProposals.test.ts confere cada um.
const invalid = join(exemplos, "propostas-invalidas");
// Cada caso fica numa pasta com o nome da regra, e o arquivo leva o nome <runId>.json,
// como na pasta propostas/. Assim a conferência do nome (I4) não esconde a regra do caso.
const writeInvalid = (caseName: string, env: { runId: string }): void =>
  write(join(invalid, caseName, `${env.runId}.json`), json(env));
const goodChecklist = (valid.proposals as unknown[])[3];
writeInvalid(
  "I3-chave-proibida",
  envelope("syn-20261211-100100-000001", false, [
    { ...(goodChecklist as object), payload: { ...((goodChecklist as { payload: object }).payload), status: "OK" } },
  ]),
);
writeInvalid("I4-campo-desconhecido", envelope("syn-20261211-100200-000002", false, [goodChecklist], { observacao: "campo fora do contrato" }));
writeInvalid("I4-trafego-incoerente", envelope("syn-20261211-100300-000003", false, [{ ...(goodChecklist as object), activeTrafficUsed: true }]));
writeInvalid("I5-outro-projeto", envelope("syn-20261211-100400-000004", false, [goodChecklist], { caidoProjectId: "99999999-0000-4000-8000-000000000000" }));
const wrongBasis = envelope("syn-20261211-100500-000005", false, [goodChecklist]);
(wrongBasis.basis as { bundleHash: string }).bundleHash = "0".repeat(64);
writeInvalid("I6-bundle-desconhecido", wrongBasis);
writeInvalid(
  "I8-propostas-recusadas",
  envelope("syn-20261211-100600-000006", false, [
    {
      ...base(11, "finding_draft", false),
      rationale: "Rascunho sem evidência.",
      evidenceRefs: noRefs,
      payload: {
        title: "Rascunho sem evidência",
        description: "Sem evidência não há rascunho.",
        impact: "-",
        recommendation: "-",
        suggestedCriticality: "Média",
      },
    },
    {
      ...base(12, "checklist_result", false),
      rationale: "Anomalia sem limitações.",
      payload: {
        catalogItemId: "WSTG-v42-ATHZ-02",
        suggestedApplicability: "applicable",
        investigation: { recordStatus: "anomalia", validator: null, validatorClassification: null, coversWholeItem: false },
        justification: "Comportamento diferente entre perfis.",
      },
    },
    {
      ...base(13, "checklist_result", false),
      rationale: "Classificação inventada.",
      limitations: "-",
      payload: {
        catalogItemId: "WSTG-v42-ATHZ-02",
        suggestedApplicability: "applicable",
        investigation: { recordStatus: "anomalia", validator: "authz-matrix", validatorClassification: "quase-certo", coversWholeItem: false },
        justification: "-",
      },
    },
    {
      ...base(14, "checklist_result", false),
      rationale: "N/A com bloco de investigação.",
      payload: {
        catalogItemId: "WSTG-v42-CLNT-10",
        suggestedApplicability: "not_applicable",
        investigation: { recordStatus: "conforme", validator: null, validatorClassification: null, coversWholeItem: true },
        justification: "-",
      },
    },
    { ...base(15, "new_endpoint", false), rationale: "Válida.", payload: { scheme: "https", host: "api.exemplo.test", method: "GET", path: "/v1/limites", observedVia: "javascript" } },
    { ...base(15, "new_endpoint", false), rationale: "proposalId repetido.", payload: { scheme: "https", host: "api.exemplo.test", method: "GET", path: "/v1/limites2", observedVia: "javascript" } },
  ]),
);

console.log(`Esquemas em ${schemasDir}`);
console.log(`Exemplos em ${exemplos}`);
console.log(`bundleHash ${bundle.bundleHash}`);
console.log(`Avisos do escopo: ${bundle.warnings.join(" | ")}`);
