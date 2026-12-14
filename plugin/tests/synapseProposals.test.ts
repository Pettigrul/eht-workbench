// Esquemas do bundle, exemplos publicados e validador de propostas do SYNAPSE.
// Lê docs/integration/exemplos/, gerado por scripts/gen-synapse-fixtures.ts. Dados 100% sintéticos.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";
import { BUNDLE_FILE_SCHEMAS, PointerSchema } from "../packages/shared/src/synapseSchemas.ts";
import {
  cleanUntrustedText,
  findForbiddenKeys,
  ProposalsFileSchema,
  validateProposalsFile,
  type ProposalsContext,
} from "../packages/shared/src/synapseProposals.ts";

const ROOT = resolve(import.meta.dirname, "../../docs/integration/exemplos");
const ENG = join(ROOT, "engagement-sintetico");
const EHT = join(ENG, "4-Analysis", "eht");
const pointer = JSON.parse(readFileSync(join(EHT, "ultimo-bundle.json"), "utf8"));
const BUNDLE = join(EHT, pointer.path);
const sha256 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex");
const readJson = (p: string): any => JSON.parse(readFileSync(join(BUNDLE, p), "utf8"));

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listFiles(p) : [relative(BUNDLE, p).split("\\").join("/")];
  });
}

function context(): ProposalsContext {
  const manifest = readJson("manifesto.json");
  return {
    activeProjectId: manifest.caidoProjectId,
    knownBundles: [{ bundleId: manifest.bundleId, bundleHash: manifest.bundleHash }],
    importedRunIds: [],
    knownProposalIds: [],
    endpointIds: readJson("endpoints.json").items.map((i: any) => i.endpointId),
    catalogItemIds: readJson("checklist.json").items.map((i: any) => i.catalogItemId),
    evidenceIds: readJson("evidencias/indice.json").items.map((i: any) => i.evidenceId),
    profileRoles: readJson("engagement.json").profiles.map((p: any) => p.role),
  };
}

test("exemplo: cada arquivo do bundle passa no esquema publicado", () => {
  assert.ok(PointerSchema.safeParse(pointer).success);
  for (const [path, schema] of Object.entries(BUNDLE_FILE_SCHEMAS)) {
    const r = schema.safeParse(readJson(path));
    assert.ok(r.success, `${path}: ${r.success ? "" : JSON.stringify(r.error.issues.slice(0, 3))}`);
  }
});

test("exemplo: conferências L1 a L5 do contrato", () => {
  const manifest = readJson("manifesto.json");
  assert.match(manifest.schemaVersion, /^1\.\d+$/);
  const sums = readFileSync(join(BUNDLE, "SHA256SUMS.txt"));
  const listed = sums
    .toString("utf8")
    .trimEnd()
    .split("\n")
    .map((l) => l.split("  "));
  const onDisk = listFiles(BUNDLE)
    .filter((p) => p !== "manifesto.json" && p !== "SHA256SUMS.txt")
    .sort();
  assert.deepEqual(listed.map((l) => l[1]).sort(), onDisk);
  for (const [hash, path] of listed) assert.equal(sha256(readFileSync(join(BUNDLE, path!))), hash, path);
  assert.equal(sha256(sums), manifest.bundleHash);
  assert.equal(pointer.bundleHash, manifest.bundleHash);
  const eng = JSON.parse(readFileSync(join(ENG, ".engagement.json"), "utf8"));
  assert.equal(eng.caido.projectId, manifest.caidoProjectId);
  assert.equal(readJson("engagement.json").caidoProjectId, manifest.caidoProjectId);
});

test("exemplo: nada proibido sai no bundle", () => {
  const all = listFiles(BUNDLE)
    .map((p) => readFileSync(join(BUNDLE, p), "utf8"))
    .join("\n");
  for (const proibido of [
    "Auditora Fictícia",
    "Revisor Fictício",
    "usuario.ficticio",
    "cofre fictício",
    "nota que não sai",
    "nunca sai no bundle",
    "REF-INTERNA-FICTICIA",
    "segredo-ficticio",
    "abc123def456",
    "cliente.b@exemplo.test",
    "assinatura-ficticia",
  ]) {
    assert.ok(!all.includes(proibido), `vazou: ${proibido}`);
  }
});

test("exemplo: o arquivo de propostas válido passa no esquema e no validador", () => {
  const dir = join(EHT, "propostas");
  const [name] = readdirSync(dir);
  const text = readFileSync(join(dir, name!), "utf8");
  assert.ok(ProposalsFileSchema.safeParse(JSON.parse(text)).success);
  const r = validateProposalsFile(text, context());
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (!r.ok) return;
  assert.equal(`${r.runId}.json`, name);
  assert.deepEqual(r.rejected, []);
  assert.equal(r.accepted.length, 5);
  const byItem = new Map(
    r.accepted.filter((a) => a.proposal.type === "checklist_result").map((a) => [(a.proposal.payload as any).catalogItemId, a.derived]),
  );
  assert.deepEqual(byItem.get("WSTG-v42-SESS-01"), {
    applicability: "applicable",
    executionStatus: "partial",
    outcome: "no_issue_observed",
    needsFindingLink: false,
  });
  assert.equal(byItem.get("WSTG-v42-CLNT-10")?.applicability, "not_applicable");
});

test("exemplos inválidos: cada caso para na etapa do nome da pasta, com o nome de arquivo conferido", () => {
  const dir = join(ROOT, "propostas-invalidas");
  const cases = readdirSync(dir);
  assert.equal(cases.length, 6);
  for (const name of cases) {
    const stage = name.slice(0, 2);
    const files = readdirSync(join(dir, name));
    assert.equal(files.length, 1, name);
    const fileName = files[0]!;
    assert.match(fileName, /^syn-\d{8}-\d{6}-[0-9a-f]{6}\.json$/, name);
    const r = validateProposalsFile(readFileSync(join(dir, name, fileName), "utf8"), { ...context(), fileName });
    if (stage === "I8") {
      assert.ok(r.ok, name);
      if (!r.ok) continue;
      assert.deepEqual(
        r.accepted.map((a) => a.index),
        [4],
      );
      const reasons = r.rejected.map((x) => x.reason).join(" | ");
      assert.equal(r.rejected.length, 5, reasons);
      assert.match(reasons, /exige ao menos uma referência/);
      assert.match(reasons, /limitations é obrigatório/);
      assert.match(reasons, /Classificação de validador desconhecida/);
      assert.match(reasons, /proposalId repetido/);
    } else {
      assert.equal(r.ok, false, name);
      if (!r.ok) assert.equal(r.stage, stage, `${name}: ${r.error}`);
    }
  }
});

test("propostas: tamanho, JSON, chave proibida em nível profundo e arquivo já importado", () => {
  const ctx = context();
  const valid = readFileSync(join(EHT, "propostas", readdirSync(join(EHT, "propostas"))[0]!), "utf8");
  assert.equal((validateProposalsFile("x".repeat(2 * 1024 * 1024 + 1), ctx) as any).stage, "I1");
  assert.equal((validateProposalsFile("{", ctx) as any).stage, "I2");
  assert.deepEqual(findForbiddenKeys({ a: [{ b: { approvedBy: "x" } }] }), { keys: ["$.a[0].b.approvedBy"], tooDeep: false });
  const deep = "[".repeat(200_000) + "]".repeat(200_000);
  const r = validateProposalsFile(deep, ctx);
  assert.equal(r.ok ? "" : r.stage, "I3");
  const runId = JSON.parse(valid).runId;
  assert.equal((validateProposalsFile(valid, { ...ctx, importedRunIds: [runId] }) as any).stage, "I7");
});

test("propostas: violação confirmada exige requisição do Caido; texto perde controles invisíveis", () => {
  const ctx = context();
  const file = JSON.parse(readFileSync(join(EHT, "propostas", readdirSync(join(EHT, "propostas"))[0]!), "utf8"));
  file.runId = "syn-20261211-110000-aaaaaa";
  file.proposals = [
    {
      proposalId: "00000000-0000-4000-8000-000000000099",
      type: "checklist_result",
      createdAt: "2026-12-11T09:50:00.000Z",
      activeTrafficUsed: true,
      rationale: "Matriz de autorização\u202E invertida",
      evidenceRefs: { bundleEvidenceIds: [], caidoRequestIds: [], proposalIds: [] },
      payload: {
        catalogItemId: "WSTG-v42-ATHZ-02",
        suggestedApplicability: "applicable",
        investigation: { recordStatus: "anomalia", validator: "authz-matrix", validatorClassification: "violacao-confirmada", coversWholeItem: false },
        justification: "Gestor lê dado de outro cliente.",
      },
    },
  ];
  let r = validateProposalsFile(JSON.stringify(file), ctx);
  assert.ok(r.ok);
  if (r.ok) assert.match(r.rejected[0]!.reason, /caidoRequestIds/);
  file.proposals[0].evidenceRefs.caidoRequestIds = ["250"];
  r = validateProposalsFile(JSON.stringify(file), ctx);
  assert.ok(r.ok && r.accepted.length === 1);
  if (r.ok) {
    assert.equal(r.accepted[0]!.derived?.outcome, "issue_found");
    assert.equal(r.accepted[0]!.derived?.needsFindingLink, true);
    assert.equal(r.accepted[0]!.removedChars, 1);
    assert.equal(r.accepted[0]!.proposal.rationale, "Matriz de autorização invertida");
  }
  assert.deepEqual(cleanUntrustedText("a\u200Bb\u0007c\n\td"), { text: "abc\n\td", removed: 2 });
});

function oneProposal(runId: string, proposals: unknown[]): any {
  const file = JSON.parse(readFileSync(join(EHT, "propostas", readdirSync(join(EHT, "propostas"))[0]!), "utf8"));
  file.runId = runId;
  file.proposals = proposals;
  return file;
}

const checklistResult = (n: number, investigation: object, extra: object = {}) => ({
  proposalId: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
  type: "checklist_result",
  createdAt: "2026-12-11T09:50:00.000Z",
  activeTrafficUsed: true,
  rationale: "Teste.",
  payload: { catalogItemId: "WSTG-v42-ATHZ-02", suggestedApplicability: "applicable", investigation, justification: "Teste." },
  ...extra,
});

test("propostas: conforme e inconclusivo dos validadores do SYNAPSE; classificação de outro validador é recusada", () => {
  const ctx = context();
  const file = oneProposal("syn-20261211-120000-bbbbbb", [
    checklistResult(1, { recordStatus: "conforme", validator: "authz-matrix", validatorClassification: "conforme", coversWholeItem: true }),
    checklistResult(2, { recordStatus: "inconclusivo", validator: "race-validator", validatorClassification: "inconclusivo", coversWholeItem: false }, { limitations: "Só duas tentativas." }),
    checklistResult(3, { recordStatus: "anomalia", validator: "authz-matrix", validatorClassification: "violacao-reproduzida", coversWholeItem: false }, { limitations: "-" }),
    checklistResult(4, { recordStatus: "anomalia", validator: null, validatorClassification: "anomalia", coversWholeItem: false }, { limitations: "-" }),
  ]);
  const r = validateProposalsFile(JSON.stringify(file), ctx);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.accepted.map((a) => [a.index, a.derived?.executionStatus, a.derived?.outcome]), [
    [0, "completed", "no_issue_observed"],
    [1, "partial", "inconclusive"],
  ]);
  assert.match(r.rejected[0]!.reason, /desconhecida para authz-matrix/);
  assert.match(r.rejected[1]!.reason, /exige validator/);
});

test("propostas: matriz com casos divergentes (validator preenchido, classificação nula) segue recordStatus", () => {
  const ctx = context();
  const file = oneProposal("syn-20261211-120500-cccccc", [
    checklistResult(5, { recordStatus: "anomalia", validator: "authz-matrix", validatorClassification: null, coversWholeItem: false }, { limitations: "Casos divergentes." }),
    checklistResult(6, { recordStatus: "conforme", validator: "authz-matrix", validatorClassification: null, coversWholeItem: true }),
    checklistResult(7, { recordStatus: "anomalia", validator: "race-validator", validatorClassification: null, coversWholeItem: false }),
  ]);
  const r = validateProposalsFile(JSON.stringify(file), ctx);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.accepted.map((a) => [a.index, a.derived?.executionStatus, a.derived?.outcome]), [
    [0, "partial", "inconclusive"],
    [1, "completed", "no_issue_observed"],
  ]);
  assert.match(r.rejected[0]!.reason, /limitations é obrigatório/);
});

test("propostas: evidência recusada não sustenta rascunho; título só com caractere invisível é recusado", () => {
  const ctx = context();
  const ev = {
    proposalId: "00000000-0000-4000-8000-000000000201",
    type: "evidence_text",
    createdAt: "2026-12-11T09:50:00.000Z",
    activeTrafficUsed: false,
    rationale: "Perfil inexistente.",
    payload: { title: "Evidência", text: "GET / HTTP/1.1", profileName: "Perfil que não existe", source: "other" },
  };
  const draft = {
    proposalId: "00000000-0000-4000-8000-000000000202",
    type: "finding_draft",
    createdAt: "2026-12-11T09:50:00.000Z",
    activeTrafficUsed: false,
    rationale: "Apoiado só na evidência recusada.",
    evidenceRefs: { bundleEvidenceIds: [], caidoRequestIds: [], proposalIds: [ev.proposalId] },
    payload: { title: "\u200B", description: "-", impact: "-", recommendation: "-", suggestedCriticality: "Baixa" },
  };
  const r = validateProposalsFile(JSON.stringify(oneProposal("syn-20261211-120100-cccccc", [draft, ev])), ctx);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.accepted.length, 0);
  assert.deepEqual(r.rejected.map((x) => x.index), [0, 1]);
  draft.payload.title = "Título válido";
  const r2 = validateProposalsFile(JSON.stringify(oneProposal("syn-20261211-120200-dddddd", [draft, ev])), ctx);
  assert.ok(r2.ok && /não é evidence_text aceita/.test(r2.rejected.find((x) => x.index === 0)!.reason));
});

test("propostas: nome do arquivo, fila cheia e caminho de registro fora do engagement", () => {
  const ctx = context();
  const valid = readFileSync(join(EHT, "propostas", readdirSync(join(EHT, "propostas"))[0]!), "utf8");
  const name = readdirSync(join(EHT, "propostas"))[0]!;
  assert.ok(validateProposalsFile(valid, { ...ctx, fileName: name }).ok);
  assert.equal((validateProposalsFile(valid, { ...ctx, fileName: "outro.json" }) as any).stage, "I4");
  assert.equal((validateProposalsFile(valid, { ...ctx, pendingCount: 996 }) as any).stage, "I9");
  for (const path of ["../fora.json", "/etc/x.json", "C:/x.json", "a/../../b.json", "a\\b.json"]) {
    const f = JSON.parse(valid);
    f.basis.investigationRecords = [{ path, sha256: "0".repeat(64) }];
    assert.equal((validateProposalsFile(JSON.stringify(f), ctx) as any).stage, "I4", path);
  }
});
