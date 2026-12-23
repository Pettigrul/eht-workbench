import { strToU8, zipSync } from "fflate";
import {
  catalogItemsFor,
  checklistLabel,
  checklistSheetName,
  deriveSpreadsheetStatus,
  ENDPOINT_TEST_LABELS,
  endpointCoverage,
  qtd,
  sanitizeSpreadsheetCell,
  type ChecklistExecution,
  type WorkspaceSnapshot,
} from "@eht/shared";

// Gerador OOXML (.xlsx) puro sobre fflate, alinhado ao Design System BV 3.0.0:
// - Paleta oficial: Atlantic #002BAB, Smooth #1953D7, Mist 20% #E8EFF9, Neutros #F2F2F2/#E4E4E4/#4F4F4F
// - Funcionais BV: Sucesso (#00672D / #E3FBE7), Alerta (#7B4700 / #FBF3E3), Erro (#A30015 / #FBF1EF, #C22729)
// - Tipografia: BV Leve Titulos / BV Leve Textos (fallback automático do Excel para Arial)
// - Freeze panes, AutoFilter, zebra striping, altura dinâmica de linha e proteção contra formula injection.

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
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

// Índices de estilo definidos em stylesXml()
const S_TITLE_BAR = 1;       // Atlantic #002BAB, BV Leve Titulos 13pt bold branco
const S_SUBTITLE = 2;        // Neutro 600 #5C5C5C, 9.5pt regular
const S_SECTION_BAR = 3;     // Smooth #1953D7, BV Leve Titulos 10pt bold branco
const S_TABLE_HEADER = 4;    // Atlantic Apresentação #0021B4, 10pt bold branco
const S_CELL = 5;            // Branco, texto corrido #4F4F4F, borda #E4E4E4, wrap
const S_CELL_ZEBRA = 6;      // Neutro 50 #F2F2F2, texto corrido #4F4F4F, borda #E4E4E4, wrap
const S_CELL_LABEL = 7;      // Mist 20% #E8EFF9, Atlantic #002BAB bold, borda #D0D0D0
const S_CELL_BOLD = 8;       // Branco, Neutro 800 #333333 bold, borda #E4E4E4
const S_CELL_BOLD_ZEBRA = 9; // Neutro 50 #F2F2F2, Neutro 800 #333333 bold
const S_CELL_CENTER = 10;    // Centralizado branco
const S_CELL_CENTER_ZEBRA = 11;
const S_STATUS_OK = 12;      // Fundo #E3FBE7, texto #00672D bold
const S_STATUS_FAIL = 13;    // Fundo #FBF1EF, texto #A30015 bold
const S_STATUS_WARN = 14;    // Fundo #FBF3E3, texto #7B4700 bold (Parcial / Média / Baixa)
const S_STATUS_NEUTRAL = 15; // Fundo #F2F2F2, texto #5C5C5C bold (N/A / OOS / Pendente)
const S_CRIT_CRITICAL = 16;  // Fundo #C22729, texto #FFFFFF bold (Crítica)
const S_CRIT_HIGH = 17;      // Fundo #FBF1EF, texto #A30015 bold (Alta)
const S_CRIT_MED = 18;       // Fundo #F4A800, texto #333333 bold (Média)
const S_CRIT_LOW = 19;       // Fundo #FBF3E3, texto #7B4700 bold (Baixa)
const S_CRIT_INFO = 20;      // Fundo #E8EFF9, texto #002BAB bold (Informativa)
const S_NOTE_FOOTER = 21;    // Itálico discreto #5C5C5C

// Marca de rascunho nos títulos das abas enquanto o relatório não for declarado final.
function draftSuffix(snapshot: WorkspaceSnapshot): string {
  return snapshot.engagement?.reportStatus === "Final" ? "" : " · Rascunho, versão não submetida";
}

// Referencial conforme as checklists escolhidas no cadastro do alvo.
function checklistBasis(snapshot: WorkspaceSnapshot): string {
  const items = catalogItemsFor(snapshot.engagement?.checklists);
  const web = items.filter((i) => i.platform !== "api" && i.code.startsWith("WSTG-")).length;
  const api = items.filter((i) => i.platform === "api").length;
  const parts: string[] = [];
  if (web > 0) parts.push(`OWASP Web Security Testing Guide v4.2 (${qtd(web, "cenário", "cenários")})`);
  if (api > 0) parts.push(`testes complementares de API (${qtd(api, "cenário", "cenários")})`);
  return `Referencial base: ${parts.join(" e ")}.`;
}

function coverageLine(snapshot: WorkspaceSnapshot): string {
  const st = snapshot.syncStatus;
  if (!st) return "Cobertura da leitura do histórico: o histórico do Caido não foi lido neste projeto; o inventário contém apenas endpoints incluídos manualmente.";
  const state = st.historyComplete
    ? "a leitura chegou ao fim do histórico"
    : "a leitura não chegou ao fim do histórico; o inventário pode estar incompleto";
  return `Cobertura da leitura do histórico: ${qtd(st.requestsScannedTotal, "requisição lida", "requisições lidas")}, ${state}. Última leitura em ${st.lastSyncedAt.slice(0, 16).replace("T", " ")} (UTC).`;
}

type CellSpec = { v: string | number; s: number; rawNoSanitize?: boolean };
type RowSpec = { r: number; cells: Array<CellSpec | null>; ht?: number };

function estimateRowHeight(cells: Array<CellSpec | null>, colWidths: number[], minHeight = 22, maxHeight = 220): number {
  let maxLines = 1;
  cells.forEach((cell, idx) => {
    if (!cell || typeof cell.v !== "string" || !cell.v) return;
    const widthChars = Math.max(10, (colWidths[idx] ?? 24) - 3);
    const paragraphs = cell.v.split(/\r?\n/);
    let lines = 0;
    for (const p of paragraphs) {
      lines += Math.max(1, Math.ceil(p.length / widthChars));
    }
    if (lines > maxLines) maxLines = lines;
  });
  return Math.min(maxHeight, Math.max(minHeight, maxLines * 15 + 8));
}

function renderSheetXml(opts: {
  colWidths: number[];
  rows: RowSpec[];
  merges?: string[];
  autoFilterRef?: string;
  freezeRows?: number;
}): string {
  const colsXml = opts.colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const paneXml =
    opts.freezeRows && opts.freezeRows > 0
      ? `<pane ySplit="${opts.freezeRows}" topLeftCell="A${opts.freezeRows + 1}" activePane="bottomLeft" state="frozen"/>`
      : "";

  const rowsXml = opts.rows
    .map((row) => {
      const ht = row.ht ?? estimateRowHeight(row.cells, opts.colWidths);
      const cellsXml = row.cells
        .map((cell, idx) => {
          if (!cell) return "";
          const ref = `${colLetter(idx + 1)}${row.r}`;
          if (typeof cell.v === "number") {
            return `<c r="${ref}" s="${cell.s}"><v>${cell.v}</v></c>`;
          }
          const safeText = cell.rawNoSanitize ? cell.v : sanitizeSpreadsheetCell(cell.v);
          return `<c r="${ref}" t="inlineStr" s="${cell.s}"><is><t xml:space="preserve">${xmlEscape(safeText)}</t></is></c>`;
        })
        .join("");
      return `<row r="${row.r}" ht="${ht}" customHeight="1">${cellsXml}</row>`;
    })
    .join("");

  const mergesXml =
    opts.merges && opts.merges.length > 0
      ? `<mergeCells count="${opts.merges.length}">${opts.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`
      : "";

  const filterXml = opts.autoFilterRef ? `<autoFilter ref="${opts.autoFilterRef}"/>` : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0" showGridLines="1">${paneXml}</sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="22"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${filterXml}
  ${mergesXml}
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="11">
    <font><sz val="10"/><name val="BV Leve Textos"/><color rgb="FF4F4F4F"/></font>
    <font><b/><sz val="13"/><name val="BV Leve Titulos"/><color rgb="FFFFFFFF"/></font>
    <font><sz val="9.5"/><name val="BV Leve Textos"/><color rgb="FF5C5C5C"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Titulos"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Textos"/><color rgb="FF002BAB"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Textos"/><color rgb="FF333333"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Textos"/><color rgb="FF00672D"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Textos"/><color rgb="FFA30015"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Textos"/><color rgb="FF7B4700"/></font>
    <font><b/><sz val="10"/><name val="BV Leve Textos"/><color rgb="FF5C5C5C"/></font>
    <font><i/><sz val="9"/><name val="BV Leve Textos"/><color rgb="FF5C5C5C"/></font>
  </fonts>
  <fills count="12">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF002BAB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1953D7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0021B4"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8EFF9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE3FBE7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFBF1EF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFBF3E3"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFC22729"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF4A800"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE4E4E4"/></left>
      <right style="thin"><color rgb="FFE4E4E4"/></right>
      <top style="thin"><color rgb="FFE4E4E4"/></top>
      <bottom style="thin"><color rgb="FFE4E4E4"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFD0D0D0"/></left>
      <right style="thin"><color rgb="FFD0D0D0"/></right>
      <top style="thin"><color rgb="FFD0D0D0"/></top>
      <bottom style="thin"><color rgb="FFD0D0D0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="22">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1" indent="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="10" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function buildSheet1DadosDoAlvo(snapshot: WorkspaceSnapshot): string {
  const e = snapshot.engagement;
  const colWidths = [32, 36, 24, 50];
  const rows: RowSpec[] = [];
  const merges: string[] = [];

  rows.push({
    r: 1,
    ht: 34,
    cells: [
      { v: `${"Ficha de identificação do alvo"}${draftSuffix(snapshot)}`, s: S_TITLE_BAR, rawNoSanitize: true },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
    ],
  });
  merges.push("A1:D1");

  rows.push({
    r: 2,
    ht: 20,
    cells: [
      {
        v: `Auditoria Interna · Segurança da Informação · Classificação: ${e?.classification ?? "CONFIDENCIAL"}`,
        s: S_SUBTITLE,
        rawNoSanitize: true,
      },
    ],
  });
  merges.push("A2:D2");

  let r = 4;
  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Identificação do engajamento", s: S_SECTION_BAR, rawNoSanitize: true },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
    ],
  });
  merges.push(`A${r}:D${r}`);
  r++;

  const metaRows: Array<[string, string]> = [
    ["Nome do trabalho relacionado", e?.workName ?? ""],
    ["Sistema / Aplicação", e?.systemName ?? ""],
    ["Data de início do teste", e?.startDate ?? ""],
    ["Data de conclusão do teste", e?.endDate ?? ""],
    ["Responsável técnico", e?.leadAuditor ?? ""],
    ["Revisor", e?.reviewer ?? ""],
    ["Modalidade", e?.modality ?? ""],
    ["Situação do relatório", e?.reportStatus === "Final" ? "Versão final" : "Rascunho, versão não submetida"],
  ];

  for (const [label, value] of metaRows) {
    rows.push({
      r,
      ht: 24,
      cells: [
        { v: label, s: S_CELL_LABEL, rawNoSanitize: true },
        { v: value, s: S_CELL },
        { v: "", s: S_CELL },
        { v: "", s: S_CELL },
      ],
    });
    merges.push(`B${r}:D${r}`);
    r++;
  }

  r++;
  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Dados do host alvo", s: S_SECTION_BAR, rawNoSanitize: true },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
    ],
  });
  merges.push(`A${r}:D${r}`);
  r++;

  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Host / Ativo alvo", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "IP / Domínio", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Ambiente", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Observações", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });
  r++;

  const hosts = e?.hosts.length ? e.hosts : [{ id: "empty", asset: "", domainOrIp: "", environment: "", notes: "" }];
  hosts.forEach((h, idx) => {
    const cs = idx % 2 === 1 ? S_CELL_ZEBRA : S_CELL;
    const cc = idx % 2 === 1 ? S_CELL_CENTER_ZEBRA : S_CELL_CENTER;
    rows.push({
      r,
      cells: [
        { v: h.asset, s: cs },
        { v: h.domainOrIp, s: cs },
        { v: h.environment, s: cc },
        { v: h.notes, s: cs },
      ],
    });
    r++;
  });

  r++;
  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Tipo do host / Superfície coberta", s: S_SECTION_BAR, rawNoSanitize: true },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
    ],
  });
  merges.push(`A${r}:D${r}`);
  r++;

  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Superfície", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Aplicável (Sim/Não)", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Escopo específico", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Observações", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });
  r++;

  const surfaces = e?.surfaces.length ? e.surfaces : [];
  surfaces.forEach((s, idx) => {
    const cs = idx % 2 === 1 ? S_CELL_ZEBRA : S_CELL;
    const cb = idx % 2 === 1 ? S_CELL_BOLD_ZEBRA : S_CELL_BOLD;
    const appStyle = s.applicable === "Sim" ? S_STATUS_OK : S_STATUS_NEUTRAL;
    rows.push({
      r,
      cells: [
        { v: s.surface, s: cb },
        { v: s.applicable, s: appStyle },
        { v: s.specificScope, s: cs },
        { v: s.notes, s: cs },
      ],
    });
    r++;
  });

  r++;
  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Credenciais utilizadas em teste", s: S_SECTION_BAR, rawNoSanitize: true },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
      { v: "", s: S_SECTION_BAR },
    ],
  });
  merges.push(`A${r}:D${r}`);
  r++;

  rows.push({
    r,
    ht: 24,
    cells: [
      { v: "Perfil / Papel", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Usuário", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Origem da credencial", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Nível de privilégio", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });
  r++;

  const profiles = e?.profiles.length ? e.profiles : [{ id: "p0", role: "", username: "", credentialOrigin: "", privilegeLevel: "" }];
  profiles.forEach((p, idx) => {
    const cs = idx % 2 === 1 ? S_CELL_ZEBRA : S_CELL;
    rows.push({
      r,
      cells: [
        { v: p.role, s: cs },
        { v: p.username, s: cs },
        { v: p.credentialOrigin, s: cs },
        { v: p.privilegeLevel, s: cs },
      ],
    });
    r++;
  });

  r++;
  rows.push({
    r,
    ht: 20,
    cells: [
      {
        v: "Observação: não registrar senhas em texto claro nesta planilha. Referenciar o cofre de segredos corporativo.",
        s: S_NOTE_FOOTER,
        rawNoSanitize: true,
      },
    ],
  });
  merges.push(`A${r}:D${r}`);

  return renderSheetXml({ colWidths, rows, merges });
}

function buildSheet2ChecklistWeb(snapshot: WorkspaceSnapshot): string {
  const colWidths = [18, 38, 50, 14, 54];
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:E1", "A2:E2"];

  const execMap = new Map<string, ChecklistExecution>();
  for (const ex of snapshot.executions) execMap.set(ex.catalogItemId, ex);

  rows.push({
    r: 1,
    ht: 34,
    cells: [
      { v: `Checklist: ${checklistLabel(snapshot.engagement?.checklists)}${draftSuffix(snapshot)}`, s: S_TITLE_BAR, rawNoSanitize: true },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
    ],
  });
  rows.push({
    r: 2,
    ht: 20,
    cells: [
      {
        v: checklistBasis(snapshot),
        s: S_SUBTITLE,
        rawNoSanitize: true,
      },
    ],
  });
  rows.push({
    r: 4,
    ht: 26,
    cells: [
      { v: "ID", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Categoria / Teste", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Descrição objetiva", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Status", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Evidência / Observações", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });

  let currentRow = 5;
  let lastCategory = "";
  let zebra = 0;

  for (const item of catalogItemsFor(snapshot.engagement?.checklists)) {
    if (item.categoryCode !== lastCategory) {
      lastCategory = item.categoryCode;
      zebra = 0;
      merges.push(`A${currentRow}:E${currentRow}`);
      rows.push({
        r: currentRow,
        ht: 24,
        cells: [
          { v: `${item.categoryName} (${item.categoryCode})`, s: S_SECTION_BAR, rawNoSanitize: true },
          { v: "", s: S_SECTION_BAR },
          { v: "", s: S_SECTION_BAR },
          { v: "", s: S_SECTION_BAR },
          { v: "", s: S_SECTION_BAR },
        ],
      });
      currentRow++;
    }

    const ex = execMap.get(item.id);
    const status = deriveSpreadsheetStatus(ex);
    const statusStyle =
      status === "OK"
        ? S_STATUS_OK
        : status === "NOK"
          ? S_STATUS_FAIL
          : status === "Parcial"
            ? S_STATUS_WARN
            : S_STATUS_NEUTRAL;

    const noteParts: string[] = [];
    if (ex?.evidenceNotes.trim()) noteParts.push(ex.evidenceNotes.trim());
    if (ex?.justification.trim()) noteParts.push(`Justificativa: ${ex.justification.trim()}`);
    if (ex?.limitations.trim()) noteParts.push(`Limitações: ${ex.limitations.trim()}`);

    const cs = zebra % 2 === 1 ? S_CELL_ZEBRA : S_CELL;
    const cb = zebra % 2 === 1 ? S_CELL_BOLD_ZEBRA : S_CELL_BOLD;
    zebra++;

    rows.push({
      r: currentRow,
      cells: [
        { v: item.code, s: cb },
        { v: item.title, s: cs },
        { v: item.description, s: cs },
        { v: status, s: statusStyle },
        { v: noteParts.join("\n"), s: cs },
      ],
    });
    currentRow++;
  }

  return renderSheetXml({
    colWidths,
    rows,
    merges,
    autoFilterRef: `A4:E${currentRow - 1}`,
    freezeRows: 4,
  });
}

// Linha de cobertura do teste, só quando há endpoint autorizado para contar.
function testedLine(snapshot: WorkspaceSnapshot): string {
  const c = endpointCoverage(snapshot.endpoints);
  if (c.total === 0) return "";
  return ` Teste: ${c.tested} de ${qtd(c.total, "endpoint autorizado testado", "endpoints autorizados testados")}.`;
}

function buildSheet3HostsEndpoints(snapshot: WorkspaceSnapshot): string {
  const colWidths = [8, 38, 70, 16, 16];
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:E1", "A2:E2", "A3:E3"];

  const visibleEndpoints = snapshot.endpoints.filter((ep) => !ep.isStaticNoise && ep.scopeClass !== "excluded");

  rows.push({
    r: 1,
    ht: 34,
    cells: [
      { v: `${"Inventário de hosts e endpoints"}${draftSuffix(snapshot)}`, s: S_TITLE_BAR, rawNoSanitize: true },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
    ],
  });
  rows.push({
    r: 2,
    ht: 20,
    cells: [
      {
        v: `Total listado: ${qtd(visibleEndpoints.length, "endpoint funcional", "endpoints funcionais")} (arquivos estáticos e itens excluídos omitidos desta visão).${testedLine(snapshot)}`,
        s: S_SUBTITLE,
        rawNoSanitize: true,
      },
    ],
  });
  rows.push({
    r: 3,
    ht: 20,
    cells: [{ v: coverageLine(snapshot), s: S_SUBTITLE, rawNoSanitize: true }],
  });
  rows.push({
    r: 4,
    ht: 26,
    cells: [
      { v: "#", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "IP / Domínio", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Endpoint / URL", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Escopo", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Teste", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });

  const scopeLabels: Record<string, string> = {
    authorized: "Autorizado",
    dependency: "Dependência",
    excluded: "Excluído",
    pending: "Pendente",
  };

  visibleEndpoints.forEach((ep, idx) => {
    const cs = idx % 2 === 1 ? S_CELL_ZEBRA : S_CELL;
    const cc = idx % 2 === 1 ? S_CELL_CENTER_ZEBRA : S_CELL_CENTER;
    const hostOrigin = `${ep.scheme}://${ep.host}${ep.port === 80 || ep.port === 443 ? "" : `:${ep.port}`}`;
    const opSuffix = ep.operationDiscriminator ? ` [${ep.operationDiscriminator}]` : "";
    rows.push({
      r: 5 + idx,
      cells: [
        { v: idx + 1, s: cc },
        { v: hostOrigin, s: cs },
        { v: `[${ep.method}] ${ep.normalizedPath}${opSuffix}`, s: cs },
        { v: scopeLabels[ep.scopeClass] ?? ep.scopeClass, s: ep.scopeClass === "authorized" ? S_STATUS_OK : S_STATUS_NEUTRAL },
        { v: ENDPOINT_TEST_LABELS[ep.testStatus ?? "not_tested"], s: ep.testStatus === "tested" ? S_STATUS_OK : S_STATUS_NEUTRAL },
      ],
    });
  });

  return renderSheetXml({
    colWidths,
    rows,
    merges,
    autoFilterRef: `A4:E${Math.max(4, 4 + visibleEndpoints.length)}`,
    freezeRows: 4,
  });
}

function buildSheet4Vulnerabilidades(snapshot: WorkspaceSnapshot): string {
  const colWidths = [6, 36, 30, 13, 15, 58, 42];
  const rows: RowSpec[] = [];
  const merges: string[] = ["A1:G1", "A2:G2"];

  const activeFindings = snapshot.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada");

  rows.push({
    r: 1,
    ht: 34,
    cells: [
      { v: `${"Vulnerabilidades identificadas"}${draftSuffix(snapshot)}`, s: S_TITLE_BAR, rawNoSanitize: true },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
      { v: "", s: S_TITLE_BAR },
    ],
  });
  rows.push({
    r: 2,
    ht: 20,
    cells: [
      {
        v: `Achados consolidados no trabalho: ${qtd(activeFindings.length, "registro ativo", "registros ativos")}.`,
        s: S_SUBTITLE,
        rawNoSanitize: true,
      },
    ],
  });
  rows.push({
    r: 4,
    ht: 26,
    cells: [
      { v: "#", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Nome da vulnerabilidade", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Classificação OWASP", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "CWE", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Criticidade", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Descrição", s: S_TABLE_HEADER, rawNoSanitize: true },
      { v: "Endpoint / Ativo afetado", s: S_TABLE_HEADER, rawNoSanitize: true },
    ],
  });

  activeFindings.forEach((f, idx) => {
    const cs = idx % 2 === 1 ? S_CELL_ZEBRA : S_CELL;
    const cb = idx % 2 === 1 ? S_CELL_BOLD_ZEBRA : S_CELL_BOLD;
    const cc = idx % 2 === 1 ? S_CELL_CENTER_ZEBRA : S_CELL_CENTER;
    const critStyle =
      f.criticality === "Crítica"
        ? S_CRIT_CRITICAL
        : f.criticality === "Alta"
          ? S_CRIT_HIGH
          : f.criticality === "Média"
            ? S_CRIT_MED
            : f.criticality === "Baixa"
              ? S_CRIT_LOW
              : f.criticality === "A definir"
                ? S_STATUS_NEUTRAL
                : S_CRIT_INFO;

    const baseTitle = f.status === "Rascunho" ? `${f.title} (rascunho)` : f.title;
    const fullTitle = f.auditIssueRef.trim() ? `${f.auditIssueRef.trim()}\n${baseTitle}` : baseTitle;
    const descParts = [f.description.trim()];
    if (f.impact.trim()) descParts.push(`Impacto: ${f.impact.trim()}`);
    if (f.recommendation.trim()) descParts.push(`Recomendação: ${f.recommendation.trim()}`);

    rows.push({
      r: 5 + idx,
      cells: [
        { v: idx + 1, s: cc },
        { v: fullTitle, s: cb },
        { v: f.owaspClassification, s: cs },
        { v: f.cwe, s: cc },
        { v: f.criticality, s: critStyle },
        { v: descParts.filter(Boolean).join("\n\n"), s: cs },
        { v: f.affectedAssets, s: cs },
      ],
    });
  });

  return renderSheetXml({
    colWidths,
    rows,
    merges,
    autoFilterRef: `A4:G${Math.max(4, 4 + activeFindings.length)}`,
    freezeRows: 4,
  });
}

export function generateAuditWorkbookXlsx(snapshot: WorkspaceSnapshot): Uint8Array {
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
    <sheet name="${checklistSheetName(snapshot.engagement?.checklists)}" sheetId="2" r:id="rId2"/>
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
      "xl/worksheets/sheet1.xml": strToU8(buildSheet1DadosDoAlvo(snapshot)),
      "xl/worksheets/sheet2.xml": strToU8(buildSheet2ChecklistWeb(snapshot)),
      "xl/worksheets/sheet3.xml": strToU8(buildSheet3HostsEndpoints(snapshot)),
      "xl/worksheets/sheet4.xml": strToU8(buildSheet4Vulnerabilidades(snapshot)),
    },
    { level: 6 },
  );
}
