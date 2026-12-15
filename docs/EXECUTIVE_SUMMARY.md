# Executive Summary — EHT Workbench (Research & Architecture)

> **Documento histórico.** Resumo da fase de pesquisa, de 10/12/2026. Estado atual em [`PROJECT_STATE.md`](../PROJECT_STATE.md) e visão do produto no [`README.md`](../README.md).

**Data:** 10/12/2026 | **Mandato:** [`Prompt_Mestre_EHT_v2.md`](../Prompt_Mestre_EHT_v2.md) (Revisão 2) | **Estado atual:** R&A concluída · F0 validada no Windows · MVP v0.1.0 construído (ver [`PROJECT_STATE.md`](../PROJECT_STATE.md))

---

## 1. Veredito Executivo

A modernização do fluxo de Ethical Hacking Tests (EHT) como um **plugin Caido full-stack autossuficiente, offline e sem processos externos** é **tecnicamente viável** sobre o SDK atual do Caido (`@caido/sdk-frontend/backend@0.60.0`), **alinhado 1:1 com a versão 0.60.0 homologada no banco** (confirmada pelo usuário com suporte a importação de `.zip` local), condicionada a **4 Technical Spikes rápidos** antes de escrever código de produção e ao rito corporativo formal de aprovação de plugins customizados.

A inspeção direta de código nos **54 repositórios clonados**, no **`Harness/SYNAPSE`** (`6daf397`) e nas bibliotecas JS revelou descobertas práticas críticas que teriam gerado retrabalho severo se não tivessem sido verificadas em código:

1. **Armadilha WSTG (`Referencias/wstg`):** o checkout está em `master` (**v5.0-dev**, 134 IDs, `WSTG-INJT`/`WSTG-WASM`), embora `SOURCES.md` e `checklists/README.md` falem em v4.2. O baseline estável **WSTG v4.2 (12 categorias, 97 IDs, `WSTG-INPV`)** está preservado em `checklists/WSTG-Checklist_v4.2.xlsx`.
2. **Armadilha SQLite & Isolamento Caido:** `sdk.meta.db()` é **global por plugin** (causando vazamento entre clientes em `path-crawler`), `onProjectChange` **não dispara no boot** (exige seed `sdk.projects.getCurrent()`), e o driver `sqlite` usa **pool assíncrono (`maxConnections: 5`)** que pode intercalar transações se não abrirmos com `open({ maxConnections: 1, foreignKeys: true })`.
3. **Armadilha `exceljs` no MVP:** `exceljs` v4.4.0 está estagnado desde jan/2024, exige polyfills no browser, **descarta silenciosamente gráficos (`xl/charts/*`) e tabelas dinâmicas (`xl/pivotTables/*`)** ao editar templates `.xlsx` e não sanitiza formula injection. **Boa notícia pós-inspeção visual das 4 fotos:** o layout real de 4 abas é estritamente tabular e estilizado (sem gráficos nativos nem tabelas dinâmicas), reduzindo bastante o risco do Spike S04.
4. **Armadilha CSP & Runtime QuickJS:** QuickJS **não tem `zlib`, `util`, `vm` nem `TextEncoder`/`TextDecoder` globais** e sofre crash sob carga pesada em backend plugins (`caido/caido#2211`). Já no browser, `ajv` e `handlebars.compile` usam `new Function`/`Function.apply` (quebram CSP estrito) e **`zod` v4.6.7** faz um probe `new Function("")` salvo se inicializado com **`z.config({ jitless: true })`**.
5. **Realidade do `Harness/SYNAPSE` (`6daf397`):** o núcleo Node 22 é limpo e bem estruturado (`InvestigationRecord`, binding de projeto, redação), mas **não isola shell genérico** (confirmado em `AGENTS.md`), possui gaps em Windows (`activate.mjs` usa `symlinkSync` sem junction, `bootstrap.bat` usa `setx CAIDO_TOKEN`), contradições doc/código em Autopilot, e **não tem validação real em Windows nem em Antigravity stateful**. Integrar **offline-first via snapshots `ai_safe` + propostas JSON** protege o projeto contra esses riscos.
6. **Alertas Legais / Licenciamento:** `wappalyzer` (GPL-3.0), `whatweb` (GPL-2.0), `faraday` (GPL-3.0), `dradis` (GPL-2.0), `sysreptor` (SysReptorL 1.1 restritiva), `caido-ai-driven` (CC BY-NC 4.0) e repos sem `LICENSE` (`deepbug`, `h1-caido`, `caido-store`) **não podem ter código/regras copiados**. Por outro lado, **`docx` v9.16.2** (MIT, usa `fflate`, suporta templates + imagens grátis) supera completamente `docxtemplater` (módulos comerciais pagos), e **`wafw00f`** (BSD-3-Clause) tem 111 sinais passivos aproveitáveis pós-MVP.

---

## 2. Síntese Crítica: Construir vs Reaproveitar vs NÃO Construir

| Decisão | Itens Concretos |
|---|---|
| **CONSTRUIR (Núcleo Enxuto)** | • Plugin full-stack Caido em monorepo (`shared`, `core`, `backend`, `renderer`, `frontend` → 1 `plugin_package.zip`)<br>• Persistência SQLite local isolada por `caido_project_id` + único escritor no backend<br>• Motor de Metodologia com **Checklist OWASP WSTG** de primeira classe + **Matriz de Cobertura derivada** + seam genérico para **Mobile, Wi-Fi e AD** pós-MVP<br>• Attack Surface incremental paginada (sem hot-path pesado em `onInterceptResponse`) + Request Queue + Evidence materializada (`raw`/`sanitized`/`ai_safe`) com pseudonimização determinística + Findings com instâncias<br>• Renderizador determinístico embarcado no **Frontend** (XLSX 4 abas + JSON/JSONL/MD no MVP; HTML offline + ZIP `fflate` + Revisão por Snapshot na F2; DOCX editável no Word quando necessário) |
| **REAPROVEITAR (Padrões & Libs Compatíveis)** | • **Boilerplate & Stack:** `caido-create-plugin` (`@caido-community/dev`, Vue 3.5, PrimeVue 4 `@caido/primevue`, Tailwind v4 `@caido/tokens`, `DefinePluginPackageSpec`, `Result<T>`)<br>• **Padrões SDK comprovados:** download `Blob`+`revokeObjectURL` (`csp-auditor`/`vigolium`), upload `sdk.files.create` (`redocs`), seleção via `sdk.window.getContext()` (`vigolium`/`request-exporter`), ViewMode estático (`panes`/`js-analyzer`), `SavedItem` resiliente (`notes-plus-plus`), `sdk.scopes` (`yeswecaido`)<br>• **Libs de runtime compatíveis:** `zod` v4 (`jitless: true`, + `z.toJSONSchema()`), `fflate`, `marked` + `DOMPurify`, `echarts/core` (`SVGRenderer`), `js-yaml` (F2), `docx` v9.16.2 (F2/F4), `exceljs` condicional ao Spike S04<br>• **Conceitos de domínio (clean-room):** `Issue 1:N Evidence` (Dradis), preservação de `false_positive` (Faraday), `ReviewStatus` por item + comentários por campo (SysReptor), trava `EDIT→REVIEW→APPROVED` + watermark rascunho (PwnDoc) |
| **NÃO CONSTRUIR / REJEITAR** | • **Qualquer processo auxiliar, servidor, sidecar, CLI ou `child_process.spawn`** (`drift`, `vigolium` server, `caido-mcp` Go, `burp2caido`, `deepbug`, DocFactory, Playwright em runtime, `archiver`)<br>• **Hacks de DOM / Vue interno** (`evenbetter-api`, `MutationObserver`, `#app.__vue_app__`, Google Fonts CDN, egress `npmVerifier.ts`)<br>• **Overengineering no MVP:** entidade `AuditIssue` separada, designer dinâmico de templates, colaboração real-time, SQLite em rede SMB, duplicação da KB do SYNAPSE, fingerprinting ativo, `pdfmake` antes de validar XLSX + DOCX/HTML |

---

## 3. Alternativa de Contingência e Riscos Impeditivos

- **Risco Impeditivo #1 (Organizacional):** Rito de governança/Segurança para uso produtivo de plugin customizado no Caido homologado (mesmo com importação `.zip` tecnicamente disponível na `0.60.0`). **Ação:** formalizar aprovação antes de implantação produtiva; **nunca** contornar controles.
- **Contingência Técnica (XLSX):** se `exceljs` apresentar problemas de bundle/fidelidade no Spike S04 → adotar **patcher cirúrgico OOXML (`fflate` + XML)** sem alterar `core/` nem `frontend/`.
- **Contingência Técnica (SYNAPSE):** se o runtime de IA não for autorizado na estação Windows → manter 100% **Modo Manual** + **Modo A (Offline via bundle `ai_safe` + `synapse-proposals.json`)**.

---

## 4. Mapa de Documentos e Rastreabilidade Enxuta

| Documento | Papel |
|---|---|
| [`research/RESEARCH_INDEX.md`](./research/RESEARCH_INDEX.md) | Controle persistente de progresso, inventário e lacunas factuais (incl. ausência do PDF original do Claude) |
| [`research/REFERENCE_MATRIX.md`](./research/REFERENCE_MATRIX.md) | Triagem completa dos 56 itens do manifesto + 6 libs browser + `Data Grep`/`RetireJS` (commit, licença, gate) |
| [`research/R01-*.md`](./research/R01-sdk-runtime.md) … [`R12-*.md`](./research/R12-security-deployment-viability.md) | Evidências auditáveis das 12 frentes do mandato |
| [`architecture/TARGET_ARCHITECTURE.md`](./architecture/TARGET_ARCHITECTURE.md) | Arquitetura alvo, diagramas, alternativas internas, reconciliação histórica e fronteira MVP/Evolução/Overengineering |
| [`architecture/DATA_MODEL_AND_CONTRACTS.md`](./architecture/DATA_MODEL_AND_CONTRACTS.md) | Modelo relacional SQLite enxuto, layout estrutural das 4 abas XLSX, invariantes, WSTG e contrato SYNAPSE |
| [`architecture/RUNTIME_COMPATIBILITY_AND_SECURITY.md`](./architecture/RUNTIME_COMPATIBILITY_AND_SECURITY.md) | Gate de compatibilidade (build vs runtime), licenças, governança IA e threat model |
| [`architecture/KEY_DECISIONS.md`](./architecture/KEY_DECISIONS.md) | 7 decisões estruturais propostas (`KD-01`–`KD-07`), todas não aprovadas |
| [`validation/SPIKES_AND_POC_PLAN.md`](./validation/SPIKES_AND_POC_PLAN.md) | 7 Technical Spikes (`S01`–`S07`) para destravar incertezas reais antes de implementar |
| [`roadmap/LEAN_ROADMAP.md`](./roadmap/LEAN_ROADMAP.md) | Roadmap incremental (Lean SDD + Vertical Slicing + Just-in-Time Specification) |

### Rastreabilidade Resumida (Requisitos → Decisões → Spikes)
- **REQ-01 (Engagement/Escopo) & REQ-12 (Governança/Deploy):** `KD-01`, `KD-02`, `KD-06` → **Spikes `S01`, `S02`**
- **REQ-02 (Superfície) & REQ-03 (Fila Requests):** `KD-05`, `KD-06` → **Spike `S03`**
- **REQ-04 (Checklist WSTG) & REQ-05 (Findings):** `KD-04`, `KD-02` → **Spike `S04` + validação metodológica**
- **REQ-06 (Evidências), REQ-08 (Revisão) & REQ-07/11 (XLSX/HTML/ZIP/DOCX):** `KD-03`, `KD-02` → **Spikes `S04`, `S05`, `S06`**
- **REQ-09 (SYNAPSE):** `KD-07` → **Spike `S07`**
- **REQ-10 (Tecnologias Passivas):** Adiado para **F4** (pós-MVP), sem bloquear F1/F2.

---

## 5. Glossário Essencial
- **EHT:** Ethical Hacking Test (avaliação técnica ofensiva conduzida pela Auditoria Interna).
- **WSTG v4.2:** OWASP Web Security Testing Guide release 4.2 (12 categorias, 97 cenários estáveis — distinto de `master`/v5.0-dev).
- **ViewMode:** Aba oficial adicionada pelo Caido Frontend SDK aos visualizadores nativos de Request/Response.
- **Evidence Variant (`raw` / `sanitized` / `ai_safe`):** Três níveis de exposição/proteção de uma evidência materializada.
- **Evidence Package:** Pacote ZIP imutável e autocontido de revisão (`manifest.json` + `SHA256SUMS.txt` + artefatos sanitizados), independente de `.caidobak`.
- **Proposal:** Sugestão não vinculante originada por IA/SYNAPSE que exige revisão e confirmação humana explícita.

---

## 6. Decisões Confirmadas e Pontos Finais de Alinhamento (Atualizado em 10/12/2026)

### Já confirmado pelo usuário:
1. **Caido homologado:** versão **`0.60.0`** (alinhada 1:1 com `@caido/sdk-frontend/backend@0.60.0`) com suporte a importação local de `.zip` *(mantendo atenção ao rito corporativo de aprovação de plugins customizados em produção)*.
2. **Estrutura real da planilha XLSX de 4 abas:** confirmada visualmente a partir das 4 fotos de referência (estruturalmente 100% tabular e estilizada — **sem gráficos nativos nem tabelas dinâmicas**, reduzindo drasticamente o risco do Spike S04). Schema registrado sem nenhum dado bancário em [`DATA_MODEL_AND_CONTRACTS.md`](./architecture/DATA_MODEL_AND_CONTRACTS.md).
3. **Expansão pós-MVP:** além de Web/API no MVP, previsto suporte futuro a **Mobile (MASVS/MASTG), Wi-Fi e Active Directory (AD)** via seam genérico `platform` + `unit_type` no catálogo (zero complexidade extra no MVP).
4. **Autorização para Fase F0 (Technical Spikes em laboratório sintético no Omarchy):** **Aprovada**.

### Pontos em alinhamento fino antes de congelar F1:
- **Item 3 (Recorte MVP vs F2–F4):** esclarecer de forma prática o que entra na 1ª entrega vs entregas seguintes.
- **Item 4 (Versão WSTG):** confirmar se travamos **WSTG v4.2 (97 testes — idêntico à planilha atual)** como baseline estável ou **WSTG v5.0-dev (134 testes, ainda em desenvolvimento)**.
- **Item 5 (Editabilidade de relatórios):** consolidar a estratégia **"Plugin como fonte re-renderizável + XLSX (4 abas) + DOCX editável no Word (pós-MVP / F2)"** vs HTML offline e PDF.
