// Bundle de troca com o SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md). Dados 100% sintéticos.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import type { EndpointRecord, Engagement, EvidenceRecord, WorkspaceSnapshot } from "../packages/shared/src/index.ts";
import { BundleRefusal, buildSynapseBundle, isInternalHost, newBundleId, type BundleOptions } from "../packages/shared/src/synapse.ts";

const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

function engagement(hosts: string[], extra: Partial<Engagement> = {}): Engagement {
  return {
    id: "eng-1",
    caidoProjectId: "proj-sint",
    caidoProjectName: "Projeto sintético",
    workName: "Teste sintético",
    systemName: "Portal exemplo",
    startDate: "2026-12-01",
    endDate: "2026-12-12",
    leadAuditor: "Auditora Fictícia Líder",
    reviewer: "Revisor Fictício Sênior",
    modality: "Graybox",
    authorizationRef: "AUT-0001",
    classification: "INTERNO",
    methodologyVersion: "1.0",
    hosts: hosts.map((h, i) => ({ id: `h${i}`, asset: "Portal", domainOrIp: h, environment: "Homologação", notes: "nota-host-privada" })),
    surfaces: [],
    profiles: [{ id: "pf1", role: "Cliente", username: "usuario.ficticio", credentialOrigin: "cofre-ficticio", privilegeLevel: "baixo" }],
    reportStatus: "Rascunho",
    updatedAt: "2026-12-10T10:00:00.000Z",
    ...extra,
  };
}

function endpoint(host: string, path: string, scopeClass: EndpointRecord["scopeClass"], extra: Partial<EndpointRecord> = {}): EndpointRecord {
  return {
    id: `ep-${host}-${path}-${scopeClass}`,
    caidoProjectId: "proj-sint",
    scheme: "https",
    host,
    port: 443,
    method: "GET",
    normalizedPath: path,
    operationDiscriminator: "",
    sampleUrl: `https://${host}${path}?token=amostra-privada`,
    originSource: "history",
    scopeClass,
    isStaticNoise: false,
    hitCount: 1,
    lastSeenAt: "2026-12-10T10:00:00.000Z",
    ...extra,
  };
}

function evidence(id: string, text: string): EvidenceRecord {
  return {
    id,
    caidoProjectId: "proj-sint",
    title: "Resposta do login",
    caption: "Legenda sintética",
    originType: "caido_http",
    caidoRequestId: "42",
    profileName: "Cliente",
    sanitizedText: text,
    sanitizedSha256: sha256(text),
    redactionsCount: 0,
    capturedBy: "Auditora Fictícia Líder",
    capturedAt: "2026-12-10T10:00:00.000Z",
  };
}

function snap(partial: Partial<WorkspaceSnapshot>): WorkspaceSnapshot {
  return {
    schemaVersion: "1.1",
    activeProjectId: "proj-sint",
    activeProjectName: "Projeto sintético",
    auditorName: "Auditora Fictícia Líder",
    syncStatus: null,
    engagement: engagement(["app.exemplo.test"]),
    endpoints: [],
    queue: [],
    evidences: [],
    executions: [],
    findings: [],
    ...partial,
  };
}

function opts(extra: Partial<BundleOptions> = {}): BundleOptions {
  return {
    bundleId: "eht-20261210-100000-abc123",
    createdAt: "2026-12-10T10:00:00.000Z",
    pluginVersion: "0.2.0",
    evidenceIds: [],
    internalScopeConfirmed: false,
    previousBundleHash: null,
    sha256,
    ...extra,
  };
}

function file(r: ReturnType<typeof buildSynapseBundle>, path: string): string {
  const f = r.files.find((x) => x.path === path);
  assert.ok(f, `arquivo ausente: ${path}`);
  return f.content;
}

test("identificador do bundle segue o formato do contrato", () => {
  assert.equal(newBundleId(new Date(Date.UTC(2026, 11, 10, 9, 5, 7)), "a1b2c3"), "eht-20261210-090507-a1b2c3");
});

test("curinga vira .x quando o domínio-base também está declarado", () => {
  const r = buildSynapseBundle(snap({ engagement: engagement(["*.exemplo.test", "exemplo.test"]) }), opts());
  assert.deepEqual(r.allowHosts, [".exemplo.test"]);
  assert.equal(r.warnings.filter((w) => w.includes("Curinga")).length, 0);
});

test("curinga sem domínio-base segue como *.x, sem expandir para os hosts vistos (1.2)", () => {
  const r = buildSynapseBundle(
    snap({
      engagement: engagement(["*.api.exemplo.test"]),
      endpoints: [endpoint("v1.api.exemplo.test", "/a", "authorized"), endpoint("v2.api.exemplo.test", "/b", "pending")],
    }),
    opts(),
  );
  assert.deepEqual(r.allowHosts, ["*.api.exemplo.test"]);
  assert.equal(r.warnings.filter((w) => w.includes("Curinga")).length, 0);
  const escopo = JSON.parse(file(r, "escopo.json"));
  assert.deepEqual(escopo.notConverted, []);
});

test("host autorizado à mão fora do curinga continua entrando; dentro dele, não repete", () => {
  const r = buildSynapseBundle(
    snap({
      engagement: engagement(["*.api.exemplo.test"]),
      endpoints: [endpoint("v1.api.exemplo.test", "/a", "authorized"), endpoint("api.exemplo.test", "/b", "authorized")],
    }),
    opts(),
  );
  assert.deepEqual(r.allowHosts, ["*.api.exemplo.test", "api.exemplo.test"]);
});

test("sem nenhum host autorizado, a exportação é recusada", () => {
  assert.throws(
    () => buildSynapseBundle(snap({ engagement: engagement([]), endpoints: [endpoint("x.exemplo.test", "/", "pending")] }), opts()),
    BundleRefusal,
  );
});

test("endpoint autorizado à mão entra no escopo como origem endpoint", () => {
  const r = buildSynapseBundle(snap({ endpoints: [endpoint("extra.exemplo.test", "/", "authorized")] }), opts());
  assert.deepEqual(r.allowHosts, ["app.exemplo.test", "extra.exemplo.test"]);
  const escopo = JSON.parse(file(r, "escopo.json"));
  assert.ok(escopo.sources.some((s: { entry: string; from: string }) => s.entry === "extra.exemplo.test" && s.from === "endpoint"));
});

test("host interno exige confirmação para liberar destinos internos", () => {
  assert.ok(isInternalHost("10.0.0.5"));
  assert.ok(isInternalHost("intranet.local"));
  assert.ok(!isInternalHost("app.exemplo.test"));
  const s = snap({ engagement: engagement(["10.0.0.5"]) });
  const semConfirmar = buildSynapseBundle(s, opts());
  assert.equal(semConfirmar.allowPrivate, false);
  assert.deepEqual(semConfirmar.internalHosts, ["10.0.0.5"]);
  assert.ok(semConfirmar.warnings.some((w) => w.includes("Hosts internos")));
  const confirmado = buildSynapseBundle(s, opts({ internalScopeConfirmed: true }));
  assert.equal(confirmado.allowPrivate, true);
  assert.equal(JSON.parse(file(confirmado, "escopo.json")).executionContextScope.allowPrivate, true);
});

test("endpoint excluído em host autorizado vai para exclusions, sem aviso (1.2)", () => {
  const r = buildSynapseBundle(
    snap({ endpoints: [endpoint("app.exemplo.test", "/", "authorized"), endpoint("app.exemplo.test", "/admin", "excluded")] }),
    opts(),
  );
  assert.equal(r.warnings.some((w) => w.includes("Endpoint excluído")), false);
  assert.equal(JSON.parse(file(r, "escopo.json")).exclusions.endpoints.length, 1);
});

test("integridade: SHA256SUMS ordenado e hash do bundle igual ao hash do SHA256SUMS", () => {
  const s = snap({
    endpoints: [endpoint("app.exemplo.test", "/b", "authorized"), endpoint("app.exemplo.test", "/a", "authorized")],
    evidences: [evidence("ev-1", "GET / HTTP/1.1\r\nHost: app.exemplo.test\r\n\r\n")],
  });
  const r = buildSynapseBundle(s, opts({ evidenceIds: ["ev-1"] }));
  const sums = file(r, "SHA256SUMS.txt");
  const paths = sums.trim().split("\n").map((l) => l.split("  ")[1]);
  assert.deepEqual(paths, [...paths].sort());
  assert.ok(!paths.includes("manifesto.json") && !paths.includes("SHA256SUMS.txt"));
  for (const line of sums.trim().split("\n")) {
    const [hash, path] = line.split("  ");
    assert.equal(hash, sha256(file(r, path)), `hash divergente em ${path}`);
  }
  assert.equal(r.bundleHash, sha256(sums));
  const manifesto = JSON.parse(file(r, "manifesto.json"));
  assert.equal(manifesto.bundleHash, r.bundleHash);
  // Mesma entrada, mesmo hash.
  assert.equal(buildSynapseBundle(s, opts({ evidenceIds: ["ev-1"] })).bundleHash, r.bundleHash);
  // Endpoints em ordem estável.
  const eps = JSON.parse(file(r, "endpoints.json")).items.map((e: { normalizedPath: string }) => e.normalizedPath);
  assert.deepEqual(eps, ["/a", "/b"]);
});

test("dados pessoais e campos internos ficam fora do bundle", () => {
  const r = buildSynapseBundle(
    snap({
      endpoints: [endpoint("app.exemplo.test", "/", "authorized"), endpoint("app.exemplo.test", "/logo.png", "authorized", { isStaticNoise: true })],
      evidences: [evidence("ev-1", "GET / HTTP/1.1")],
    }),
    opts({ evidenceIds: ["ev-1"] }),
  );
  const all = r.files.map((f) => f.content).join("\n");
  for (const proibido of [
    "Auditora Fictícia Líder",
    "Revisor Fictício Sênior",
    "usuario.ficticio",
    "cofre-ficticio",
    "amostra-privada",
    "nota-host-privada",
    "/logo.png",
  ]) {
    assert.ok(!all.includes(proibido), `vazou no bundle: ${proibido}`);
  }
  assert.equal(r.counts.endpointsOmittedStaticNoise, 1);
});

test("evidência é sanitizada de novo antes de entrar no bundle", () => {
  const texto = "POST /login HTTP/1.1\r\nHost: app.exemplo.test\r\nAuthorization: Bearer segredo-que-escapou-123\r\n\r\n";
  const r = buildSynapseBundle(snap({ evidences: [evidence("ev-1", texto), evidence("ev-2", "fora")] }), opts({ evidenceIds: ["ev-1"] }));
  const corpo = file(r, "evidencias/ev-1.txt");
  assert.ok(!corpo.includes("segredo-que-escapou-123"));
  assert.ok(!r.files.some((f) => f.path === "evidencias/ev-2.txt"), "evidência não escolhida entrou");
  const indice = JSON.parse(file(r, "evidencias/indice.json"));
  assert.equal(indice.items.length, 1);
  assert.equal(indice.items[0].resanitized, true);
  assert.equal(indice.items[0].sha256, sha256(corpo));
});

test("checklist leva os 107 itens do catálogo", () => {
  const r = buildSynapseBundle(snap({}), opts());
  const checklist = JSON.parse(file(r, "checklist.json"));
  assert.equal(checklist.items.length, 107);
  assert.equal(r.counts.checklistItems, 107);
});

test("curinga aninhado já coberto por .x não gera host extra nem aviso", () => {
  const r = buildSynapseBundle(
    snap({
      engagement: engagement(["*.a.exemplo.test", "exemplo.test", "*.exemplo.test"]),
      endpoints: [endpoint("b.a.exemplo.test", "/", "authorized")],
    }),
    opts(),
  );
  assert.deepEqual(r.allowHosts, [".exemplo.test"]);
  assert.equal(r.warnings.filter((w) => w.includes("Curinga")).length, 0);
});

test("ordem dos endpoints segue a unidade de código, sem depender do idioma", () => {
  const r = buildSynapseBundle(
    snap({ endpoints: ["/ab", "/B", "/a-b", "/a"].map((p) => endpoint("app.exemplo.test", p, "authorized")) }),
    opts(),
  );
  const eps = JSON.parse(file(r, "endpoints.json")).items.map((e: { normalizedPath: string }) => e.normalizedPath);
  assert.deepEqual(eps, ["/B", "/a", "/a-b", "/ab"]);
});

test("identificador de evidência inseguro ou repetido sem diferença de caixa é recusado", () => {
  for (const ids of [["../fora"], ["bad/id"], ["Ev-1", "ev-1"], [".oculto"]]) {
    const s = snap({ evidences: ids.map((id) => evidence(id, "GET / HTTP/1.1")) });
    assert.throws(() => buildSynapseBundle(s, opts({ evidenceIds: ids })), BundleRefusal, ids.join(","));
  }
});

test("nome do perfil na evidência passa pela sanitização", () => {
  const ev = { ...evidence("ev-1", "GET / HTTP/1.1"), profileName: "Cliente fulano.ficticio@exemplo.test" };
  const r = buildSynapseBundle(snap({ evidences: [ev] }), opts({ evidenceIds: ["ev-1"] }));
  assert.ok(!file(r, "evidencias/indice.json").includes("fulano.ficticio@exemplo.test"));
});

test("bundle leva só os itens das checklists escolhidas", () => {
  const r = buildSynapseBundle(snap({ engagement: engagement(["app.exemplo.test"], { checklists: ["api"] }) }), opts());
  const checklist = JSON.parse(file(r, "checklist.json"));
  assert.deepEqual(checklist.checklists, ["api"]);
  assert.equal(checklist.items.length, r.counts.checklistItems);
  assert.ok(checklist.items.length < 107 && checklist.items.some((i: { code: string }) => i.code === "INST-API-01"));
});

test("vínculo de evidência no bundle ignora itens fora das checklists escolhidas", () => {
  const ex = (catalogItemId: string) => ({
    catalogItemId,
    applicability: "applicable" as const,
    executionStatus: "completed" as const,
    outcome: "no_issue_observed" as const,
    justification: "",
    limitations: "",
    evidenceNotes: "",
    linkedEvidenceIds: ["ev-1"],
    updatedAt: "",
    updatedBy: "",
  });
  const s = snap({
    engagement: engagement(["app.exemplo.test"], { checklists: ["api"] }),
    evidences: [evidence("ev-1", "GET / HTTP/1.1")],
    executions: [ex("WSTG-v42-CLNT-01"), ex("WSTG-v42-ATHZ-04")],
  });
  const r = buildSynapseBundle(s, opts({ evidenceIds: ["ev-1"] }));
  const idx = JSON.parse(file(r, "evidencias/indice.json")).items;
  assert.deepEqual(idx[0].linkedCatalogItemIds, ["WSTG-v42-ATHZ-04"]);
});

test("base de conhecimento: formato fixo, CWE, checklist, evidência vinculada e texto sanitizado", async () => {
  const { buildKnowledgeRecord } = await import("../packages/shared/src/knowledge.ts");
  const f = {
    id: "fnd-1",
    caidoProjectId: "proj-sint",
    sequenceNo: 1,
    auditIssueRef: "AP-01",
    title: "Acesso a contrato de outro cliente",
    owaspClassification: "A01:2025 - Broken Access Control",
    cwe: "CWE-639",
    criticality: "Alta" as const,
    cvssScore: "7.5",
    cvssVector: "",
    status: "Confirmada" as const,
    description: "Troca do id retorna contrato alheio. Token usado: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcDEFghiJKL",
    impact: "Exposição de dados de clientes.",
    recommendation: "Validar o dono do recurso no servidor.",
    affectedAssets: "GET /v1/contratos/{id}",
    analystNote: "Perfil Cliente.",
    linkedTestIds: ["WSTG-v42-ATHZ-04"],
    linkedEvidenceIds: ["ev-1", "ev-sumiu"],
    caidoFindingId: null,
    updatedAt: "",
    updatedBy: "",
  };
  const s = snap({
    endpoints: [
      endpoint("app.exemplo.test", "/v1/contratos/{id}", "authorized"),
      endpoint("cdn.exemplo.test", "/a.js", "dependency"),
    ],
    evidences: [evidence("ev-1", "GET /v1/contratos/7 HTTP/1.1"), evidence("ev-2", "solta")],
    findings: [f],
  });
  const r = buildKnowledgeRecord(s, { generatedAt: "2026-12-10T10:00:00.000Z", pluginVersion: "0.2.0", includeEvidence: true });
  assert.equal(r.schema, "eht-base-conhecimento");
  assert.equal(r.findings[0].cwe, "CWE-639");
  assert.deepEqual(r.findings[0].checklistCodes, ["WSTG-ATHZ-04"]);
  assert.deepEqual(r.findings[0].evidenceIds, ["ev-1"]);
  assert.deepEqual(r.evidences.map((e) => e.id), ["ev-1"], "só evidência vinculada e existente");
  assert.ok(!r.findings[0].description.includes("eyJzdWIiOiIxIn0"), "token sai ocultado");
  assert.equal(r.checklist.items.length, 107);
  assert.equal(r.checklist.totals.Pendente, 107);
  assert.deepEqual(r.hosts.map((h) => h.host), ["app.exemplo.test"]);
  assert.deepEqual(r.surface.authorizedEndpoints.map((e) => e.path), ["/v1/contratos/{id}"]);
  const json = JSON.stringify(r);
  for (const privado of ["usuario.ficticio", "cofre-ficticio", "Auditora Fictícia", "nota-host-privada", "amostra-privada"]) {
    assert.ok(!json.includes(privado), `não deveria sair: ${privado}`);
  }
  const semEv = buildKnowledgeRecord(s, { generatedAt: "x", pluginVersion: "0.2.0", includeEvidence: false });
  assert.equal(semEv.evidences.length, 0);
  assert.deepEqual(semEv.findings[0].evidenceIds, []);
});

test("contrato 1.1: vulnerabilidades e sinais só entram quando escolhidos, sem texto livre sensível", () => {
  const finding = {
    id: "f-1",
    caidoProjectId: "proj-sint",
    sequenceNo: 1,
    auditIssueRef: "REF-INTERNA-9",
    title: "Referência direta a objeto em /contas",
    owaspClassification: "A01:2021",
    cwe: "CWE-639",
    criticality: "Alta",
    cvssScore: "8.1",
    cvssVector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N",
    status: "Confirmada",
    description: "descricao-que-nao-sai",
    impact: "impacto-que-nao-sai",
    recommendation: "recomendacao-que-nao-sai",
    affectedAssets: "app.exemplo.test/contas",
    analystNote: "nota-que-nao-sai",
    linkedTestIds: ["WSTG-v42-ATHZ-04", "id-fora-do-catalogo"],
    linkedEvidenceIds: [],
    caidoFindingId: null,
    updatedAt: "2026-12-12T10:00:00.000Z",
    updatedBy: "Auditora Fictícia Líder",
  } as unknown as WorkspaceSnapshot["findings"][number];
  const s = snap({ findings: [finding] });

  const padrao = buildSynapseBundle(s, opts());
  assert.ok(!padrao.files.some((f) => f.path === "vulnerabilidades.json" || f.path === "sinais.json"));
  assert.equal(padrao.counts.findings, 0);
  assert.equal(JSON.parse(file(padrao, "manifesto.json")).schemaVersion, "1.2");

  const signals = {
    passive: {
      createdAt: "2026-12-12T10:00:00.000Z",
      requestsAnalyzed: 80,
      truncated: false,
      params: [{ name: "contaId", location: "query" as const, count: 2, endpoints: ["GET app.exemplo.test/contas"], shapes: ["número"], tags: [{ label: "Referência a objeto", wstg: ["WSTG-ATHZ-04"] }] }],
      hosts: [],
      session: [],
      signals: { graphql: 0, websocket: 0, fileUpload: 0, xmlBody: 0, htmlPages: 1, jsonApi: 5, plainHttp: 0 },
    },
    js: { files: 0, filesWithClientReading: 0, sinks: [], listeners: 0, listenersNoOrigin: 0, postMessageWildcard: 0, sensitiveStorage: [], storageUses: 0, routes: 0, sourceMaps: 0, sourceMapSources: 0, secrets: 0 },
  };
  const r = buildSynapseBundle(s, opts({ includeFindings: true, signals }));
  const v = JSON.parse(file(r, "vulnerabilidades.json"));
  assert.equal(r.counts.findings, 1);
  assert.deepEqual(v.items[0].linkedCatalogItemIds, ["WSTG-v42-ATHZ-04"]);
  const vText = file(r, "vulnerabilidades.json");
  for (const proibido of ["descricao-que-nao-sai", "impacto-que-nao-sai", "recomendacao-que-nao-sai", "nota-que-nao-sai", "REF-INTERNA-9", "Fictícia"]) {
    assert.ok(!vText.includes(proibido), proibido);
  }
  const sinais = JSON.parse(file(r, "sinais.json"));
  assert.equal(sinais.historyAnalysis.params[0].name, "contaId");
  const hint = sinais.checklistHints.find((h: { code: string }) => h.code === "WSTG-ATHZ-04");
  assert.match(hint.reasons[0], /contaId/);
  const manifest = JSON.parse(file(r, "manifesto.json"));
  assert.deepEqual(manifest.includes, { findings: true, signals: true });
  assert.ok(manifest.files.some((f: { path: string }) => f.path === "sinais.json"));
});

test("sinais.json: mecanismo de sessão visto fora do escopo não sai, e host fora do escopo some de where", () => {
  const cookie = (host: string, examples: string[]) => ({
    kind: "cookie" as const,
    label: `Cookie de sessão de ${host}`,
    where: [`Set-Cookie em ${host}`],
    details: [],
    tests: [],
    examples,
  });
  const signals = {
    passive: {
      createdAt: "2026-12-12T10:00:00.000Z",
      requestsAnalyzed: 80,
      truncated: false,
      params: [],
      hosts: [],
      session: [
        cookie("fora.terceiro.test", ["GET fora.terceiro.test/"]),
        { ...cookie("app.exemplo.test", ["GET app.exemplo.test/", "GET fora.terceiro.test/x"]), where: ["Set-Cookie em app.exemplo.test", "Set-Cookie em fora.terceiro.test"] },
      ],
      signals: { graphql: 0, websocket: 0, fileUpload: 0, xmlBody: 0, htmlPages: 1, jsonApi: 5, plainHttp: 0 },
    },
    js: { files: 0, filesWithClientReading: 0, sinks: [], listeners: 0, listenersNoOrigin: 0, postMessageWildcard: 0, sensitiveStorage: [], storageUses: 0, websocketUses: 0, routes: 0, sourceMaps: 0, sourceMapSources: 0, secrets: 0 },
  };
  const r = buildSynapseBundle(snap({}), opts({ signals }));
  const text = file(r, "sinais.json");
  assert.ok(!text.includes("fora.terceiro.test"), text);
  const sinais = JSON.parse(text);
  assert.equal(sinais.historyAnalysis.session.length, 1);
  assert.deepEqual(sinais.historyAnalysis.session[0].where, ["Set-Cookie em app.exemplo.test"]);
});
