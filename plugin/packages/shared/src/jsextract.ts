// Leitura estática de arquivos JavaScript capturados no tráfego.
// Escrito para este projeto; não reaproveita código de outras ferramentas.
//
// Encontra rotas e URLs citadas em strings, indícios de segredo e referência a source map.
// As expressões são lineares (sem aninhamento de quantificadores) para não travar com
// arquivos minificados grandes. Nenhum segredo sai daqui em claro: só tipo, máscara e hash.

export type JsEndpointHint = {
  method: string; // "ANY" quando o método não aparece perto da rota
  host: string; // vazio para rota relativa ao host do próprio arquivo
  scheme: string;
  port: number;
  path: string;
};

export type JsSecretHint = {
  kind: string;
  masked: string;
  line: number;
};

export type JsAnalysis = {
  endpoints: JsEndpointHint[];
  externalUrls: string[];
  secrets: JsSecretHint[];
  sourceMapUrl: string;
  bytesAnalyzed: number;
  truncated: boolean;
};

export const JS_MAX_BYTES = 3 * 1024 * 1024;
const MAX_ENDPOINTS = 2000;
const MAX_SECRETS = 200;
const MAX_EXTERNAL = 300;

export function isJavaScriptResponse(path: string, contentType: string | undefined): boolean {
  const p = path.split("?")[0]!.toLowerCase();
  if (p.endsWith(".js") || p.endsWith(".mjs") || p.endsWith(".cjs")) return true;
  const ct = (contentType ?? "").toLowerCase();
  return ct.includes("javascript") || ct.includes("ecmascript");
}

// Strings entre aspas simples, duplas ou crase, numa linha só e com até 400 caracteres.
const STRING_RE = /(["'`])((?:\\.|[^\\\n"'`]){2,400})\1/g;
const STATIC_EXT_RE = /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|otf|css|scss|map|mp4|mp3|webm|pdf|html?|js|mjs|ts|tsx|jsx|vue|json)$/i;
const PATH_CHARS_RE = /^\/[A-Za-z0-9_\-./{}:%~@+=,;]*$/;
const RELATIVE_API_RE = /^(api|rest|v\d+|graphql|services?|auth|oauth2?|ws)\//i;
const URL_RE = /^(https?):\/\/([A-Za-z0-9.-]{1,253})(?::(\d{1,5}))?(\/[^\s"'`<>]*)?$/i;
const METHOD_BEFORE_RE = /\.(get|post|put|patch|delete)\s*\(\s*$/i;
const METHOD_AFTER_RE = /method\s*:\s*["'`](GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)["'`]/i;
const SOURCEMAP_RE = /\/[/*][#@]\s*sourceMappingURL=([^\s*'"]+)/;

type SecretRule = { kind: string; re: RegExp; group?: number };
const SECRET_RULES: SecretRule[] = [
  { kind: "Chave AWS", re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: "Chave Google API", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: "Token GitHub", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { kind: "Token Slack", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g },
  { kind: "Chave Stripe", re: /\b[sr]k_live_[A-Za-z0-9]{16,}\b/g },
  { kind: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g },
  { kind: "Chave privada", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  {
    kind: "Atribuição de segredo",
    re: /\b([A-Za-z0-9_]{0,40}(?:api[_-]?key|secret|token|passw(?:or)?d|senha|client[_-]?secret|access[_-]?key)[A-Za-z0-9_]{0,40})["']?\s*[:=]\s*["'`]([^"'`\s]{8,200})["'`]/gi,
    group: 2,
  },
];

// Valor curto não mostra nenhum caractere: parte visível somada ao tamanho permitiria
// adivinhar o resto. Valor longo mostra só o começo, que costuma identificar o tipo (AKIA, ghp_).
export function maskSecret(value: string): string {
  if (value.length < 20) return `oculto (${value.length} caracteres)`;
  return `${value.slice(0, 4)}… (${value.length} caracteres)`;
}

// Trecho de caminho que bate com regra de segredo vira "{segredo}" antes de ir para o inventário.
const PATH_SECRET_RES = [
  /^(AKIA|ASIA)[0-9A-Z]{16}$/,
  /^AIza[0-9A-Za-z_-]{35}$/,
  /^gh[pousr]_[A-Za-z0-9]{36,}$/,
  /^xox[abprs]-[A-Za-z0-9-]{10,}$/,
  /^[sr]k_live_[A-Za-z0-9]{16,}$/,
  /^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}$/,
];
export function redactPathSecrets(path: string): string {
  return path
    .split("/")
    .map((seg) => (PATH_SECRET_RES.some((re) => re.test(seg)) ? "{segredo}" : seg))
    .join("/");
}

function lineAt(text: string, index: number, lineStarts: number[]): number {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid]! <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

// Valores que parecem placeholder ou nome de variável não contam como segredo.
function looksLikePlaceholder(v: string): boolean {
  if (/^[A-Z_]+$/.test(v)) return true; // CONSTANTE
  if (/^(x+|\*+|\.+|your|example|exemplo|changeme|undefined|null|true|false)/i.test(v)) return true;
  if (/\$\{|\{\{|%s|<[a-z]/i.test(v)) return true;
  return false;
}

function inferMethod(text: string, start: number, end: number): string {
  const before = text.slice(Math.max(0, start - 40), start);
  const mb = METHOD_BEFORE_RE.exec(before);
  if (mb) return mb[1]!.toUpperCase();
  // Só olha até o fim da instrução, para não pegar o método de outra chamada.
  const after = text.slice(end, Math.min(text.length, end + 160)).split(/[;\n]/, 1)[0]!;
  const ma = METHOD_AFTER_RE.exec(after);
  if (ma) return ma[1]!.toUpperCase();
  return "ANY";
}

function cleanPath(p: string): string | null {
  let path = p.replace(/\$\{[^}]{0,80}\}/g, "{id}");
  path = path.split("#")[0]!.split("?")[0]!;
  if (!path.startsWith("/")) path = `/${path}`;
  path = path.replace(/\/{2,}/g, "/");
  if (path.length < 2 || path.length > 300) return null;
  if (!PATH_CHARS_RE.test(path)) return null;
  if (!/[A-Za-z]{2,}/.test(path)) return null;
  if (STATIC_EXT_RE.test(path)) return null;
  if (path.startsWith("/*") || path.endsWith("/*")) return null;
  return redactPathSecrets(path);
}

export function analyzeJavaScript(source: string): JsAnalysis {
  const truncated = source.length > JS_MAX_BYTES;
  const text = truncated ? source.slice(0, JS_MAX_BYTES) : source;

  const endpoints: JsEndpointHint[] = [];
  const endpointKeys = new Set<string>();
  const externalUrls = new Set<string>();

  const addEndpoint = (ep: JsEndpointHint): void => {
    const key = `${ep.method} ${ep.host} ${ep.path}`;
    if (endpointKeys.has(key) || endpoints.length >= MAX_ENDPOINTS) return;
    endpointKeys.add(key);
    endpoints.push(ep);
  };

  STRING_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STRING_RE.exec(text)) !== null) {
    const value = m[2]!;
    const start = m.index;
    const end = start + m[0].length;

    const u = URL_RE.exec(value);
    if (u) {
      const scheme = u[1]!.toLowerCase();
      const host = u[2]!.toLowerCase();
      if (!host.includes(".")) continue;
      const port = u[3] ? Number(u[3]) : scheme === "http" ? 80 : 443;
      const path = u[4] ? cleanPath(u[4]) : null;
      if (externalUrls.size < MAX_EXTERNAL) externalUrls.add(`${scheme}://${host}${u[3] ? `:${u[3]}` : ""}`);
      if (path) addEndpoint({ method: inferMethod(text, start, end), host, scheme, port, path });
      continue;
    }

    if (value.startsWith("/") && !value.startsWith("//")) {
      const path = cleanPath(value);
      if (path && path.split("/").length >= 2) {
        addEndpoint({ method: inferMethod(text, start, end), host: "", scheme: "", port: 0, path });
      }
      continue;
    }

    if (RELATIVE_API_RE.test(value)) {
      const path = cleanPath(value);
      if (path) addEndpoint({ method: inferMethod(text, start, end), host: "", scheme: "", port: 0, path });
    }
  }

  // Indícios de segredo.
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
  const secrets: JsSecretHint[] = [];
  const seenSecrets = new Set<string>();
  for (const rule of SECRET_RULES) {
    rule.re.lastIndex = 0;
    let s: RegExpExecArray | null;
    while ((s = rule.re.exec(text)) !== null) {
      if (secrets.length >= MAX_SECRETS) break;
      const value = rule.group ? s[rule.group]! : s[0];
      if (rule.group && looksLikePlaceholder(value)) continue;
      // Deduplicação só em memória; o valor não é guardado nem resumido em hash.
      const dedupe = `${rule.kind}:${value}`;
      if (seenSecrets.has(dedupe)) continue;
      seenSecrets.add(dedupe);
      secrets.push({
        kind: rule.kind,
        masked: rule.kind === "Chave privada" ? "bloco de chave privada" : maskSecret(value),
        line: lineAt(text, s.index, lineStarts),
      });
    }
  }

  const sm = SOURCEMAP_RE.exec(text.slice(Math.max(0, text.length - 4096)));

  return {
    endpoints,
    externalUrls: Array.from(externalUrls),
    secrets,
    sourceMapUrl: sm && !sm[1]!.startsWith("data:") ? sm[1]! : sm ? "embutido no próprio arquivo (data URI)" : "",
    bytesAnalyzed: text.length,
    truncated,
  };
}
