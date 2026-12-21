// Evidência em cadeia: várias requisições e respostas numa evidência só, em passos numerados.
// O texto continua sendo um só, com uma linha de título antes de cada passo. Evidência de um
// passo, sem legenda, fica exatamente como antes, sem linha de título.

export const EVIDENCE_MAX_STEPS = 10;

export type EvidenceStep = { label: string; text: string };

const STEP_GAP = "\r\n\r\n";
const STEP_LINE = /^=== Passo (\d+) de (\d+)(?: · (.*))? ===$/;

// Legenda vai numa linha só e não pode imitar a marcação do título.
export function cleanStepLabel(label: string): string {
  return label
    .replace(/[\r\n\t]+/g, " ")
    .replace(/={3,}/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 120);
}

function stepHeader(i: number, total: number, label: string): string {
  const l = cleanStepLabel(label);
  return `=== Passo ${i} de ${total}${l ? ` · ${l}` : ""} ===`;
}

// Linha do próprio tráfego que imite o título de um passo ganha um espaço na frente. Assim a
// separação dos passos nunca confunde conteúdo com título. O espaço fica visível na evidência.
function escapeStepLines(text: string): string {
  return text.replace(/^=== Passo /gm, " === Passo ");
}

export function joinEvidenceSteps(steps: EvidenceStep[]): string {
  if (steps.length === 0) return "";
  if (steps.length === 1 && !cleanStepLabel(steps[0]!.label)) return steps[0]!.text;
  return steps.map((s, i) => `${stepHeader(i + 1, steps.length, s.label)}${STEP_GAP}${escapeStepLines(s.text)}`).join(STEP_GAP);
}

// Só reconhece passos quando a numeração fecha (1, 2, 3 de 3) e o texto começa no primeiro
// título. Linhas parecidas dentro dos passos já chegam aqui com o espaço de escapeStepLines.
export function splitEvidenceSteps(text: string): EvidenceStep[] {
  const single = [{ label: "", text }];
  if (!text.startsWith("=== Passo ")) return single;
  const heads: Array<{ start: number; end: number; total: number; label: string }> = [];
  const re = /^=== Passo (\d+) de (\d+)(?: · (.*?))? ===(?=\r?\n|$)/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const n = Number(m[1]);
    const total = Number(m[2]);
    if (n !== heads.length + 1) continue;
    if (heads.length > 0 && total !== heads[0]!.total) continue;
    heads.push({ start: m.index, end: m.index + m[0].length, total, label: m[3] ?? "" });
  }
  if (heads.length === 0 || heads[0]!.start !== 0 || heads.length !== heads[0]!.total) return single;
  return heads.map((h, i) => {
    const next = heads[i + 1];
    let body = text.slice(h.end, next ? next.start : text.length);
    if (body.startsWith(STEP_GAP)) body = body.slice(STEP_GAP.length);
    else body = body.replace(/^(\r?\n){1,2}/, "");
    if (next) {
      if (body.endsWith(STEP_GAP)) body = body.slice(0, -STEP_GAP.length);
      else body = body.replace(/(\r?\n){1,2}$/, "");
    }
    return { label: h.label, text: body };
  });
}
