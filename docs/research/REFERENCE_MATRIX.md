# Reference Matrix — Triagem Completa de Referências

**Base de inventário:** `Referencias/clone-manifest.csv` (56 entradas) + 6 bibliotecas browser citadas na p. 23 do Estudo Consolidado v2 + 2 plugins de lacuna (`Data Grep`, `RetireJS Scanner`).  
**Regra de segurança:** Nenhuma referência foi instalada ou executada; toda inspeção foi estática (`read-only`).  
**Níveis de Triagem:** `T1` = Inspeção profunda de código | `T2` = Inspeção dirigida (padrões/licença) | `T3` = Triagem de metadados/futuro.  
**Compliance Gate (Restrição Bancária Windows — zero executáveis/servidores extras, operação offline):** `COMPATÍVEL` | `CONDICIONAL` | `INCOMPATÍVEL` (por topologia operacional, licença ou binário externo).

---

## 1. Plataforma Caido, SDK, Docs e Skills (7 repos)

| Repo | Commit | Licença | Triagem | Evidência | Gate | Reaproveitar | Rejeitar / Risco |
|---|---|---|---|---|---|---|---|
| `caido/sdk-js` (`caido-sdk`) | `0788cf7` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Contratos `@caido/sdk-frontend@0.60.0`, `@caido/sdk-backend@0.60.0`, `@caido/sdk-shared@0.2.2`, `@caido/quickjs-types@0.26.0`, `@caido/sdk-client@0.5.3` | Não assumir `zlib`, `fs.unlink`, `onScopeChange` backend ou PAT offline (`api.caido.io`) |
| `caido/doc-developer` (`caido-docs`) | `cf31695` | CC-BY-4.0 | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Arquitetura de pacotes, `caido.config.ts`, `manifest.json`, guides | Corrigir erratas contra SDK real (`view_modes.md` `.body`, `querying_requests.md` loop `cursor`) |
| `caido/store` (`caido-store`) | `5a6526c` | Sem `LICENSE` | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (catálogo) | Descoberta de 88 plugins ativos (confirmou `Data Grep` e `RetireJS Scanner`); modelo de assinatura Ed25519 | Não copiar arquivos do repo sem licença |
| `caido-community/create-plugin` | `5f57f94` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Monorepo pnpm (`shared`/`backend`/`frontend`), `@caido-community/dev`, Vue 3.5 + PrimeVue 4 (`@caido/primevue`) + Tailwind v4 (`@caido/tokens`), `Result<T>` | — |
| `caido-community/caido-plugin-skill` | `31ad67b` | CC0-1.0 | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** (desatualizado) | Apenas contexto geral | **DESATUALIZADO**: erra assinatura de `onIntercept*`, `sdk.meta.db()` síncrono, `llrt/fs`, `sdk.ui.addToSlot` |
| `caido/skills` (`caido-skills`) | `9467f73` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (referência) | Gotchas HTTPQL (sem `NOT`), CRLF em Replay, Tamper disabled por default | Não executar automação de agente fora de política |
| `caido-community/awesome` | `da2b8cc` | CC0-1.0 | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (índice) | Descoberta histórica | Lista curta/antiga (53 linhas) |

---

## 2. Plugins Comunitários Caido e Ferramentas Auxiliares (17 repos)

| Repo | Commit | Licença | Triagem | Evidência | Gate | Reaproveitar | Rejeitar / Risco |
|---|---|---|---|---|---|---|---|
| `vigolium/caido-vigolium` | `4da280d` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (topologia externa); padrões SDK compatíveis | `HANDLERS` single-source-of-truth, `resolveDispatchTargets` via `sdk.window.getContext()`, `runGuarded`, seed `projects.getCurrent()`, download `Blob` + `revokeObjectURL` | `VigoliumApiClient`, listener TCP loopback `net.createServer`, servidor externo |
| `caido-community/Panes` | `9cec777` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** | ViewModes oficiais (`addRequestViewMode`/`addResponseViewMode`), `sdk.requests.matches`, storage por projeto | `child_process.spawn` (`runCommand`), `new AsyncFunction`, `window.location.reload()` |
| `caido-community/NotesPlusPlus` | `a56d468` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** | Modelo `SavedItem` (ID + fallback `draftRaw` + degradação `found: false`), Zod na fronteira RPC | Hack `#app.__vue_app__` / Pinia interno; gravação em `~/.CaidoNotesPlusPlusV2`; modais em `document.body` |
| `saltify7/Authify` | `9985a28` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (padrão) | Heurística `compareResponses`, `sdk.ui.httpRequestEditor/httpResponseEditor`, envio para Replay | `capturedTraffic` sem teto em RAM com raw completo + full-array broadcast; `sdk.storage` global; recriação destrutiva de editor |
| `caido-community/EvenBetter` | `136b320` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** | Uso oficial de `sdk.filters` e `sdk.scopes`; helper `<input type="file">` | `MutationObserver`, seletores `.c-*`/`.p-*`, monkey-patch `history.pushState`, **CDN Google Fonts** |
| `bebiksior/EvenBetterAPI` | `3296e76` | CC0-1.0 | T1 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (obsoleto/frágil) | Nada | SDK `0.41.0` legado + DOM scraping via `MutationObserver` |
| `MDGDSS/caido-openapi` | `7da21e6` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Prova de `js-yaml` em QuickJS; OpenAPI 3.x / Swagger 2.0 | Monolito (`App.vue` ~5k LOC), chunking manual 500KB em KV SQLite |
| `caido-community/ReDocs` | `baaaf26` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Upload grande via `sdk.files.create` → `fs/promises.readFile` → `sdk.files.delete`; parsers modulares Vitest; Replay Collections | Não suporta OpenAPI YAML nativamente |
| `yeswehack/yeswecaido` | `0fa00ad` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** (SaaS externo) | Sincronização de `sdk.scopes` e `sdk.matchReplace` (headers de auditoria) | API externa `api.yeswehack.com`, JWT em `localStorage`, `.replace("*", ...)` sem flag global |
| `caido-community/csp-auditor` | `66fc88f` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Pipeline passivo com early-return (`inScope` + header), `sdk.findings.create` com `dedupeKey`, `useExportDownload.ts` (`Blob`) | Cache só em RAM sem `onProjectChange` (vaza entre projetos) |
| `caido-community/JS-Analyzer` | `8551df7` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** | `addResponseViewMode`, analisadores passivos com testes Vitest, export `Blob` | `npmVerifier.ts` (egress para `registry.npmjs.org`), `fs` síncrono, fila RAM sem limite |
| `0x2458bughunt/caido-path-crawler` | `617e29d` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (passivo) | `normalizePath` (cap 2MB), `getRootDomain` (eTLD+1 `.com.br`), detecção CDN/Referer | **BUG**: `sdk.meta.db()` sem `project_id` nem `onProjectChange`; fetch ativo automático de `.js` |
| `v0xyc0n/caido-reqres-exporter` | `a671452` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | `selectedIdsFromPage` via `sdk.window.getContext()`, `mapWithLimit(8)`, `sdk.window.showDialog`, confirmações de lote | Escrita em `~/Downloads` via backend `fs` como único export falha em Caido remoto |
| `caido-community/crawler` | `49d29f5` | MIT | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (conceito) | Arquitetura limpa (`services`/`stores`/`repositories`/Zod), `createSitemapEntries` pós-send | Auto-crawl ativo automático (proibido no MVP) |
| `V3locidad/h1-caido` | `4e2bc76` | **SEM `LICENSE`** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (IP + SaaS) | Apenas conceito de prefixo em `sdk.scopes` e lista virtualizada | **Sem licença (não copiar código)**; API HackerOne; creds em `localStorage` |
| `caido-community/burp2caido` | `6912d5b` | MIT | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** | Apenas conceito de parser XML Burp se migrado para dentro do plugin | **CLI Go externa** + `INSERT` direto em `database.caido` |
| `k0imet/deepbug` | `bde02ac` | **SEM `LICENSE`** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (IP + Python) | Apenas conceito funcional de redação de evidências | **App Python/Streamlit externa** + subprocessos + **sem licença** |

---

## 3. Harness SYNAPSE e Ecossistema AI/MCP Caido (6 entradas)

| Repo | Commit | Licença | Triagem | Evidência | Gate | Reaproveitar | Rejeitar / Risco |
|---|---|---|---|---|---|---|---|
| `Pettigrul/SYNAPSE` (`Harness/SYNAPSE`) | `6daf397` | Privado (interno) | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** (opcional; só runtime autorizado) | Modelo Engagement, binding projeto Caido, `InvestigationRecord` + `observeEnvelope`, redação de evidências, `env-loader` allowlist | Não tratar Bridge/Scope Guard como sandbox de shell; corrigir `activate.mjs` symlinks no Windows; não obrigar instalação na estação |
| `six2dez/drift` | `181a474` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (spawn/CLIs) | Padrões de UX Caido (menus, attachments sem persistir raw, ApprovalDialog in-memory, `uiContext` vs `override`, Markdown sanitizado) | **INCOMPATÍVEL**: `child_process.spawn` (`cmd.exe`, CLIs IA, `node`, `taskkill`), mutação de configs globais, vazamento de `CAIDO_TOKEN` |
| `c0tton-fluff/caido-mcp-server` | `1d28736` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (binário Go) | Padrão correto de auth local (session accessToken / OAuth), redação default, `scopeLockedTools`, response fingerprinting, adaptive limits | **Binário Go externo**; defaults inseguros sem flags; gaps em `--enforce-scope`; `race_window_send` fora do proxy |
| `H4ckL33/Caido-MCP-Fork` | **FAILED** (clone) | N/D | T2 | `DOCUMENTADO` (Glama) | **INCOMPATÍVEL** (servidor MCP externo + indisponível) | Conceito de governança por ferramenta (já coberto por `caido-mcp` e nosso Domain API) | Falha de clonagem confirmada no manifesto; repo inacessível no GitHub |
| `KanyCrew/pi-caido` | `dc45a36` | MIT | T1 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** (padrão Pi) | Estrutura enxuta de extensão Pi (`resources_discover`, `setStatus`, hooks) | **ZERO guardrails**, `caido_call_mcp` irrestrito, **`NODE_TLS_REJECT_UNAUTHORIZED = "0"`** |
| `kernelkill/CaidoAIDriven` | `788738d` | **CC BY-NC 4.0** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (Licença NC + stack externa) | Nenhum código/texto (contraste conceitual apenas) | **Licença Non-Commercial proíbe uso bancário**; sem código real no repo; stack Linux + `sqlmap`/`ffuf`/`nuclei` |

---

## 4. Plataformas de Reporting e Gestão de Pentest (5 repos — Estudo de Modelo Apenas)

| Repo | Commit | Licença | Triagem | Evidência | Gate | Reaproveitar (Conceito/Modelo) | Rejeitar / Risco |
|---|---|---|---|---|---|---|---|
| `Syslifters/sysreptor` | `d63e3fe` | **SysReptorL 1.1** (restritiva) | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (servidor + licença) | Conceitos: `ReviewStatus` por item (`in-progress`/`ready-for-review`/`needs-improvement`/`finished`), comentários ancorados em `(entity, field_path)` | **Zero cópia de código** (licença proíbe derivação); topologia Django/PostgreSQL/Playwright/WeasyPrint |
| `Syslifters/reptor` | `c60889b` | MIT | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (CLI Python p/ SysReptor) | Campos canônicos de `FindingDataRaw` (incl. `wstg_category`, `retest_status`) | CLI externa Python acoplada ao SysReptor |
| `pwndoc/pwndoc` | `3be29ba` | MIT | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (servidor Node/Mongo) | Máquina de estados `EDIT → REVIEW → APPROVED` com trava de mutação, watermark em export de rascunho, fingerprint de QA | Topologia MongoDB/Express; dependência de `docxtemplater` + módulos custom |
| `dradis/dradis-ce` | `aff0160` | **GPL-2.0** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (servidor + copyleft) | Conceito `Issue (1) ↔ Evidence (N) ↔ Target/Node` | **GPL-2.0 (não copiar código)**; topologia Rails/DB |
| `infobyte/faraday` | `3bea415` | **GPL-3.0** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (servidor + copyleft) | Conceito de chave composta de deduplicação + preservação de `false_positive` na re-ingestão + `CommandObject` (proveniência) | **GPL-3.0 (não copiar código)**; topologia PostgreSQL/Python |

---

## 5. Metodologias OWASP, Especificações e Fingerprinting (12 repos)

| Repo | Commit | Licença | Triagem | Evidência | Gate | Uso / Achado Crítico |
|---|---|---|---|---|---|---|
| `OWASP/wstg` | `49c8f96` | CC-BY-SA-4.0 | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (com atribuição/aviso) | **ALERTA:** HEAD está em **v5.0-dev** (13 cats, 134 IDs, `INJT`/`WASM`), mas `checklists/WSTG-Checklist_v4.2.xlsx` preserva exatamente **v4.2** (**12 cats, 97 IDs**, `INPV`)! |
| `OWASP/ASVS` | `55c2dab` | CC-BY-SA-4.0 | T1 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (com atribuição/aviso) | **v5.0.0** (17 caps, **345 requisitos**: L1=70, L2=183, L3=92) em JSON/CSV flat; **0 mapeamentos nativos CWE/WSTG** no 5.0.0 |
| `OWASP/Top10` | `3a31f35` | CC-BY-SA-4.0 | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Contém **2025 (Final/Released)** e **2021 (Superseded)** |
| `OWASP/API-Security` | `33cea37` | CC-BY-SA-4.0 | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Versão 2.7.0; edição **API Top 10:2023** (e 2019) |
| `OWASP/CheatSheetSeries` | `1ca2a03` | CC-BY-SA-4.0 | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (referência/link) | 144 cheat sheets; `IndexASVS.md` já cobre ASVS 5.0 |
| `OWASP/owasp-mastg` | `57813a2` | CC-BY-SA-4.0 | T3 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (pós-MVP) | Modelo v2 (93 tests + 203 beta); apenas seam `platform` no catálogo |
| `OWASP/owasp-masvs` | `be0ff49` | CC-BY-SA-4.0 | T3 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** (pós-MVP) | v2.x (24 controles em 8 grupos); pós-MVP |
| `OAI/OpenAPI-Specification` | `4f86429` | Apache-2.0 | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Specs 1.2 até 3.2.1; referência para normalizador de API |
| `json-schema-org/json-schema-spec` | `4fba701` | BSD-3-Clause | T2 | `INSPECIONADO NO CÓDIGO` | **COMPATÍVEL** | Draft WIP `v1/2026`; fixar **Draft 2020-12** em contratos práticos |
| `HTTPArchive/wappalyzer` | `efb0fa7` | **GPL-3.0** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (copyleft) | 4.017 assinaturas; **PROIBIDO copiar JSON/código** — estudo clean-room apenas |
| `urbanadventurer/WhatWeb` | `d279d93` | **GPL-2.0** | T2 | `INSPECIONADO NO CÓDIGO` | **INCOMPATÍVEL** (copyleft) | 1.832 plugins; escala `certainty` 1..100; **PROIBIDO copiar** |
| `EnableSecurity/wafw00f` | `d32a732` | **BSD-3-Clause** | T2 | `INSPECIONADO NO CÓDIGO` | **CONDICIONAL** (passivo apenas) | 172 plugins: **55 puramente passivos + 56 subconjuntos passivos** aproveitáveis com aviso BSD-3; **excluir 100% das sondas ativas (`attack=True`)** |

---

## 6. Bibliotecas do Renderizador Embarcado e Contratos JS/TS (9 clonadas + 6 extras do PDF v2)

| Biblioteca | Versão / Commit | Licença | Evidência | Frontend (Browser) | Backend (QuickJS) | Dev (Omarchy) | Gate | Nota Decisiva |
|---|---|---|---|---|---|---|---|---|
| `exceljs` | `4.4.0` / `5bed18b` | MIT | `INSPECIONADO NO CÓDIGO` | Condicional (bundle ~1MB + polyfills) | Incompatível | Compatível | **CONDICIONAL** | **Descarta silenciosamente `xl/charts/*` e `xl/pivotTables/*` em round-trip**; sem sanitização de formula injection; estagnado desde jan/2024. Validar template real ou usar patcher cirúrgico `fflate`+XML! |
| `docx` | `9.16.2` / `9b02c6f` | MIT | `INSPECIONADO NO CÓDIGO` | **Compatível** (`fflate`, zero `eval`) | Condicional (`TextEncoder`) | Compatível | **COMPATÍVEL** | Ativamente mantido; suporta geração programática + `patchDocument` + imagens/tabelas/charts sem paywall |
| `docxtemplater` | `3.71.2` / `4f9d582` | MIT (core) / **Pago** (módulos) | `INSPECIONADO NO CÓDIGO` | Condicional | Condicional | Compatível | **CONDICIONAL** (rejeitar) | Imagens, HTML, charts e styling são **módulos pagos**; `expressions.js` traz risco CSP/injection |
| `handlebars` | `5.0.0-alpha.1` / `13a7a67` | MIT | `INSPECIONADO NO CÓDIGO` | **Incompatível** em runtime (`Function.apply` / CSP); só `runtime` pré-compilado | Só `runtime` | Compatível | **CONDICIONAL** (rejeitar) | Checkout é alpha; preferir **template literals TS + escaper estrito + DOMPurify** |
| `echarts` | `6.1.0` / `0be7866` | Apache-2.0 | `INSPECIONADO NO CÓDIGO` | **Compatível** (`echarts/core` + `SVGRenderer` offline) | Não recomendado | Compatível | **COMPATÍVEL** | `renderToSVGString()` 100% offline sem CDN; tree-shake elimina `GeoJSONResource.ts` |
| `ajv` | `8.20.0` / `f177fe3` | MIT | `INSPECIONADO NO CÓDIGO` | **Incompatível** em runtime (`new Function` / CSP); só standalone | Só standalone | Compatível | **CONDICIONAL** (preferir Zod) | Requer pipeline codegen para evitar CSP `unsafe-eval` |
| `zod` | `4.6.7` / `9758cb6` | MIT | `INSPECIONADO NO CÓDIGO` | **Compatível** (**com `z.config({ jitless: true })`**) | **Compatível** (`jitless: true`) | Compatível | **COMPATÍVEL** | Zero deps, contrato único Front+Back, **`z.toJSONSchema()` embutido** |
| `archiver` | `8.0.0` / `52d1d34` | MIT | `INSPECIONADO NO CÓDIGO` | **Incompatível** | **Incompatível** (`zlib`/`util` ausentes) | Compatível | **INCOMPATÍVEL** | Substituir por `fflate` |
| `playwright` | `1.66.0-next` / `0414116` | Apache-2.0 | `INSPECIONADO NO CÓDIGO` | **Incompatível** | **Incompatível** (spawn Chromium) | **Compatível (DEV/TEST)** | **INCOMPATÍVEL** (runtime) | Estritamente `devDependencies` em Omarchy |
| `fflate` *(não clonada)* | — | MIT | `DOCUMENTADO` (web + `docx/package.json`) | **Compatível** (~11 KB gzip, `Uint8Array`) | **Compatível** (ES puro) | Compatível | **COMPATÍVEL** | Já usada pelo `docx` v9.16.2 — deduplica supply chain |
| `jszip` *(não clonada)* | — | MIT / GPLv3 | `DOCUMENTADO` (web + `exceljs/package.json`) | Compatível (~12 KB gzip) | Condicional | Compatível | **CONDICIONAL** | Usar apenas se já trazida por `exceljs`; preferir `fflate` |
| `DOMPurify` *(não clonada)* | — | Apache-2.0 / MPL-2.0 | `DOCUMENTADO` (web + `drift`) | **Compatível** (~12 KB gzip, DOM-only) | Incompatível (requer DOM) | Compatível | **COMPATÍVEL** (Frontend) | Essencial para renderização segura de Markdown/HTML não confiável |
| `marked` *(não clonada)* | — | MIT | `DOCUMENTADO` (web) | **Compatível** (<10 KB gzip) | Compatível | Compatível | **COMPATÍVEL** | Sempre em par com `DOMPurify` no frontend |
| `pdfmake` *(não clonada)* | — | MIT | `DOCUMENTADO` (web) | Condicional (~150–200 KB+ gzip com fontes VFS) | Incompatível | Compatível | **CONDICIONAL** (pós-MVP) | Exige fontes locais embarcadas; avaliar pós-MVP após HTML `@media print` |
| `jsPDF` *(não clonada)* | — | MIT | `DOCUMENTADO` (web) | Condicional (~40 KB core; layout imperativo) | Incompatível | Compatível | **CONDICIONAL** (pós-MVP) | Layout complexo trabalhoso; secundário frente a HTML offline + `pdfmake` |

---

## 7. Lacunas de Catálogo Verificadas (`caido-store`)

- **`Data Grep`:** Confirmado em `Referencias/caido-store/plugin_packages.json:275-287` (`INSPECIONADO NO CÓDIGO`) — `id: "grep"`, MIT, autor `Caido Labs Inc.`, repo `caido-community/data-grep`.
- **`RetireJS Scanner`:** Confirmado em `Referencias/caido-store/plugin_packages.json:574-586` (`INSPECIONADO NO CÓDIGO`) — `id: "retire-js"`, MIT, autor `bensh`, repo `bensh/caido-retirejs`.
- **Ambos não foram clonados** em `Referencias/` e não são obrigatórios para o MVP (são referências secundárias de análise passiva pós-MVP).
