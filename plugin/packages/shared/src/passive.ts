// Análise passiva do histórico: inventário de parâmetros, conferência por host e análise de
// sessão. Lê só o que o Caido já guardou; não envia nada ao alvo. Escrito para este projeto.
//
// Nenhum valor de parâmetro, cookie ou token fica no resultado: só nomes, forma do valor
// (número, UUID, URL...) e atributos. O cabeçalho e as chaves do payload de JWT são lidos
// para dizer o algoritmo, as claims presentes e a validade; os valores das claims não saem.

import { extractGraphqlOperation, normalizePathConservative } from "./normalize.ts";

export type HttpSample = {
  method: string;
  scheme: string;
  host: string;
  path: string;
  query: string;
  reqHeaders: Record<string, string[]>;
  reqBody: string;
  status: number | null;
  respHeaders: Record<string, string[]>;
  respBody: string;
};

export type ParamTag = { label: string; wstg: string[] };

export type ParamRecord = {
  name: string;
  location: "query" | "formulário" | "JSON";
  count: number;
  endpoints: string[];
  shapes: string[];
  tags: ParamTag[];
};

export type HostIssue = {
  key: string;
  label: string;
  wstg: string[];
  detail: string;
  count: number;
  examples: string[];
};

export type HostRecord = { host: string; samples: number; issues: HostIssue[] };

export type SessionTest = { text: string; wstg: string[] };

export type SessionMechanism = {
  kind: "cookie" | "jwt" | "oauth" | "saml" | "apikey" | "basic" | "bearer";
  label: string;
  where: string[];
  details: string[];
  tests: SessionTest[];
  examples: string[];
};

export type TrafficSignals = {
  graphql: number;
  websocket: number;
  fileUpload: number;
  xmlBody: number;
  htmlPages: number;
  jsonApi: number;
  plainHttp: number;
};

export type PassiveReport = {
  createdAt: string;
  requestsAnalyzed: number;
  truncated: boolean;
  params: ParamRecord[];
  hosts: HostRecord[];
  session: SessionMechanism[];
  signals: TrafficSignals;
};

const MAX_PARAMS = 1500;
const MAX_EXAMPLES = 5;
const MAX_ENDPOINTS_PER_PARAM = 10;
const MAX_JSON_KEYS = 200;

// ---------- Marcações de parâmetro ----------

type TagRule = { re: RegExp; tag: ParamTag };

const TAG_RULES: TagRule[] = [
  {
    re: /^(id|uuid|guid)$|(_|-)(id|uuid|guid)$|^(account|conta|contrato|cliente|customer|user|usuario|order|pedido|invoice|fatura|documento|doc)(_?id|_?num|_?numero)?$/i,
    tag: { label: "Referência a objeto", wstg: ["WSTG-ATHZ-04", "INST-API-01"] },
  },
  // camelCase (contaId, userUUID): sensível a maiúsculas, para não pegar valid, paid, android.
  { re: /[a-z](Id|ID|Uuid|UUID|Guid|GUID)$/, tag: { label: "Referência a objeto", wstg: ["WSTG-ATHZ-04", "INST-API-01"] } },
  {
    re: /^(url|uri|redirect|redirect_?uri|redirect_?url|return|return_?url|returnto|next|continue|dest|destination|goto|target|link|callback_?url|webhook|feed|site|domain|host|image_?url|src)$/i,
    tag: { label: "URL ou redirecionamento", wstg: ["WSTG-CLNT-04", "WSTG-INPV-19", "INST-API-07"] },
  },
  {
    re: /^(file|filename|file_?name|path|filepath|dir|folder|include|page|doc|download|attachment|anexo|arquivo)$/i,
    tag: { label: "Arquivo ou caminho", wstg: ["WSTG-ATHZ-01", "WSTG-BUSL-08"] },
  },
  { re: /^(callback|jsonp|cb)$/i, tag: { label: "Callback JSONP", wstg: ["WSTG-CLNT-13"] } },
  { re: /^(cmd|exec|command|run|shell|ping|process)$/i, tag: { label: "Comando", wstg: ["WSTG-INPV-12"] } },
  {
    re: /^(q|query|search|busca|filter|filtro|sort|order|order_?by|sortby|where|column|coluna)$/i,
    tag: { label: "Busca, filtro ou ordenação", wstg: ["WSTG-INPV-05"] },
  },
  {
    re: /^(role|roles|admin|is_?admin|permission|permissions|perfil|group|groups|privilege|scope|tipo_?usuario|user_?type)$/i,
    tag: { label: "Papel ou privilégio", wstg: ["WSTG-ATHZ-03", "INST-API-03", "INST-API-05"] },
  },
  {
    re: /^(price|preco|valor|amount|quantity|qty|quantidade|discount|desconto|total|taxa|limit|limite)$/i,
    tag: { label: "Valor de negócio", wstg: ["INST-API-06", "INST-API-04"] },
  },
  { re: /^(template|tpl|view|render|layout|theme)$/i, tag: { label: "Modelo de página", wstg: ["WSTG-INPV-18"] } },
  { re: /^(xml|soap|wsdl)$/i, tag: { label: "XML", wstg: ["WSTG-INPV-07"] } },
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JWT_RE = /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/;
const JWT_GLOBAL_RE = /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;

export function valueShape(v: unknown): string {
  if (v === null || v === undefined || v === "") return "vazio";
  if (typeof v === "number") return "número";
  if (typeof v === "boolean") return "booleano";
  if (typeof v === "object") return "lista ou objeto";
  const s = String(v);
  if (/^-?\d{1,19}$/.test(s)) return "número";
  if (UUID_RE.test(s)) return "UUID";
  if (/^https?:\/\//i.test(s) || /^https?%3A%2F%2F/i.test(s)) return "URL";
  if (/^[^@\s]{1,64}@[^@\s]{1,255}\.[a-z]{2,}$/i.test(s)) return "e-mail";
  if (JWT_RE.test(s) && s.startsWith("eyJ")) return "JWT";
  if (/^(true|false)$/i.test(s)) return "booleano";
  if (/^[A-Za-z0-9+/_-]{24,}={0,2}$/.test(s)) return "base64 ou token";
  return "texto";
}

export function tagsForParam(name: string, shapes: Iterable<string>): ParamTag[] {
  const tags: ParamTag[] = [];
  const base = name.split(/[.[\]]/).filter(Boolean).pop() ?? name;
  for (const r of TAG_RULES) if (r.re.test(base) && !tags.some((t) => t.label === r.tag.label)) tags.push(r.tag);
  const sh = new Set(shapes);
  if (sh.has("URL") && !tags.some((t) => t.label === "URL ou redirecionamento")) {
    tags.push({ label: "URL ou redirecionamento", wstg: ["WSTG-CLNT-04", "WSTG-INPV-19", "INST-API-07"] });
  }
  if ((sh.has("UUID") || sh.has("número")) && /(^id|[_-]id|[a-z]Id|ID)$/.test(base) && !tags.some((t) => t.label === "Referência a objeto")) {
    tags.push({ label: "Referência a objeto", wstg: ["WSTG-ATHZ-04", "INST-API-01"] });
  }
  return tags;
}

// ---------- Utilitários ----------

// Só guarda como nome o que parece nome de campo. Parte de query sem "=" e chave JSON
// que na verdade é dado (e-mail, CPF, token) ficam de fora.
export function looksLikeParamName(name: string): boolean {
  if (!name || name.length > 64) return false;
  if (!/^[A-Za-z_$][A-Za-z0-9_$.\-\[\]]*$/.test(name)) return false;
  const last = name.split(/[.[\]]/).filter(Boolean).pop() ?? name;
  const digits = (last.match(/\d/g) ?? []).length;
  if (digits >= 3 && digits / last.length >= 0.25) return false;
  if (last.length >= 24 && !/[_.-]/.test(last) && /\d/.test(last)) return false;
  return true;
}

const OPAQUE_SEGMENT_RE = /^(?=[^/]*\d)(?=[^/]*[A-Za-z])[A-Za-z0-9_\-.~%=]{20,}$/;
// Caminho para inventário e exemplos: IDs, UUIDs, tokens e e-mails viram marcadores.
export function safePath(rawPath: string): string {
  return normalizePathConservative(rawPath)
    .split("/")
    .map((seg) => {
      if (!seg || seg.startsWith("{")) return seg;
      if (/@|%40/.test(seg)) return "{email}";
      if (seg.startsWith("eyJ") || OPAQUE_SEGMENT_RE.test(seg)) return "{token}";
      if (/^\d{11}$|^\d{14}$|^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(seg)) return "{documento}";
      return seg;
    })
    .join("/");
}

function header(h: Record<string, string[]>, name: string): string[] {
  const want = name.toLowerCase();
  for (const [k, v] of Object.entries(h)) if (k.toLowerCase() === want) return v;
  return [];
}

function first(h: Record<string, string[]>, name: string): string {
  return header(h, name)[0] ?? "";
}

function decodeQueryNames(q: string): Array<{ name: string; value: string }> {
  const out: Array<{ name: string; value: string }> = [];
  for (const part of q.replace(/^\?/, "").split("&")) {
    if (!part) continue;
    const i = part.indexOf("=");
    const rawName = i >= 0 ? part.slice(0, i) : part;
    const rawValue = i >= 0 ? part.slice(i + 1) : "";
    let name = rawName;
    let value = rawValue;
    try {
      name = decodeURIComponent(rawName.replace(/\+/g, " "));
      value = decodeURIComponent(rawValue.replace(/\+/g, " "));
    } catch {
      // nome mal codificado fica como veio
    }
    if (i >= 0 && looksLikeParamName(name)) out.push({ name, value });
  }
  return out;
}

function jsonKeys(v: unknown, prefix: string, out: Array<{ name: string; value: unknown }>, depth: number): void {
  if (out.length >= MAX_JSON_KEYS || depth > 4) return;
  if (Array.isArray(v)) {
    if (v.length > 0) jsonKeys(v[0], `${prefix}[]`, out, depth + 1);
    return;
  }
  if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (out.length >= MAX_JSON_KEYS) return;
      if (!looksLikeParamName(k)) continue;
      const name = prefix ? `${prefix}.${k}` : k;
      if (val && typeof val === "object" && !Array.isArray(val)) jsonKeys(val, name, out, depth + 1);
      else {
        out.push({ name, value: Array.isArray(val) ? val : val });
        if (Array.isArray(val) && val.length > 0 && val[0] && typeof val[0] === "object") jsonKeys(val[0], `${name}[]`, out, depth + 1);
      }
    }
  }
}

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_INDEX: Record<string, number> = {};
for (let i = 0; i < B64_CHARS.length; i++) B64_INDEX[B64_CHARS[i]!] = i;

// Base64 comum ou base64url, sem depender de atob (que pode não existir no backend do Caido).
export function base64UrlDecode(s: string): string {
  const b64 = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  let bits = 0;
  let acc = 0;
  const bytes: number[] = [];
  for (let k = 0; k < b64.length; k++) {
    const c = b64[k]!;
    if (c === "=") break;
    const idx = B64_INDEX[c];
    if (idx === undefined) throw new Error("base64 inválido");
    acc = ((acc << 6) | idx) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  // UTF-8 simples, suficiente para JSON. Monta o texto em blocos para não concatenar byte a byte.
  const codes: number[] = [];
  const parts: string[] = [];
  const flush = (): void => {
    parts.push(String.fromCharCode.apply(null, codes));
    codes.length = 0;
  };
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    if (b < 0x80) codes.push(b);
    else if (b >= 0xc0 && b < 0xe0 && i + 1 < bytes.length) codes.push(((b & 0x1f) << 6) | (bytes[++i]! & 0x3f));
    else if (b >= 0xe0 && b < 0xf0 && i + 2 < bytes.length) {
      codes.push(((b & 0x0f) << 12) | ((bytes[i + 1]! & 0x3f) << 6) | (bytes[i + 2]! & 0x3f));
      i += 2;
    } else codes.push(63);
    if (codes.length >= 8192) flush();
  }
  flush();
  return parts.join("");
}

export type JwtInfo = { alg: string; claims: string[]; lifetimeMinutes: number | null; hasKid: boolean; hasJku: boolean };

export function inspectJwt(token: string): JwtInfo | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const head = JSON.parse(base64UrlDecode(parts[0]!)) as Record<string, unknown>;
    const body = JSON.parse(base64UrlDecode(parts[1]!)) as Record<string, unknown>;
    if (!head || typeof head !== "object" || !body || typeof body !== "object") return null;
    const exp = typeof body.exp === "number" ? body.exp : null;
    const iat = typeof body.iat === "number" ? body.iat : null;
    return {
      alg: typeof head.alg === "string" ? head.alg.slice(0, 20) : "?",
      claims: Object.keys(body).slice(0, 40),
      lifetimeMinutes: exp !== null && iat !== null ? Math.round((exp - iat) / 60) : null,
      hasKid: "kid" in head,
      hasJku: "jku" in head || "x5u" in head,
    };
  } catch {
    return null;
  }
}

const SESSION_COOKIE_RE = /sess|^sid$|jsessionid|aspnet|phpsessid|connect\.sid|_session$|^token$|auth|jwt/i;
const API_KEY_HEADER_RE = /^(x-api-key|api-key|apikey|x-auth-token|x-access-token|x-apikey|ocp-apim-subscription-key)$/i;
const VERSION_RE = /\d+\.\d+/;

const ERROR_SIGNATURES: Array<{ re: RegExp; label: string }> = [
  { re: /\bat (java|javax|org\.springframework|com\.sun)\.[\w.$]+\(/, label: "pilha de chamadas Java" },
  { re: /Traceback \(most recent call last\)/, label: "pilha de chamadas Python" },
  { re: /System\.[A-Za-z.]+Exception|at [\w.]+\([^)]*\) in [^\n]+:line \d+/, label: "exceção .NET" },
  { re: /ORA-\d{5}|SQLSTATE\[|You have an error in your SQL syntax|Microsoft OLE DB Provider|PG::\w+Error|SQLException/, label: "erro de banco de dados" },
  { re: /Fatal error: [^\n]{0,300}? on line \d+|Warning: [^\n]{0,300}? in \/[^\s]{1,300} on line \d+/, label: "erro PHP" },
  { re: /\bat [\w$.<>]+ \((\/|[A-Z]:\\)[^)]+:\d+:\d+\)/, label: "pilha de chamadas Node.js" },
];

// ---------- Acumulador ----------

type HostAcc = {
  samples: number;
  issues: Map<string, HostIssue>;
  html: number;
  htmlNoCsp: number;
  htmlNoFrame: number;
  httpsOk: number;
  httpsNoHsts: number;
  responses: number;
  noSniff: number;
};

type SessAcc = SessionMechanism & { seen: Set<string> };

export class PassiveAccumulator {
  private params = new Map<string, { rec: ParamRecord; shapes: Set<string>; eps: Set<string> }>();
  private hosts = new Map<string, HostAcc>();
  private session = new Map<string, SessAcc>();
  private signals: TrafficSignals = { graphql: 0, websocket: 0, fileUpload: 0, xmlBody: 0, htmlPages: 0, jsonApi: 0, plainHttp: 0 };
  private count = 0;
  private jwtAlgs = new Set<string>();
  private jwtClaims = new Set<string>();
  private jwtLifetimes = new Set<string>();
  private jwtFlags = new Set<string>();
  private oauthFlags = new Set<string>();

  get analyzed(): number {
    return this.count;
  }

  add(s: HttpSample): void {
    this.count++;
    const endpoint = `${s.method} ${s.host}${safePath(s.path)}`;
    this.collectParams(s, endpoint);
    this.collectHost(s, endpoint);
    this.collectSession(s, endpoint);
    this.collectSignals(s);
  }

  private addParam(name: string, location: ParamRecord["location"], value: unknown, endpoint: string): void {
    const key = `${location}|${name}`;
    let p = this.params.get(key);
    if (!p) {
      if (this.params.size >= MAX_PARAMS) return;
      p = { rec: { name, location, count: 0, endpoints: [], shapes: [], tags: [] }, shapes: new Set(), eps: new Set() };
      this.params.set(key, p);
    }
    p.rec.count++;
    p.shapes.add(valueShape(value));
    if (p.eps.size < MAX_ENDPOINTS_PER_PARAM) p.eps.add(endpoint);
  }

  private collectParams(s: HttpSample, endpoint: string): void {
    for (const q of decodeQueryNames(s.query)) this.addParam(q.name, "query", q.value, endpoint);
    if (!s.reqBody) return;
    const ct = first(s.reqHeaders, "content-type").toLowerCase();
    if (ct.includes("application/x-www-form-urlencoded")) {
      for (const q of decodeQueryNames(s.reqBody)) this.addParam(q.name, "formulário", q.value, endpoint);
    } else if (ct.includes("json") || /^\s*[{[]/.test(s.reqBody)) {
      try {
        const keys: Array<{ name: string; value: unknown }> = [];
        jsonKeys(JSON.parse(s.reqBody), "", keys, 0);
        for (const k of keys) this.addParam(k.name, "JSON", k.value, endpoint);
      } catch {
        // corpo não é JSON válido
      }
    }
  }

  private hostAcc(host: string): HostAcc {
    let h = this.hosts.get(host);
    if (!h) {
      h = { samples: 0, issues: new Map(), html: 0, htmlNoCsp: 0, htmlNoFrame: 0, httpsOk: 0, httpsNoHsts: 0, responses: 0, noSniff: 0 };
      this.hosts.set(host, h);
    }
    return h;
  }

  private issue(h: HostAcc, key: string, label: string, wstg: string[], detail: string, example: string): void {
    let i = h.issues.get(key);
    if (!i) {
      i = { key, label, wstg, detail, count: 0, examples: [] };
      h.issues.set(key, i);
    }
    i.count++;
    if (i.examples.length < MAX_EXAMPLES && !i.examples.includes(example)) i.examples.push(example);
  }

  private collectHost(s: HttpSample, endpoint: string): void {
    const h = this.hostAcc(s.host);
    h.samples++;
    if (s.scheme === "http") {
      this.issue(h, "http", "Tráfego sem TLS", ["WSTG-CRYP-03", "WSTG-ATHN-01"], "Requisições em HTTP sem criptografia.", endpoint);
    }
    if (s.status === null) return;
    h.responses++;
    const ok = s.status >= 200 && s.status < 400;
    const ct = first(s.respHeaders, "content-type").toLowerCase();
    if (first(s.respHeaders, "x-content-type-options").toLowerCase().includes("nosniff")) h.noSniff++;

    if (ok && s.scheme === "https") {
      h.httpsOk++;
      if (!first(s.respHeaders, "strict-transport-security")) {
        h.httpsNoHsts++;
        this.issue(h, "hsts", "Sem HSTS", ["WSTG-CONF-07"], "Resposta HTTPS sem Strict-Transport-Security.", endpoint);
      }
    }
    if (ok && ct.includes("text/html")) {
      h.html++;
      const csp = header(s.respHeaders, "content-security-policy").join(";").toLowerCase();
      if (!csp) {
        h.htmlNoCsp++;
        this.issue(h, "csp", "Página sem CSP", ["WSTG-CLNT-01", "WSTG-CLNT-02"], "Página HTML sem Content-Security-Policy.", endpoint);
      }
      const xfo = first(s.respHeaders, "x-frame-options");
      if (!xfo && !csp.includes("frame-ancestors")) {
        h.htmlNoFrame++;
        this.issue(h, "frame", "Página pode ser carregada em iframe (clickjacking)", ["WSTG-CLNT-09"], "Página HTML sem X-Frame-Options nem frame-ancestors.", endpoint);
      }
    }

    for (const sc of header(s.respHeaders, "set-cookie")) {
      const name = sc.split("=")[0]!.trim().slice(0, 80);
      const lower = sc.toLowerCase();
      const missing: string[] = [];
      if (!/;\s*secure\b/.test(lower)) missing.push("Secure");
      if (!/;\s*httponly\b/.test(lower)) missing.push("HttpOnly");
      if (!/;\s*samesite=/.test(lower)) missing.push("SameSite");
      if (missing.length > 0) {
        this.issue(h, `cookie:${name}`, `Cookie ${name} sem ${missing.join(", ")}`, ["WSTG-SESS-02"], `Atributos ausentes em Set-Cookie: ${missing.join(", ")}.`, endpoint);
      }
      if (/;\s*samesite=none/.test(lower)) {
        this.issue(h, `cookie-none:${name}`, `Cookie ${name} com SameSite=None`, ["WSTG-SESS-02", "WSTG-SESS-05"], "O navegador envia o cookie em requisições de outros sites. Conferir proteção contra CSRF.", endpoint);
      }
    }

    const acao = first(s.respHeaders, "access-control-allow-origin");
    if (acao) {
      const origin = first(s.reqHeaders, "origin");
      const creds = first(s.respHeaders, "access-control-allow-credentials").toLowerCase() === "true";
      const originHost = /^[a-z][a-z0-9+.-]*:\/\/([^/:]+)/i.exec(origin)?.[1]?.toLowerCase() ?? "";
      if (origin && acao === origin && originHost !== s.host.toLowerCase()) {
        this.issue(
          h,
          "cors-reflete",
          creds ? "CORS devolve a origem de quem pede, com credenciais" : "CORS devolve a origem de quem pede",
          ["WSTG-CLNT-07"],
          "Access-Control-Allow-Origin igual ao Origin recebido. Confirme com uma origem que não seja do banco.",
          endpoint,
        );
      } else if (acao === "*") {
        this.issue(h, "cors-curinga", "CORS liberado para qualquer origem", ["WSTG-CLNT-07"], "Access-Control-Allow-Origin: *.", endpoint);
      }
    }

    for (const name of ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version"]) {
      const v = first(s.respHeaders, name);
      if (v && VERSION_RE.test(v)) {
        this.issue(h, `versao:${name}:${v.slice(0, 60)}`, `Versão exposta em ${name}: ${v.slice(0, 60)}`, ["WSTG-INFO-02", "WSTG-INFO-08"], "Cabeçalho de resposta com nome e versão de software.", endpoint);
      }
    }

    if (s.status >= 400 || s.respBody) {
      const body = s.respBody.slice(0, 32_000);
      for (const sig of ERROR_SIGNATURES) {
        if (sig.re.test(body)) {
          this.issue(h, `erro:${sig.label}`, `Mensagem de erro detalhada (${sig.label})`, ["WSTG-ERRH-01", "WSTG-ERRH-02"], "Resposta com detalhe interno de erro.", endpoint);
        }
      }
    }
  }

  private mech(kind: SessionMechanism["kind"], key: string, build: () => SessionMechanism): SessAcc {
    let m = this.session.get(key);
    if (!m) {
      m = { ...build(), seen: new Set() };
      this.session.set(key, m);
    }
    return m;
  }

  private mark(m: SessAcc, where: string, endpoint: string): void {
    if (!m.where.includes(where) && m.where.length < 10) m.where.push(where);
    if (m.examples.length < MAX_EXAMPLES && !m.examples.includes(endpoint)) m.examples.push(endpoint);
  }

  private noteJwt(token: string, where: string, endpoint: string): void {
    const info = inspectJwt(token);
    if (!info) return;
    const m = this.mech("jwt", "jwt", () => ({
      kind: "jwt",
      label: "JWT",
      where: [],
      details: [],
      tests: JWT_TESTS,
      examples: [],
    }));
    this.mark(m, where, endpoint);
    this.jwtAlgs.add(info.alg);
    for (const c of info.claims) if (this.jwtClaims.size < 40) this.jwtClaims.add(c);
    this.jwtLifetimes.add(info.lifetimeMinutes === null ? "validade não calculada (falta exp ou iat)" : `${info.lifetimeMinutes} min`);
    if (info.hasKid) this.jwtFlags.add("cabeçalho com kid");
    if (info.hasJku) this.jwtFlags.add("cabeçalho com jku ou x5u");
    if (info.alg.toLowerCase() === "none") this.jwtFlags.add("token com alg none observado");
  }

  private collectSession(s: HttpSample, endpoint: string): void {
    // Cookies de sessão definidos pelo servidor.
    for (const sc of header(s.respHeaders, "set-cookie")) {
      const name = sc.split("=")[0]!.trim().slice(0, 80);
      if (!SESSION_COOKIE_RE.test(name)) continue;
      const lower = sc.toLowerCase();
      const m = this.mech("cookie", `cookie:${name}`, () => ({
        kind: "cookie",
        label: `Cookie de sessão ${name}`,
        where: [],
        details: [],
        tests: COOKIE_TESTS,
        examples: [],
      }));
      this.mark(m, `Set-Cookie em ${s.host}`, endpoint);
      const attrs = [
        /;\s*secure\b/.test(lower) ? "Secure" : "sem Secure",
        /;\s*httponly\b/.test(lower) ? "HttpOnly" : "sem HttpOnly",
        /;\s*samesite=(\w+)/.exec(lower)?.[1] ? `SameSite=${/;\s*samesite=(\w+)/.exec(lower)![1]}` : "sem SameSite",
        /;\s*(expires|max-age)=/.test(lower) ? "persistente" : "de sessão do navegador",
      ].join(", ");
      if (!m.details.includes(attrs) && m.details.length < 6) m.details.push(attrs);
      const v = sc.slice(name.length + 1).split(";")[0] ?? "";
      if (JWT_RE.test(v)) this.noteJwt(JWT_RE.exec(v)![0], `cookie ${name}`, endpoint);
    }

    // Authorization e chaves de API.
    const auth = first(s.reqHeaders, "authorization");
    if (/^bearer\s+/i.test(auth)) {
      const tok = auth.replace(/^bearer\s+/i, "").trim();
      if (JWT_RE.test(tok)) this.noteJwt(JWT_RE.exec(tok)![0], "cabeçalho Authorization", endpoint);
      else {
        const m = this.mech("bearer", "bearer", () => ({
          kind: "bearer",
          label: "Token opaco no Authorization",
          where: [],
          details: [],
          tests: BEARER_TESTS,
          examples: [],
        }));
        this.mark(m, "cabeçalho Authorization", endpoint);
      }
    } else if (/^basic\s+/i.test(auth)) {
      const m = this.mech("basic", "basic", () => ({
        kind: "basic",
        label: "Autenticação Basic",
        where: [],
        details: [],
        tests: BASIC_TESTS,
        examples: [],
      }));
      this.mark(m, "cabeçalho Authorization", endpoint);
    }
    for (const name of Object.keys(s.reqHeaders)) {
      if (!API_KEY_HEADER_RE.test(name)) continue;
      const m = this.mech("apikey", "apikey", () => ({
        kind: "apikey",
        label: "Chave de API em cabeçalho",
        where: [],
        details: [],
        tests: APIKEY_TESTS,
        examples: [],
      }));
      this.mark(m, `cabeçalho ${name}`, endpoint);
    }
    // JWT em cookie enviado pelo cliente.
    for (const c of first(s.reqHeaders, "cookie").split(";")) {
      const i = c.indexOf("=");
      if (i < 0) continue;
      const v = c.slice(i + 1).trim();
      if (v.startsWith("eyJ") && JWT_RE.test(v)) this.noteJwt(JWT_RE.exec(v)![0], `cookie ${c.slice(0, i).trim().slice(0, 60)}`, endpoint);
    }
    // JWT devolvido no corpo (login).
    if (s.respBody && /json/i.test(first(s.respHeaders, "content-type"))) {
      JWT_GLOBAL_RE.lastIndex = 0;
      const hit = JWT_GLOBAL_RE.exec(s.respBody.slice(0, 32_000));
      if (hit) this.noteJwt(hit[0], "corpo de resposta", endpoint);
    }

    // OAuth 2.0 e OpenID Connect.
    const q = new Map(decodeQueryNames(s.query).map((x) => [x.name.toLowerCase(), x.value]));
    const formBody = /x-www-form-urlencoded/i.test(first(s.reqHeaders, "content-type"))
      ? new Map(decodeQueryNames(s.reqBody).map((x) => [x.name.toLowerCase(), x.value]))
      : new Map<string, string>();
    const isAuthorize = q.has("response_type") && q.has("client_id");
    const isToken = /\/token$/i.test(s.path) && (formBody.has("grant_type") || q.has("grant_type"));
    const isDiscovery = /\.well-known\/openid-configuration$/i.test(s.path);
    if (isAuthorize || isToken || isDiscovery) {
      const m = this.mech("oauth", "oauth", () => ({
        kind: "oauth",
        label: "OAuth 2.0 ou OpenID Connect",
        where: [],
        details: [],
        tests: OAUTH_TESTS,
        examples: [],
      }));
      this.mark(m, isAuthorize ? "rota authorize" : isToken ? "rota token" : "descoberta OpenID", endpoint);
      if (isAuthorize) {
        if (!q.get("state")) this.oauthFlags.add("pedido de autorização sem state");
        if (!q.has("code_challenge")) this.oauthFlags.add("pedido de autorização sem PKCE");
        const rt = (q.get("response_type") ?? "").toLowerCase();
        if (rt.split(/[ +]/).includes("token")) this.oauthFlags.add("fluxo implícito (response_type=token)");
        const ru = q.get("redirect_uri");
        if (ru) {
          const host = /^https?:\/\/([^/:?#]+)/i.exec(ru)?.[1];
          if (host) this.oauthFlags.add(`redirect_uri para ${host.toLowerCase()}`);
        }
      }
      if (isToken) {
        const gt = formBody.get("grant_type") ?? q.get("grant_type") ?? "";
        if (gt) this.oauthFlags.add(`grant_type ${gt.slice(0, 40)}`);
      }
    }
    if (q.has("access_token") || q.has("id_token")) {
      this.oauthFlags.add("token na URL");
      const m = this.mech("oauth", "oauth", () => ({
        kind: "oauth",
        label: "OAuth 2.0 ou OpenID Connect",
        where: [],
        details: [],
        tests: OAUTH_TESTS,
        examples: [],
      }));
      this.mark(m, "token na URL", endpoint);
    }

    // SAML.
    if (q.has("samlrequest") || q.has("samlresponse") || formBody.has("samlresponse") || formBody.has("samlrequest")) {
      const m = this.mech("saml", "saml", () => ({
        kind: "saml",
        label: "SAML",
        where: [],
        details: [],
        tests: SAML_TESTS,
        examples: [],
      }));
      this.mark(m, q.has("samlrequest") || formBody.has("samlrequest") ? "SAMLRequest" : "SAMLResponse", endpoint);
    }
  }

  private collectSignals(s: HttpSample): void {
    const reqCtG = first(s.reqHeaders, "content-type").toLowerCase();
    if (/graphql/i.test(s.path) || reqCtG.includes("graphql") || extractGraphqlOperation("/graphql", s.reqBody) !== "") this.signals.graphql++;
    if (s.status === 101 || /websocket/i.test(first(s.reqHeaders, "upgrade"))) this.signals.websocket++;
    const reqCt = first(s.reqHeaders, "content-type").toLowerCase();
    if (reqCt.includes("multipart/form-data")) this.signals.fileUpload++;
    if (reqCt.includes("xml")) this.signals.xmlBody++;
    const respCt = first(s.respHeaders, "content-type").toLowerCase();
    if (respCt.includes("text/html")) this.signals.htmlPages++;
    if (respCt.includes("json")) this.signals.jsonApi++;
    if (s.scheme === "http") this.signals.plainHttp++;
  }

  result(createdAt: string, truncated: boolean): PassiveReport {
    const params = Array.from(this.params.values())
      .map((p) => {
        const shapes = Array.from(p.shapes).sort();
        return { ...p.rec, shapes, endpoints: Array.from(p.eps), tags: tagsForParam(p.rec.name, shapes) };
      })
      .sort((a, b) => b.tags.length - a.tags.length || b.count - a.count || (a.name < b.name ? -1 : 1));

    const hosts: HostRecord[] = Array.from(this.hosts.entries())
      .map(([host, h]) => {
        const issues = Array.from(h.issues.values());
        // Sem nosniff em nenhuma resposta do host.
        if (h.responses >= 3 && h.noSniff === 0) {
          issues.push({
            key: "nosniff",
            label: "Sem X-Content-Type-Options",
            wstg: ["WSTG-CONF-02"],
            detail: "Nenhuma resposta do host trouxe nosniff.",
            count: h.responses,
            examples: [],
          });
        }
        return { host, samples: h.samples, issues: issues.sort((a, b) => (a.label < b.label ? -1 : 1)) };
      })
      .sort((a, b) => b.issues.length - a.issues.length || (a.host < b.host ? -1 : 1));

    const session: SessionMechanism[] = Array.from(this.session.values()).map(({ seen: _seen, ...m }) => {
      if (m.kind === "jwt") {
        m.details = [
          `algoritmo: ${Array.from(this.jwtAlgs).join(", ")}`,
          `claims: ${Array.from(this.jwtClaims).join(", ")}`,
          `validade: ${Array.from(this.jwtLifetimes).join(", ")}`,
          ...Array.from(this.jwtFlags),
        ];
      }
      if (m.kind === "oauth") m.details = Array.from(this.oauthFlags).slice(0, 12);
      return m;
    });

    return { createdAt, requestsAnalyzed: this.count, truncated, params, hosts, session, signals: { ...this.signals } };
  }
}

// ---------- O que testar em cada mecanismo ----------

const COOKIE_TESTS: SessionTest[] = [
  { text: "Conferir Secure, HttpOnly e SameSite no cookie de sessão.", wstg: ["WSTG-SESS-02"] },
  { text: "Fixação de sessão: o identificador muda depois do login?", wstg: ["WSTG-SESS-03"] },
  { text: "Logout invalida a sessão no servidor (reenviar o cookie antigo depois de sair).", wstg: ["WSTG-SESS-06"] },
  { text: "Tempo de expiração por inatividade e tempo máximo.", wstg: ["WSTG-SESS-07"] },
  { text: "Proteção contra CSRF nas ações que mudam estado.", wstg: ["WSTG-SESS-05"] },
  { text: "Identificador de sessão em URL, log ou resposta.", wstg: ["WSTG-SESS-04"] },
];

const JWT_TESTS: SessionTest[] = [
  { text: "Servidor aceita token com alg none ou sem assinatura?", wstg: ["WSTG-SESS-01", "INST-API-02"] },
  { text: "Troca de algoritmo RS para HS usando a chave pública como segredo.", wstg: ["WSTG-SESS-01", "INST-API-02"] },
  { text: "Assinatura conferida: alterar uma claim e reenviar.", wstg: ["WSTG-SESS-01", "INST-API-02"] },
  { text: "exp presente e respeitado; validade compatível com o risco.", wstg: ["WSTG-SESS-07"] },
  { text: "kid ou jku manipuláveis (caminho de arquivo, URL externa).", wstg: ["WSTG-SESS-01"] },
  { text: "Dados sensíveis no payload, que é só codificado.", wstg: ["WSTG-SESS-04", "WSTG-CRYP-04"] },
  { text: "Token continua válido depois do logout ou da troca de senha.", wstg: ["WSTG-SESS-06"] },
  { text: "Claims de papel ou de dono do recurso usadas sem conferência no servidor.", wstg: ["WSTG-ATHZ-03", "INST-API-01"] },
];

const OAUTH_TESTS: SessionTest[] = [
  { text: "state ausente, fixo ou não conferido no retorno.", wstg: ["WSTG-SESS-05", "WSTG-ATHN-04"] },
  { text: "redirect_uri aceito com outro host, caminho ou parâmetro.", wstg: ["WSTG-CLNT-04", "WSTG-ATHN-04"] },
  { text: "PKCE ausente em cliente público (SPA ou mobile).", wstg: ["WSTG-ATHN-04"] },
  { text: "Token em URL, histórico do navegador ou Referer.", wstg: ["WSTG-SESS-04"] },
  { text: "Escopo concedido maior que o pedido; troca de client_id.", wstg: ["WSTG-ATHZ-02"] },
  { text: "Reuso do código de autorização.", wstg: ["WSTG-ATHN-04"] },
];

const SAML_TESTS: SessionTest[] = [
  { text: "Assinatura da asserção conferida (remover ou alterar a assinatura).", wstg: ["WSTG-ATHN-04"] },
  { text: "Reuso da mesma asserção e janela de validade.", wstg: ["WSTG-ATHN-04", "WSTG-SESS-07"] },
  { text: "Destino e audiência conferidos.", wstg: ["WSTG-ATHN-04"] },
];

const APIKEY_TESTS: SessionTest[] = [
  { text: "Chave exposta em JavaScript, URL ou repositório.", wstg: ["WSTG-INFO-05", "INST-API-02"] },
  { text: "Mesma chave para perfis diferentes; chave sozinha dá acesso a dados de usuário.", wstg: ["INST-API-02", "INST-API-05"] },
  { text: "Requisição sem a chave ou com chave inválida.", wstg: ["INST-API-02"] },
];

const BASIC_TESTS: SessionTest[] = [
  { text: "Credencial trafega só em TLS.", wstg: ["WSTG-ATHN-01"] },
  { text: "Bloqueio por tentativas e senha padrão.", wstg: ["WSTG-ATHN-03", "WSTG-ATHN-02"] },
];

const BEARER_TESTS: SessionTest[] = [
  { text: "Token expira e é invalidado no logout.", wstg: ["WSTG-SESS-06", "WSTG-SESS-07"] },
  { text: "Token de um perfil acessa dados de outro.", wstg: ["WSTG-ATHZ-04", "INST-API-01"] },
  { text: "Requisição sem o token ou com token de outro ambiente.", wstg: ["INST-API-02"] },
];
