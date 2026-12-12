// Escopo declarado pelo auditor no cadastro do alvo.
//
// O escopo do Caido não classifica endpoint como Autorizado (achado S-02 da revisão).
// O que o auditor declarou nos hosts do alvo e nas superfícies aplicáveis, sim: é decisão
// dele, apoiada na referência de autorização do trabalho.
//
// Regra de correspondência:
// - "app.exemplo.test" cobre só esse host, em qualquer porta;
// - "*.exemplo.test" cobre os subdomínios, mas não "exemplo.test";
// - IP só cobre o próprio IP.

type ScopeSource = {
  hosts: Array<{ domainOrIp: string }>;
  surfaces: Array<{ applicable: string; specificScope: string }>;
};

export function cleanScopeEntry(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
}

const HOSTLIKE_RE = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/;
// Palavra que inicia exclusão no texto livre de uma superfície: o que vem depois não é escopo.
const EXCLUSION_RE = /^(exceto|menos|salvo|exclu[ií]d[oa]s?|fora|excluindo|sem)$/i;

function hostsFromText(text: string): string[] {
  const out: string[] = [];
  for (const piece of text.split(/[,;\s]+/)) {
    if (EXCLUSION_RE.test(piece.replace(/[:.]+$/, ""))) break;
    const c = cleanScopeEntry(piece);
    if (c && HOSTLIKE_RE.test(c)) out.push(c);
  }
  return out;
}

export function declaredScopePatterns(eng: ScopeSource | null | undefined): string[] {
  if (!eng) return [];
  const out = new Set<string>();
  for (const h of eng.hosts) for (const c of hostsFromText(h.domainOrIp)) out.add(c);
  for (const s of eng.surfaces) {
    if (s.applicable !== "Sim") continue;
    for (const c of hostsFromText(s.specificScope)) out.add(c);
  }
  return Array.from(out);
}

export function hostInDeclaredScope(host: string, patterns: string[]): boolean {
  const h = cleanScopeEntry(host);
  if (!h) return false;
  for (const p of patterns) {
    if (p.startsWith("*.")) {
      const suffix = p.slice(1); // ".exemplo.test"
      if (h.endsWith(suffix) && h.length > suffix.length) return true;
    } else if (h === p) {
      return true;
    }
  }
  return false;
}

// Host digitado pelo auditor, como no Burp ou no Caido: aceita "app.exemplo.test",
// "https://app.exemplo.test", "app.exemplo.test:8443" ou a URL inteira. O protocolo e a
// porta só valem quando foram escritos; o resto fica a cargo de quem chama.
export type HostInput = { host: string; scheme: "http" | "https" | null; port: number | null; path: string | null };

export function parseHostInput(raw: string): HostInput {
  let rest = raw.trim();
  let scheme: HostInput["scheme"] = null;
  const m = /^([a-z][a-z0-9+.-]*):\/\//i.exec(rest);
  if (m) {
    const s = m[1]!.toLowerCase();
    if (s === "http" || s === "https") scheme = s;
    rest = rest.slice(m[0].length);
  }
  const cut = rest.search(/[/?#]/);
  const authority = cut >= 0 ? rest.slice(0, cut) : rest;
  const pathPart = cut >= 0 ? rest.slice(cut) : "";
  const hostPort = authority.replace(/^[^@]*@/, ""); // descarta usuário e senha
  let host = hostPort;
  let port: number | null = null;
  const v6 = /^(\[[^\]]+\])(?::(\d+))?$/.exec(hostPort);
  const v4 = /^([^:]+):(\d+)$/.exec(hostPort);
  if (v6) {
    host = v6[1]!;
    if (v6[2]) port = Number(v6[2]);
  } else if (v4) {
    host = v4[1]!;
    port = Number(v4[2]);
  }
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) port = null;
  const path = pathPart && pathPart !== "/" ? pathPart.replace(/[?#].*$/, "") || null : null;
  return { host: host.toLowerCase().replace(/\.$/, ""), scheme, port, path };
}

// Completa protocolo e porta que o auditor não escreveu. Sem nada escrito, usa o que o
// inventário já viu para o host; sem isso, HTTPS na 443.
export function resolveHostInput(
  input: HostInput,
  known: Array<{ host: string; scheme: string; port: number; hitCount?: number }>,
): { host: string; scheme: string; port: number } {
  let scheme: string | null = input.scheme;
  let port = input.port;
  if (!scheme && port === null) {
    const seen = known.filter((k) => k.host === input.host).sort((a, b) => (b.hitCount ?? 0) - (a.hitCount ?? 0))[0];
    if (seen) return { host: input.host, scheme: seen.scheme, port: seen.port };
  }
  if (!scheme) scheme = port === 80 ? "http" : "https";
  if (port === null) port = scheme === "http" ? 80 : 443;
  return { host: input.host, scheme, port };
}

// Evidência e fila guardam requisição e resposta no mesmo texto, separadas por esta linha.
export const HTTP_RESPONSE_SEPARATOR = "--- Resposta HTTP ---";
const HTTP_PAIR_JOIN = `\r\n\r\n${HTTP_RESPONSE_SEPARATOR}\r\n\r\n`;

// Separar e juntar de novo devolve o mesmo texto, byte a byte, quando ele veio de joinHttpPair.
export function splitHttpPair(text: string): { request: string; response: string; hasResponse: boolean } {
  const j = text.indexOf(HTTP_PAIR_JOIN);
  if (j >= 0) return { request: text.slice(0, j), response: text.slice(j + HTTP_PAIR_JOIN.length), hasResponse: true };
  const i = text.indexOf(HTTP_RESPONSE_SEPARATOR);
  if (i < 0) return { request: text, response: "", hasResponse: false };
  return {
    request: text.slice(0, i).replace(/(\r?\n)+$/, ""),
    response: text.slice(i + HTTP_RESPONSE_SEPARATOR.length).replace(/^(\r?\n)+/, ""),
    hasResponse: true,
  };
}

export function joinHttpPair(request: string, response: string): string {
  return `${request}${HTTP_PAIR_JOIN}${response}`;
}

// Contagem com plural correto: qtd(1, "evidência", "evidências") → "1 evidência".
export function qtd(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
