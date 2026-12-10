import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import type { SyntheticEngagementData } from "./synthetic.ts";

// Editable Microsoft Word (.docx) generator via docx v9.16.2 (MIT, fflate, zero external binaries)
export async function generateEditableDocx(data: SyntheticEngagementData): Promise<Uint8Array> {
  const e = data.engagement;

  const findingRows = [
    new TableRow({
      tableHeader: true,
      children: ["#", "Vulnerabilidade", "OWASP / CWE", "Criticidade"].map(
        (h) =>
          new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })],
          }),
      ),
    }),
    ...data.findings.map(
      (f) =>
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph(String(f.index))] }),
            new TableCell({ children: [new Paragraph(f.auditIssueRef ? `${f.auditIssueRef} — ${f.title}` : f.title)] }),
            new TableCell({ children: [new Paragraph(`${f.owaspClassification} (${f.cwe})`)] }),
            new TableCell({ children: [new Paragraph(f.criticality)] }),
          ],
        }),
    ),
  ];

  const doc = new Document({
    creator: "EHT Workbench Spike (F0)",
    title: e.workName,
    description: "Relatorio sintetico editavel gerado 100% offline no Caido Frontend",
    sections: [
      {
        children: [
          new Paragraph({ text: "RELATORIO DE ETHICAL HACKING TEST (SINTETICO — SPIKE F0)", heading: HeadingLevel.TITLE }),
          new Paragraph({
            children: [
              new TextRun({ text: "Trabalho: ", bold: true }),
              new TextRun(e.workName),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: "Sistema: ", bold: true }),
              new TextRun(e.systemName),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: "Periodo: ", bold: true }),
              new TextRun(`${e.startDate} a ${e.endDate} | Responsavel: ${e.leadAuditor} | Revisor: ${e.reviewer}`),
            ],
          }),
          new Paragraph({ text: "1. Resumo de Vulnerabilidades", heading: HeadingLevel.HEADING_1 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: findingRows,
          }),
          new Paragraph({ text: "2. Detalhamento dos Achados (Editavel no Word)", heading: HeadingLevel.HEADING_1 }),
          ...data.findings.flatMap((f) => [
            new Paragraph({
              text: `${f.index}. ${f.auditIssueRef ? `[${f.auditIssueRef}] ` : ""}${f.title}`,
              heading: HeadingLevel.HEADING_2,
            }),
            new Paragraph({
              children: [
                new TextRun({ text: "Criticidade: ", bold: true }),
                new TextRun(`${f.criticality} | ${f.owaspClassification} | ${f.cwe}`),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: "Ativo afetado: ", bold: true }),
                new TextRun(f.affectedAsset),
              ],
            }),
            new Paragraph(f.description),
          ]),
          new Paragraph({
            text: `3. Cobertura OWASP WSTG v4.2: ${data.checklist.length} cenarios carregados no catalogo congelado.`,
            heading: HeadingLevel.HEADING_1,
          }),
        ],
      },
    ],
  });

  const buf = await Packer.pack(doc, "uint8array");
  return buf;
}
