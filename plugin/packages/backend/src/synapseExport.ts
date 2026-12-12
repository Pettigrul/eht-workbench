// Exportação do bundle para a pasta do engagement no SYNAPSE (contrato, seções 4 e 5).
// O caminho da pasta vem só da configuração salva (regra P5), nunca de argumento da exportação.

import crypto from "crypto";
import path from "path";
import { PLUGIN_VERSION, type AnalysisSignals, type WorkspaceSnapshot } from "@eht/shared";
import { BundleRefusal, buildSynapseBundle, newBundleId, type BundleResult } from "@eht/shared/synapse";
import { getDb, getSetting, setSetting, withSerializedWrite } from "./db.ts";
import { checkEngagementDir, writeBundleInto, writePointer, type DirCheck } from "./synapseFs.ts";
import type { BackendSDK } from "./types.ts";

const DIR_SETTING = (projectId: string) => `synapse_dir:${projectId}`;

const sha256 = (text: string): string => crypto.createHash("sha256").update(text, "utf8").digest("hex");

export async function getEngagementDir(sdk: BackendSDK, projectId: string): Promise<string> {
  const db = await getDb(sdk);
  return getSetting(db, DIR_SETTING(projectId));
}

export async function saveEngagementDir(sdk: BackendSDK, projectId: string, rawDir: string): Promise<DirCheck> {
  const check = await checkEngagementDir(rawDir, projectId);
  if (!check.ok) return check;
  const db = await getDb(sdk);
  await withSerializedWrite(() => setSetting(db, DIR_SETTING(projectId), check.dir));
  return check;
}

export type LastBundle = { bundleId: string; bundleHash: string; createdAt: string; location: string; fallback: boolean };

export async function lastBundle(sdk: BackendSDK, projectId: string): Promise<LastBundle | null> {
  const db = await getDb(sdk);
  const row = await (
    await db.prepare(
      "SELECT bundle_id, bundle_hash, created_at, location, fallback FROM synapse_bundles WHERE caido_project_id = ? ORDER BY created_at DESC LIMIT 1;",
    )
  ).get<{ bundle_id: string; bundle_hash: string; created_at: string; location: string; fallback: number }>(projectId);
  if (!row) return null;
  return {
    bundleId: String(row.bundle_id),
    bundleHash: String(row.bundle_hash),
    createdAt: String(row.created_at),
    location: String(row.location),
    fallback: Number(row.fallback) === 1,
  };
}

export function buildBundle(
  snapshot: WorkspaceSnapshot,
  input: BundleInput,
  previousBundleHash: string | null,
): BundleResult {
  const now = new Date();
  return buildSynapseBundle(snapshot, {
    bundleId: newBundleId(now, crypto.randomBytes(3).toString("hex")),
    createdAt: now.toISOString(),
    pluginVersion: PLUGIN_VERSION,
    evidenceIds: input.evidenceIds,
    internalScopeConfirmed: input.internalScopeConfirmed,
    previousBundleHash,
    sha256,
    includeFindings: input.includeFindings,
    signals: input.signals,
  });
}

export type BundleInput = {
  evidenceIds: string[];
  internalScopeConfirmed: boolean;
  includeFindings: boolean;
  signals: AnalysisSignals | null;
};

// Falha de gravação: a mensagem já diz ao auditor o que foi e o que não foi gravado.
export class ExportFailure extends Error {}

export type ExportOutcome = {
  allowHosts: string[];
  bundleId: string;
  bundleHash: string;
  location: string;
  fallback: boolean;
  fallbackReason: string;
  counts: BundleResult["counts"];
  warnings: string[];
};

export async function exportBundle(
  sdk: BackendSDK,
  projectId: string,
  snapshot: WorkspaceSnapshot,
  input: BundleInput,
): Promise<ExportOutcome> {
  const prev = await lastBundle(sdk, projectId);
  const bundle = buildBundle(snapshot, input, prev?.bundleHash ?? null);
  const manifest = JSON.parse(bundle.files[bundle.files.length - 1]!.content) as { bundleId: string; createdAt: string };
  const bundleId = manifest.bundleId;

  let location = "";
  let fallback = false;
  let fallbackReason = "";
  const savedDir = await getEngagementDir(sdk, projectId);
  const check = savedDir ? await checkEngagementDir(savedDir, projectId) : ({ ok: false, reason: "Pasta do engagement não configurada." } as DirCheck);

  const warnings = [...bundle.warnings];

  if (check.ok) {
    const ehtDir = path.join(check.dir, "4-Analysis", "eht");
    try {
      location = await writeBundleInto(path.join(ehtDir, "bundles"), bundleId, bundle);
    } catch (e) {
      fallback = true;
      fallbackReason = `Não foi possível gravar na pasta do engagement (${String(e)}).`;
    }
    if (!fallback) {
      // O bundle já está publicado; se o ponteiro falhar, vira aviso e não gera segunda cópia.
      const problem = await writePointer(ehtDir, {
        schemaVersion: "1.0",
        bundleId,
        bundleHash: bundle.bundleHash,
        createdAt: manifest.createdAt,
        path: `bundles/${bundleId}`,
      });
      if (problem) {
        warnings.push(
          `O bundle foi gravado, mas o arquivo ultimo-bundle.json não foi atualizado (${problem}). Indique ao SYNAPSE a pasta bundles/${bundleId}.`,
        );
      }
    }
  } else {
    fallback = true;
    fallbackReason = check.reason;
  }

  // Seção 4.4: grava na pasta do plugin para o auditor copiar à mão.
  if (fallback) {
    try {
      location = await writeBundleInto(path.join(sdk.meta.path(), "exports", "synapse"), bundleId, bundle);
    } catch (e) {
      throw new ExportFailure(
        `Nada foi gravado. Pasta do engagement: ${fallbackReason} Pasta do plugin: não foi possível gravar (${String(e)}).`,
      );
    }
  }

  try {
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      await (
        await db.prepare(
          "INSERT INTO synapse_bundles (bundle_id, caido_project_id, bundle_hash, created_at, location, fallback, counts_json) VALUES (?, ?, ?, ?, ?, ?, ?);",
        )
      ).run(bundleId, projectId, bundle.bundleHash, manifest.createdAt, location, fallback ? 1 : 0, JSON.stringify(bundle.counts));
    });
  } catch (e) {
    warnings.push(
      `O bundle foi gravado, mas o registro no banco do plugin falhou (${String(e)}). A próxima exportação não vai citar este bundle como anterior.`,
    );
  }
  sdk.console.log(`EHT Workbench: bundle ${bundleId} gravado em ${location} (hash ${bundle.bundleHash}).`);
  return {
    allowHosts: bundle.allowHosts,
    bundleId,
    bundleHash: bundle.bundleHash,
    location,
    fallback,
    fallbackReason,
    counts: bundle.counts,
    warnings,
  };
}

export { BundleRefusal, checkEngagementDir };
