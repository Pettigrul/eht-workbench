// Zero-eval deterministic helpers for Spike F0 (no Node built-ins)

const SENSITIVE_HEADER_RE = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|api-key|x-csrf-token|x-session-token)\s*:\s*(.+)$/gim;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RE = /\b(Bearer\s+)([A-Za-z0-9._~+/=-]{12,})\b/gi;
const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

// Deterministic FNV-1a 32-bit pseudonym tag (pure JS, synchronous, zero crypto deps)
// Preserves distinguishability between User A and User B tokens without exposing secrets.
export function shortPseudonym(value: string, salt: string): string {
  let hash = 0x811c9dc5;
  const input = `${salt}:${value}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 6);
}

export function sanitizeHttpText(raw: string, engagementSalt: string): { sanitized: string; redactionsCount: number } {
  let count = 0;
  let out = raw.replace(SENSITIVE_HEADER_RE, (_m, header: string, val: string) => {
    count++;
    return `${header}: [REDACTED:${header.toUpperCase()}:${shortPseudonym(val.trim(), engagementSalt)}]`;
  });
  out = out.replace(JWT_RE, (token) => {
    count++;
    return `[REDACTED:JWT:${shortPseudonym(token, engagementSalt)}]`;
  });
  out = out.replace(BEARER_RE, (_m, prefix: string, token: string) => {
    count++;
    return `${prefix}[REDACTED:TOKEN:${shortPseudonym(token, engagementSalt)}]`;
  });
  out = out.replace(CPF_RE, (cpf) => {
    count++;
    return `[REDACTED:PII:${shortPseudonym(cpf, engagementSalt)}]`;
  });
  return { sanitized: out, redactionsCount: count };
}

// Excel / CSV Formula Injection Guard (R11)
// Prefixes untrusted leading =, +, -, @, tab, CR with a single quote so Excel never evaluates it as a formula.
export function sanitizeSpreadsheetCell(value: string): string {
  if (value.length === 0) return value;
  const first = value.charCodeAt(0);
  // '=', '+', '-', '@', '\t', '\r'
  if (first === 61 || first === 43 || first === 45 || first === 64 || first === 9 || first === 13) {
    return `'${value}`;
  }
  return value;
}

// Strict HTML escaper for offline reports (R11)
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Anti-ZIP-Slip path validator (R09 / R11)
export function isSafeZipEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.length > 260) return false;
  if (entryPath.startsWith("/") || entryPath.startsWith("\\")) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  if (entryPath.includes("\0")) return false;
  const segments = entryPath.replace(/\\/g, "/").split("/");
  return !segments.some((s) => s === "..");
}
