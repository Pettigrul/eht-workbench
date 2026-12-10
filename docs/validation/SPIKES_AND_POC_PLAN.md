# Technical Spikes & Go/No-Go PoC Plan — EHT Workbench

**Princípio:** Antes de travar a arquitetura definitiva ou escrever código de produção, resolver as **incertezas técnicas reais** descobertas nesta fase de pesquisa com **7 Technical Spikes cirúrgicos**, usando **100% dados sintéticos em laboratório** (zero interação com sistemas reais do banco).

> **Mapeamento:** Os 7 Spikes abaixo consolidam sem burocracia os 12 cenários de PoC do Estudo Consolidado v2 (`P01`–`P12`), ordenados estritamente pelo **risco eliminatório (Go / No-Go primeiro)**.

---

## Onda 1 — Spikes Eliminatórios (GO / NO-GO Obrigatórios Antes do MVP)

### Spike S01 — Empacotamento, Instalação Offline, Download `Blob` e Ausência de Processos (Cobre `P01`, `P11`)
- **Incerteza real a resolver:** Um `plugin_package.zip` compilado no Omarchy instala offline no Caido homologado do Windows? O download de arquivos binários via `Blob` + `<a download>` funciona no WebView2/Electron do Windows sem bloqueio de GPO/CSP? A política do banco permite plugins customizados?
- **Experimento sintético:** Plugin mínimo gerado com `@caido-community/dev` (página `/eht-spike`, 1 sidebar item, 1 context menu `RequestRow`, 1 `addResponseViewMode`, botão de download `Blob` gerando `.xlsx` e `.zip` de teste, `zod` v4 com `z.config({ jitless: true })`).
- **Critérios de aceitação:**
  1. Instalação via "Install from file" no Windows com **rede externa desconectada/indisponível**.
  2. Download de `.xlsx` e `.zip` concluído sem erro de CSP nem `securitypolicyviolation` no console.
  3. Verificação via monitor de processos do Windows (Process Explorer / Task Manager / Sysmon em lab) confirmando **ZERO subprocessos adicionais** gerados pelo Caido/plugin.
  4. Registro formal da versão/plano exato do Caido corporativo e parecer sobre política de plugins customizados.
- **Critério No-Go:** Se plugins customizados locais forem proibidos pela política do banco → **interromper implantação** e reportar bloqueio (nunca contornar controles).

### Spike S02 — Persistência SQLite, Transações Atômicas e Isolamento entre Projetos (Cobre `P03`, `P04`)
- **Incerteza real a resolver:** `import { open } from "sqlite"` com `{ filename: "<meta.path>/eht.sqlite", maxConnections: 1, foreignKeys: true, wal: true }` funciona no Caido QuickJS? (Evitando o risco de `BEGIN`/`COMMIT` intercalado no pool `maxConnections: 5` de `sdk.meta.db()`). O isolamento entre 2 projetos Caido resiste a troca rápida e reinício?
- **Experimento sintético:** Criar 2 projetos Caido sintéticos (`Proj-A`, `Proj-B`), inserir engagements e regras de escopo distintas em cada um, testar rollback de transação em erro induzido, violação de FK, reinício completo do Caido e `onProjectChange` (incluindo exclusão de projeto → `project === null`) + seed `sdk.projects.getCurrent()` no boot.
- **Critérios de aceitação:**
  1. Transação com falha executa `ROLLBACK` íntegro (0 registros parciais).
  2. `PRAGMA foreign_keys` retorna `1` e impede inserção órfã.
  3. Trocar de `Proj-A` para `Proj-B` limpa UI, bloqueia leitura/escrita cruzada no backend (retorna erro explícito) e sobrevive ao reinício do Caido.
  4. **Contingência testada:** se `open({ maxConnections: 1 })` falhar na versão instalada, validar `sdk.meta.db()` + fila de serialização JS + `PRAGMA foreign_keys = ON`.

### Spike S04 — Renderizador XLSX Embarcado com o Layout Real de 4 Abas (Cobre `P08`, `P10`)
- **Atualização pós-inspeção visual (10/12/2026):** As 4 fotos da planilha atual confirmaram um layout **100% tabular e estilizado** (`Dados do Alvo`, `Checklist Web`, `Hosts e Endpoints`, `Vulnerabilidades`), com cabeçalhos azul-marinho, AutoFilter e cores de status/criticidade — **sem gráficos nativos nem tabelas dinâmicas**. Isso elimina o principal risco de corrupção em round-trip do `exceljs`, mas mantém a necessidade de validar bundle no browser, fidelidade no Excel Windows e proteção contra formula injection.
- **Experimento sintético:** Gerar o `.xlsx` sintético fiel às 4 abas confirmadas (1 engagement sintético, 97 itens WSTG v4.2, 500 endpoints sintéticos e 30 findings contendo payloads de formula injection `=CMD|' /C calc'!A0`, `+1+1`, `@SUM(...)`, `<script>alert(1)</script>`), baixar via `Blob` no Frontend do Caido `0.60.0` e validar abertura limpa no LibreOffice/Excel Windows.
- **Critérios de aceitação:**
  1. Excel no Windows abre o `.xlsx` sem nenhum aviso de "conteúdo ilegível / reparo necessário".
  2. Todas as 4 abas, estilos, larguras, mesclagens, validações de dados e fórmulas existentes do template são preservadas integralmente.
  3. Payloads de formula injection são neutralizados (não executam como fórmula no Excel).
  4. Pico de memória no WebView e tempo de geração medidos e aceitáveis (definir teto após primeira medição real com volume representativo).
- **Decisão destravada:** Escolher definitivamente entre **`exceljs` browser bundle** vs **Patcher cirúrgico OOXML (`fflate` + XML)** (caso o template contenha gráficos/pivots ou o bundle `exceljs` seja rejeitado na revisão de supply chain).

---

## Onda 2 — Spikes de Engenharia Core (Antes de Congelar Specs de Superfície, Evidências e Revisão)

### Spike S03 — Ingestão Incremental de Superfície, Fontes Reais e Estabilidade sob Carga (Cobre `P02`, `P10`)
- **Incerteza real a resolver:** Quais fontes (`INTERCEPT`, `REPLAY`, `AUTOMATE`, `IMPORT`) realmente aparecem em `sdk.requests.query()` na versão homologada? Qual a estabilidade do QuickJS (`caido#2211`) ao sincronizar lotes paginados (`first(250)`) sobre um histórico sintético grande?
- **Experimento sintético:** Histórico sintético com ≥ 2.000 requisições (HTTP + GraphQL com `operationName` + Replay + ruído estático) gerado em servidor local de laboratório (Omarchy). Rodar backfill + 3 ciclos incrementais com exclusão de parte do histórico.
- **Critérios de aceitação:**
  1. Zero duplicação na tabela `endpoints` após backfill + incrementos idempotentes.
  2. Mapeamento exato das fontes retornadas e não retornadas por `sdk.requests.query()`.
  3. Zero crash do QuickJS e UI responsiva (paginação SQLite + tabela virtualizada, sem trafegar corpos raw na listagem).

### Spike S05 — Materialização de Evidências, Sanitização e Portabilidade entre Estações (Cobre `P05`, `P06`, `P09`)
- **Incerteza real a resolver:** A pseudonimização determinística preserva prova de IDOR/AuthN sem vazar tokens/PII? Um `Evidence Package ZIP` gerado por `fflate` em uma estação importa intacto em outra estação sem `.caidobak`, mesmo após exclusão das requisições no Caido de origem?
- **Experimento sintético:** Capturar 50 evidências HTTP sintéticas (com JWTs, Cookies, CPF sintético, HTML/XSS) + 5 screenshots PNG com EXIF, gerar `Evidence Package ZIP` (`manifest.json` + `SHA256SUMS.txt` + HTML offline sanitizado com `DOMPurify` + `echarts/core` SVG), apagar o projeto de origem, importar em segunda instância em modo Revisão, registrar comentários/devolução e reimportar `review-decision.json`.
- **Critérios de aceitação:**
  1. Zero tokens/cookies/EXIF na variante `sanitized` e no ZIP; dois tokens distintos continuam distinguíveis via pseudônimo estável (`[REDACTED:JWT:xxxx]`).
  2. Validação anti-ZIP-slip rejeita ZIP malicioso com `../evil.txt` e ZIP bomb sintético.
  3. HTML offline abre em navegador sem internet com XSS neutralizado e gráficos SVG íntegros.
  4. Revisão completa funciona 100% independente de `.caidobak` e bloqueia auto-aprovação (`reviewer === lead_auditor`).

### Spike S06 — Geração DOCX Incremental (Opcional — Somente se o Banco Exigir DOCX pelo Plugin)
- **Incerteza real a resolver:** `docx` v9.16.2 (`Packer.toBlob` + `patchDocument` + imagens PNG) atende à fidelidade visual do modelo de relatório institucional do banco no Microsoft Word?
- **Critério:** Executar apenas se o banco confirmar necessidade de entrega DOCX gerada pelo plugin (caso contrário, manter XLSX + HTML offline e postergar DOCX para F4).

---

## Onda 3 — Spike de Integração SYNAPSE (Apenas Antes da Fase F3)

### Spike S07 — Interoperabilidade SYNAPSE Offline e Domain API Live via Client SDK (Cobre `P07`, `P12`)
- **Incerteza real a resolver:** O `@caido/sdk-client` consegue invocar funções `sdk.api.register` (`pkg.callFunction`) usando **token de sessão local** (sem depender de `https://api.caido.io` como o PAT exige)? O contrato `ProposalEnvelope` funciona de forma idempotente tanto offline (ZIP/JSON) quanto live, recusando acesso cruzado de projeto?
- **Experimento sintético:**
  1. **Modo A (Offline):** exportar `eht-ai-bundle.zip` (`ai_safe`), validar com schema Zod que zero dados `raw`/segredos vazaram, importar `synapse-proposals.json` sintético duas vezes (testando idempotência por `proposal_id`) e verificar que nenhum veredito oficial foi alterado automaticamente.
  2. **Modo B (Live em lab Omarchy):** cliente externo via `@caido/sdk-client` (`auth: { token }`, sem rede externa) chama `eht_getEngagementContext` e `eht_submitProposal`; testar chamada com `engagementId` de outro projeto → **deve falhar com erro explícito**; testar API desabilitada por default → **deve recusar**.
