import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { DEFAULT_CATALOG, joinEvidenceSteps, joinHttpPair, sanitizeHttpText } from "../packages/shared/src/index.ts";
import { generateAuditWorkbookXlsx } from "../packages/frontend/src/renderer/xlsx.ts";
import { generateAuditReportDocx } from "../packages/frontend/src/renderer/docx.ts";
import { renderAuditHtmlReport } from "../packages/frontend/src/renderer/html.ts";
import { generateReviewPackageZip, verifyReviewPackageZip } from "../packages/frontend/src/renderer/package.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outDir = path.join(rootDir, "out");
mkdirSync(outDir, { recursive: true });

// Snapshot 100% sintético para validação automatizada dos renderizadores (zero dados reais)
const sampleSnapshot = {
  schemaVersion: "1.0",
  activeProjectId: "proj-lab-01",
  activeProjectName: "portal-exemplo-lab",
  engagement: {
    id: "eng-lab-01",
    caidoProjectId: "proj-lab-01",
    caidoProjectName: "portal-exemplo-lab",
    workName: "2026_099 - EHT Portal de Contratos (Amostra)",
    systemName: "Portal de Contratos Corporativos (Ambiente Lab)",
    startDate: "01/12/2026",
    endDate: "10/12/2026",
    leadAuditor: "Auditor Responsável",
    reviewer: "Auditor Revisor",
    modality: "Graybox",
    authorizationRef: "OS-2026-0099",
    classification: "CONFIDENCIAL",
    methodologyVersion: "owasp-wstg-4.2+inst-api",
    hosts: [
      {
        id: "h1",
        asset: "Portal Web e API REST",
        domainOrIp: "https://portal.exemplo.local",
        environment: "HML",
        notes: "Gateway API: https://api.exemplo.local/v1",
      },
    ],
    surfaces: [
      { id: "s1", surface: "Web", applicable: "Sim", specificScope: "portal.exemplo.local", notes: "Escopo principal" },
      { id: "s2", surface: "API", applicable: "Sim", specificScope: "api.exemplo.local/v1", notes: "Endpoints REST e GraphQL" },
      { id: "s3", surface: "Mobile", applicable: "Não", specificScope: "Fora do escopo", notes: "" },
    ],
    profiles: [
      {
        id: "p1",
        role: "Usuário padrão A",
        username: "usuario.a@exemplo.local",
        credentialOrigin: "Cofre corporativo (REF-001)",
        privilegeLevel: "Consulta e operação própria",
      },
      {
        id: "p2",
        role: "Usuário padrão B",
        username: "usuario.b@exemplo.local",
        credentialOrigin: "Cofre corporativo (REF-002)",
        privilegeLevel: "Consulta e operação própria",
      },
    ],
    updatedAt: "2026-12-10T12:00:00.000Z",
  },
  endpoints: [
    {
      id: "ep1",
      caidoProjectId: "proj-lab-01",
      scheme: "https",
      host: "api.exemplo.local",
      port: 443,
      method: "GET",
      normalizedPath: "/api/v1/contratos/{id}",
      operationDiscriminator: "",
      sampleUrl: "https://api.exemplo.local/api/v1/contratos/9002",
      originSource: "history",
      scopeClass: "authorized",
      isStaticNoise: false,
      hitCount: 14,
      lastSeenAt: "2026-12-10T12:00:00.000Z",
      testStatus: "tested",
    },
    {
      id: "ep2",
      caidoProjectId: "proj-lab-01",
      scheme: "https",
      host: "api.exemplo.local",
      port: 443,
      method: "POST",
      normalizedPath: "/graphql",
      operationDiscriminator: "gql:ConsultarContrato",
      sampleUrl: "https://api.exemplo.local/graphql",
      originSource: "history",
      scopeClass: "authorized",
      isStaticNoise: false,
      hitCount: 6,
      lastSeenAt: "2026-12-10T12:00:00.000Z",
    },
  ],
  queue: [],
  evidences: [
    {
      id: "ev-001",
      caidoProjectId: "proj-lab-01",
      title: "GET /api/v1/contratos/9002 (Perfil A acessando registro do Perfil B)",
      caption: "Retorno HTTP 200 sem validação de titularidade.",
      originType: "caido_http",
      caidoRequestId: "412",
      profileName: "Usuário padrão A",
      ...(() => {
        const res = sanitizeHttpText(
          "GET /api/v1/contratos/9002 HTTP/1.1\r\nHost: api.exemplo.local\r\nAuthorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyX2EifQ.fakeSig123456\r\nCookie: sid=sessao-teste-123\r\n\r\nHTTP/1.1 200 OK\r\n{\"titular\":\"usuario.b@exemplo.local\",\"cpf\":\"123.456.789-01\"}",
          "proj-lab-01",
        );
        return { sanitizedText: res.sanitized, redactionsCount: res.redactionsCount };
      })(),
      sanitizedSha256: "0000000000000000000000000000000000000000000000000000000000000000",
      capturedBy: "Auditor Responsável",
      capturedAt: "2026-12-10T12:05:00.000Z",
    },
    {
      id: "ev-002",
      caidoProjectId: "proj-lab-01",
      title: "Sequência de 2 requisições em api.exemplo.local",
      caption: "Login do Perfil A seguido da leitura do contrato do Perfil B.",
      originType: "caido_http",
      caidoRequestId: "420",
      caidoRequestIds: ["420", "421"],
      profileName: "Usuário padrão A",
      ...(() => {
        const s1 = sanitizeHttpText(
          joinHttpPair("POST /api/v1/sessao HTTP/1.1\r\nHost: api.exemplo.local\r\n\r\n{\"usuario\":\"perfil.a\"}", "HTTP/1.1 200 OK\r\nSet-Cookie: sid=sessao-a-999; HttpOnly\r\n\r\n{}"),
          "proj-lab-01",
        );
        const s2 = sanitizeHttpText(
          joinHttpPair("GET /api/v1/contratos/9002 HTTP/1.1\r\nHost: api.exemplo.local\r\nCookie: sid=sessao-a-999\r\n\r\n", "HTTP/1.1 200 OK\r\n\r\n{\"contrato\":9002,\"titular\":\"perfil.b\"}"),
          "proj-lab-01",
        );
        return {
          sanitizedText: joinEvidenceSteps([
            { label: "login como Perfil A", text: s1.sanitized },
            { label: "leitura do contrato do Perfil B", text: s2.sanitized },
          ]),
          redactionsCount: s1.redactionsCount + s2.redactionsCount,
        };
      })(),
      sanitizedSha256: "1111111111111111111111111111111111111111111111111111111111111111",
      capturedBy: "Auditor Responsável",
      capturedAt: "2026-12-10T12:10:00.000Z",
    },
  ],
  executions: [
    {
      catalogItemId: "WSTG-v42-INFO-01",
      applicability: "out_of_scope",
      executionStatus: "completed",
      outcome: "none",
      justification: "Aplicação interna sem exposição pública a mecanismos de busca.",
      limitations: "",
      evidenceNotes: "",
      linkedEvidenceIds: [],
      updatedAt: "2026-12-10T12:00:00.000Z",
    },
    {
      catalogItemId: "WSTG-v42-ATHZ-04",
      applicability: "applicable",
      executionStatus: "completed",
      outcome: "issue_found",
      justification: "",
      limitations: "",
      evidenceNotes: "Confirmado acesso cruzado entre Perfil A e Perfil B no endpoint de contratos.",
      linkedEvidenceIds: ["ev-001"],
      updatedAt: "2026-12-10T12:10:00.000Z",
    },
    {
      catalogItemId: "INST-API-01",
      applicability: "applicable",
      executionStatus: "completed",
      outcome: "issue_found",
      justification: "",
      limitations: "",
      evidenceNotes: "BOLA confirmado no endpoint /api/v1/contratos/{id}.",
      linkedEvidenceIds: ["ev-001"],
      updatedAt: "2026-12-10T12:10:00.000Z",
    },
  ],
  findings: [
    {
      id: "fnd-1",
      caidoProjectId: "proj-lab-01",
      sequenceNo: 1,
      auditIssueRef: "Ponto 01 de auditoria",
      title: "Acesso indevido a contratos de terceiros por referência direta (IDOR / BOLA)",
      owaspClassification: "A01:2021 - Broken Access Control",
      cwe: "CWE-639",
      criticality: "Alta",
      cvssScore: "7.5",
      cvssVector: "",
      status: "Confirmada",
      description:
        "Ao autenticar com o Perfil A e requisitar o identificador de contrato pertencente ao Perfil B, a API retornou os dados completos sem validar a titularidade da sessão.",
      impact: "Exposição indevida de dados cadastrais e contratuais de outros usuários autenticados.",
      recommendation: "Validar no servidor, a cada consulta, se o identificador solicitado pertence ao titular da sessão ou a um perfil com permissão explícita.",
      affectedAssets: "https://api.exemplo.local/api/v1/contratos/{id}",
      linkedTestIds: ["WSTG-v42-ATHZ-04", "INST-API-01"],
      linkedEvidenceIds: ["ev-001", "ev-002"],
      caidoFindingId: null,
      updatedAt: "2026-12-10T12:15:00.000Z",
    },
    {
      id: "fnd-2",
      caidoProjectId: "proj-lab-01",
      sequenceNo: 2,
      auditIssueRef: "",
      title: "Teste de sanitização em exportação",
      owaspClassification: "A03:2021 - Injection",
      cwe: "CWE-1236",
      criticality: "Média",
      cvssScore: "",
      cvssVector: "",
      status: "Confirmada",
      description: "+1+1 =CMD|' /C calc'!A0 <script>alert(1)</script>",
      impact: "Verificação de neutralização em Excel e HTML.",
      recommendation: "Manter escape na exportação.",
      affectedAssets: "https://portal.exemplo.local/export",
      linkedTestIds: [],
      linkedEvidenceIds: [],
      caidoFindingId: null,
      updatedAt: "2026-12-10T12:16:00.000Z",
    },
  ],
};

console.log("=== EHT Workbench MVP — Verificação Automatizada ===");

// 1. Catálogo
assert.equal(DEFAULT_CATALOG.items.length, 107, "Esperado 97 WSTG v4.2 + 10 INST-API = 107 itens");
console.log("[PASS] Catálogo validado (97 OWASP WSTG v4.2 + 10 INST-API = 107 cenários)");

// 2. Planilha Excel (.xlsx) 4 abas com paleta BV + freeze panes + formula injection guard
const xlsxBytes = generateAuditWorkbookXlsx(sampleSnapshot);
const xlsxPath = path.join(outDir, "Amostra_Planilha_EHT.xlsx");
writeFileSync(xlsxPath, xlsxBytes);
const xlsxZip = unzipSync(xlsxBytes);
const stylesXml = strFromU8(xlsxZip["xl/styles.xml"]);
assert(stylesXml.includes("FF002BAB"), "Cor BV Atlantic (#002BAB) ausente em styles.xml");
assert(stylesXml.includes("BV Leve Textos"), "Fonte BV Leve Textos ausente em styles.xml");
const sheet2 = strFromU8(xlsxZip["xl/worksheets/sheet2.xml"]);
assert(sheet2.includes('state="frozen"'), "Freeze panes ausente em Checklist Web");
assert(sheet2.includes("INST-API-01") && sheet2.includes("WSTG-INFO-01"), "Itens WSTG/INST-API ausentes");
const sheet4 = strFromU8(xlsxZip["xl/worksheets/sheet4.xml"]);
assert(sheet4.includes("&apos;+1+1"), "Formula injection não neutralizado na aba Vulnerabilidades");
console.log(`[PASS] Planilha Excel 4 abas (BV DS) gerada (${xlsxBytes.byteLength} bytes) -> ${xlsxPath}`);

// 3. Relatório Word (.docx) com BV Leve + Atlantic + cabeçalho/rodapé
const docxBytes = await generateAuditReportDocx(sampleSnapshot);
const docxPath = path.join(outDir, "Amostra_Relatorio_EHT.docx");
writeFileSync(docxPath, docxBytes);
const docxZip = unzipSync(docxBytes);
const docXml = strFromU8(docxZip["word/document.xml"]);
assert(docXml.includes("002BAB"), "Cor BV Atlantic ausente no Word");
assert(docXml.includes("BV Leve"), "Fonte BV Leve ausente no Word");
console.log(`[PASS] Relatório Word editável (BV DS) gerado (${docxBytes.byteLength} bytes) -> ${docxPath}`);

// 4. HTML offline com CSP estrita e XSS escapado
const html = renderAuditHtmlReport(sampleSnapshot);
assert(!html.includes("<script>alert(1)"), "Tag script não escapada no HTML");
assert(html.includes("&lt;script&gt;alert(1)"), "Escape XSS esperado no HTML");
assert(html.includes("#002BAB"), "Cor BV Atlantic ausente no HTML");
const htmlPath = path.join(outDir, "Amostra_Relatorio_EHT.html");
writeFileSync(htmlPath, html);
console.log(`[PASS] Relatório HTML offline (BV DS) gerado (${html.length} bytes) -> ${htmlPath}`);

// 5. Pacote de revisão ZIP + anti-ZIP-slip
const pkg = await generateReviewPackageZip(sampleSnapshot);
const zipPath = path.join(outDir, pkg.fileName);
writeFileSync(zipPath, pkg.zipBytes);
const checkOk = await verifyReviewPackageZip(pkg.zipBytes);
assert.equal(checkOk.ok, true, `Verificação ZIP falhou: ${checkOk.errors.join(", ")}`);
const badZip = zipSync({ "../escape.txt": strToU8("x"), "manifest.json": strToU8("{}") });
const checkBad = await verifyReviewPackageZip(badZip);
assert.equal(checkBad.ok, false, "ZIP malicioso deveria ser rejeitado");
console.log(`[PASS] Pacote de revisão ZIP (${pkg.zipBytes.byteLength} bytes, ${checkOk.checkedFiles} arquivos verificados)`);

// 6. Auditoria de segurança estática do dist/plugin_package.zip
const builtZipPath = path.join(rootDir, "dist", "plugin_package.zip");
const builtBytes = readFileSync(builtZipPath);
const builtEntries = unzipSync(builtBytes);
const manifest = JSON.parse(strFromU8(builtEntries["manifest.json"]));
const backendJs = strFromU8(builtEntries["backend/index.js"]);
const frontendJs = strFromU8(builtEntries["frontend/index.js"]);
const frontendCss = strFromU8(builtEntries["frontend/index.css"]);

assert.equal(manifest.id, "eht-workbench");
assert(!backendJs.includes("child_process"), "PROIBIDO: child_process no backend!");
assert(!backendJs.includes("caido:http"), "PROIBIDO: caido:http no backend!");
assert(!frontendJs.includes("fonts.googleapis.com"), "PROIBIDO: Google Fonts CDN!");
assert(frontendCss.includes("BV Leve Titulos"), "Font-face BV Leve ausente no CSS!");
console.log(
  `[PASS] dist/plugin_package.zip auditado (${builtBytes.byteLength} bytes, backend=${backendJs.length}B, frontend=${frontendJs.length}B, css=${frontendCss.length}B)`,
);
