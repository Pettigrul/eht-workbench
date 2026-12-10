import { strToU8, zipSync } from "fflate";
import { sanitizeSpreadsheetCell } from "@eht-spike/shared";
import type { SyntheticEngagementData } from "./synthetic.ts";

// Pure-TypeScript OOXML (.xlsx) generator using fflate (11 KB, MIT, ZERO Node polyfills, ZERO eval!)
// Produces the exact 4-tab layout confirmed by the user's screenshots:
//   1. Dados do Alvo
//   2. Checklist Web (OWASP WSTG v4.2 - 97 items + AutoFilter + status fills)
//   3. Hosts e Endpoints
//   4. Vulnerabilidades (criticality color fills + formula-injection sanitization)

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Strip invalid XML 1.0 control characters except \t, \n, \r
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
}

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

// Style indexes defined in stylesXml() below:
const S_DEFAULT = 0;
const S_TITLE_BAR = 1;      // Navy #1B365D, white bold 13pt
const S_SECTION_BAR = 2;    // Dark blue #224477, white bold 10pt
const S_TABLE_HEADER = 3;   // Dark slate #1F2D3D, white bold 10pt
const S_CELL = 4;           // Standard bordered wrapped cell
const S_CELL_BOLD = 5;      // Label / bold bordered cell
const S_CELL_CENTER = 6;    // Centered bordered cell
const S_STATUS_OK = 7;      // Green #2E7D32, white bold centered
const S_STATUS_FAIL = 8;    // Red #C62828, white bold centered
const S_STATUS_NEUTRAL = 9; // Light gray #E0E0E0, dark text centered (N/A, OOS)
const S_CRIT_HIGH = 10;     // Red #D32F2F, white bold centered (Critica/Alta)
const S_CRIT_MED = 11;      // Orange #E67E22, white bold centered (Media)
const S_CRIT_LOW = 12;      // Yellow #F9A825, dark bold centered (Baixa)
const S_CRIT_INFO = 13;     // Blue #2980B9, white bold centered (Informativa)
const S_ITALIC_NOTE = 14;   // Italic footer note

type CellSpec = { v: string | number; s?: number; rawNoSanitize?: boolean };
type RowSpec = { r: number; cells: Array<CellSpec | null>; ht?: number };

function renderSheetXml(opts: {
  colWidths: number[];
  rows: RowSpec[];
  merges?: string[];
  autoFilterRef?: string;
}): string {
  const colsXml = opts.colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const rowsXml = opts.rows
    .map((row) => {
      const htAttr = row.ht ? ` ht="${row.ht}" customHeight="1"` : "";
      const cellsXml = row.cells
        .map((cell, idx) => {
          if (!cell) return "";
          const ref = `${colLetter(idx + 1)}${row.r}`;
          const styleAttr = cell.s !== undefined ? ` s="${cell.s}"` : "";
          if (typeof cell.v === "number") {
            return `<c r="${ref}"${styleAttr}><v>${cell.v}</v></c>`;
          }
          const safeText = cell.rawNoSanitize ? cell.v : sanitizeSpreadsheetCell(cell.v);
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xmlEscape(safeText)}</t></is></c>`;
        })
        .join("");
      return `<row r="${row.r}"${htAttr}>${cellsXml}</row>`;
    })
    .join("");

  const mergesXml =
    opts.merges && opts.merges.length > 0
      ? `<mergeCells count="${opts.merges.length}">${opts.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`
      : "";

  const filterXml = opts.autoFilterRef ? `<autoFilter ref="${opts.autoFilterRef}"/>` : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${filterXml}
  ${mergesXml}
</worksheet>`;
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="7">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF111111"/></font>
    <font><b/><sz val="13"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF111111"/></font>
    <font><i/><sz val="9"/><name val="Calibri"/><color rgb="FF555555"/></font>
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF333333"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF222222"/></font>
  </fonts>
  <fills count="11">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B365D"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF224477"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F2D3D"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2E7D32"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFC62828"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0E0E0"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE67E22"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF9A825"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2980B9"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFBFBFBF"/></left>
      <right style="thin"><color rgb="FFBFBFBF"/></right>
      <top style="thin"><color rgb="FFBFBFBF"/></top>
      <bottom style="thin"><color rgb="FFBFBFBF"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="15">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;
}

function buildSheet1DadosDoAlvo(data: SyntheticEngagementData): string {
  const e = data.engagement;
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:D1", "A3:D3", "A11:D11", "A15:D15", "A20:D20", "A31:D31"];

  rows.push({ r: 1, ht: 28, cells: [{ v: "FICHA DE IDENTIFICACAO DO ALVO", s: S_TITLE_BAR, rawNoSanitize: true }] });
  rows.push({ r: 3, ht: 20, cells: [{ v: "IDENTIFICACAO DO ENGAJAMENTO", s: S_SECTION_BAR, rawNoSanitize: true }] });

  const metaPairs: Array<[string, string]> = [
    ["Nome do trabalho relacionado", e.workName],
    ["Sistema/Aplicação", e.systemName],
    ["Data de inicio do teste", e.startDate],
    ["Data de conclusao do teste", e.endDate],
    ["Responsavel tecnico", e.leadAuditor],
    ["Revisor", e.reviewer],
  ];
  metaPairs.forEach(([label, val], idx) => {
    const r = 4 + idx;
    merges.push(`B${r}:D${r}`);
    rows.push({
      r,
      cells: [
        { v: label, s: S_CELL_BOLD, rawNoSanitize: true },
        { v: val, s: S_CELL },
        { v: "", s: S_CELL },
        { v: "", s: S_CELL },
      ],
    });
  });

  rows.push({ r: 11, ht: 20, cells: [{ v: "DADOS DO HOST ALVO", s: S_SECTION_BAR, rawNoSanitize: true }] });
  rows.push({
    r: 12,
    ht: 20,
    cells: [
      { v: "Host / Ativo alvo", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "IP / Domínio", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Ambiente", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Observacoes", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });
  e.hosts.forEach((h, i) => {
    rows.push({
      r: 13 + i,
      ht: 36,
      cells: [
        { v: h.asset, s: S_CELL },
        { v: h.domainOrIp, s: S_CELL },
        { v: h.environment, s: S_CELL_CENTER },
        { v: h.notes, s: S_CELL },
      ],
    });
  });

  rows.push({ r: 15, ht: 20, cells: [{ v: "TIPO DO HOST / SUPERFICIE COBERTA", s: S_SECTION_BAR, rawNoSanitize: true }] });
  rows.push({
    r: 16,
    ht: 20,
    cells: [
      { v: "Superficie", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Aplicavel (Sim/Nao)", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Escopo especifico", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Observacoes", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });
  e.surfaces.forEach((s, i) => {
    rows.push({
      r: 17 + i,
      ht: 26,
      cells: [
        { v: s.surface, s: S_CELL_BOLD },
        { v: s.applicable, s: S_CELL_CENTER },
        { v: s.specificScope, s: S_CELL },
        { v: s.notes, s: S_CELL },
      ],
    });
  });

  rows.push({ r: 20, ht: 20, cells: [{ v: "CREDENCIAIS UTILIZADAS EM TESTE", s: S_SECTION_BAR, rawNoSanitize: true }] });
  rows.push({
    r: 21,
    ht: 20,
    cells: [
      { v: "Perfil / Papel", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Usuario", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Origem da credencial", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Nivel de privilegio", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });
  e.profiles.forEach((p, i) => {
    rows.push({
      r: 22 + i,
      ht: 24,
      cells: [
        { v: p.role, s: S_CELL },
        { v: p.user, s: S_CELL },
        { v: p.credentialOrigin, s: S_CELL },
        { v: p.privilegeLevel, s: S_CELL },
      ],
    });
  });

  rows.push({
    r: 31,
    cells: [
      {
        v: "Observacao: nao registrar senhas em texto claro nesta planilha. Referenciar cofre/gerenciador de segredos.",
        s: S_ITALIC_NOTE,
        rawNoSanitize: true,
      },
    ],
  });

  return renderSheetXml({ colWidths: [34, 34, 24, 48], rows, merges });
}

function buildSheet2ChecklistWeb(data: SyntheticEngagementData): string {
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:E1", "A2:E2"];

  rows.push({ r: 1, ht: 28, cells: [{ v: "OWASP WSTG // TESTE DE APLICACAO WEB", s: S_TITLE_BAR, rawNoSanitize: true }] });
  rows.push({ r: 2, ht: 18, cells: [{ v: "WSTG v4.2 (97 cenarios oficiais — CC-BY-SA-4.0)", s: S_ITALIC_NOTE, rawNoSanitize: true }] });
  rows.push({
    r: 4,
    ht: 22,
    cells: [
      { v: "ID", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Categoria / Teste", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Descricao objetiva", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Status", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Evidencia / Observacoes", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });

  let currentRow = 5;
  let lastCategory = "";
  for (const item of data.checklist) {
    if (item.categoryCode !== lastCategory) {
      lastCategory = item.categoryCode;
      merges.push(`A${currentRow}:E${currentRow}`);
      rows.push({
        r: currentRow,
        ht: 20,
        cells: [{ v: `${item.categoryName} (${item.categoryCode})`, s: S_SECTION_BAR, rawNoSanitize: true }],
      });
      currentRow++;
    }
    const statusStyle =
      item.status === "Ok"
        ? S_STATUS_OK
        : item.status === "Falha"
          ? S_STATUS_FAIL
          : item.status === "N/A" || item.status === "OOS"
            ? S_STATUS_NEUTRAL
            : S_CELL_CENTER;

    rows.push({
      r: currentRow,
      ht: 28,
      cells: [
        { v: item.owaspId, s: S_CELL_BOLD },
        { v: item.title, s: S_CELL },
        { v: item.description, s: S_CELL },
        { v: item.status, s: statusStyle },
        { v: item.evidenceNotes, s: S_CELL },
      ],
    });
    currentRow++;
  }

  return renderSheetXml({
    colWidths: [18, 40, 48, 14, 52],
    rows,
    merges,
    autoFilterRef: `A4:E${currentRow - 1}`,
  });
}

function buildSheet3HostsEndpoints(data: SyntheticEngagementData): string {
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:C1"];

  rows.push({ r: 1, ht: 28, cells: [{ v: "INVENTARIO DE HOSTS E ENDPOINTS", s: S_TITLE_BAR, rawNoSanitize: true }] });
  rows.push({
    r: 3,
    ht: 22,
    cells: [
      { v: "#", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "IP / Dominio", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Endpoint / URL", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });

  data.endpoints.forEach((ep, i) => {
    rows.push({
      r: 4 + i,
      ht: 20,
      cells: [
        { v: ep.index, s: S_CELL_CENTER },
        { v: ep.domain, s: S_CELL },
        { v: `[${ep.method}] ${ep.path}`, s: S_CELL },
      ],
    });
  });

  return renderSheetXml({
    colWidths: [8, 36, 78],
    rows,
    merges,
    autoFilterRef: `A3:C${3 + data.endpoints.length}`,
  });
}

function buildSheet4Vulnerabilidades(data: SyntheticEngagementData): string {
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:G1"];

  rows.push({ r: 1, ht: 28, cells: [{ v: "VULNERABILIDADES IDENTIFICADAS", s: S_TITLE_BAR, rawNoSanitize: true }] });
  rows.push({
    r: 3,
    ht: 22,
    cells: [
      { v: "#", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Nome da vulnerabilidade", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Classificacao OWASP", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "CWE", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Criticidade", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Descricao", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Endpoint / Ativo afetado", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });

  data.findings.forEach((f, i) => {
    const critStyle =
      f.criticality === "Critica" || f.criticality === "Alta"
        ? S_CRIT_HIGH
        : f.criticality === "Media"
          ? S_CRIT_MED
          : f.criticality === "Baixa"
            ? S_CRIT_LOW
            : S_CRIT_INFO;

    const fullTitle = f.auditIssueRef ? `${f.auditIssueRef}\n${f.title}` : f.title;
    rows.push({
      r: 4 + i,
      ht: 68,
      cells: [
        { v: f.index, s: S_CELL_CENTER },
        { v: fullTitle, s: S_CELL_BOLD },
        { v: f.owaspClassification, s: S_CELL },
        { v: f.cwe, s: S_CELL_CENTER },
        { v: f.criticality, s: critStyle },
        { v: f.description, s: S_CELL },
        { v: f.affectedAsset, s: S_CELL },
      ],
    });
  });

  return renderSheetXml({
    colWidths: [6, 36, 28, 12, 16, 56, 40],
    rows,
    merges,
    autoFilterRef: `A3:G${3 + data.findings.length}`,
  });
}

export function generateFourTabXlsx(data: SyntheticEngagementData): Uint8Array {
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Dados do Alvo" sheetId="1" r:id="rId1"/>
    <sheet name="Checklist Web" sheetId="2" r:id="rId2"/>
    <sheet name="Hosts e Endpoints" sheetId="3" r:id="rId3"/>
    <sheet name="Vulnerabilidades" sheetId="4" r:id="rId4"/>
  </sheets>
</workbook>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return zipSync(
    {
      "[Content_Types].xml": strToU8(contentTypesXml),
      "_rels/.rels": strToU8(rootRelsXml),
      "xl/workbook.xml": strToU8(workbookXml),
      "xl/_rels/workbook.xml.rels": strToU8(wbRelsXml),
      "xl/styles.xml": strToU8(stylesXml()),
      "xl/worksheets/sheet1.xml": strToU8(buildSheet1DadosDoAlvo(data)),
      "xl/worksheets/sheet2.xml": strToU8(buildSheet2ChecklistWeb(data)),
      "xl/worksheets/sheet3.xml": strToU8(buildSheet3HostsEndpoints(data)),
      "xl/worksheets/sheet4.xml": strToU8(buildSheet4Vulnerabilidades(data)),
    },
    { level: 6 },
  );
}
