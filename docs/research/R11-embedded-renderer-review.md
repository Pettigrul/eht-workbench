# R11 — Renderizador Determinístico Embarcado e Fluxo de Revisão

**Fontes inspecionadas:** `Referencias/{exceljs,docx,docxtemplater,handlebars,echarts,ajv,zod,archiver,playwright}` + 7 plugins Caido com download `Blob` (`vigolium`, `csp-auditor`, `js-analyzer`, `panes`, `path-crawler`, `openapi-plugin`, `evenbetter`) + `pwndoc` + `sysreptor` + verificação web de `fflate`, `jszip`, `DOMPurify`, `marked`, `pdfmake`, `jsPDF`.

---

## 1. Distribuição de Responsabilidades: Frontend Browser vs Backend QuickJS

A inspeção das 9 bibliotecas clonadas e do runtime `@caido/quickjs-types@0.26.0` resolve a questão arquitetural de forma inequívoca:

| Camada | Papel no Renderizador | Justificativa Técnica (`INSPECIONADO NO CÓDIGO`) |
|---|---|---|
| **Backend QuickJS** | Monta e valida o **Snapshot Imutável** (JSON canônico com hashes SHA-256 via `crypto.createHash` e validação **Zod v4 `jitless: true`**) e lê templates estáticos de `sdk.meta.assetsPath()`. **NÃO executa geração pesada de XLSX/DOCX/ZIP/Charts.** | QuickJS **não tem `zlib`, `util`, `vm`, `TextEncoder`/`TextDecoder` globais nem DOM/Canvas**; `exceljs` falha no QuickJS; geração pesada no backend eleva risco de GC crash `#2211`. |
| **Frontend Browser (Electron/WebView)** | Executa o **EHT Renderer** (módulo TypeScript puro, desacoplado de componentes Vue) recebendo o Snapshot validado e gerando **XLSX, HTML offline, JSON/JSONL/MD, ZIP (e futuramente DOCX/PDF)** 100% em memória, disparando download via `Blob` + `URL.createObjectURL` + `<a download>` + `URL.revokeObjectURL`. | Possui Web APIs completas (`ArrayBuffer`, `Uint8Array`, `Blob`, `TextEncoder`, `Canvas`, `SVG`), padrão de download comprovado em 7 plugins Caido, zero processos externos, funciona em Caido Desktop e remoto. |

---

## 2. Veredito Técnico das Bibliotecas (Compatibilidade, CSP, Licenças e Armadilhas)

| Formato | Prioridade | Biblioteca Recomendada | Gate | Armadilhas Reais Descobertas (`INSPECIONADO NO CÓDIGO`) & Mitigação |
|---|---|---|---|---|
| **Contratos / Schema** | MVP | **`zod` v4.6.7** (MIT, zero deps) | **COMPATÍVEL** | **Nuance CSP descoberta:** por padrão Zod v4 testa `new Function("")` em `try/catch`, gerando alerta `securitypolicyviolation` em CSP estrito. **Obrigatório:** `z.config({ jitless: true })` no bootstrap! Inclui `z.toJSONSchema()` nativo, eliminando `ajv` (`new Function` bloqueado por CSP). |
| **XLSX (4 abas institucionais)** | **MVP (Crítico)** | **Opção 1:** `exceljs` v4.4.0 (MIT, Frontend) **OU** **Opção 2 (Fallback/Preferível se template tiver gráficos):** Patcher cirúrgico OOXML (`fflate` + XML) | **CONDICIONAL** | **DESCOBERTA CRÍTICA EM `exceljs/lib/xlsx/xlsx.js:319-410`:** `exceljs` **descarta silenciosamente `xl/charts/*`, `xl/pivotTables/*`, slicers e macros** ao abrir e regravar um template `.xlsx`! Além disso, está estagnado desde jan/2024, exige polyfills (`buffer`/`events`/`crypto`/`stream`), tem bundle ~1 MB e **NÃO sanitiza formula injection** (`=`, `+`, `-`, `@`). **Ação obrigatória:** Spike S04 com o template real do banco! |
| **ZIP (Evidence Package & Import)** | **MVP / F2** | **`fflate`** (MIT, ~11 KB gzip, `Uint8Array`) | **COMPATÍVEL** | **`archiver` v8.0.0 é INCOMPATÍVEL** (Node-only: `fs`/`zlib`/`util`/`readable-stream`). `fflate` já é a dependência interna do `docx` v9.16.2 (deduplica supply chain!), roda em Browser e QuickJS, e suporta validação anti-ZIP-slip/ZIP-bomb na descompressão. |
| **HTML Offline + Gráficos** | **F2** | **Template literals TS tipados + escaper estrito + `marked` + `DOMPurify`** + **`echarts` v6.1.0 modular** (`echarts/core` + `SVGRenderer` → `renderToSVGString()`) | **COMPATÍVEL** | **Rejeitar `handlebars` em runtime:** `Handlebars.compile()` usa `Function.apply` (quebra CSP estrito) e o clone está em `5.0.0-alpha.1`. Template literals TS + `DOMPurify` (Apache-2.0/MPL-2.0) têm zero `eval`, zero compilador e tipagem estática. `echarts/core` + `SVGRenderer` gera `<svg>` inline 100% offline sem CDN (e tree-shaking elimina o único `new Function` em `GeoJSONResource.ts`). |
| **DOCX (Entrega Editável)** | **F2/F4 (Incremental)** | **`docx` v9.16.2** (MIT, mantido, `fflate`) | **COMPATÍVEL** | **Rejeitar `docxtemplater`:** módulos de imagens, HTML, charts e styling são **comerciais pagos**, e `expressions.js` traz risco CSP/expression-injection. `docx` v9.16.2 é 100% MIT, suporta tanto geração programática quanto `patchDocument` em templates `.docx` existentes + imagens/tabelas/watermarks! |
| **PDF (Estático)** | **Pós-MVP / Condicional** | **1º:** HTML offline com `@media print` (impressão pelo ambiente aprovado se permitida) **2º:** `pdfmake` (MIT, com fontes locais embarcadas em VFS) | **CONDICIONAL** | **Playwright (`1.66.0-next`) é INCOMPATÍVEL em runtime** (exige Node + Chromium externo — usar **apenas em dev/QA no Omarchy**!). `pdfmake` infla o bundle em +150–200 KB+ gzip com fontes locais; adiar até confirmar se o banco realmente exige PDF gerado pelo plugin ou se DOCX/HTML+Print bastam. |

---

## 3. Segurança do Renderizador (Entradas Não Confiáveis)

Tráfego HTTP, URLs, headers e descrições de vulnerabilidades são **entradas potencialmente maliciosas**:
1. **Excel Formula Injection (CSV/XLSX):** sanitizar toda célula string antes de gravar — qualquer valor iniciando em `=`, `+`, `-`, `@`, `\t` ou `\r` recebe prefixo apóstrofo `'` (ou espaço escapado) conforme regra documentada.
2. **XSS em Relatório HTML Offline:** nunca usar `innerHTML` sem `DOMPurify.sanitize()`; escapar HTML estritamente em todos os campos textuais; embutir `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;">` no HTML exportado (se zero JS inline for necessário, ou nonce/inline estrito para filtros locais).
3. **ZIP Slip / ZIP Bomb na Importação:** ao importar um Snapshot ZIP de revisão ou propostas do SYNAPSE, rejeitar qualquer entrada com `..`, drive Windows (`C:\`), barra inicial ou razão de expansão/tamanho acima de teto configurado (ex.: 100 MB descomprimido).
4. **Limites de Memória e Volumes Grandes:** no Spike S04/S06, testar geração de XLSX + HTML + ZIP com **500 endpoints, 97 itens WSTG, 30 findings e 50 evidências sanitizadas** medindo pico de heap no Electron/WebView Windows.

---

## 4. Fluxo de Revisão por Snapshot (Sem Servidor Obrigatório)

Inspirado na combinação enxuta de **PwnDoc** (`EDIT → REVIEW → APPROVED` + watermark de rascunho) e **SysReptor** (`ReviewStatus` granular + comentários ancorados em `(entity_type, entity_id, field_path)`):

1. **Exportação Intermediária Livre:** o auditor pode exportar rascunhos XLSX/HTML/JSON a qualquer momento (identificados claramente como `RASCUNHO / NÃO REVISADO`).
2. **Submissão Congelada (`Revision N`):**
   - Executa **Quality Gates** (escopo registrado, catálogo WSTG congelado, justificativas N/A/OOS preenchidas, evidências referenciadas existentes, verificação de segredos/redação).
   - Congela `Revision N` (somente leitura) e gera o **`Evidence Package ZIP`** com `manifest.json` e `SHA256SUMS.txt`.
3. **Revisão Independente (Outro Auditor em Outra Estação Windows):**
   - Revisor importa o `Evidence Package ZIP` no seu EHT Workbench em modo **Revisão (Somente Leitura)** — **sem precisar de `.caidobak` nem banco compartilhado em rede**.
   - Registra comentários ancorados por registro (`finding`, `test_execution`, `evidence`, `scope`) e decisão: **`returned` (Devolvido com ajustes)** ou **`approved` (Aceito)**.
   - Exporta arquivo leve **`review-decision-revN.json`** (com hash da revisão revisada + identidade do revisor + timestamp UTC).
4. **Retorno e Encerramento:**
   - Se devolvido: auditor importa `review-decision-revN.json`, vê os comentários lado a lado, faz ajustes criando **`Revision N+1`** (nunca sobrescrevendo `Revision N`!) e re-submete.
   - Se aceito: auditor importa a aprovação (com verificação de que `reviewer !== lead_auditor`), destravando o encerramento formal (`CLOSED`) e pacote final de arquivamento.
   - **Nota honesta de segregação (R12):** como o plugin roda localmente sem IdP/assinatura PKI no MVP, a segregação criptográfica/formal definitiva continua apoiada pelo fluxo institucional do banco (pasta/sistema de revisão com autenticação AD/Windows e trilha de entrega); o plugin garante a disciplina estrutural e o bloqueio de auto-aprovação no fluxo.
