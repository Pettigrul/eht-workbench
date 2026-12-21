// Funções puras de sanitização, pseudonimização determinística e proteção de exportação.
//
// Ordem de aplicação importa: blocos e cabeçalhos primeiro, depois campos nomeados
// (JSON, XML, formulário e query string) e, por último, padrões soltos no texto
// (e-mail, cartão, CNPJ e CPF). Valores já ocultados ("[OCULTADO:...]") não são
// reprocessados, o que permite sanitizar de novo um texto editado na prévia.

// Sobe a cada mudança nas regras de ocultação. Vai no manifesto do bundle para o SYNAPSE.
export const SANITIZER_VERSION = "2.1";

const PLACEHOLDER_PREFIX = "[OCULTADO:";

export type SanitizeResult = {
  sanitized: string;
  redactionsCount: number;
  byKind: Record<string, number>;
};

export function shortPseudonym(value: string, salt: string): string {
  let hash = 0x811c9dc5;
  const input = `${salt}:${value}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 6);
}

// Nomes de campo tratados como sensíveis. Comparação feita sobre o nome em minúsculas
// e sem separadores ("client_secret" vira "clientsecret").
const SENSITIVE_KEY_SUBSTRINGS = [
  "password",
  "passwd",
  "senha",
  "secret",
  "token",
  "apikey",
  "accesskey",
  "privatekey",
  "session",
  "sessid",
  "jwt",
  "credential",
  "signature",
  "cvv",
  "cvc",
  "cardnumber",
  "numerocartao",
];
const SENSITIVE_KEY_EXACT = new Set([
  "pwd",
  "pass",
  "auth",
  "authorization",
  "sid",
  "pin",
  "sig",
  "otp",
  "code",
  "key",
  "cpf",
  "cnpj",
  "pan",
  "cookie",
]);

export function isSensitiveFieldName(name: string): boolean {
  const k = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!k) return false;
  if (SENSITIVE_KEY_EXACT.has(k)) return true;
  return SENSITIVE_KEY_SUBSTRINGS.some((s) => k.includes(s));
}

const SENSITIVE_HEADER_NAMES = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "api-key",
  "apikey",
  "x-auth-token",
  "x-access-token",
  "x-refresh-token",
  "x-csrf-token",
  "x-xsrf-token",
  "x-session-token",
  "x-amz-security-token",
  "x-goog-api-key",
  "ocp-apim-subscription-key",
]);

function isSensitiveHeaderName(name: string): boolean {
  const n = name.toLowerCase();
  if (SENSITIVE_HEADER_NAMES.has(n)) return true;
  return /(token|secret|session|password|passwd|api-?key|signature|credential)/.test(n);
}

function digitsOf(s: string): string {
  return s.replace(/\D/g, "");
}

export function isValidCpf(raw: string): boolean {
  const d = digitsOf(raw);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number): number => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export function isValidCnpj(raw: string): boolean {
  const d = digitsOf(raw);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number): number => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (weights[i] ?? 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

export function isLikelyCardNumber(raw: string): boolean {
  const d = digitsOf(raw);
  if (d.length < 13 || d.length > 19) return false;
  // Só bandeiras de cartão de pagamento (3, 4, 5, 6 e a faixa 2221-2720). Evita
  // confundir carimbos de tempo em milissegundos, que começam com 1.
  if (!/^(3[47]|4|5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720|6)/.test(d)) return false;
  if (/^(\d)\1+$/.test(d)) return false;
  let sum = 0;
  let double = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

const PRIVATE_KEY_RE = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g;
const HEADER_LINE_RE = /^([A-Za-z0-9-]{1,80})[ \t]*:[ \t]*(.+)$/gm;
// JWT completo ou truncado: basta o cabeçalho base64url começando por "eyJ".
const JWT_RE = /\beyJ[A-Za-z0-9_-]{16,}(?:\.[A-Za-z0-9_-]*){0,2}/g;
const AUTH_SCHEME_RE = /\b(Bearer|Basic|Token|Digest)(\s+)([A-Za-z0-9._~+/=-]{12,})/g;
const JSON_FIELD_RE = /"([^"\\]{1,80})"(\s*:\s*)("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?)/g;
const XML_FIELD_RE = /<([A-Za-z][A-Za-z0-9_.:-]{0,60})>([^<]{1,2000})<\/\1>/g;
const PARAM_RE = /(^|[?&;#\s])([A-Za-z0-9_.[\]-]{1,80})=([^&\s;#"'<>]+)/g;
// JSON escapado dentro de outra string JSON: {"body":"{\"password\":\"x\"}"}
const ESCAPED_JSON_FIELD_RE = /\\"([A-Za-z0-9_.-]{1,80})\\"(\s*:\s*)\\"((?:[^"\\]|\\[^"])*)\\"/g;
// JSON codificado em URL: %22password%22%3A%22x%22
const URLENC_JSON_FIELD_RE = /%22([A-Za-z0-9_.-]{1,80})%22(%3A|:)%22([^%]*(?:%(?!22)[0-9A-Fa-f]{2}[^%]*)*)%22/gi;
// Atributo XML ou HTML: password="x"
const XML_ATTR_RE = /(^|[\s<])([A-Za-z_][A-Za-z0-9_.:-]{0,60})(\s*=\s*)(["'])([^"'<>]{1,2000})\4/g;
const XML_CDATA_RE = /<([A-Za-z][A-Za-z0-9_.:-]{0,60})>(\s*)<!\[CDATA\[([\s\S]{0,4000}?)\]\]>(\s*)<\/\1>/g;
const AWS_KEY_RE = /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}\b/g;
const CNPJ_RE = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const CARD_RE = /\b\d(?:[ -]?\d){12,18}\b/g;
const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

export function sanitizeHttpText(raw: string, salt: string): SanitizeResult {
  const byKind: Record<string, number> = {};
  const mark = (kind: string, value: string): string => {
    byKind[kind] = (byKind[kind] ?? 0) + 1;
    return `${PLACEHOLDER_PREFIX}${kind}:${shortPseudonym(value, salt)}]`;
  };
  const already = (v: string): boolean => v.includes(PLACEHOLDER_PREFIX);

  let out = raw.replace(PRIVATE_KEY_RE, (m) => mark("CHAVE_PRIVADA", m));

  out = out.replace(HEADER_LINE_RE, (m, name: string, val: string) => {
    if (!isSensitiveHeaderName(name) || already(val)) return m;
    const lower = name.toLowerCase();
    if (lower === "cookie") {
      // Mantém os nomes dos cookies; oculta só os valores.
      const pairs = val.split(";").map((p) => {
        const eq = p.indexOf("=");
        if (eq < 0) return p;
        const cname = p.slice(0, eq);
        return `${cname}=${mark("COOKIE", p.slice(eq + 1).trim())}`;
      });
      return `${name}: ${pairs.join(";")}`;
    }
    if (lower === "set-cookie") {
      // Mantém nome e atributos (HttpOnly, Secure, SameSite), que costumam ser a própria evidência.
      const semi = val.indexOf(";");
      const first = semi < 0 ? val : val.slice(0, semi);
      const rest = semi < 0 ? "" : val.slice(semi);
      const eq = first.indexOf("=");
      if (eq < 0) return `${name}: ${mark("SET-COOKIE", first.trim())}${rest}`;
      return `${name}: ${first.slice(0, eq)}=${mark("SET-COOKIE", first.slice(eq + 1).trim())}${rest}`;
    }
    return `${name}: ${mark(name.toUpperCase(), val.trim())}`;
  });

  out = out.replace(JWT_RE, (token) => mark("JWT", token));

  out = out.replace(AUTH_SCHEME_RE, (m, scheme: string, sp: string, token: string) => {
    if (already(token)) return m;
    return `${scheme}${sp}${mark("TOKEN", token)}`;
  });

  out = out.replace(ESCAPED_JSON_FIELD_RE, (m, key: string, sep: string, val: string) => {
    if (!isSensitiveFieldName(key) || already(val) || val === "") return m;
    return `\\"${key}\\"${sep}\\"${mark("CAMPO", val)}\\"`;
  });

  out = out.replace(URLENC_JSON_FIELD_RE, (m, key: string, sep: string, val: string) => {
    if (!isSensitiveFieldName(key) || already(val) || val === "") return m;
    return `%22${key}%22${sep}%22${mark("CAMPO", val)}%22`;
  });

  out = out.replace(JSON_FIELD_RE, (m, key: string, sep: string, val: string) => {
    if (!isSensitiveFieldName(key) || already(val) || val === '""') return m;
    return `"${key}"${sep}"${mark("CAMPO", val)}"`;
  });

  out = out.replace(XML_CDATA_RE, (m, tag: string, sp1: string, val: string, sp2: string) => {
    if (!isSensitiveFieldName(tag) || already(val) || !val.trim()) return m;
    return `<${tag}>${sp1}<![CDATA[${mark("CAMPO", val)}]]>${sp2}</${tag}>`;
  });

  out = out.replace(XML_ATTR_RE, (m, lead: string, key: string, sep: string, q: string, val: string) => {
    if (!isSensitiveFieldName(key) || already(val)) return m;
    return `${lead}${key}${sep}${q}${mark("CAMPO", val)}${q}`;
  });

  out = out.replace(XML_FIELD_RE, (m, tag: string, val: string) => {
    if (!isSensitiveFieldName(tag) || already(val) || !val.trim()) return m;
    return `<${tag}>${mark("CAMPO", val)}</${tag}>`;
  });

  out = out.replace(PARAM_RE, (m, lead: string, key: string, val: string) => {
    if (!isSensitiveFieldName(key) || already(val)) return m;
    return `${lead}${key}=${mark("CAMPO", val)}`;
  });

  out = out.replace(AWS_KEY_RE, (m) => mark("CHAVE_AWS", m));
  out = out.replace(EMAIL_RE, (m) => mark("EMAIL", m));
  out = out.replace(CNPJ_RE, (m) => (isValidCnpj(m) ? mark("CNPJ", m) : m));
  out = out.replace(CARD_RE, (m) => (isLikelyCardNumber(m) ? mark("CARTAO", m) : m));
  out = out.replace(CPF_RE, (m) => (isValidCpf(m) ? mark("CPF", m) : m));

  const redactionsCount = Object.values(byKind).reduce((a, b) => a + b, 0);
  return { sanitized: out, redactionsCount, byKind };
}

// Corta o texto e deixa um marcador visível do que ficou de fora.
export function truncateWithMarker(text: string, maxChars: number): { text: string; truncated: boolean } {
  if (text.length <= maxChars) return { text, truncated: false };
  const omitted = text.length - maxChars;
  return {
    text: `${text.slice(0, maxChars)}\r\n[TRUNCADO: ${omitted} ${omitted === 1 ? "caractere omitido" : "caracteres omitidos"} da captura]`,
    truncated: true,
  };
}

// Sanitiza antes de cortar. Cortar primeiro pode partir um valor sensível no meio, e o pedaço
// que sobra já não casa com a regra que o ocultaria. O texto bruto é limitado a quatro vezes o
// tamanho final só para não passar megabytes pelo sanitizador.
export function sanitizeAndTruncate(
  raw: string,
  maxChars: number,
  salt: string,
): SanitizeResult & { truncated: boolean } {
  const preLimit = maxChars * 4;
  const pre = raw.length > preLimit ? raw.slice(0, preLimit) : raw;
  const r = sanitizeHttpText(pre, salt);
  if (r.sanitized.length <= maxChars && pre.length === raw.length) return { ...r, truncated: false };
  const keep = Math.min(maxChars, r.sanitized.length);
  const omitted = r.sanitized.length - keep + (raw.length - pre.length);
  return {
    ...r,
    sanitized: `${r.sanitized.slice(0, keep)}\r\n[TRUNCADO: ${omitted} ${omitted === 1 ? "caractere omitido" : "caracteres omitidos"} da captura]`,
    truncated: true,
  };
}

// Proteção contra formula injection em planilhas Excel/CSV.
export function sanitizeSpreadsheetCell(value: string): string {
  if (value.length === 0) return value;
  const first = value.charCodeAt(0);
  if (first === 61 || first === 43 || first === 45 || first === 64 || first === 9 || first === 13) {
    return `'${value}`;
  }
  return value;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isSafeZipEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.length > 260) return false;
  if (entryPath.startsWith("/") || entryPath.startsWith("\\")) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  if (entryPath.includes("\0")) return false;
  const segments = entryPath.replace(/\\/g, "/").split("/");
  return !segments.some((s) => s === "..");
}
