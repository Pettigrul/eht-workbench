# Key Architectural Decisions (Propostas — Não Aprovadas)

> **Documento histórico.** Proposta escrita antes do código, na fase de pesquisa. O plugin como foi construído está em [`ARQUITETURA.md`](ARQUITETURA.md). Índice em [`docs/README.md`](../README.md).

> **Abordagem Lean:** Apenas **7 decisões estruturais (load-bearing)** são registradas nesta etapa de R&A. Decisões detalhadas de implementação serão especificadas *Just-in-Time* em cada fatia vertical após a validação dos Technical Spikes. **Nenhuma decisão abaixo está aprovada.**

---

## KD-01 — Topologia Caido-Native Autossuficiente (1 Pacote ZIP, Zero Processos Externos)
- **Decisão Proposta:** Construir o EHT Workbench como um único plugin full-stack Caido (`plugin_package.zip`) com separação **lógica** interna (`shared`, `core`, `backend`, `renderer`, `frontend`), zero executáveis, zero servidores auxiliares, zero `child_process.spawn` e zero chamadas de rede externas em runtime.
- **Alternativas Descartadas:** Renderer externo/DocFactory via `spawn` (Claude v1), servidores web externos (SysReptor/PwnDoc/Dradis/Faraday), CLI/MCP binário embarcado (`drift`/`caido-mcp`). Todas **INCOMPATÍVEIS** com a restrição corporativa Windows.
- **Trade-off / Risco:** Fica sujeito às limitações de runtime do Caido (QuickJS + WebView) e à aprovação corporativa de plugins customizados.
- **Reversibilidade:** Alta para `core/` e `renderer/` (são TS puro, reaproveitáveis caso o banco um dia adote outra plataforma).
- **Condição de Validação:** Aprovação formal de política de plugins customizados + **Spike S01** (instalação offline no Windows sem processos auxiliares).

## KD-02 — SQLite Local Transacional como Fonte Única da Verdade + Snapshots Portáveis
- **Decisão Proposta:** Usar SQLite em disco local (`sdk.meta.path()`) como estado operacional único com escrita exclusivamente pelo backend QuickJS, isolado por `engagement_id`/`caido_project_id`, e gerar snapshots determinísticos JSON/JSONL/MD no momento de exportação/revisão. Preferir `open({ filename, maxConnections: 1, foreignKeys: true, wal: true })` sobre o pool default `maxConnections: 5` de `sdk.meta.db()`.
- **Alternativas Descartadas:** Modelo file-first JSON/MD + SQLite como cache (Claude p. 6 — risco de duas fontes concorrentes); SQLite compartilhado em pasta de rede SMB (risco de corrupção multiusuário).
- **Trade-off / Risco:** Requer migrações de schema bem disciplinadas e estratégia de backup/exportação periódica pelo auditor.
- **Reversibilidade:** Média (schema pode ser exportado via JSONL a qualquer momento).
- **Condição de Validação:** **Spike S02** (transações atômicas, `foreignKeys`, reinício e isolamento entre 2 projetos).

## KD-03 — Renderizador Determinístico Embarcado no Frontend (Browser WebView)
- **Decisão Proposta:** Executar toda geração documental (**XLSX 4 abas, JSON/JSONL/MD, HTML offline, ZIP via `fflate`, e futuramente DOCX via `docx` v9.16.2**) no módulo puro `renderer/` rodando no **Caido Frontend (Browser)** sobre snapshots validados pelo backend, com download via `Blob` + `URL.createObjectURL` + `<a download>` + `revokeObjectURL`. Rejeitar `archiver`, `handlebars.compile`, `ajv.compile`, `docxtemplater` e `playwright` em runtime.
- **Alternativas Descartadas:** Geração documental no backend QuickJS (sem `zlib`/`util`/`TextEncoder`/DOM e risco de crash `#2211`); Playwright/Chromium headless em runtime (incompatível).
- **Trade-off / Risco:** `exceljs` descarta silenciosamente gráficos e tabelas dinâmicas (`xl/charts/*`, `xl/pivotTables/*`) em round-trip de template; pode exigir fallback para patcher cirúrgico `fflate`+XML.
- **Reversibilidade:** Alta (`renderer/` recebe apenas Snapshot JSON; trocar `exceljs` por patcher OOXML não afeta UI nem banco).
- **Condição de Validação:** **Spike S01** (download `Blob` no Windows) + **Spike S04** (fidelidade com template XLSX real do banco + formula injection + memória).

## KD-04 — Checklist OWASP WSTG v4.2 (97 IDs) de Primeira Classe + Matriz Derivada
- **Decisão Proposta:** Embarcar o catálogo estável **OWASP WSTG v4.2 (12 categorias, 97 IDs — NÃO `master`/v5.0-dev!)** como asset imutável em `sdk.meta.assetsPath()`, enriquecido por overlay institucional separado (ex.: itens `INST-API-*` referenciando API Top 10:2023/ASVS 5.0 sem atribuí-los falsamente à WSTG), usando dimensões de estado ortogonais (`applicability`, `execution_status`, `outcome`, `provenance`, `validation_state`) e derivando a Matriz de Cobertura automaticamente (somente leitura).
- **Alternativas Descartadas:** Substituir checklist por matriz manual; usar `checklists/checklist.json` do repo `wstg` (descoberto ser v5.0-dev mutável com 134 IDs e `INJT`/`WASM`).
- **Trade-off / Risco:** Requer tabela de mapeamento explícita para traduzir os estados ortogonais para a coluna de status da planilha XLSX legada durante a transição.
- **Reversibilidade:** Alta (versionamento explícito `methodology_version` congela cada engagement).
- **Condição de Validação:** Entrega do template XLSX real e validação da metodologia institucional redigida pelo usuário.

## KD-05 — Ingestão Incremental Paginada (Sem Hot-Path Pesado em `onInterceptResponse`)
- **Decisão Proposta:** Popular a Attack Surface via `sdk.requests.query()` paginado em lotes (`first(250)`) com cursor persistido em `sync_checkpoints` (acionado sob demanda ou por sync leve), e materializar corpos HTTP brutos **apenas** quando capturados explicitamente como `Evidence` (nunca copiando todo o histórico).
- **Alternativas Descartadas:** Processamento/parsing pesado por requisição em `onInterceptResponse` (risco real de crash QuickJS `caido#2211`); buffer completo em RAM (`authify` OOM).
- **Trade-off / Risco:** A aba Surface pode exigir 1 clique "Sincronizar" (ou atraso de poucos segundos) para refletir requisições recém-capturadas — trade-off excelente em troca de estabilidade total do proxy.
- **Reversibilidade:** Alta.
- **Condição de Validação:** **Spike S03** (fontes acessíveis `INTERCEPT`/`REPLAY`/`AUTOMATE`, cursor, deduplicação e teste de carga sintética).

## KD-06 — Validação de Contratos Única com `zod` v4 (`jitless: true`) e 100% APIs Oficiais de UX
- **Decisão Proposta:** Adotar **`zod` v4 (`z.config({ jitless: true })`)** como validador único em Frontend, Backend e Exportação (usando `z.toJSONSchema()` quando JSON Schema for necessário), e proibir estritamente hacks de DOM (`MutationObserver`, `__vue_app__`, seletores `.c-*`) — usando apenas APIs oficiais do Caido SDK (`addPage`, `sidebar`, `menu`, `commands`, `addViewMode`, `showDialog`, `window.getContext()`, `sdk.files.create`).
- **Alternativas Descartadas:** `ajv` em runtime (quebra CSP estrito por `new Function`); `evenbetter-api` / scraping Vue interno (`notes-plus-plus`).
- **Trade-off / Risco:** Impossibilidade de adicionar colunas/badges customizados diretamente na tabela nativa do HTTP History — mitigado pela fila própria na aba **Requests** + cor nativa opcional via `updateRequestMetadata`.
- **Reversibilidade:** Alta.
- **Condição de Validação:** **Spike S01** e **Spike S05** (UI oficial, ViewMode estático, Zod `jitless` em QuickJS + WebView sem violação CSP).

## KD-07 — Integração SYNAPSE Opcional, Offline-First e Segregada por Propostas
- **Decisão Proposta:** Manter o plugin 100% independente do SYNAPSE. Implementar integração em dois degraus opcionais: **F3-A (Offline)** via exportação de bundle `ai_safe` + importação de `synapse-proposals.json`; **F3-B (Live opt-in)** via Domain API estreita no backend (`sdk.api.register`, Níveis 0–1, sem aprovação, sem shell, sem tráfego ativo) apenas se um runtime de IA autorizado existir no ambiente. Nunca embutir MCP server nem spawnar CLIs no plugin.
- **Alternativas Descartadas:** Integração obrigatória ou acoplamento de workspace; spawn de CLIs/MCP como `drift`.
- **Trade-off / Risco:** No Modo A há um passo manual de export/import de arquivo — mas elimina 100% dos bloqueios de infraestrutura, rede e compliance no Windows bancário.
- **Reversibilidade:** Alta (o mesmo contrato `ProposalEnvelope` serve aos dois modos).
- **Condição de Validação:** **Spike S07** (contrato offline + RPC via `@caido/sdk-client` com auth de sessão local sem `api.caido.io`) + definição de IA homologada pelo banco.
