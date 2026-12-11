// Leitura de especificação OpenAPI 3.x ou Swagger 2.0 já convertida em objeto
// (JSON.parse ou leitor de YAML). Só extrai as operações para o inventário:
// método, origem (esquema, host, porta) e caminho. Não executa nada da especificação.

export type OpenApiOperation = {
  method: string;
  scheme: string;
  host: string; // vazio quando a especificação não traz servidor absoluto
  port: number;
  path: string;
  summary: string;
};

export type OpenApiExtraction = {
  title: string;
  version: string;
  specKind: "openapi3" | "swagger2";
  servers: string[];
  operations: OpenApiOperation[];
  hasRelativeServer: boolean;
  truncated: boolean;
};

export const OPENAPI_MAX_OPERATIONS = 5000;
const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

type Origin = { scheme: string; host: string; port: number; basePath: string };

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function defaultPort(scheme: string): number {
  return scheme === "http" ? 80 : 443;
}

// Servidor OpenAPI 3: substitui variáveis pelo valor padrão e separa origem e caminho-base.
function parseServerUrl(rawUrl: string, variables: Record<string, unknown> | null): Origin | { relativeBase: string } {
  let url = rawUrl.trim();
  url = url.replace(/\{([^}]+)\}/g, (_m, name: string) => {
    const def = asRecord(variables?.[name])?.default;
    return typeof def === "string" || typeof def === "number" ? String(def) : "";
  });
  if (url.startsWith("//")) url = `https:${url}`; // URL sem esquema, relativa ao protocolo
  // Credenciais embutidas (usuario:senha@) são descartadas; host IPv6 vem entre colchetes.
  const m = /^([a-z][a-z0-9+.-]*):\/\/(?:[^@/?#]*@)?(\[[0-9a-f:.]+\]|[^/:?#@]+)(?::(\d+))?([^?#]*)/i.exec(url);
  if (!m) return { relativeBase: url.replace(/[?#].*$/, "") };
  const scheme = m[1]!.toLowerCase() === "http" ? "http" : "https";
  return {
    scheme,
    host: m[2]!.toLowerCase(),
    port: m[3] ? Number(m[3]) : defaultPort(scheme),
    basePath: m[4] ?? "",
  };
}

function joinPath(base: string, p: string): string {
  const b = base.replace(/\/+$/, "");
  const rest = p.startsWith("/") ? p : `/${p}`;
  const joined = `${b}${rest}`;
  return joined.startsWith("/") ? joined : `/${joined}`;
}

// Parâmetro de caminho vira "{id}", igual ao que a sincronização do histórico produz,
// para a mesma rota não aparecer duas vezes no inventário.
export function openApiPathToInventory(path: string): string {
  return path.replace(/\{[^}/]+\}/g, "{id}");
}

export function extractOpenApiOperations(doc: unknown): OpenApiExtraction {
  const root = asRecord(doc);
  if (!root) throw new Error("O arquivo não contém um objeto OpenAPI.");
  const isV3 = typeof root.openapi === "string" && root.openapi.startsWith("3");
  const isV2 = root.swagger === "2.0" || root.swagger === 2;
  if (!isV3 && !isV2) {
    throw new Error("O arquivo não parece ser OpenAPI 3.x nem Swagger 2.0 (falta o campo openapi ou swagger).");
  }
  const info = asRecord(root.info);
  const paths = asRecord(root.paths);
  if (!paths) throw new Error("A especificação não tem o bloco paths.");

  const origins: Origin[] = [];
  const relativeBases: string[] = [];
  const servers: string[] = [];

  if (isV3) {
    const list = Array.isArray(root.servers) ? root.servers : [];
    for (const s of list) {
      const rec = asRecord(s);
      const url = str(rec?.url);
      if (!url) continue;
      servers.push(url.replace(/\/\/[^@/?#]*@/, "//")); // sem credenciais embutidas
      const parsed = parseServerUrl(url, asRecord(rec?.variables));
      if ("relativeBase" in parsed) relativeBases.push(parsed.relativeBase);
      else origins.push(parsed);
    }
  } else {
    const host = str(root.host).toLowerCase();
    const basePath = str(root.basePath);
    const schemes = (Array.isArray(root.schemes) ? root.schemes : []).map(String).map((x) => x.toLowerCase());
    if (host) {
      const [h, p] = host.split(":");
      const list = schemes.length > 0 ? schemes : ["https"];
      for (const sc of list) {
        const scheme = sc === "http" ? "http" : "https";
        origins.push({ scheme, host: h!, port: p ? Number(p) : defaultPort(scheme), basePath });
        servers.push(`${scheme}://${host}${basePath}`);
      }
    } else {
      relativeBases.push(basePath);
      if (basePath) servers.push(basePath);
    }
  }

  // Sem servidor algum: caminho relativo à raiz, host a ser informado pelo auditor.
  if (origins.length === 0 && relativeBases.length === 0) relativeBases.push("");

  const operations: OpenApiOperation[] = [];
  const seen = new Set<string>();
  let truncated = false;

  const push = (op: OpenApiOperation): void => {
    const key = `${op.method} ${op.scheme}://${op.host}:${op.port}${op.path}`;
    if (seen.has(key)) return;
    if (operations.length >= OPENAPI_MAX_OPERATIONS) {
      truncated = true;
      return;
    }
    seen.add(key);
    operations.push(op);
  };

  for (const [rawPath, item] of Object.entries(paths)) {
    const pathItem = asRecord(item);
    if (!pathItem || !rawPath.startsWith("/")) continue;
    for (const method of HTTP_METHODS) {
      const op = asRecord(pathItem[method]);
      if (!op) continue;
      const summary = (str(op.summary) || str(op.operationId)).slice(0, 200);
      for (const o of origins) {
        push({
          method: method.toUpperCase(),
          scheme: o.scheme,
          host: o.host,
          port: o.port,
          path: openApiPathToInventory(joinPath(o.basePath, rawPath)),
          summary,
        });
      }
      for (const base of relativeBases) {
        push({
          method: method.toUpperCase(),
          scheme: "https",
          host: "",
          port: 443,
          path: openApiPathToInventory(joinPath(base, rawPath)),
          summary,
        });
      }
    }
  }

  return {
    title: str(info?.title),
    version: str(info?.version),
    specKind: isV3 ? "openapi3" : "swagger2",
    servers,
    operations,
    hasRelativeServer: relativeBases.length > 0,
    truncated,
  };
}
