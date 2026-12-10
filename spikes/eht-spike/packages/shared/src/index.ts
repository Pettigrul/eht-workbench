import type { DefinePluginPackageSpec } from "@caido/sdk-shared";
import { z } from "zod";
import wstgCatalogRaw from "./wstg-v42.json" with { type: "json" };

// CRITICAL (R11/R12): Disable Zod v4 eval/new Function JIT probe for strict CSP compliance
z.config({ jitless: true });

export { z };
export * from "./sanitize.ts";
export * from "./normalize.ts";

export type Result<T> = { kind: "Ok"; value: T } | { kind: "Error"; error: string };
export const ok = <T>(value: T): Result<T> => ({ kind: "Ok", value });
export const err = (error: string): Result<never> => ({ kind: "Error", error });

export const WstgItemSchema = z.object({
  id: z.string(),
  owaspId: z.string(),
  categoryCode: z.string(),
  categoryName: z.string(),
  title: z.string(),
  objectives: z.array(z.string()),
});

export const WstgCatalogSchema = z.object({
  catalogId: z.string(),
  standard: z.string(),
  version: z.string(),
  platform: z.string(),
  license: z.string(),
  attribution: z.string(),
  categoriesCount: z.number(),
  itemsCount: z.number(),
  items: z.array(WstgItemSchema),
});

export type WstgItem = z.infer<typeof WstgItemSchema>;
export type WstgCatalog = z.infer<typeof WstgCatalogSchema>;

export const WSTG_V42_CATALOG: WstgCatalog = WstgCatalogSchema.parse(wstgCatalogRaw);

export const SpikeStatusSchema = z.object({
  pluginVersion: z.string(),
  runtimeVersion: z.string(),
  metaPath: z.string(),
  activeProjectId: z.string().nullable(),
  activeProjectName: z.string().nullable(),
  sqliteMode: z.enum(["open_single_conn", "meta_db_fallback", "uninitialized"]),
  zodJitlessActive: z.boolean(),
  wstgCatalogItems: z.number(),
});

export type SpikeStatus = z.infer<typeof SpikeStatusSchema>;

export type SpikeCheckItem = {
  name: string;
  passed: boolean;
  detail: string;
};

export type SpikeSuiteReport = {
  suite: "S02_SQLITE" | "S03_SURFACE";
  executedAtUtc: string;
  activeProjectId: string | null;
  allPassed: boolean;
  durationMs: number;
  checks: SpikeCheckItem[];
};

export type SurfaceSyncSummary = {
  activeProjectId: string;
  pagesFetched: number;
  requestsScanned: number;
  uniqueEndpointsPersisted: number;
  staticNoiseCount: number;
  sourcesSeen: Record<string, number>;
  sampleEndpoints: Array<{ method: string; host: string; path: string; discriminator: string; hits: number }>;
  durationMs: number;
};

export type API = {
  getSpikeStatus: () => Result<SpikeStatus>;
  runSqliteIsolationSpike: () => Promise<Result<SpikeSuiteReport>>;
  runSurfaceSyncSpike: (maxPages?: number) => Promise<Result<SurfaceSyncSummary>>;
  saveFileFallbackToMetaDir: (fileName: string, base64Content: string) => Promise<Result<{ savedPath: string; bytes: number; sha256: string }>>;
  recordSelectedRequests: (requestIds: string[]) => Promise<Result<{ projectId: string; recorded: number }>>;
};

export type Events = {
  "eht-spike:project-changed": (projectId: string | null, projectName: string | null) => void;
  "eht-spike:requests-selected": (requestIds: string[]) => void;
};

export type Spec = DefinePluginPackageSpec<{
  manifestId: "eht-workbench-spike";
  api: API;
  events: Events;
}>;
