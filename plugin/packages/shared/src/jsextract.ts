import { base64UrlDecode } from "./passive.ts";
import { sanitizeHttpText } from "./sanitize.ts";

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

// Leitura do lado do cliente: pontos onde dado vira HTML ou código, mensagens entre janelas,
// armazenamento local, rotas do roteador e lista de fontes do source map.
export type JsCodeHint = { kind: string; wstg: string[]; line: number; column: number; snippet: string };
export type JsMessageListener = { line: number; column: number; originCheck: boolean; snippet: string };
export type JsStorageKey = { api: "localStorage" | "sessionStorage"; key: string; sensitive: boolean };
export type JsSourceMapInfo = {
  status: "ausente" | "embutido" | "no histórico" | "fora do histórico";
  sources: string[];
  vendorCount: number;
};
export type JsClientSignals = {
  sinks: JsCodeHint[];
  messageListeners: JsMessageListener[];
  postMessageWildcard: JsCodeHint[];
  storage: JsStorageKey[];
  storageUses: number;
  websocketUses: number;
  routes: string[];
  sourceMap: JsSourceMapInfo;
};

export type JsAnalysis = {
  endpoints: JsEndpointHint[];
  externalUrls: string[];
  secrets: JsSecretHint[];
  sourceMapUrl: string;
  bytesAnalyzed: number;
  truncated: boolean;
  client: JsClientSignals;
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
const SOURCEMAP_PREFIX_RE = /\/[/*][#@]\s*$/;
const SOURCEMAP_VALUE_RE = /^[^\s*'"]+/;

// Última referência "//# sourceMappingURL=". Source map embutido (data URI) pode ser enorme,
// por isso a busca é por posição e não por expressão sobre o fim do arquivo.
function findSourceMapRef(text: string): string {
  const idx = text.lastIndexOf("sourceMappingURL=");
  if (idx < 0) return "";
  if (!SOURCEMAP_PREFIX_RE.test(text.slice(Math.max(0, idx - 8), idx))) return "";
  const m = SOURCEMAP_VALUE_RE.exec(text.slice(idx + 17));
  return m ? m[0] : "";
}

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

  // Busca no arquivo inteiro: o source map embutido costuma ficar além do limite de leitura.
  const smRef = findSourceMapRef(source);

  return {
    endpoints,
    externalUrls: Array.from(externalUrls),
    secrets,
    sourceMapUrl: smRef && !smRef.startsWith("data:") ? smRef : smRef ? "embutido no próprio arquivo (data URI)" : "",
    bytesAnalyzed: text.length,
    truncated,
    client: analyzeClientSide(text, lineStarts, smRef),
  };
}

// ---------------------------------------------------------------------------
// Lado do cliente. Expressões lineares e com limite de ocorrências por tipo.

type SinkRule = { kind: string; wstg: string[]; re: RegExp };
const SINK_RULES: SinkRule[] = [
  { kind: "innerHTML", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\.innerHTML\s*\+?=(?!=)/g },
  { kind: "outerHTML", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\.outerHTML\s*\+?=(?!=)/g },
  { kind: "insertAdjacentHTML", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\.insertAdjacentHTML\s*\(/g },
  { kind: "document.write", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\bdocument\.write(?:ln)?\s*\(/g },
  { kind: "srcdoc", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\.srcdoc\s*=(?!=)/g },
  { kind: "jQuery .html()", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\.html\s*\(\s*[^)\s]/g },
  { kind: "dangerouslySetInnerHTML", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\bdangerouslySetInnerHTML\b/g },
  { kind: "v-html", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\bv-html\b/g },
  { kind: "bypassSecurityTrust", wstg: ["WSTG-CLNT-01", "WSTG-CLNT-03"], re: /\bbypassSecurityTrust(?:Html|Script|Url|ResourceUrl|Style)\b/g },
  { kind: "eval", wstg: ["WSTG-CLNT-02"], re: /(?<![.\w$])eval\s*\(/g },
  { kind: "new Function", wstg: ["WSTG-CLNT-02"], re: /\bnew\s+Function\s*\(/g },
  { kind: "setTimeout/setInterval com texto", wstg: ["WSTG-CLNT-02"], re: /\bset(?:Timeout|Interval)\s*\(\s*["'`]/g },
  { kind: "Atribuição de location", wstg: ["WSTG-CLNT-04"], re: /\blocation\s*\.\s*(?:href\s*=(?!=)|assign\s*\(|replace\s*\()/g },
  { kind: "window.open", wstg: ["WSTG-CLNT-04"], re: /\bwindow\.open\s*\(/g },
];
const MAX_PER_SINK = 15;
const MAX_LISTENERS = 30;
const MAX_STORAGE = 100;
const MAX_ROUTES = 400;
const MAX_MAP_SOURCES = 500;

const LISTENER_RE = /(?:addEventListener\s*\(\s*["'`]message["'`]|\bonmessage\s*=(?!=))/g;
const POSTMESSAGE_STAR_RE = /\.postMessage\s*\([^;]{0,300}?,\s*["'`]\*["'`]/g;
const STORAGE_KEY_RE = /\b(localStorage|sessionStorage)\s*\.\s*(?:setItem|getItem|removeItem)\s*\(\s*["'`]([^"'`\n]{1,80})["'`]/g;
const STORAGE_INDEX_RE = /\b(localStorage|sessionStorage)\s*\[\s*["'`]([^"'`\n]{1,80})["'`]\s*\]/g;
const STORAGE_ANY_RE = /\b(?:localStorage|sessionStorage)\b/g;
const WEBSOCKET_RE = /\bnew\s+(?:WebSocket|SockJS)\s*\(|\bsocket\.io\b|\bwss?:\/\/[A-Za-z0-9.-]/g;
const ROUTE_RE = /\bpath\s*:\s*["'`](\/?[A-Za-z0-9_\-/:.*]{1,120})["'`]/g;
const SENSITIVE_KEY_RE = /token|jwt|auth|sess|senha|passw|secret|segredo|credential|cpf|cart(?:ao|ão)|card/i;

// Trecho curto para localizar o ponto no arquivo. Segredos são ocultados numa janela larga
// antes do corte, para que um valor cortado ao meio não escape da regra. Depois o trecho
// passa pelo sanitizador das evidências (e-mail, CPF, tokens).
const SNIPPET_MARK = "\u0000";
export function codeSnippet(text: string, index: number, length: number): string {
  const wideStart = Math.max(0, index - 300);
  const wideEnd = Math.min(text.length, index + Math.max(length, 0) + 320);
  let wide = text.slice(wideStart, index) + SNIPPET_MARK + text.slice(index, wideEnd);
  for (const rule of SECRET_RULES) {
    wide = wide.replace(new RegExp(rule.re.source, rule.re.flags), "{segredo}");
  }
  const at = wide.indexOf(SNIPPET_MARK);
  const center = at >= 0 ? at : 300;
  const clean = wide.replace(SNIPPET_MARK, "");
  let snip = clean.slice(Math.max(0, center - 30), center + Math.max(length, 0) + 50);
  // Bordas cortadas no meio de uma palavra longa podem ser pedaço de valor: saem.
  snip = snip.replace(/^[A-Za-z0-9_+/=-]{6,}/, "…").replace(/[A-Za-z0-9_+/=-]{6,}$/, "…");
  snip = sanitizeHttpText(snip.replace(/\s+/g, " ").trim(), "js-snippet").sanitized;
  return snip.length > 120 ? `${snip.slice(0, 120)}…` : snip;
}

function position(text: string, index: number, lineStarts: number[]): { line: number; column: number } {
  const line = lineAt(text, index, lineStarts);
  return { line, column: index - lineStarts[line - 1]! + 1 };
}

function decodeBase64(b64: string): string | null {
  try {
    return base64UrlDecode(b64);
  } catch {
    return null;
  }
}

// Lê só a lista "sources" do source map. O conteúdo das fontes (sourcesContent) não é guardado.
export function sourceMapSources(mapJson: string): { sources: string[]; vendorCount: number } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(mapJson);
  } catch {
    return null;
  }
  const raw = (parsed as { sources?: unknown })?.sources;
  if (!Array.isArray(raw)) return null;
  const sources: string[] = [];
  const seen = new Set<string>();
  let vendorCount = 0;
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const clean = item.replace(/^webpack:\/\/[^/]*\//, "").replace(/^\.\//, "").replace(/\?[^/]*$/, "");
    if (/(^|\/)node_modules\//.test(clean) || clean.startsWith("(webpack)") || clean.startsWith("webpack/")) {
      vendorCount++;
      continue;
    }
    if (!clean || seen.has(clean) || sources.length >= MAX_MAP_SOURCES) continue;
    seen.add(clean);
    sources.push(redactPathSecrets(clean));
  }
  return { sources, vendorCount };
}

export function emptyClientSignals(): JsClientSignals {
  return {
    sinks: [],
    messageListeners: [],
    postMessageWildcard: [],
    storage: [],
    storageUses: 0,
    websocketUses: 0,
    routes: [],
    sourceMap: { status: "ausente", sources: [], vendorCount: 0 },
  };
}

export function analyzeClientSide(text: string, lineStarts: number[], sourceMapRef: string): JsClientSignals {
  const out = emptyClientSignals();

  for (const rule of SINK_RULES) {
    rule.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    let n = 0;
    while ((m = rule.re.exec(text)) !== null && n < MAX_PER_SINK) {
      n++;
      out.sinks.push({ kind: rule.kind, wstg: rule.wstg, ...position(text, m.index, lineStarts), snippet: codeSnippet(text, m.index, m[0].length) });
    }
  }

  LISTENER_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LISTENER_RE.exec(text)) !== null && out.messageListeners.length < MAX_LISTENERS) {
    // Procura conferência de origem no trecho que segue o registro do ouvinte.
    // O trecho termina no próximo registro de ouvinte, para não emprestar a conferência de outro.
    const after = text.slice(m.index + m[0].length, Math.min(text.length, m.index + 800));
    const next = after.search(/addEventListener\s*\(|\bonmessage\s*=(?!=)/);
    const body = next >= 0 ? after.slice(0, next) : after;
    out.messageListeners.push({
      ...position(text, m.index, lineStarts),
      // location.origin não é conferência da origem da mensagem.
      originCheck: /(?<!location)\.origin\b/.test(body),
      snippet: codeSnippet(text, m.index, m[0].length),
    });
  }

  POSTMESSAGE_STAR_RE.lastIndex = 0;
  while ((m = POSTMESSAGE_STAR_RE.exec(text)) !== null && out.postMessageWildcard.length < MAX_LISTENERS) {
    out.postMessageWildcard.push({
      kind: "postMessage com destino *",
      wstg: ["WSTG-CLNT-11"],
      ...position(text, m.index, lineStarts),
      snippet: codeSnippet(text, m.index, 20),
    });
  }

  const storageSeen = new Set<string>();
  for (const re of [STORAGE_KEY_RE, STORAGE_INDEX_RE]) {
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null && out.storage.length < MAX_STORAGE) {
      const api = m[1] as "localStorage" | "sessionStorage";
      const key = m[2]!;
      const id = `${api}:${key}`;
      if (storageSeen.has(id)) continue;
      storageSeen.add(id);
      out.storage.push({ api, key, sensitive: SENSITIVE_KEY_RE.test(key) });
    }
  }
  STORAGE_ANY_RE.lastIndex = 0;
  while (STORAGE_ANY_RE.exec(text) !== null) out.storageUses++;
  WEBSOCKET_RE.lastIndex = 0;
  while (WEBSOCKET_RE.exec(text) !== null && out.websocketUses < 1000) out.websocketUses++;

  const routeSeen = new Set<string>();
  ROUTE_RE.lastIndex = 0;
  while ((m = ROUTE_RE.exec(text)) !== null && out.routes.length < MAX_ROUTES) {
    const raw = m[1]!;
    if (raw === "/" || raw === "**" || raw === "*" || /\.(js|css|png|svg|html?)$/i.test(raw)) continue;
    const route = redactPathSecrets(raw.startsWith("/") ? raw : `/${raw}`);
    if (routeSeen.has(route)) continue;
    routeSeen.add(route);
    out.routes.push(route);
  }

  if (sourceMapRef.startsWith("data:")) {
    out.sourceMap.status = "embutido";
    const comma = sourceMapRef.indexOf(",");
    const meta = sourceMapRef.slice(0, comma);
    const payload = sourceMapRef.slice(comma + 1);
    const json = meta.includes(";base64") ? decodeBase64(payload) : (() => {
      try {
        return decodeURIComponent(payload);
      } catch {
        return null;
      }
    })();
    const parsed = json ? sourceMapSources(json) : null;
    if (parsed) {
      out.sourceMap.sources = parsed.sources;
      out.sourceMap.vendorCount = parsed.vendorCount;
    }
  } else if (sourceMapRef) {
    out.sourceMap.status = "fora do histórico";
  }
  return out;
}
