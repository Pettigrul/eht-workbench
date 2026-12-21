import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import {
  catalogItemsFor,
  checklistLabel,
  deriveSpreadsheetStatus,
  splitEvidenceSteps,
  type ChecklistExecution,
  type Criticality,
  type WorkspaceSnapshot,
} from "@eht/shared";

// Relatório executivo e técnico editável (.docx) seguindo o Design System BV 3.0.0:
// - Fonte principal: BV Leve Titulos (títulos) e BV Leve Textos (corpo)
// - Paleta oficial: Atlantic #002BAB, Smooth #1953D7, Mist 20% #E8EFF9, Neutros #F2F2F2 / #E4E4E4 / #4F4F4F
// - Cabeçalho institucional, rodapé com classificação (DOC-04) e numeração de página.

const BV_ATLANTIC = "002BAB";
const BV_SMOOTH = "1953D7";
const BV_MIST_20 = "E8EFF9";
const BV_NEUTRO_50 = "F2F2F2";
const BV_NEUTRO_100 = "E4E4E4";
const BV_TEXTO = "4F4F4F";
const BV_TEXTO_FORTE = "333333";
const BV_TEXTO_MUTED = "5C5C5C";
const FONT_TITLE = "BV Leve Titulos";
const FONT_BODY = "BV Leve Textos";
const FONT_MONO = "Consolas";

const SOFT_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BV_NEUTRO_100 },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BV_NEUTRO_100 },
  left: { style: BorderStyle.SINGLE, size: 4, color: BV_NEUTRO_100 },
  right: { style: BorderStyle.SINGLE, size: 4, color: BV_NEUTRO_100 },
};

function criticalityStyle(crit: Criticality): { fill: string; text: string } {
  switch (crit) {
    case "Crítica":
      return { fill: "C22729", text: "FFFFFF" };
    case "Alta":
      return { fill: "FBF1EF", text: "A30015" };
    case "Média":
      return { fill: "F4A800", text: "333333" };
    case "Baixa":
      return { fill: "FBF3E3", text: "7B4700" };
    case "A definir":
      return { fill: "F2F2F2", text: "333333" };
    default:
      return { fill: BV_MIST_20, text: BV_ATLANTIC };
  }
}

function headingSection(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 140 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: BV_ATLANTIC, space: 4 } },
    children: [
      new TextRun({
        text,
        font: FONT_TITLE,
        bold: true,
        size: 26,
        color: BV_ATLANTIC,
      }),
    ],
  });
}

function bodyParagraph(text: string, spacingAfter = 100): Paragraph {
  return new Paragraph({
    spacing: { after: spacingAfter, line: 276 },
    children: [
      new TextRun({
        text,
        font: FONT_BODY,
        size: 20,
        color: BV_TEXTO,
      }),
    ],
  });
}

function labelValueRow(label: string, value: string): TableRow {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 32, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, fill: BV_MIST_20 },
        borders: SOFT_BORDERS,
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [
          new Paragraph({
            children: [new TextRun({ text: label, font: FONT_BODY, bold: true, size: 19, color: BV_ATLANTIC })],
          }),
        ],
      }),
      new TableCell({
        width: { size: 68, type: WidthType.PERCENTAGE },
        borders: SOFT_BORDERS,
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [
          new Paragraph({
            children: [new TextRun({ text: value || "—", font: FONT_BODY, size: 19, color: BV_TEXTO_FORTE })],
          }),
        ],
      }),
    ],
  });
}

function tableHeaderCell(text: string, widthPct?: number): TableCell {
  return new TableCell({
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: { type: ShadingType.CLEAR, fill: BV_ATLANTIC },
    borders: SOFT_BORDERS,
    margins: { top: 90, bottom: 90, left: 100, right: 100 },
    children: [
      new Paragraph({
        children: [new TextRun({ text, font: FONT_TITLE, bold: true, size: 19, color: "FFFFFF" })],
      }),
    ],
  });
}

export async function generateAuditReportDocx(snapshot: WorkspaceSnapshot): Promise<Uint8Array> {
  const eng = snapshot.engagement;
  const activeFindings = snapshot.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada");
  const evidenceMap = new Map(snapshot.evidences.map((ev) => [ev.id, ev]));
  const execMap = new Map<string, ChecklistExecution>(snapshot.executions.map((ex) => [ex.catalogItemId, ex]));

  // Contagem por criticidade
  const critCounts: Record<Criticality, number> = { Crítica: 0, Alta: 0, Média: 0, Baixa: 0, Informativa: 0, "A definir": 0 };
  for (const f of activeFindings) critCounts[f.criticality]++;
  // "A definir" só aparece no quadro quando existe.
  const critOrder: Criticality[] = ["Crítica", "Alta", "Média", "Baixa", "Informativa"];
  if (critCounts["A definir"] > 0) critOrder.push("A definir");

  // Cobertura por categoria
  const catStats = new Map<string, { name: string; total: number; ok: number; fail: number; na: number; pending: number }>();
  for (const item of catalogItemsFor(snapshot.engagement?.checklists)) {
    let entry = catStats.get(item.categoryCode);
    if (!entry) {
      entry = { name: `${item.categoryName} (${item.categoryCode})`, total: 0, ok: 0, fail: 0, na: 0, pending: 0 };
      catStats.set(item.categoryCode, entry);
    }
    entry.total++;
    const st = deriveSpreadsheetStatus(execMap.get(item.id));
    if (st === "OK") entry.ok++;
    else if (st === "NOK") entry.fail++;
    else if (st === "N/A" || st === "OOS") entry.na++;
    else entry.pending++;
  }

  const classification = eng?.classification ?? "CONFIDENCIAL";
  const workTitle = eng?.workName.trim() || "Relatório técnico de Ethical Hacking Test";
  const systemTitle = eng?.systemName.trim() || "Aplicação avaliada";
  const isDraft = eng?.reportStatus !== "Final";

  const children: Array<Paragraph | Table> = [
    // Faixa superior de título institucional
    new Paragraph({
      spacing: { before: 40, after: 60 },
      border: { top: { style: BorderStyle.SINGLE, size: 24, color: BV_ATLANTIC, space: 12 } },
      children: [
        new TextRun({
          text: "Auditoria Interna · Segurança da Informação e Privacidade",
          font: FONT_BODY,
          size: 18,
          color: BV_SMOOTH,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: workTitle,
          font: FONT_TITLE,
          bold: true,
          size: 36,
          color: BV_ATLANTIC,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: `Avaliação técnica de segurança — ${systemTitle}`,
          font: FONT_BODY,
          size: 22,
          color: BV_TEXTO,
        }),
      ],
    }),
    ...(isDraft
      ? [
          new Paragraph({
            spacing: { after: 220 },
            shading: { type: ShadingType.CLEAR, fill: "FBF3E3" },
            border: { left: { style: BorderStyle.SINGLE, size: 24, color: "F4A800", space: 8 } },
            children: [
              new TextRun({ text: "Rascunho · versão não submetida. ", font: FONT_BODY, bold: true, size: 19, color: "7B4700" }),
              new TextRun({
                text: "Este relatório ainda não foi marcado como versão final pelo auditor e pode mudar.",
                font: FONT_BODY,
                size: 19,
                color: "7B4700",
              }),
            ],
          }),
        ]
      : []),

    // Tabela de identificação do trabalho
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        labelValueRow("Sistema / Aplicação", systemTitle),
        labelValueRow("Período de execução", [eng?.startDate, eng?.endDate].filter(Boolean).join(" a ") || "—"),
        labelValueRow("Responsável técnico", eng?.leadAuditor ?? ""),
        labelValueRow("Revisor", eng?.reviewer ?? ""),
        labelValueRow("Modalidade", eng?.modality ?? ""),
        labelValueRow("Classificação", classification),
      ],
    }),

    // 1. Sumário de criticidades
    headingSection("1. Resumo das vulnerabilidades identificadas"),
    bodyParagraph(
      activeFindings.length > 0
        ? `${activeFindings.length === 1 ? "Foi consolidado 1 apontamento ativo" : `Foram consolidados ${activeFindings.length} apontamentos ativos`} durante a avaliação de ${systemTitle}. A distribuição por criticidade está resumida na tabela abaixo.`
        : `Não foram registradas vulnerabilidades confirmadas nas condições e no escopo avaliados durante o período do teste.`,
    ),

    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          children: critOrder.map((c) => tableHeaderCell(c, 20)),
        }),
        new TableRow({
          children: critOrder.map((c) => {
            const st = criticalityStyle(c);
            return new TableCell({
              shading: { type: ShadingType.CLEAR, fill: critCounts[c] > 0 ? st.fill : BV_NEUTRO_50 },
              borders: SOFT_BORDERS,
              margins: { top: 100, bottom: 100, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: String(critCounts[c]),
                      font: FONT_TITLE,
                      bold: true,
                      size: 26,
                      color: critCounts[c] > 0 ? st.text : BV_TEXTO_MUTED,
                    }),
                  ],
                }),
              ],
            });
          }),
        }),
      ],
    }),
  ];

  // Tabela-índice dos achados
  if (activeFindings.length > 0) {
    children.push(new Paragraph({ spacing: { before: 180, after: 80 }, children: [] }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              tableHeaderCell("#", 6),
              tableHeaderCell("Vulnerabilidade", 44),
              tableHeaderCell("OWASP / CWE", 34),
              tableHeaderCell("Criticidade", 16),
            ],
          }),
          ...activeFindings.map((f, idx) => {
            const st = criticalityStyle(f.criticality);
            const rowFill = idx % 2 === 1 ? BV_NEUTRO_50 : "FFFFFF";
            return new TableRow({
              children: [
                new TableCell({
                  shading: { type: ShadingType.CLEAR, fill: rowFill },
                  borders: SOFT_BORDERS,
                  margins: { top: 70, bottom: 70, left: 80, right: 80 },
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(idx + 1), font: FONT_BODY, size: 19, color: BV_TEXTO_FORTE })] })],
                }),
                new TableCell({
                  shading: { type: ShadingType.CLEAR, fill: rowFill },
                  borders: SOFT_BORDERS,
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: f.auditIssueRef ? `${f.auditIssueRef} — ${f.title}` : f.title,
                          font: FONT_BODY,
                          bold: true,
                          size: 19,
                          color: BV_TEXTO_FORTE,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { type: ShadingType.CLEAR, fill: rowFill },
                  borders: SOFT_BORDERS,
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: [f.owaspClassification, f.cwe].filter(Boolean).join(" · ") || "—",
                          font: FONT_BODY,
                          size: 18,
                          color: BV_TEXTO,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { type: ShadingType.CLEAR, fill: st.fill },
                  borders: SOFT_BORDERS,
                  margins: { top: 70, bottom: 70, left: 80, right: 80 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: f.criticality, font: FONT_BODY, bold: true, size: 18, color: st.text })],
                    }),
                  ],
                }),
              ],
            });
          }),
        ],
      }),
    );
  }

  // 2. Detalhamento técnico das vulnerabilidades
  children.push(headingSection("2. Detalhamento técnico dos apontamentos"));
  if (activeFindings.length === 0) {
    children.push(bodyParagraph("Nenhum apontamento técnico ativo registrado."));
  } else {
    activeFindings.forEach((f, idx) => {
      const st = criticalityStyle(f.criticality);
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 260, after: 100 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${f.auditIssueRef ? `${f.auditIssueRef} — ` : ""}${f.title}${f.status === "Rascunho" ? " (rascunho)" : ""}`,
              font: FONT_TITLE,
              bold: true,
              size: 23,
              color: BV_ATLANTIC,
            }),
          ],
        }),
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 22, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, fill: st.fill },
                  borders: SOFT_BORDERS,
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: f.criticality, font: FONT_BODY, bold: true, size: 19, color: st.text })],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 78, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, fill: BV_NEUTRO_50 },
                  borders: SOFT_BORDERS,
                  margins: { top: 70, bottom: 70, left: 120, right: 120 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: [
                            f.owaspClassification,
                            f.cwe,
                            f.cvssScore ? `CVSS ${f.cvssScore}` : "",
                          ]
                            .filter(Boolean)
                            .join("  ·  "),
                          font: FONT_BODY,
                          size: 18,
                          color: BV_TEXTO_FORTE,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            labelValueRow("Endpoints / Ativos afetados", f.affectedAssets || "—"),
          ],
        }),
      );

      if (f.description.trim()) {
        children.push(
          new Paragraph({
            spacing: { before: 140, after: 40 },
            children: [new TextRun({ text: "Descrição técnica", font: FONT_TITLE, bold: true, size: 20, color: BV_TEXTO_FORTE })],
          }),
        );
        children.push(bodyParagraph(f.description.trim()));
      }

      if (f.impact.trim()) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 40 },
            children: [new TextRun({ text: "Impacto", font: FONT_TITLE, bold: true, size: 20, color: BV_TEXTO_FORTE })],
          }),
        );
        children.push(bodyParagraph(f.impact.trim()));
      }

      if (f.recommendation.trim()) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 40 },
            children: [new TextRun({ text: "Recomendação", font: FONT_TITLE, bold: true, size: 20, color: BV_TEXTO_FORTE })],
          }),
        );
        children.push(bodyParagraph(f.recommendation.trim()));
      }

      const linkedEvs = f.linkedEvidenceIds
        .map((id) => evidenceMap.get(id))
        .filter((ev): ev is NonNullable<typeof ev> => ev !== undefined);

      if (linkedEvs.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [new TextRun({ text: "Evidências sanitizadas", font: FONT_TITLE, bold: true, size: 20, color: BV_TEXTO_FORTE })],
          }),
        );
        for (const ev of linkedEvs) {
          children.push(
            new Paragraph({
              spacing: { before: 40, after: 40 },
              children: [
                new TextRun({ text: ev.title, font: FONT_BODY, bold: true, size: 18, color: BV_ATLANTIC }),
                new TextRun({ text: ev.caption ? ` — ${ev.caption}` : "", font: FONT_BODY, size: 18, color: BV_TEXTO_MUTED }),
              ],
            }),
          );
          // Evidência em cadeia sai em passos; cada passo tem seu trecho, para nenhum sumir do documento.
          const steps = splitEvidenceSteps(ev.sanitizedText);
          const chain = steps.length > 1 || steps[0]!.label !== "";
          const perStep = chain ? 1500 : 2200;
          steps.forEach((step, si) => {
            if (chain) {
              children.push(
                new Paragraph({
                  spacing: { before: 60, after: 30 },
                  children: [
                    new TextRun({ text: `Passo ${si + 1} de ${steps.length}`, font: FONT_BODY, bold: true, size: 16, color: BV_TEXTO_FORTE }),
                    new TextRun({ text: step.label ? ` · ${step.label}` : "", font: FONT_BODY, size: 16, color: BV_TEXTO_MUTED }),
                  ],
                }),
              );
            }
            const cut = step.text.length > perStep;
            const snippet = cut ? `${step.text.slice(0, perStep)}\n[…] Texto cortado neste documento. A íntegra está no pacote de evidências.` : step.text;
            children.push(
              new Paragraph({
                spacing: { after: 120 },
                shading: { type: ShadingType.CLEAR, fill: BV_NEUTRO_50 },
                border: { left: { style: BorderStyle.SINGLE, size: 18, color: BV_ATLANTIC, space: 8 } },
                children: snippet.split(/\r?\n/).flatMap((line, i) => [
                  ...(i > 0 ? [new TextRun({ break: 1 })] : []),
                  new TextRun({ text: line, font: FONT_MONO, size: 16, color: BV_TEXTO_FORTE }),
                ]),
              }),
            );
          });
        }
      }
    });
  }

  // 3. Cobertura metodológica OWASP WSTG + API
  children.push(headingSection(`3. Cobertura metodológica (${checklistLabel(snapshot.engagement?.checklists)})`));
  children.push(
    bodyParagraph(
      "O quadro abaixo consolida o andamento dos cenários metodológicos avaliados no escopo conhecido do trabalho. A ausência de falhas em um cenário reflete apenas as condições efetivamente testadas.",
    ),
  );

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            tableHeaderCell("Categoria", 48),
            tableHeaderCell("Total", 10),
            tableHeaderCell("OK", 10),
            tableHeaderCell("NOK", 10),
            tableHeaderCell("N/A · OOS", 11),
            tableHeaderCell("Pendente", 11),
          ],
        }),
        ...Array.from(catStats.values()).map((c, idx) => {
          const fill = idx % 2 === 1 ? BV_NEUTRO_50 : "FFFFFF";
          const cell = (txt: string, center = true, bold = false, color = BV_TEXTO_FORTE) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill },
              borders: SOFT_BORDERS,
              margins: { top: 60, bottom: 60, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT,
                  children: [new TextRun({ text: txt, font: FONT_BODY, bold, size: 18, color })],
                }),
              ],
            });
          return new TableRow({
            children: [
              cell(c.name, false, true, BV_TEXTO_FORTE),
              cell(String(c.total)),
              cell(String(c.ok), true, c.ok > 0, c.ok > 0 ? "00672D" : BV_TEXTO_MUTED),
              cell(String(c.fail), true, c.fail > 0, c.fail > 0 ? "A30015" : BV_TEXTO_MUTED),
              cell(String(c.na), true, false, BV_TEXTO_MUTED),
              cell(String(c.pending), true, false, BV_TEXTO_MUTED),
            ],
          });
        }),
      ],
    }),
  );

  const doc = new Document({
    creator: eng?.leadAuditor || "Auditoria Interna",
    title: workTitle,
    description: `Relatório de Ethical Hacking Test — ${systemTitle}`,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1150, bottom: 1150, left: 1150, right: 1150 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${isDraft ? "Rascunho · versão não submetida  ·  " : ""}${workTitle}  ·  ${systemTitle}`,
                    font: FONT_BODY,
                    size: 16,
                    color: BV_TEXTO_MUTED,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Uso interno · ${classification}   |   Página `,
                    font: FONT_BODY,
                    size: 16,
                    color: BV_TEXTO_MUTED,
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_BODY, size: 16, color: BV_TEXTO_MUTED }),
                  new TextRun({ text: " de ", font: FONT_BODY, size: 16, color: BV_TEXTO_MUTED }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_BODY, size: 16, color: BV_TEXTO_MUTED }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return await Packer.pack(doc, "uint8array");
}
