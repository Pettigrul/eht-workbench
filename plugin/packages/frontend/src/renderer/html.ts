import {
  catalogItemsFor,
  checklistLabel,
  deriveSpreadsheetStatus,
  escapeHtml,
  splitEvidenceSteps,
  type ChecklistExecution,
  type Criticality,
  type WorkspaceSnapshot,
} from "@eht/shared";

// Evidência em cadeia sai em passos numerados; a de uma requisição só sai como sempre saiu.
function evidenceBody(text: string): string {
  const steps = splitEvidenceSteps(text);
  if (steps.length === 1 && !steps[0]!.label) return `<pre>${escapeHtml(text)}</pre>`;
  return steps
    .map(
      (s, i) =>
        `<p class="ev-step">Passo ${i + 1} de ${steps.length}${s.label ? ` · ${escapeHtml(s.label)}` : ""}</p>\n<pre>${escapeHtml(s.text)}</pre>`,
    )
    .join("\n");
}

// Relatório técnico HTML offline seguindo os tokens do Design System BV 3.0.0.
// Sem scripts externos, sem CDNs, com CSP estrita e @media print limpo.

function critBadgeClass(c: Criticality): string {
  switch (c) {
    case "Crítica":
      return "badge-critica";
    case "Alta":
      return "badge-alta";
    case "Média":
      return "badge-media";
    case "Baixa":
      return "badge-baixa";
    case "A definir":
      return "badge-neutral";
    default:
      return "badge-info";
  }
}

export function renderAuditHtmlReport(snapshot: WorkspaceSnapshot): string {
  const eng = snapshot.engagement;
  const isDraft = eng?.reportStatus !== "Final";
  const activeFindings = snapshot.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada");
  const evidenceMap = new Map(snapshot.evidences.map((ev) => [ev.id, ev]));
  const execMap = new Map<string, ChecklistExecution>(snapshot.executions.map((ex) => [ex.catalogItemId, ex]));

  const workTitle = eng?.workName.trim() || "Relatório técnico de Ethical Hacking Test";
  const systemTitle = eng?.systemName.trim() || "Aplicação avaliada";
  const classification = eng?.classification ?? "CONFIDENCIAL";

  const critCounts: Record<Criticality, number> = { Crítica: 0, Alta: 0, Média: 0, Baixa: 0, Informativa: 0, "A definir": 0 };
  const checklistItems = catalogItemsFor(snapshot.engagement?.checklists);
  for (const f of activeFindings) critCounts[f.criticality]++;

  let evaluatedCount = 0;
  const checklistRowsHtml = checklistItems
    .map((item) => {
      const ex = execMap.get(item.id);
      const st = deriveSpreadsheetStatus(ex);
      if (st !== "Pendente") evaluatedCount++;
      const notes = [
        ex?.evidenceNotes.trim(),
        ex?.justification.trim() ? `Justificativa: ${ex.justification.trim()}` : "",
        ex?.limitations.trim() ? `Limitações: ${ex.limitations.trim()}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      const stClass =
        st === "OK" ? "st-ok" : st === "NOK" ? "st-fail" : st === "Parcial" ? "st-warn" : "st-neutral";
      return `<tr>
        <td class="mono">${escapeHtml(item.code)}</td>
        <td>${escapeHtml(item.title)}</td>
        <td><span class="badge ${stClass}">${escapeHtml(st)}</span></td>
        <td>${escapeHtml(notes || "—")}</td>
      </tr>`;
    })
    .join("\n");

  const findingsHtml =
    activeFindings.length === 0
      ? `<p class="muted">Nenhuma vulnerabilidade ativa registrada neste trabalho.</p>`
      : activeFindings
          .map((f, idx) => {
            const evBlocks = f.linkedEvidenceIds
              .map((id) => evidenceMap.get(id))
              .filter((ev): ev is NonNullable<typeof ev> => ev !== undefined)
              .map(
                (ev) => `<details class="evidence-box" open>
                  <summary>${escapeHtml(ev.title)}${ev.caption ? ` — ${escapeHtml(ev.caption)}` : ""}</summary>
                  ${evidenceBody(ev.sanitizedText)}
                </details>`,
              )
              .join("\n");

            return `<article class="finding-card">
              <div class="finding-head">
                <h3>${idx + 1}. ${f.auditIssueRef ? `${escapeHtml(f.auditIssueRef)} — ` : ""}${escapeHtml(f.title)}</h3>
                <span>
                  ${f.status === "Rascunho" ? `<span class="badge st-warn">Rascunho</span>` : ""}
                  <span class="badge ${critBadgeClass(f.criticality)}">${escapeHtml(f.criticality)}</span>
                </span>
              </div>
              <div class="meta-line">
                <span><strong>OWASP:</strong> ${escapeHtml(f.owaspClassification || "—")}</span>
                <span><strong>CWE:</strong> ${escapeHtml(f.cwe || "—")}</span>
                ${f.cvssScore ? `<span><strong>CVSS:</strong> ${escapeHtml(f.cvssScore)}</span>` : ""}
              </div>
              ${f.affectedAssets ? `<p><strong>Ativos afetados:</strong> <code>${escapeHtml(f.affectedAssets)}</code></p>` : ""}
              ${f.description ? `<p><strong>Descrição técnica:</strong><br/>${escapeHtml(f.description).replace(/\n/g, "<br/>")}</p>` : ""}
              ${f.impact ? `<p><strong>Impacto:</strong><br/>${escapeHtml(f.impact).replace(/\n/g, "<br/>")}</p>` : ""}
              ${f.recommendation ? `<p><strong>Recomendação:</strong><br/>${escapeHtml(f.recommendation).replace(/\n/g, "<br/>")}</p>` : ""}
              ${evBlocks}
            </article>`;
          })
          .join("\n");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="estado" content="proposta" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
  <title>${isDraft ? "Rascunho · " : ""}${escapeHtml(workTitle)} — ${escapeHtml(systemTitle)}</title>
  <style>
    :root {
      --bv-atlantic: #002BAB;
      --bv-smooth: #1953D7;
      --bv-mist-20: #E8EFF9;
      --bv-n50: #F2F2F2;
      --bv-n100: #E4E4E4;
      --bv-n200: #D0D0D0;
      --bv-n600: #5C5C5C;
      --bv-n800: #333333;
      --bv-body: #4F4F4F;
      --bv-ok-fg: #00672D;
      --bv-ok-bg: #E3FBE7;
      --bv-warn-fg: #7B4700;
      --bv-warn-bg: #FBF3E3;
      --bv-warn-strong: #F4A800;
      --bv-err-fg: #A30015;
      --bv-err-bg: #FBF1EF;
      --bv-err-strong: #C22729;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      font-family: "BV Leve Textos", Inter, Arial, sans-serif;
      color: var(--bv-body);
      background: #FFFFFF;
      line-height: 1.55;
      font-size: 14px;
    }
    .container { max-width: 1080px; margin: 0 auto; }
    header {
      border-top: 6px solid var(--bv-atlantic);
      padding-top: 18px;
      margin-bottom: 24px;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 700;
      color: var(--bv-smooth);
      margin-bottom: 4px;
    }
    h1, h2, h3 {
      font-family: "BV Leve Titulos", Inter, Arial, sans-serif;
      color: var(--bv-atlantic);
      margin: 0 0 8px 0;
      font-weight: 700;
    }
    h1 { font-size: 26px; }
    h2 {
      font-size: 18px;
      margin-top: 32px;
      padding-bottom: 6px;
      border-bottom: 2px solid var(--bv-atlantic);
    }
    h3 { font-size: 15px; color: var(--bv-n800); }
    .subtitle { color: var(--bv-n600); margin: 0 0 16px 0; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      background: var(--bv-n50);
      border: 1px solid var(--bv-n100);
      border-radius: 6px;
      padding: 14px;
      margin-bottom: 20px;
    }
    .meta-grid div strong { display: block; font-size: 11px; color: var(--bv-atlantic); font-weight: 700; }
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 10px;
      margin: 16px 0 24px;
      font-variant-numeric: tabular-nums;
    }
    .kpi {
      border: 1px solid var(--bv-n100);
      border-radius: 6px;
      padding: 12px;
      background: #FFFFFF;
    }
    .kpi .num { font-family: "BV Leve Titulos", Inter, Arial, sans-serif; font-size: 22px; font-weight: 700; color: var(--bv-atlantic); }
    .kpi .lbl { font-size: 12px; color: var(--bv-n600); }
    .finding-card {
      border: 1px solid var(--bv-n200);
      border-left: 4px solid var(--bv-atlantic);
      border-radius: 6px;
      padding: 16px;
      margin-bottom: 16px;
      background: #FFFFFF;
    }
    .draft-banner {
      margin-bottom: 20px;
      padding: 10px 14px;
      border: 1px solid var(--bv-warn-strong);
      border-radius: 8px;
      background: var(--bv-warn-bg);
      color: var(--bv-warn-fg);
      font-size: 13px;
    }
    .finding-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .meta-line { display: flex; flex-wrap: wrap; gap: 16px; font-size: 12.5px; color: var(--bv-n600); margin-bottom: 10px; }
    .badge {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .badge-critica { background: var(--bv-err-strong); color: #FFFFFF; }
    .badge-alta, .st-fail { background: var(--bv-err-bg); color: var(--bv-err-fg); }
    .badge-media { background: var(--bv-warn-strong); color: var(--bv-n800); }
    .badge-baixa, .st-warn { background: var(--bv-warn-bg); color: var(--bv-warn-fg); }
    .badge-info { background: var(--bv-mist-20); color: var(--bv-atlantic); }
    .badge-neutral { background: #F2F2F2; color: #333333; }
    .st-ok { background: var(--bv-ok-bg); color: var(--bv-ok-fg); }
    .st-neutral { background: var(--bv-n50); color: var(--bv-n600); }
    .evidence-box {
      margin-top: 10px;
      border: 1px solid var(--bv-n100);
      border-radius: 4px;
      padding: 8px 10px;
      background: var(--bv-n50);
    }
    .ev-step { margin: 10px 0 0 0; font-weight: 700; font-size: 12px; color: var(--bv-n800); font-variant-numeric: tabular-nums; }
    .evidence-box summary { cursor: pointer; font-weight: 700; color: var(--bv-atlantic); font-size: 13px; }
    pre {
      margin: 8px 0 0 0;
      padding: 10px;
      background: #FFFFFF;
      border: 1px solid var(--bv-n100);
      border-radius: 4px;
      font-family: "BV Leve Textos", Inter, Arial, sans-serif;
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      color: var(--bv-n800);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 12px;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
    }
    th {
      background: var(--bv-atlantic);
      color: #FFFFFF;
      text-align: left;
      padding: 8px 10px;
      font-family: "BV Leve Titulos", Inter, Arial, sans-serif;
      font-weight: 700;
    }
    td {
      border-bottom: 1px solid var(--bv-n100);
      padding: 8px 10px;
      vertical-align: top;
    }
    tbody tr:nth-child(even) { background: var(--bv-n50); }
    .mono { font-family: "BV Leve Textos", Inter, Arial, sans-serif; font-variant-numeric: tabular-nums; font-size: 12.5px; white-space: nowrap; font-weight: 500; }
    .muted { color: var(--bv-n600); }
    footer {
      margin-top: 36px;
      padding-top: 12px;
      border-top: 1px solid var(--bv-n200);
      font-size: 12px;
      color: var(--bv-n600);
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 0; }
      .finding-card, .evidence-box { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="container">
    ${
      isDraft
        ? `<div class="draft-banner"><strong>Rascunho · versão não submetida.</strong> Este relatório ainda não foi marcado como versão final pelo auditor e pode mudar.</div>`
        : ""
    }
    <header>
      <div class="eyebrow">Auditoria Interna · Segurança da Informação e Privacidade</div>
      <h1>${escapeHtml(workTitle)}</h1>
      <p class="subtitle">${escapeHtml(systemTitle)}</p>
      <div class="meta-grid">
        <div><strong>Período</strong>${escapeHtml([eng?.startDate, eng?.endDate].filter(Boolean).join(" a ") || "—")}</div>
        <div><strong>Responsável técnico</strong>${escapeHtml(eng?.leadAuditor || "—")}</div>
        <div><strong>Revisor</strong>${escapeHtml(eng?.reviewer || "—")}</div>
        <div><strong>Modalidade</strong>${escapeHtml(eng?.modality || "—")}</div>
        <div><strong>Classificação</strong>${escapeHtml(classification)}</div>
      </div>
    </header>

    <section class="kpi-strip">
      <div class="kpi"><div class="num">${critCounts["Crítica"]}</div><div class="lbl">Crítica</div></div>
      <div class="kpi"><div class="num">${critCounts["Alta"]}</div><div class="lbl">Alta</div></div>
      <div class="kpi"><div class="num">${critCounts["Média"]}</div><div class="lbl">Média</div></div>
      <div class="kpi"><div class="num">${critCounts["Baixa"]}</div><div class="lbl">Baixa</div></div>
      <div class="kpi"><div class="num">${critCounts["Informativa"]}</div><div class="lbl">Informativa</div></div>
      ${critCounts["A definir"] > 0 ? `<div class="kpi"><div class="num">${critCounts["A definir"]}</div><div class="lbl">A definir</div></div>` : ""}
      <div class="kpi"><div class="num">${evaluatedCount}/${checklistItems.length}</div><div class="lbl">Checklist avaliada</div></div>
    </section>

    <h2>Vulnerabilidades identificadas</h2>
    ${findingsHtml}

    <h2>Checklist ${escapeHtml(checklistLabel(snapshot.engagement?.checklists))}</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 16%;">Código</th>
          <th style="width: 30%;">Cenário</th>
          <th style="width: 12%;">Status</th>
          <th>Evidência / Observações</th>
        </tr>
      </thead>
      <tbody>
        ${checklistRowsHtml}
      </tbody>
    </table>

    <footer>
      <span>Auditoria Interna · Segurança da Informação${isDraft ? " · Rascunho" : ""}</span>
      <span>Uso interno · ${escapeHtml(classification)}</span>
    </footer>
  </div>
</body>
</html>`;
}
