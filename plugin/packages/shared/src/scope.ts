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
