// Conservative endpoint normalizer (R05): avoids collapsing API versions, business actions, or GraphQL ops.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INT_ID_RE = /^\d{1,20}$/;
const HEX_TOKEN_RE = /^[0-9a-f]{16,}$/i;
const STATIC_EXT_RE = /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|css|map|mp4|mp3)$/i;

export type NormalizedEndpointKey = {
  scheme: string;
  host: string;
  port: number;
  method: string;
  normalizedPath: string;
  operationDiscriminator: string;
  isStaticNoise: boolean;
  compositeKey: string;
};

export function normalizePathConservative(rawPath: string): string {
  const pathOnly = (rawPath.split("?")[0] ?? "/").trim() || "/";
  const segments = pathOnly.split("/").map((seg) => {
    if (!seg) return seg;
    // Never collapse API version segments like v1, v2, v2.1
    if (/^v\d+(?:\.\d+)?$/i.test(seg)) return seg;
    if (UUID_RE.test(seg)) return "{uuid}";
    if (INT_ID_RE.test(seg)) return "{id}";
    if (HEX_TOKEN_RE.test(seg)) return "{token}";
    return seg;
  });
  return segments.join("/") || "/";
}

export function extractGraphqlOperation(path: string, bodyText?: string): string {
  if (!bodyText) return "";
  const looksLikeGraphql = /\/graphql\b/i.test(path) || bodyText.includes('"query"');
  if (!looksLikeGraphql) return "";
  try {
    const parsed = JSON.parse(bodyText) as { operationName?: unknown; query?: unknown };
    if (typeof parsed.operationName === "string" && parsed.operationName.trim()) {
      return `gql:${parsed.operationName.trim()}`;
    }
    if (typeof parsed.query === "string") {
      const match = parsed.query.match(/\b(query|mutation|subscription)\s+([A-Za-z0-9_]+)/);
      if (match?.[1] && match[2]) {
        return `gql:${match[1]}:${match[2]}`;
      }
      return "gql:anonymous";
    }
  } catch {
    // Non-JSON body; ignore safely
  }
  return "";
}

export function buildEndpointKey(input: {
  scheme: string;
  host: string;
  port: number;
  method: string;
  path: string;
  requestBody?: string;
}): NormalizedEndpointKey {
  const scheme = input.scheme.toLowerCase();
  const host = input.host.toLowerCase();
  const method = input.method.toUpperCase();
  const normalizedPath = normalizePathConservative(input.path);
  const operationDiscriminator = extractGraphqlOperation(normalizedPath, input.requestBody);
  const isStaticNoise = STATIC_EXT_RE.test(normalizedPath);
  const compositeKey = `${scheme}://${host}:${input.port}|${method}|${normalizedPath}|${operationDiscriminator}`;
  return {
    scheme,
    host,
    port: input.port,
    method,
    normalizedPath,
    operationDiscriminator,
    isStaticNoise,
    compositeKey,
  };
}
