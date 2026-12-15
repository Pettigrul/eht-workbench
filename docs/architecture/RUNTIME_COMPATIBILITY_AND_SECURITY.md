# Runtime Compatibility, Supply Chain & Security — EHT Workbench

> **Documento histórico.** Proposta escrita antes do código, na fase de pesquisa. O plugin como foi construído está em [`ARQUITETURA.md`](ARQUITETURA.md). Índice em [`docs/README.md`](../README.md).

**Escopo:** Gate de compliance (build vs runtime, dependências diretas/transitivas, APIs exigidas, licenças e fallbacks), modelo de ameaças consolidado e requisitos de implantação offline no Windows corporativo.

---

## 1. Matriz de Compatibilidade de Runtime e Supply Chain (Build vs Operação Windows)

**Regra de ouro:** Ferramentas de desenvolvimento rodam **apenas no Omarchy**; na estação Windows bancária roda **exclusivamente o pacote `plugin_package.zip` dentro do Caido homologado**, offline e com zero processos auxiliares.

| Componente / Dep | Versão / Commit Verificado | Licença | Fase | Runtime Alvo | APIs Exigidas | Processo Externo? | Gate | Fallback Permitido |
|---|---|---|---|---|---|---|---|---|
| **Caido Desktop + QuickJS/LLRT** | `>= 0.59.1` (confirmar no banco!) | Proprietária (homologado) | Runtime | Windows Corporativo | Host oficial | Não (é o host) | **COMPATÍVEL** (cond. política plugins) | Se plugins customizados forem proibidos → **BLOQUEAR** |
| **Node.js 24, pnpm 10, Vite, TypeScript, `@caido-community/dev`, Vitest** | `caido-create-plugin` (`5f57f94`) | MIT / Apache-2.0 | **Build/Dev** | Omarchy apenas | Node.js | Não em runtime | **COMPATÍVEL** (Dev-only) | — |
| **Playwright** | `1.66.0-next` (`0414116`) | Apache-2.0 | **Dev/Test** | Omarchy apenas | Node + Chromium | Sim (apenas em dev!) | **INCOMPATÍVEL** em runtime | Nunca entra no bundle |
| **Vue 3.5 + PrimeVue 4 (`@caido/primevue`) + Tailwind v4 (`@caido/tokens`)** | Externalizado pelo Caido (`vue`, `@caido/frontend-sdk`, `@codemirror/*`) | MIT | Runtime (Frontend) | Browser WebView | DOM / ES2023 | Não | **COMPATÍVEL** | — |
| **`zod`** | `4.6.7` (`9758cb6`) | MIT | Runtime (Front + Back) | Browser + QuickJS | ES puro (**sem deps**; exige `z.config({ jitless: true })` p/ zero CSP probe) | Não | **COMPATÍVEL** | `zod/mini` |
| **`fflate`** | `^0.8.3` (via `docx` + web) | MIT | Runtime (Frontend) | Browser (+ QuickJS) | `Uint8Array` puro | Não | **COMPATÍVEL** | `jszip` (se já presente) |
| **`exceljs`** | `4.4.0` (`5bed18b`) | MIT | Runtime (Frontend) | Browser WebView | `ArrayBuffer` + polyfills (`buffer`, `events`, `stream`, `crypto`, stub `fs`); **sem `eval`**; **descarta charts/pivots!** | Não | **CONDICIONAL** (Spike S04!) | **Patcher cirúrgico OOXML (`fflate` + XML)** se template tiver gráficos/pivots ou peso excessivo |
| **`marked` + `DOMPurify`** | Documentado (web) | MIT / Apache-2.0 ou MPL-2.0 | Runtime (Frontend) | Browser WebView | DOM (`DOMPurify`) | Não | **COMPATÍVEL** | Escaper TS estrito |
| **`echarts`** (modular `echarts/core` + `SVGRenderer`) | `6.1.0` (`0be7866`) | Apache-2.0 | Runtime (Frontend — F2) | Browser WebView | SVG string offline (`renderToSVGString`); tree-shake remove `GeoJSONResource` | Não | **COMPATÍVEL** | SVG puro em TS (~3 KB) |
| **`docx`** | `9.16.2` (`9b02c6f`) | MIT | Runtime (Frontend — F2/F4) | Browser WebView | `Blob`/`Uint8Array`, `TextEncoder`/`TextDecoder`, `fflate`, `nanoid/non-secure` | Não | **COMPATÍVEL** | Adiar DOCX (manter XLSX+HTML) |
| **`js-yaml`** | `^4.1.1` (validado em `openapi-plugin`) | MIT | Runtime (F2 import OpenAPI) | Browser / QuickJS | ES puro | Não | **COMPATÍVEL** | JSON-only OpenAPI |
| **`pdfmake` / `jsPDF`** | Documentado (web) | MIT | Runtime (Pós-MVP) | Browser WebView | Fontes locais embarcadas (VFS) | Não | **CONDICIONAL** (Pós-MVP) | HTML offline `@media print` |
| **`ajv`** | `8.20.0` (`f177fe3`) | MIT | Runtime | — | `new Function` quebra CSP estrito | Não | **REJEITADO** em runtime | `zod` v4 (`jitless: true`) |
| **`handlebars`** | `5.0.0-alpha.1` (`13a7a67`) | MIT | Runtime | — | `Function.apply` quebra CSP + versão alpha | Não | **REJEITADO** em runtime | Template literals TS + `DOMPurify` |
| **`docxtemplater`** | `3.71.2` (`4f9d582`) | MIT core / **Pago** módulos | Runtime | — | Imagens/HTML/charts pagos; `expressions.js` arriscado | Não | **REJEITADO** | `docx` v9.16.2 |
| **`archiver`** | `8.0.0` (`52d1d34`) | MIT | Runtime | Node-only | `fs`, `zlib`, `util`, `readable-stream` ausentes no QuickJS/Browser | Não | **INCOMPATÍVEL** | `fflate` |
| **`wappalyzer` / `WhatWeb` / `Faraday` / `Dradis`** | GPL-3.0 / GPL-2.0 | **Copyleft GPL** | — | — | — | — | **INCOMPATÍVEL** (Licença) | Clean-room / `wafw00f` (BSD-3 passivo) |
| **`SysReptor` / `CaidoAIDriven` / `deepbug` / `h1-caido`** | Restritiva / CC BY-NC / Sem licença | **Não permissiva** | — | — | — | — | **INCOMPATÍVEL** (Licença/Topologia) | Estudo conceitual apenas |
| **`drift` / `caido-mcp` / `vigolium` / `burp2caido`** | MIT | MIT | — | Spawn / Go CLI / Servidor | `child_process.spawn` / binários extras | **SIM** | **INCOMPATÍVEL** (Topologia) | Padrões SDK internos apenas |

---

## 2. Política de Segurança e Governança de IA (Defesa em Profundidade)

### 2.1 Níveis de Autoridade (Enforced no Backend, Nunca Apenas em Prompt)
| Nível | Ator | Operações Permitidas | Enforcement Técnico |
|---|---|---|---|
| **0 — Observer** | SYNAPSE / Agente (opt-in) | Leitura minimizada `ai_safe`, catálogo WSTG, resumo de cobertura | Exige opt-in por engagement, valida `caido_project_id`, grava `audit_log` |
| **1 — Analyst** | SYNAPSE / Agente (opt-in) | Submeter `Proposal` (`finding_draft`, `test_result_suggestion`, `review_comment_suggestion`) | Grava apenas na tabela `proposals (status='pending')`; idempotente por `proposal_id` |
| **2 — Contributor** | SYNAPSE (futuro F3+) | Anexar tag/nota marcada explicitamente `provenance='synapse'` | Opt-in granular por engagement |
| **3 — Operator** | **FORA DO MVP** | Tráfego ativo / Replay automatizado | **Não implementado na Domain API do MVP** |
| **4 — Approver** | **Exclusivo Humano Autorizado** | Confirmar testes/findings, aprovar revisão, encerrar EHT | **Inexistente na API externa**; só disponível na UI local com verificação `reviewer !== lead_auditor` |

### 2.2 Controles Técnicos Obrigatórios no Build e Runtime
1. **Zero Rede Externa:** Regra ESLint / check de build no CI falhando o build se qualquer arquivo em `packages/{backend,frontend,core,renderer}` importar `caido:http`, `net`, `dns`, `https`, `child_process`, ou conter URLs externas carregáveis (`http://`/`https://` fora de metadados documentais WSTG).
2. **Zero `eval` / `new Function`:** `z.config({ jitless: true })` obrigatório; proibição de `eval`, `new Function`, `AsyncFunction`, `zod/compile`, `handlebars.compile`, `ajv.compile`.
3. **Zero Dados Bancários em Ambientes Pessoais ou IA Não Homologada:** Desenvolvimento e PoCs no Omarchy usam **100% dados sintéticos**. O código do plugin mantém separação total entre código-fonte (versionável) e templates/catálogos corporativos sensíveis (injetados apenas em ambiente autorizado).
4. **Cadeia de Suprimentos Auditável:** Lockfile (`pnpm-lock.yaml`) com versões exatas, geração de **SBOM (CycloneDX)** + `SHA256SUMS` do `plugin_package.zip` + auditoria de licenças em cada release interna.
5. **Contenção Real do SYNAPSE:** Como confirmado na inspeção de código (R10), `SYNAPSE` **não isola shell genérico** nem tem adapter stateful validado em Windows. Portanto, no ambiente bancário, a integração inicial deve ser **Modo A (Offline por Bundle `ai_safe` + Propostas)**, condicionando o Modo B (Live) à aprovação específica do runtime de IA e correção das lacunas Windows do SYNAPSE (`activate.mjs` junctions, `--use-system-ca`, eliminação de `setx CAIDO_TOKEN`).
