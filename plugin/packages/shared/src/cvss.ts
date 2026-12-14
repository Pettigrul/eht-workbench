// Nota base do CVSS 3.1, calculada a partir do vetor.
// Fórmulas e pesos da especificação pública da FIRST (CVSS v3.1 Specification Document,
// seção 7 e apêndice A). A nota nunca é digitada quando há vetor: sai daqui, para não
// divergir dele.

export type Cvss31Severity = "Nenhuma" | "Baixa" | "Média" | "Alta" | "Crítica";

export type Cvss31Result =
  | { ok: true; vector: string; score: number; severity: Cvss31Severity }
  | { ok: false; error: string };

const BASE_ORDER = ["AV", "AC", "PR", "UI", "S", "C", "I", "A"] as const;
type BaseMetric = (typeof BASE_ORDER)[number];

const ALLOWED: Record<BaseMetric, readonly string[]> = {
  AV: ["N", "A", "L", "P"],
  AC: ["L", "H"],
  PR: ["N", "L", "H"],
  UI: ["N", "R"],
  S: ["U", "C"],
  C: ["H", "L", "N"],
  I: ["H", "L", "N"],
  A: ["H", "L", "N"],
};

const AV = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 } as Record<string, number>;
const AC = { L: 0.77, H: 0.44 } as Record<string, number>;
const UI = { N: 0.85, R: 0.62 } as Record<string, number>;
const CIA = { H: 0.56, L: 0.22, N: 0 } as Record<string, number>;
const PR_UNCHANGED = { N: 0.85, L: 0.62, H: 0.27 } as Record<string, number>;
const PR_CHANGED = { N: 0.85, L: 0.68, H: 0.5 } as Record<string, number>;

// Arredondamento para cima com uma casa, como no apêndice A da especificação 3.1.
// Trabalha em inteiros para não errar por ponto flutuante (ex.: 4.000000001 vira 4.0, não 4.1).
export function roundUp31(input: number): number {
  const intInput = Math.round(input * 100000);
  if (intInput % 10000 === 0) return intInput / 100000;
  return (Math.floor(intInput / 10000) + 1) / 10;
}

export function cvss31Severity(score: number): Cvss31Severity {
  if (score === 0) return "Nenhuma";
  if (score < 4) return "Baixa";
  if (score < 7) return "Média";
  if (score < 9) return "Alta";
  return "Crítica";
}

export function parseCvss31(raw: string): Cvss31Result {
  const text = raw.trim();
  if (!text.startsWith("CVSS:3.1/")) {
    return { ok: false, error: "O vetor precisa começar com CVSS:3.1/. O plugin calcula a nota só para CVSS 3.1." };
  }
  const values = new Map<string, string>();
  for (const part of text.slice("CVSS:3.1/".length).split("/")) {
    const [key, value, extra] = part.split(":");
    if (!key || value === undefined || extra !== undefined) return { ok: false, error: `Trecho inválido no vetor: "${part}".` };
    if (!(BASE_ORDER as readonly string[]).includes(key)) {
      return { ok: false, error: `Métrica ${key} não é da nota base. Use só AV, AC, PR, UI, S, C, I e A.` };
    }
    if (values.has(key)) return { ok: false, error: `Métrica ${key} repetida no vetor.` };
    if (!ALLOWED[key as BaseMetric].includes(value)) return { ok: false, error: `Valor ${value} não existe para ${key}.` };
    values.set(key, value);
  }
  const missing = BASE_ORDER.filter((m) => !values.has(m));
  if (missing.length > 0) return { ok: false, error: `Faltam métricas no vetor: ${missing.join(", ")}.` };

  const v = (m: BaseMetric): string => values.get(m)!;
  const changed = v("S") === "C";
  const iss = 1 - (1 - CIA[v("C")]!) * (1 - CIA[v("I")]!) * (1 - CIA[v("A")]!);
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15) : 6.42 * iss;
  const pr = (changed ? PR_CHANGED : PR_UNCHANGED)[v("PR")]!;
  const exploitability = 8.22 * AV[v("AV")]! * AC[v("AC")]! * pr * UI[v("UI")]!;
  let score = 0;
  if (impact > 0) {
    score = changed ? roundUp31(Math.min(1.08 * (impact + exploitability), 10)) : roundUp31(Math.min(impact + exploitability, 10));
  }
  // Vetor reescrito na ordem da especificação, para ficar igual em todo lugar.
  const vector = `CVSS:3.1/${BASE_ORDER.map((m) => `${m}:${v(m)}`).join("/")}`;
  return { ok: true, vector, score, severity: cvss31Severity(score) };
}

// Faixa da nota comparada com a criticidade do plugin. "Informativa" equivale a nota 0.
export function cvssCriticalityMismatch(score: number, criticality: string): string | null {
  const severity = cvss31Severity(score);
  const expected = severity === "Nenhuma" ? "Informativa" : severity;
  if (criticality === "A definir" || criticality === expected) return null;
  return `A nota ${score.toFixed(1)} fica na faixa ${expected}, e a criticidade está ${criticality}.`;
}
