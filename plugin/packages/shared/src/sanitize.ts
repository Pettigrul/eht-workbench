// Funções puras de sanitização, pseudonimização determinística e proteção de exportação.

const SENSITIVE_HEADER_RE =
  /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|api-key|x-csrf-token|x-session-token)\s*:\s*(.+)$/gim;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RE = /\b(Bearer\s+)([A-Za-z0-9._~+/=-]{12,})\b/gi;
const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

export function shortPseudonym(value: string, salt: string): string {
  let hash = 0x811c9dc5;
  const input = `${salt}:${value}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 6);
}

export function sanitizeHttpText(raw: string, salt: string): { sanitized: string; redactionsCount: number } {
  let count = 0;
  let out = raw.replace(SENSITIVE_HEADER_RE, (_m, header: string, val: string) => {
    count++;
    return `${header}: [OCULTADO:${header.toUpperCase()}:${shortPseudonym(val.trim(), salt)}]`;
  });
  out = out.replace(JWT_RE, (token) => {
    count++;
    return `[OCULTADO:JWT:${shortPseudonym(token, salt)}]`;
  });
  out = out.replace(BEARER_RE, (_m, prefix: string, token: string) => {
    count++;
    return `${prefix}[OCULTADO:TOKEN:${shortPseudonym(token, salt)}]`;
  });
  out = out.replace(CPF_RE, (cpf) => {
    count++;
    return `[OCULTADO:CPF:${shortPseudonym(cpf, salt)}]`;
  });
  return { sanitized: out, redactionsCount: count };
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
