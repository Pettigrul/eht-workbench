import { Buffer } from "buffer";
import crypto from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import {
  WSTG_V42_CATALOG,
  err,
  ok,
  type Result,
  type SpikeStatus,
  type SpikeSuiteReport,
  type SurfaceSyncSummary,
} from "@eht-spike/shared";
import { getDb, getSqliteMode, runSqliteIsolationSpike, withSerializedWrite } from "./db";
import { runSurfaceSyncSpike } from "./surface";
import type { BackendSDK } from "./types";

let activeProjectId: string | null = null;
let activeProjectName: string | null = null;

function sanitizeFileName(raw: string): string | null {
  if (!raw || raw.length > 120) return null;
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..") || raw.includes("\0")) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(raw)) return null;
  return raw;
}

export async function init(sdk: BackendSDK): Promise<void> {
  // Mandatory seed: onProjectChange does NOT fire on boot (proven in R01/R02)
  const initialProject = await sdk.projects.getCurrent();
  activeProjectId = initialProject ? initialProject.getId() : null;
  activeProjectName = initialProject ? initialProject.getName() : null;

  // Initialize SQLite lazily & safely
  await getDb(sdk);

  sdk.events.onProjectChange((_sdk, project) => {
    activeProjectId = project ? project.getId() : null;
    activeProjectName = project ? project.getName() : null;
    sdk.api.send("eht-spike:project-changed", activeProjectId, activeProjectName);
  });

  sdk.api.register("getSpikeStatus", (): Result<SpikeStatus> => {
    return ok({
      pluginVersion: sdk.meta.version(),
      runtimeVersion: sdk.runtime.version,
      metaPath: sdk.meta.path(),
      activeProjectId,
      activeProjectName,
      sqliteMode: getSqliteMode(),
      zodJitlessActive: true,
      wstgCatalogItems: WSTG_V42_CATALOG.itemsCount,
    });
  });

  sdk.api.register("runSqliteIsolationSpike", async (): Promise<Result<SpikeSuiteReport>> => {
    try {
      const report = await runSqliteIsolationSpike(sdk, activeProjectId);
      return ok(report);
    } catch (e) {
      return err(`Falha no Spike S02: ${String(e)}`);
    }
  });

  sdk.api.register("runSurfaceSyncSpike", async (_sdk, maxPages?: number): Promise<Result<SurfaceSyncSummary>> => {
    if (!activeProjectId) {
      return err("Nenhum projeto Caido ativo. Selecione ou crie um projeto sintético primeiro.");
    }
    try {
      const summary = await runSurfaceSyncSpike(sdk, activeProjectId, maxPages);
      return ok(summary);
    } catch (e) {
      return err(`Falha no Spike S03: ${String(e)}`);
    }
  });

  // Fallback export saver inside sdk.meta.path()/exports (zero external binaries)
  sdk.api.register(
    "saveFileFallbackToMetaDir",
    async (_sdk, fileName: string, base64Content: string): Promise<Result<{ savedPath: string; bytes: number; sha256: string }>> => {
      const safeName = sanitizeFileName(fileName);
      if (!safeName) {
        return err("Nome de arquivo inválido (bloqueado por proteção anti-path-traversal).");
      }
      try {
        const exportDir = path.join(sdk.meta.path(), "exports");
        await mkdir(exportDir, { recursive: true });
        const bytes = Buffer.from(base64Content, "base64");
        const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
        const savedPath = path.join(exportDir, safeName);
        await writeFile(savedPath, bytes);
        return ok({ savedPath, bytes: bytes.length, sha256 });
      } catch (e) {
        return err(`Falha ao gravar arquivo fallback: ${String(e)}`);
      }
    },
  );

  sdk.api.register(
    "recordSelectedRequests",
    async (_sdk, requestIds: string[]): Promise<Result<{ projectId: string; recorded: number }>> => {
      if (!activeProjectId) {
        return err("Nenhum projeto Caido ativo.");
      }
      const uniqueIds = Array.from(new Set(requestIds.filter((id) => typeof id === "string" && id.length > 0))).slice(0, 100);
      const db = await getDb(sdk);
      const nowIso = new Date().toISOString();
      await withSerializedWrite(async () => {
        const stmt = await db.prepare(
          "INSERT OR IGNORE INTO spike_selected_requests (caido_project_id, caido_request_id, recorded_at) VALUES (?, ?, ?);",
        );
        for (const reqId of uniqueIds) {
          await stmt.run(activeProjectId!, reqId, nowIso);
        }
      });
      sdk.api.send("eht-spike:requests-selected", uniqueIds);
      return ok({ projectId: activeProjectId, recorded: uniqueIds.length });
    },
  );
}
