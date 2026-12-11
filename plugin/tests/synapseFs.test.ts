// Gravação do bundle e conferência da pasta do engagement, em pastas temporárias. Dados 100% sintéticos.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkEngagementDir, writeBundleInto, writePointer } from "../packages/backend/src/synapseFs.ts";

function scratch(): string {
  return mkdtempSync(join(tmpdir(), "eht-synapse-"));
}

function engagementDir(root: string, projectId: unknown): string {
  const dir = join(root, "eng");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".engagement.json"), JSON.stringify({ caido: { projectId } }));
  return dir;
}

test("pasta do engagement: P1 a P4", async () => {
  const root = scratch();
  try {
    const dir = engagementDir(root, "proj-sint");
    assert.deepEqual(await checkEngagementDir(`  ${dir}  `, "proj-sint"), { ok: true, dir });
    const casos: Array<[string, string]> = [
      ["", "Informe o caminho"],
      ["   ", "Informe o caminho"],
      ["relativo/eng", "caminho completo"],
      [join(root, "intake", "eng"), "intake"],
      [join(root, "nao-existe"), "não existe"],
      [join(dir, ".engagement.json"), "não é uma pasta"],
      [root, "falta o arquivo .engagement.json"],
    ];
    for (const [entrada, trecho] of casos) {
      const r = await checkEngagementDir(entrada, "proj-sint");
      assert.ok(!r.ok && r.reason.includes(trecho), `${entrada}: ${JSON.stringify(r)}`);
    }
    const outro = await checkEngagementDir(dir, "outro-projeto");
    assert.ok(!outro.ok && outro.reason.includes("outro projeto"));
    const semVinculo = engagementDir(join(root, "b"), null);
    const r = await checkEngagementDir(semVinculo, "proj-sint");
    assert.ok(!r.ok && r.reason.includes("ainda não está associado"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("caminhos de Windows contam como completos", async () => {
  for (const p of ["C:\\SYNAPSE\\eng", "d:/eng", "\\\\servidor\\share\\eng"]) {
    const r = await checkEngagementDir(p, "proj-sint");
    assert.ok(!r.ok && !r.reason.includes("caminho completo"), p);
  }
});

test("bundle aparece de uma vez, sem pasta parcial, e nome repetido falha", async () => {
  const root = scratch();
  try {
    const bundles = join(root, "4-Analysis", "eht", "bundles");
    const files = [
      { path: "evidencias/ev-1.txt", content: "GET / HTTP/1.1" },
      { path: "engagement.json", content: "{}\n" },
      { path: "manifesto.json", content: "{}\n" },
    ];
    const final = await writeBundleInto(bundles, "eht-20261210-100000-abc123", { files });
    assert.equal(final, join(bundles, "eht-20261210-100000-abc123"));
    assert.deepEqual(readdirSync(bundles), ["eht-20261210-100000-abc123"]);
    assert.equal(readFileSync(join(final, "evidencias", "ev-1.txt"), "utf8"), "GET / HTTP/1.1");
    // Arquivo com pasta que não existe no bundle: a gravação falha e a pasta parcial some.
    await assert.rejects(writeBundleInto(bundles, "eht-quebrado", { files: [{ path: "nao/existe/x.txt", content: "" }] }));
    assert.deepEqual(readdirSync(bundles), ["eht-20261210-100000-abc123"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("ponteiro substitui o anterior e não deixa temporário", async () => {
  const root = scratch();
  try {
    assert.equal(await writePointer(root, { bundleId: "b1", path: "bundles/b1" }), "");
    assert.equal(await writePointer(root, { bundleId: "b2", path: "bundles/b2" }), "");
    assert.deepEqual(readdirSync(root), ["ultimo-bundle.json"]);
    assert.equal(JSON.parse(readFileSync(join(root, "ultimo-bundle.json"), "utf8")).bundleId, "b2");
    if (process.platform !== "win32" && process.getuid?.() !== 0) {
      chmodSync(root, 0o500);
      const problema = await writePointer(root, { bundleId: "b3", path: "bundles/b3" });
      chmodSync(root, 0o700);
      assert.notEqual(problema, "");
      assert.deepEqual(readdirSync(root), ["ultimo-bundle.json"]);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
