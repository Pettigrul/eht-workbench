import { buildEndpointKey, type SurfaceSyncSummary } from "@eht-spike/shared";
import { getDb, withSerializedWrite } from "./db";
import type { BackendSDK } from "./types";

// Spike S03: Paginated history sync via sdk.requests.query() (zero heavy work in onInterceptResponse)
export async function runSurfaceSyncSpike(
  sdk: BackendSDK,
  activeProjectId: string,
  maxPages = 4,
): Promise<SurfaceSyncSummary> {
  const started = Date.now();
  const db = await getDb(sdk);

  let cursor: string | undefined = undefined;
  let pagesFetched = 0;
  let requestsScanned = 0;
  let staticNoiseCount = 0;
  const sourcesSeen: Record<string, number> = {};
  const aggregated = new Map<
    string,
    { method: string; host: string; path: string; discriminator: string; isStatic: boolean; hits: number }
  >();

  const boundedMaxPages = Math.max(1, Math.min(maxPages, 20));

  while (pagesFetched < boundedMaxPages) {
    let query = sdk.requests.query().ascending("req", "id").first(250);
    if (cursor !== undefined) {
      query = query.after(cursor);
    }

    const page = await query.execute();
    pagesFetched++;

    for (const item of page.items) {
      requestsScanned++;
      const req = item.request;
      const bodyObj = req.getBody();
      const bodyText = bodyObj ? bodyObj.toText() : undefined;
      // Inspect request metadata conservatively (never store raw payloads during surface sync)
      const normalized = buildEndpointKey({
        scheme: req.getTls() ? "https" : "http",
        host: req.getHost(),
        port: req.getPort(),
        method: req.getMethod(),
        path: req.getPath(),
        requestBody: bodyText && bodyText.length <= 8192 ? bodyText : undefined,
      });

      const sourceLabel = "query_returned";
      sourcesSeen[sourceLabel] = (sourcesSeen[sourceLabel] ?? 0) + 1;

      if (normalized.isStaticNoise) {
        staticNoiseCount++;
      }

      const existing = aggregated.get(normalized.compositeKey);
      if (existing) {
        existing.hits++;
      } else {
        aggregated.set(normalized.compositeKey, {
          method: normalized.method,
          host: normalized.host,
          path: normalized.normalizedPath,
          discriminator: normalized.operationDiscriminator,
          isStatic: normalized.isStaticNoise,
          hits: 1,
        });
      }
    }

    if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor) {
      break;
    }
    cursor = page.pageInfo.endCursor;
  }

  const nowIso = new Date().toISOString();
  await withSerializedWrite(async () => {
    const upsert = await db.prepare(`
      INSERT INTO spike_endpoints (
        id, caido_project_id, composite_key, method, host, normalized_path,
        operation_discriminator, is_static_noise, hit_count, last_seen_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(caido_project_id, composite_key) DO UPDATE SET
        hit_count = excluded.hit_count,
        last_seen_at = excluded.last_seen_at;
    `);
    for (const [compositeKey, ep] of aggregated.entries()) {
      await upsert.run(
        `${activeProjectId}:${compositeKey}`,
        activeProjectId,
        compositeKey,
        ep.method,
        ep.host,
        ep.path,
        ep.discriminator,
        ep.isStatic ? 1 : 0,
        ep.hits,
        nowIso,
      );
    }
  });

  const sampleEndpoints = Array.from(aggregated.values())
    .filter((e) => !e.isStatic)
    .slice(0, 15)
    .map(({ method, host, path, discriminator, hits }) => ({ method, host, path, discriminator, hits }));

  return {
    activeProjectId,
    pagesFetched,
    requestsScanned,
    uniqueEndpointsPersisted: aggregated.size,
    staticNoiseCount,
    sourcesSeen,
    sampleEndpoints,
    durationMs: Date.now() - started,
  };
}
