# Arquitetura do EHT Workbench, como construído

**Versão do plugin:** 0.4.4
**Data:** 21/12/2026
**Base:** código em `plugin/` (o que está aqui foi conferido no código, não em documento anterior)

Este documento descreve o plugin como ele está. A proposta escrita antes do código fica em [`TARGET_ARCHITECTURE.md`](TARGET_ARCHITECTURE.md) e nos demais arquivos desta pasta, como registro histórico. O formato de troca com o SYNAPSE está em [`SYNAPSE_CONTRATO.md`](../integration/SYNAPSE_CONTRATO.md) e não é repetido aqui.

Os caminhos citados partem da raiz do repositório.

---

## 1. Visão geral e restrições

O EHT Workbench é um plugin do Caido usado pela Auditoria Interna para conduzir e documentar Ethical Hacking Tests. Ele organiza alvo e escopo, inventário de endpoints, fila de requisições, evidências sanitizadas, checklist OWASP, vulnerabilidades e a entrega (planilha, Word, HTML, pacote de revisão e bundle para o SYNAPSE).

Tudo roda dentro do Caido instalado no Windows corporativo. A versão homologada no banco é a `0.58.3`; o plugin também funciona na `0.60.0`. O pacote é um único arquivo, `plugin/dist/plugin_package.zip`, com `manifest.json`, `backend/index.js`, `frontend/index.js`, `frontend/index.css` e `README.md`, que o Caido descarta na instalação (seção 10.1). O identificador do pacote é `eht-workbench` (`plugin/caido.config.ts`).

| Restrição | Como o código cumpre |
|---|---|
| Só o Caido `0.60.0` homologado | Backend no runtime do Caido (QuickJS), frontend na interface do Caido. SDKs fixados em `@caido/sdk-frontend` `0.60.0` e `@caido-community/dev` `0.1.7` |
| Nenhum executável, servidor ou processo extra | O backend importa só `sqlite`, `fs/promises`, `path`, `crypto`, `buffer` e o SDK. `plugin/scripts/verify-plugin.mjs` recusa `child_process` no `backend/index.js` do pacote |
| Nenhuma rede externa | Sem `caido:http` no backend (conferido pelo mesmo script). O plugin lê o histórico do Caido e nunca envia requisição ao alvo. Source map só é procurado no histórico |
| Nenhuma CDN | Fontes e estilos vão dentro do pacote. O script recusa `fonts.googleapis.com` no frontend. O relatório HTML não carrega nada de fora |
| CSP estrita | `z.config({ jitless: true })` em todo módulo do `shared` que cria esquema zod (`index.ts`, `agent.ts`, `synapseSchemas.ts`, `synapseProposals.ts`), para o zod v4 não usar `new Function` |
| Bibliotecas que o Caido já fornece | `vue`, `@caido/frontend-sdk`, `@codemirror/*` e `@lezer/*` ficam como `external` no build do frontend |
| CSS escopado | Raiz da interface com `id="plugin--eht-workbench"`. As regras de `plugin/packages/frontend/src/styles/index.css` ficam sob esse seletor. Há uma exceção no pacote atual; ver seção 10.2 |
| Sem manipulação do DOM do Caido | Nenhum `MutationObserver`, `__vue_app__`, seletor `.c-*` ou `v-html` no frontend. Integração só pela API do SDK |
| Nada pesado no gancho de resposta | `onInterceptResponse` só confere caminho, status e `Content-Type` e guarda o ID (seção 5.2) |

---

## 2. Pacotes e responsabilidades

O repositório do plugin é um monorepo com workspaces do npm (`plugin/package.json`). São três pacotes.

| Pacote | Onde | Responsabilidade | Dependências de runtime |
|---|---|---|---|
| `@eht/shared` | `plugin/packages/shared/src` | Tipos, esquemas zod, catálogo de testes e regras puras. Não conhece o SDK do Caido, por isso é testado direto no Node | `zod` 4.6.7, `@caido/sdk-shared` (tipos) |
| `@eht/backend` | `plugin/packages/backend/src` | Banco SQLite, migrações, funções chamadas pelo frontend e pelo SYNAPSE, leitura do histórico, tarefas de fundo e gravação do bundle | SDK do backend do Caido, `@eht/shared` |
| `@eht/frontend` | `plugin/packages/frontend/src` | Interface Vue 3, comandos e menus no Caido, prévia de evidência e geração dos arquivos de entrega | `vue` 3.5.22, `primevue` 4.1.0, `@caido/primevue`, `docx` 9.16.2, `fflate` 0.8.2, `yaml` 2.9.1 |

### 2.1 Módulos do pacote compartilhado

| Módulo | O que faz |
|---|---|
| `index.ts` | Esquemas do trabalho (`EngagementSchema`, `FindingRecordSchema` e outros), `PLUGIN_VERSION`, `SNAPSHOT_SCHEMA_VERSION`, catálogo, regras de coerência da checklist, conferência pré-entrega (`evaluateQualityGates`) e o contrato tipado `API`, `Events` e `Spec` |
| `catalog.json`, `catalog-ptbr.json` | Catálogo `owasp-wstg-4.2+inst-api`: 97 cenários do WSTG 4.2 e 10 cenários complementares de API (licença CC BY-SA 4.0). O segundo arquivo traz título, descrição e objetivos em pt-BR; o título original fica em `titleOriginal` |
| `sanitize.ts` | Sanitização de texto HTTP, pseudônimos, corte com marcador, proteção de célula de planilha, escape de HTML e conferência de caminho em ZIP |
| `normalize.ts` | Chave do endpoint: normalização conservadora do caminho (`{id}`, `{uuid}`, `{token}`) e operação GraphQL |
| `scope.ts` | Escopo declarado no cadastro do alvo e leitura de host digitado ou colado |
| `openapi.ts` | Extração de operações de OpenAPI 3.x e Swagger 2.0 (até 5.000) |
| `jsextract.ts` | Leitura estática de JavaScript: rotas, URLs externas, indícios de segredo mascarados, sinks de DOM, mensagens entre janelas, rotas de cliente e source map |
| `passive.ts` | Análise passiva do histórico: parâmetros, conferência por host e sessão. Guarda nomes e formatos, nunca valores |
| `assist.ts` | Checklist assistida: motivos para testar e pontos de partida por item, a partir da análise passiva e do JavaScript. Nunca marca OK ou NOK |
| `cvss.ts` | Nota base do CVSS 3.1 calculada pelo vetor |
| `synapse.ts`, `synapseSchemas.ts` | Montagem do bundle e esquemas dos arquivos do bundle |
| `synapseProposals.ts` | Validador do arquivo de propostas do SYNAPSE e mapeamento de status da seção 6.6 do contrato |
| `agent.ts` | Esquemas de entrada da operação direta e estado devolvido ao SYNAPSE |
| `knowledge.ts` | Registro para a base de conhecimento ([`BASE_CONHECIMENTO.md`](../integration/BASE_CONHECIMENTO.md)) |

### 2.2 Módulos do backend

| Módulo | O que faz |
|---|---|
| `index.ts` | `init`: projeto inicial, banco, gancho de resposta, troca de projeto e registro das funções |
| `db.ts` | Abertura do banco, fila de escrita, configurações, snapshot do trabalho, escopo declarado e inclusão de endpoints descobertos |
| `schema.ts` | Migrações numeradas e `withTransaction`. Não depende do SDK |
| `importer.ts` | Gravação de backup JSON no projeto ativo, com troca de IDs em conflito |
| `jsWorker.ts` | Fila de leitura de JavaScript, fora do gancho |
| `passiveWorker.ts` | Análise passiva do histórico, em páginas e com pausas |
| `synapseExport.ts`, `synapseFs.ts` | Configuração da pasta do engagement, gravação atômica do bundle e ponteiro `ultimo-bundle.json` |
| `agentCore.ts`, `agentApi.ts` | Regras e registro da operação direta do SYNAPSE (contrato 2.0) |

### 2.3 Frontend

A interface é uma página do Caido em `/eht-workbench`, com item na barra lateral. Abas, na ordem da tela:

| Aba | Componente | Conteúdo |
|---|---|---|
| Alvo e escopo | `TabEngagement.vue` | Cadastro do trabalho, hosts, superfícies, perfis, checklists aplicáveis e nome do auditor |
| Endpoints e fila | `TabSurfaceQueue.vue` | Inventário, sincronização do histórico, importação OpenAPI, fila de análise, análise do histórico (`HistoryAnalysisPanel.vue`) e JavaScript (`JsAnalysisPanel.vue`) |
| Checklist OWASP | `TabChecklist.vue` | Situação por item, justificativa, limitações, evidências e sugestões da checklist assistida |
| Vulnerabilidades | `TabFindings.vue` | Registro, CVSS, vínculo com evidências e testes, envio aos Findings do Caido |
| Exportar | `TabExport.vue`, `SynapseExportPanel.vue` | Conferência pré-entrega, relatórios, pacote, backup, base de conhecimento e bundle do SYNAPSE |
| SYNAPSE | `TabSynapse.vue` | Chave por projeto, histórico de alterações, desfazer e revisão em lote |

Pontos de integração com o Caido, em `plugin/packages/frontend/src/index.ts`:

- comandos `eht-workbench.add-to-queue` ("EHT: Salvar na fila de análise") e `eht-workbench.capture-evidence` ("EHT: Capturar evidência sanitizada");
- os dois comandos nos menus de contexto `RequestRow`, `Request` e `Response`, e na barra secundária da sessão do Replay;
- modo de visualização de resposta "EHT" no HTTP History e no Replay (`EhtViewMode.vue`), com prévia sanitizada;
- diálogo de prévia de evidência (`EvidencePreviewDialog.vue`): nada é gravado antes da confirmação do auditor;
- abertura de requisição numa sessão nova do Replay (`plugins/replay.ts`).

O frontend recarrega o trabalho inteiro (`getWorkspace`) quando recebe `eht:project-changed` ou `eht:workspace-updated`.

### 2.4 Fluxo dos dados

```mermaid
flowchart LR
  H[Histórico HTTP do Caido] -->|sdk.requests, em páginas| B[Backend do plugin]
  I[Gancho onInterceptResponse] -->|só o ID de arquivos JS| B
  S[SYNAPSE] -->|funções agent_*| B
  B -->|fila de escrita e transação| D[(SQLite eht-workbench.sqlite)]
  D -->|getWorkspace: snapshot| F[Frontend Vue]
  F -->|chamadas tipadas| B
  F --> R[Renderizadores]
  R --> X[Planilha .xlsx]
  R --> W[Relatório .docx]
  R --> T[Relatório .html]
  R --> Z[Pacote de revisão .zip]
  F --> J[Backup e base de conhecimento .json]
  B -->|bundle 1.2| E[Pasta do engagement no SYNAPSE]
```

Os arquivos de entrega são gerados no frontend e baixados pelo navegador do Caido. Só o bundle do SYNAPSE é gravado pelo backend direto no disco.

---

## 3. Persistência

### 3.1 Arquivo e opções

| Item | Valor |
|---|---|
| Arquivo | `<sdk.meta.path()>/eht-workbench.sqlite`, na pasta de dados do plugin |
| Abertura | Cria a pasta de dados e chama `open({ maxConnections: 1, foreignKeys: true, wal: true, busyTimeout: 5000 })`. Se falhar, tenta de novo só com `filename` e `maxConnections` |
| Alternativa | Se a abertura falhar, usa `sdk.meta.db()` com `PRAGMA foreign_keys = ON` e sem transações explícitas. O console registra o aviso |
| Escrita | Uma por vez, pela fila `withSerializedWrite` (`db.ts`) |
| Transação | `withTransaction` abre `BEGIN IMMEDIATE` e faz `COMMIT` ou `ROLLBACK`. Desligada na alternativa, porque o tamanho do pool de `sdk.meta.db()` é desconhecido |
| Versão do esquema | `PRAGMA user_version` |

Não há chave estrangeira declarada. Os vínculos entre item, vulnerabilidade e evidência ficam em colunas JSON (`linked_evidence_ids_json`, `linked_test_ids_json`). A integridade é conferida no código: `deleteEvidence` recusa evidência com vínculo, e a conferência pré-entrega aponta vínculo órfão.

### 3.2 Isolamento por projeto do Caido

- Um único arquivo guarda todos os projetos. Toda tabela de trabalho tem `caido_project_id`, e toda consulta filtra por ele.
- No `init`, o backend lê o projeto ativo com `sdk.projects.getCurrent()`. `onProjectChange` atualiza o projeto ativo e envia `eht:project-changed` ao frontend. `getWorkspace` lê o projeto ativo de novo a cada chamada.
- Operações longas guardam o projeto do início e conferem antes de gravar: sincronização do histórico, análise passiva, leitura de JavaScript e funções do SYNAPSE. Se o projeto mudou, nada é gravado.
- IDs de evidência e de vulnerabilidade são chaves globais. `saveFinding` recusa ID de outro projeto. A importação de backup gera ID novo quando o ID já pertence a outro projeto.

### 3.3 Tabelas

| Tabela | Chave | Para que serve |
|---|---|---|
| `engagements` | `caido_project_id` | Cadastro do alvo: trabalho, sistema, datas, equipe, modalidade, classificação, hosts, superfícies, perfis, situação do relatório e checklists |
| `endpoints` | `id`, único por (`caido_project_id`, `composite_key`) | Inventário: chave normalizada, origem (`history`, `manual`, `openapi`, `javascript`), escopo (`authorized`, `dependency`, `excluded`, `pending`), ruído estático, ocorrências e situação do teste (`not_tested`, `testing`, `tested`, `not_applicable`) |
| `request_queue` | `id`, único por (`caido_project_id`, `caido_request_id`) | Fila de análise de requisições do histórico |
| `evidences` | `id` | Evidência com texto original (`raw_text`), texto sanitizado, SHA-256 do sanitizado, contagem de ocultações, autoria e a lista de requisições do Caido na ordem dos passos (`caido_request_ids_json`) |
| `checklist_executions` | (`caido_project_id`, `catalog_item_id`) | Resultado de cada item da checklist |
| `findings` | `id` | Vulnerabilidades, com número sequencial por projeto |
| `sync_checkpoints` | `caido_project_id` | Cursor e cobertura da leitura do histórico |
| `settings` | `key` | Configurações chave e valor (seção 3.5) |
| `js_assets` | `id`, único por (`caido_project_id`, `content_sha256`) | Resultado da leitura de cada arquivo JavaScript. Não guarda o arquivo |
| `synapse_bundles` | `bundle_id` | Registro só de inclusão das exportações para o SYNAPSE. Fornece o `previousBundleHash` |
| `passive_reports` | `caido_project_id` | Último resultado da análise passiva do projeto |
| `agent_changes` | `id`, único por (`caido_project_id`, `idempotency_key`) | Registro só de inclusão da operação direta do SYNAPSE e dos desfazer |

### 3.4 Migrações

As migrações ficam em `plugin/packages/backend/src/schema.ts`. Cada uma roda numa transação e grava `user_version`.

Desde a 0.4.4, `ensureSchema` cuida do início do banco:
- cada comando de uma migração vai ao banco numa chamada `exec` própria (`splitSqlStatements`). No Caido 0.58.3 do Windows, o banco ficou com a versão em dia e sem tabelas. A causa mais provável é o banco padrão do plugin não executar um bloco com vários comandos;
- depois das migrações, `missingSchema` confere as tabelas criadas e as colunas acrescentadas, lidas do próprio SQL das migrações;
- se faltar algo, todas as migrações rodam de novo, ignorando coluna já existente, e `user_version` vai para a última versão. Se ainda faltar, o início falha com a lista do que falta, em vez do "no such table" mais adiante.

| Versão | O que entrou |
|---|---|
| 1 | Tabelas base: `engagements`, `endpoints`, `request_queue`, `evidences`, `checklist_executions`, `findings` e `sync_checkpoints`. Usa `CREATE TABLE IF NOT EXISTS` porque bancos da 0.1.0 já tinham essas tabelas com versão 0 |
| 2 | `report_status` no cadastro, `updated_by` na checklist e nas vulnerabilidades, `requests_scanned_total` e `history_complete` na sincronização, tabela `settings`. Zera o cursor salvo para a cobertura ser contada desde o início |
| 3 | Tabela `js_assets` e índices |
| 4 | Tabela `synapse_bundles` |
| 5 | `checklists_json` no cadastro (trabalhos antigos ficam com Web e API) e `analyst_note` nas vulnerabilidades |
| 6 | Modalidade renomeada para `Blackbox`, `Graybox` e `Whitebox`. `extras_json` em `js_assets`. Tabela `passive_reports` |
| 7 | `agent_origin` e `review_state` na checklist e nas vulnerabilidades, `agent_origin` nas evidências, tabela `agent_changes` com índice único da chave de idempotência |
| 8 | `caido_request_ids_json` nas evidências (evidência em cadeia) e `test_status` nos endpoints. Evidência antiga vale como cadeia de um passo |

### 3.5 Configurações

| Chave | Valor | Padrão |
|---|---|---|
| `auditor_name` | Nome de quem usa o plugin nesta instalação. Vai em `updated_by` e `captured_by` | vazio |
| `js_auto_analysis` | `1` ou `0`. Liga a leitura automática de JavaScript | ligada |
| `synapse_dir:<projectId>` | Caminho da pasta do engagement no SYNAPSE, já conferido | sem valor |
| `agent_enabled:<projectId>` | `1` ou `0`. Permite que o SYNAPSE altere o projeto | desligada |

---

## 4. API do backend

Cada função é registrada com `sdk.api.register` em `plugin/packages/backend/src/index.ts` e `agentApi.ts`. Os tipos ficam em `API`, em `plugin/packages/shared/src/index.ts`. Toda função devolve `Result<T>`: `{ kind: "Ok", value }` ou `{ kind: "Error", error }`, com mensagem em pt-BR. Quase todas exigem projeto ativo no Caido.

São 45 funções e dois eventos.

**Espaço de trabalho**

| Função | O que faz |
|---|---|
| `getWorkspace` | Devolve o snapshot do projeto ativo: cadastro, endpoints, fila, evidências, checklist, vulnerabilidades e cobertura |
| `saveEngagement` | Valida e grava o cadastro do alvo. Depois promove a `authorized` os endpoints pendentes de host declarado |
| `setAuditorName` | Grava o nome do auditor (até 120 caracteres) |

**Endpoints e fila**

| Função | O que faz |
|---|---|
| `syncSurfaceFromHistory` | Lê o histórico em páginas a partir do cursor salvo e atualiza o inventário (seção 5.1) |
| `addManualEndpoint` | Inclui endpoint à mão. Sem classificação escolhida, vale o escopo declarado |
| `importEndpointsBatch` | Inclui até 5.000 endpoints de OpenAPI ou JavaScript. Endpoint conhecido não muda |
| `updateEndpointScope` | Muda a classificação de escopo de um endpoint |
| `updateEndpointTestStatus` | Muda a situação do teste de um endpoint. O valor passa pelo esquema zod |
| `deleteEndpoint` | Remove um endpoint do inventário |
| `addRequestsToQueue` | Inclui até 100 requisições do histórico na fila |
| `updateQueueItem` | Muda situação, perfil e notas de um item da fila |
| `deleteQueueItem` | Remove um item da fila |

**Evidências**

| Função | O que faz |
|---|---|
| `previewSanitization` | Sanitiza um texto colado e devolve a prévia, sem gravar |
| `previewEvidenceFromRequest` | Lê requisição e resposta do histórico e devolve a prévia sanitizada |
| `captureEvidenceFromRequest` | Grava a evidência a partir do histórico. O texto é sanitizado inteiro e só depois cortado (`sanitizeAndTruncate`). Título, legenda e o texto revisado na prévia passam de novo pelo sanitizador |
| `previewEvidenceChain` | Prévia de até 10 requisições como passos, na ordem de `getCreatedAt()`. Cada passo é sanitizado em separado. O limite de texto é dividido entre os passos |
| `captureEvidenceChain` | Grava a evidência em cadeia. Texto e legenda de cada passo passam de novo pelo sanitizador. O formato dos passos está em `shared/src/evidenceSteps.ts` |
| `addManualEvidence` | Grava evidência a partir de texto colado |
| `deleteEvidence` | Remove evidência sem vínculo. Com vínculo, recusa e lista onde ela aparece |

**Checklist**

| Função | O que faz |
|---|---|
| `saveChecklistExecution` | Valida a coerência, exige justificativa em NOK e grava. Salvar pela tela marca o item como revisado |

**Vulnerabilidades**

| Função | O que faz |
|---|---|
| `saveFinding` | Grava a vulnerabilidade. Com vetor, a nota sai do CVSS 3.1. Na passagem para `Confirmada`, exige os campos de confirmação |
| `linkEvidenceToFinding` | Liga ou desliga uma evidência de uma vulnerabilidade, dentro da fila de escrita |
| `deleteFinding` | Remove uma vulnerabilidade |
| `createNativeCaidoFinding` | Cria o registro nos Findings do Caido a partir de uma requisição de referência e guarda o ID. O texto vem de `caidoFindingText()`, em `shared` |

**JavaScript**

| Função | O que faz |
|---|---|
| `getJsAnalysisState` | Devolve os arquivos lidos (até 500), a fila pendente e a chave automática |
| `setJsAutoAnalysis` | Liga ou desliga a leitura automática |
| `analyzeJsFromHistory` | Procura JavaScript nas 5.000 requisições mais recentes e enfileira |
| `reanalyzeJs` | Relê os arquivos já guardados e procura novos no histórico |

**Análise passiva**

| Função | O que faz |
|---|---|
| `runPassiveAnalysis` | Analisa o histórico e grava o resultado do projeto. Uma execução por vez |
| `getPassiveReport` | Devolve o último resultado guardado |
| `getAnalysisSignals` | Junta análise passiva e resumo do JavaScript para a checklist assistida |

**Exportação para o SYNAPSE**

| Função | O que faz |
|---|---|
| `getSynapseExportState` | Devolve a pasta configurada, o problema com ela, se houver, e o último bundle |
| `setSynapseEngagementDir` | Confere e grava a pasta do engagement |
| `previewSynapseBundle` | Monta o bundle em memória e devolve contagens, hosts e avisos |
| `exportSynapseBundle` | Monta e grava o bundle (seção 8.1) |

**Operação direta do SYNAPSE**

| Função | O que faz |
|---|---|
| `agent_getState` | Devolve o estado do trabalho para o SYNAPSE. Não grava |
| `agent_setChecklistResult` | Grava o resultado de um item da checklist |
| `agent_saveFindingDraft` | Cria ou atualiza um rascunho de vulnerabilidade |
| `agent_addEvidence` | Inclui evidência do histórico do Caido ou de texto, sempre sanitizada |
| `agent_addEndpoint` | Inclui endpoint no inventário |
| `agent_setEndpointScope` | Muda a classificação de escopo de um endpoint |

**Revisão do que o SYNAPSE gravou (usadas pela tela)**

| Função | O que faz |
|---|---|
| `getAgentHistory` | Devolve o registro de alterações do projeto (até 500) |
| `setAgentEnabled` | Liga ou desliga a operação direta no projeto ativo |
| `markReviewed` | Marca como revisado um item ou vulnerabilidade, só se a versão é a que o auditor viu |
| `undoAgentChange` | Desfaz uma alteração do SYNAPSE e grava uma linha nova no registro |

**Importação e arquivos**

| Função | O que faz |
|---|---|
| `inspectImportJson` | Lê um backup e devolve origem, versão e contagens, sem gravar |
| `importWorkspaceJson` | Grava o backup no projeto ativo, numa transação. Backup de outro projeto exige confirmação |
| `saveFileFallback` | Grava um arquivo em `<sdk.meta.path()>/exports/`, com nome conferido. Hoje nenhuma tela chama esta função |

**Eventos do backend para o frontend**

| Evento | Quando |
|---|---|
| `eht:project-changed` | O projeto ativo do Caido mudou |
| `eht:workspace-updated` | O trabalho mudou fora da tela atual. O argumento diz a origem: `scope`, `queue`, `evidence`, `javascript`, `agent`, `review` ou `agent-undo` |

---

## 5. Processos de fundo e desempenho

### 5.1 Sincronização do histórico

| Item | Comportamento |
|---|---|
| Disparo | Pelo auditor, na aba Endpoints e fila |
| Leitura | `sdk.requests.query()` em ordem crescente de ID, 250 por página. A tela pede 10 páginas por vez; o backend aceita de 1 a 30 |
| Retomada | O cursor fica em `sync_checkpoints`. A próxima leitura continua dali. "Ler de novo desde o início" zera as ocorrências vindas do histórico antes de somar |
| Cursor inválido | Recomeça do zero uma vez e registra aviso no console |
| Agregação | Em memória, pela chave normalizada. Corpo até 8.192 caracteres é lido só para identificar a operação GraphQL |
| Gravação | Uma transação: inclusão ou soma de ocorrências, remoção de rota `ANY` de JavaScript que apareceu no tráfego, aplicação do escopo declarado e novo cursor |
| Cobertura | `requests_scanned_total` e `history_complete`. A conferência pré-entrega avisa se a leitura não chegou ao fim |

Endpoint novo nasce `pending`, salvo quando o host está no escopo declarado. O escopo do Caido não classifica endpoint.

### 5.2 Leitura de JavaScript

O gancho `onInterceptResponse` faz só três coisas: confere a chave automática, confere caminho, status 2xx e `Content-Type`, e guarda o ID da requisição numa fila em memória. A leitura do corpo acontece depois, fora do gancho, por causa do risco descrito em `caido#2211`.

| Item | Valor |
|---|---|
| Origem dos IDs | Gancho de resposta, sincronização do histórico, `analyzeJsFromHistory` e `reanalyzeJs` |
| Fila | Até 3.000 itens, sem repetição, só em memória. Trabalho de outro projeto é descartado |
| Ritmo | Começa 400 ms depois do primeiro item. Pausa de 20 ms a cada três arquivos |
| Resposta ainda não gravada | Uma nova tentativa depois de 3 s |
| Tamanho | Corpo acima de 12 MiB é ignorado. Texto cortado em 6.291.456 caracteres. A leitura estática analisa os primeiros 3.145.728 caracteres e procura o source map embutido no fim |
| Repetição | Arquivo com o mesmo SHA-256 no projeto não é lido de novo, salvo em "Reanalisar" |
| Inventário | Rota relativa vale para o host do arquivo. URL absoluta só entra se for do mesmo host ou de host declarado. As demais ficam só listadas |
| Source map | Procurado só no histórico do Caido, até 8 MiB. Nunca buscado no alvo |
| Segredos | Saem só com tipo, máscara e hash |

### 5.3 Análise passiva

| Item | Valor |
|---|---|
| Disparo | Pelo auditor. Uma execução por vez |
| Leitura | Das requisições mais recentes para as mais antigas, 200 por página, até 50 páginas (10 mil requisições). O resultado marca quando parou antes do fim |
| Filtro de escopo | Com escopo declarado ou endpoint `authorized`, só esses hosts entram. Sem nenhum dos dois, entra tudo |
| Corpos | Só tipos de texto. Requisição até 64 KiB. Resposta até 256 KiB, da qual 32 KiB são lidos |
| Ritmo | Pausa de 5 ms a cada 40 requisições e de 10 ms a cada página |
| Projeto trocado | A análise para e nada é gravado |
| Resultado | Um por projeto em `passive_reports`. Só nomes, formatos e atributos, sem valores |

### 5.4 Outros limites

| Limite | Valor | Onde |
|---|---|---|
| Texto de evidência | 64.000 caracteres, com marcador `[TRUNCADO: ...]` | `index.ts`, `agentCore.ts` |
| Prévia no modo "EHT" | 6.000 caracteres | `EhtViewMode.vue` |
| Backup importado | 50 milhões de caracteres | `index.ts` |
| Operações OpenAPI | 5.000 | `openapi.ts` |
| Endpoints em `agent_getState` | 5.000, com `endpointsTruncated` | `agent.ts` |
| Pacote de revisão na conferência | 80 MiB descompactado | `renderer/package.ts` |

---

## 6. Sanitização de evidências e segurança dos dados

### 6.1 Onde roda

`sanitizeHttpText` (`plugin/packages/shared/src/sanitize.ts`, `SANITIZER_VERSION` `2.1`) é função pura. Ela roda:

- no backend, em toda gravação de evidência nova: captura do histórico, texto colado e evidência do SYNAPSE. Na importação de backup, o texto não passa de novo pelo sanitizador: o plugin confia no texto sanitizado do arquivo, que ocupa também a coluna `raw_text`;
- de novo no backend, sobre o texto que o auditor revisou na prévia. O que já foi ocultado não é reprocessado;
- de novo na montagem do bundle do SYNAPSE, sobre texto, título, legenda, perfil e sinais;
- na base de conhecimento, sobre o texto das evidências, quando incluído;
- no frontend, só para exibir o modo de visualização "EHT". Nada é gravado ali.

### 6.2 O que é ocultado

A ordem importa: blocos e cabeçalhos primeiro, depois campos nomeados e, por último, padrões soltos no texto.

| Alvo | Regra |
|---|---|
| Chave privada | Bloco `-----BEGIN ... PRIVATE KEY-----` inteiro |
| Cabeçalhos sensíveis | `Authorization`, `Proxy-Authorization`, `X-Api-Key`, `X-Auth-Token`, `X-Access-Token`, `X-Refresh-Token`, `X-CSRF-Token`, `X-XSRF-Token`, `X-Session-Token`, `X-Amz-Security-Token`, `X-Goog-Api-Key`, `Ocp-Apim-Subscription-Key` e outros da lista |
| `Cookie` | Só os valores. Os nomes ficam |
| `Set-Cookie` | Só o valor. Nome e atributos (`HttpOnly`, `Secure`, `SameSite`) ficam, porque costumam ser a própria evidência |
| JWT | Token completo ou truncado que começa por `eyJ` |
| Esquemas de autenticação | Valor depois de `Bearer`, `Basic`, `Token` e `Digest` |
| Campos com nome sensível | Em JSON, JSON escapado, JSON codificado em URL, XML, CDATA, atributos e parâmetros. Nomes como `password`, `senha`, `secret`, `token`, `session`, `cpf`, `cnpj`, `cookie`, `key` e outros |
| Chave de acesso AWS | `AKIA` e `ASIA` |
| E-mail | Qualquer endereço |
| CNPJ e CPF | Só com dígito verificador válido |
| Cartão | Só faixas de bandeira conhecidas e com dígito verificador válido |

Cada valor vira `[OCULTADO:<TIPO>:<pseudônimo>]`. O pseudônimo tem 6 dígitos hexadecimais, com o ID do projeto do Caido como sal. O mesmo valor no mesmo projeto vira o mesmo pseudônimo, o que permite correlacionar sem expor.

### 6.3 Outros cuidados com os dados

- **Texto original da captura.** A coluna `evidences.raw_text` guarda o texto antes da sanitização. Nenhuma função lê essa coluna, e ela não entra em snapshot, backup, relatório, pacote ou bundle. O dado fica só no banco local, na pasta do plugin. Na importação de backup, a coluna recebe o texto sanitizado.
- **Análise passiva e JavaScript** não guardam valor de parâmetro, cookie, token ou segredo.
- **Planilha.** Célula que começa com `=`, `+`, `-`, `@`, tabulação ou retorno de carro recebe apóstrofo na frente.
- **HTML.** Todo texto passa por `escapeHtml`. O relatório tem CSP `default-src 'none'`.
- **ZIP.** A conferência do pacote recusa caminho absoluto, `..` e byte nulo, e confere o SHA-256 de cada arquivo.
- **Entrada do SYNAPSE.** Objetos estritos, chaves proibidas em qualquer nível, profundidade até 64 e remoção de caracteres invisíveis e de controle antes do esquema.

---

## 7. Exportação

### 7.1 Arquivos de entrega

Os arquivos são montados no frontend e baixados pelo navegador do Caido, com `Blob` e link de download.

| Saída | Gerador | Como é feito |
|---|---|---|
| Planilha `.xlsx` | `renderer/xlsx.ts` | OOXML montado à mão e compactado com `fflate`. Quatro abas: "Dados do Alvo", "Checklist Web", "Hosts e Endpoints" e "Vulnerabilidades". Painéis congelados, filtro automático e proteção contra fórmula |
| Relatório `.docx` | `renderer/docx.ts` | Biblioteca `docx`. Cabeçalho, rodapé com classificação, numeração de página e trecho das evidências (até 2.200 caracteres cada) |
| Relatório `.html` | `renderer/html.ts` | Arquivo único, sem script, com CSP no próprio documento e estilo para impressão |
| Pacote de revisão `.zip` | `renderer/package.ts` | Ver 7.2 |
| Trabalho `.json` (backup) | `TabExport.vue` | O snapshot do projeto, versão `1.4` |
| Base de conhecimento `.json` | `shared/src/knowledge.ts` | Esquema `eht-base-conhecimento` `1.0`. O texto das evidências fica fora por padrão |

Enquanto o cadastro estiver em "Rascunho", os relatórios levam a marca de versão não submetida. A conferência pré-entrega (`evaluateQualityGates`) aparece na aba Exportar e começa pelo aviso de itens do SYNAPSE não revisados.

### 7.2 Pacote de revisão

| Caminho no ZIP | Conteúdo |
|---|---|
| `snapshot.json` | Snapshot completo do projeto |
| `dados/endpoints.jsonl`, `dados/checklist.jsonl`, `dados/vulnerabilidades.jsonl` | Uma linha JSON por registro |
| `relatorios/<trabalho>_Planilha_EHT.xlsx`, `_Relatorio_EHT.docx`, `_Relatorio_EHT.html` | Os três relatórios |
| `evidencias/<id>.sanitized.txt` | Cabeçalho com título, perfil, SHA-256 e data, seguido do texto sanitizado |
| `manifest.json` | `schemaVersion` `1.0`, data UTC, trabalho, sistema, classificação, situação do relatório, cobertura do histórico, `evidenceVariant: "sanitized"`, `rawIncluded: false` e a lista de arquivos com SHA-256 e tamanho |
| `SHA256SUMS.txt` | Uma linha por arquivo, no formato do `sha256sum` |

`verifyReviewPackageZip` refaz a conferência a partir do `manifest.json`.

### 7.3 Fontes

As seis fontes, BV Leve Titulos e BV Leve Textos nos pesos 400, 500 e 700, ficam em `plugin/packages/frontend/src/assets/fonts/` como `woff2`. O build embute os arquivos no `frontend/index.css` (`assetsInlineLimit` de 512 KiB), com `@font-face` que tenta antes a fonte instalada. A interface do plugin, portanto, não depende de fonte instalada.

Os relatórios citam as fontes pelo nome. Word e Excel usam a fonte instalada na estação e, sem ela, a substituta do Office. O HTML declara `"BV Leve Textos", Inter, Arial, sans-serif`. Nenhum arquivo de relatório leva a fonte embutida.

### 7.4 Backup e importação

- O backup é o `WorkspaceSnapshot` com `schemaVersion` `1.4`. Leva as marcas `agentOrigin` e `reviewState`, a lista `caidoRequestIds` das evidências e o `testStatus` dos endpoints. Backup antigo sem esses campos entra com os valores padrão. O registro `agent_changes` fica só no banco.
- `inspectImportJson` mostra origem e contagens antes da gravação.
- `importWorkspaceJson` grava numa transação. Em erro, nada fica gravado.
- Backup de outro projeto pede confirmação. ID de evidência ou vulnerabilidade que já pertence a outro projeto recebe ID novo, e os vínculos são refeitos.
- Evidência que já existe no projeto fica como está. Vulnerabilidade nova recebe o próximo número da sequência.
- Endpoint que já existe recebe a classificação do backup, salvo quando o backup o tinha como `pending`.
- A fila só é restaurada no mesmo projeto, porque o ID de requisição é local ao projeto do Caido.

---

## 8. Integração com o SYNAPSE

O contrato completo está em [`SYNAPSE_CONTRATO.md`](../integration/SYNAPSE_CONTRATO.md) (versão 2.0). Os esquemas JSON ficam em [`docs/integration/schemas/`](../integration/schemas/) e os exemplos sintéticos em [`docs/integration/exemplos/`](../integration/exemplos/). O uso por IA está em [`GUIA_IA.md`](../integration/GUIA_IA.md).

### 8.1 Bundle (contrato 1.2)

| Item | Como funciona |
|---|---|
| Pasta | Configurada por projeto e conferida antes de cada gravação: caminho absoluto, sem pasta `intake`, pasta existente, `.engagement.json` válido e associado ao mesmo projeto do Caido |
| Destino | `<engagement>/4-Analysis/eht/bundles/<bundleId>/` |
| Gravação atômica | Pasta `<bundleId>.parcial`, dados, `SHA256SUMS.txt`, `manifesto.json` e troca de nome no fim. Em falha, a pasta parcial é apagada |
| Ponteiro | `4-Analysis/eht/ultimo-bundle.json`, gravado por arquivo temporário. Se falhar, vira aviso |
| Alternativa | Se a pasta não servir, o bundle vai para `<sdk.meta.path()>/exports/synapse/` e a tela mostra o caminho para cópia manual |
| Registro | Cada bundle entra em `synapse_bundles`. O hash do último vai como `previousBundleHash` no próximo |
| Integridade | `bundleHash` é o SHA-256 do conteúdo de `SHA256SUMS.txt` |
| Limites | 20.000 endpoints sem ruído estático, 500 evidências e 64 MiB |
| Recusa | Sem host autorizado, a exportação não acontece |

Arquivos do bundle:

| Arquivo | Conteúdo |
|---|---|
| `engagement.json` | Cadastro do alvo |
| `escopo.json` | `allowHosts` e `allowPrivate`, padrões declarados, origem de cada host, endpoints excluídos, hosts de dependência, hosts internos e avisos |
| `endpoints.json` | Inventário sem ruído estático, em ordem fixa |
| `checklist.json` | Itens das checklists escolhidas |
| `evidencias/indice.json` e `evidencias/<id>.txt` | Evidências marcadas pelo auditor, sanitizadas de novo |
| `vulnerabilidades.json` | Opcional, desmarcado por padrão |
| `sinais.json` | Opcional: análise passiva, resumo do JavaScript e dicas da checklist |
| `SHA256SUMS.txt`, `manifesto.json` | Integridade e descrição do bundle |

### 8.2 Operação direta (contrato 2.0)

O SYNAPSE chama as funções `agent_*` pela API de funções de backend do Caido, com o token do Caido. As regras ficam em `plugin/packages/backend/src/agentCore.ts`.

| Tema | Como o plugin aplica |
|---|---|
| Envelope | `contractVersion` `"2.0"`, `caidoProjectId`, `runId`, `investigationId`, `idempotencyKey` (UUID v4), `activeTrafficUsed`, `rationale` e `overwriteConsent` opcional. Objeto estrito |
| Projeto | O `caidoProjectId` precisa ser o projeto ativo na chegada e de novo dentro da fila de escrita |
| Idempotência | Índice único (`caido_project_id`, `idempotency_key`). A mesma chave com o mesmo pedido devolve o resultado guardado (`replayed` quando foi gravado). Com outro pedido, `Error`. A comparação usa o SHA-256 de função e argumento |
| Chave por projeto | `agent_enabled:<projectId>`, desligada por padrão. Desligada, toda escrita volta `refused` |
| Dono do registro | Registro do auditor, ou do SYNAPSE já revisado, só muda com `overwriteConsent`. Sem ele, volta `needs_consent` com o valor atual. Marcar endpoint como `authorized` sempre exige autorização |
| Vulnerabilidade | Nasce e continua `Rascunho`. Status, referência do apontamento e nota do analista nunca mudam por aqui |
| Marcas | O que o SYNAPSE grava fica com `agentOrigin: "synapse"` e `reviewState: "pending"`. Salvar pela tela ou "Marcar como revisado" vira `reviewed` |
| Registro | Cada pedido, atendido ou recusado, vira uma linha em `agent_changes`, com valor de antes, valor de depois, motivo, investigação e autorização usada |
| Desfazer | Ação do auditor na aba SYNAPSE. Só vale se o registro está como o SYNAPSE deixou. Grava linha nova com `undo_of`. Rascunho criado pelo SYNAPSE é removido. Evidência só sai sem vínculo. Endpoint incluído pelo SYNAPSE só sai se não apareceu no tráfego depois |
| Nada é apagado pelo SYNAPSE | Nenhuma função `agent_*` remove registro |

A chave por projeto e as marcas evitam engano. Não são controle de acesso: quem tem o token do Caido chama qualquer função do plugin.

### 8.3 Arquivo de propostas (1.0)

O validador do arquivo de propostas está pronto em `synapseProposals.ts`, com esquemas, chaves proibidas, limites e a tabela de status. A operação direta reaproveita a tabela de status (`deriveExecutionFromPayload`). A importação de propostas para uma fila de revisão não existe no plugin: ficou parada enquanto a operação direta atender (contrato, seção 9).

---

## 9. Testes e verificação

### 9.1 Testes automatizados

`npm test`, a partir de `plugin/`, roda os testes com `node --experimental-strip-types --test`. Os testes de banco usam o `node:sqlite` do Node 22 com o mesmo SQL do plugin. Todos os dados são sintéticos. Em 23/12/2026 são 127 testes, todos passando.

| Arquivo | Testes | O que cobre |
|---|---|---|
| `tests/shared.test.ts` | 34 | Sanitização, escopo, OpenAPI, leitura de JavaScript, situação da checklist, coerência, conferência pré-entrega, passos da evidência em cadeia e cobertura do teste |
| `tests/agent.test.ts` | 22 | Operação direta: envelope, idempotência, chave por projeto, autorização, marcas e desfazer |
| `tests/synapse.test.ts` | 21 | Montagem do bundle (escopo, curingas, hosts internos, limites e determinismo do hash) e exportação para a base de conhecimento |
| `tests/synapseProposals.test.ts` | 11 | Esquemas do bundle, exemplos publicados e validador de propostas |
| `tests/importer.test.ts` | 15 | Importação entre projetos, migrações, transação e reparo do esquema |
| `tests/jsclient.test.ts` | 7 | Leitura do lado do cliente no JavaScript |
| `tests/passive.test.ts` | 6 | Análise passiva |
| `tests/cvss.test.ts` | 4 | Notas conhecidas do CVSS 3.1 |
| `tests/synapseFs.test.ts` | 4 | Gravação do bundle e conferência da pasta, em pastas temporárias |
| `tests/assist.test.ts` | 3 | Checklist assistida |

### 9.2 Outras verificações

| Comando | O que faz |
|---|---|
| `npm run typecheck` | `tsc` no backend e `vue-tsc` no frontend |
| `npm run build` | `caido-dev build`, que gera `plugin/dist/plugin_package.zip` |
| `npm run verify` | `plugin/scripts/verify-plugin.mjs`. Confere o catálogo (107 itens), gera planilha, Word, HTML e pacote de amostra em `plugin/out/`, confere cores, fontes, proteção contra fórmula, escape de HTML e recusa de ZIP com `..`. Depois abre o pacote do build e recusa `child_process`, `caido:http` e Google Fonts, e exige o `@font-face` das fontes BV |
| `npm run synapse:fixtures` | `plugin/scripts/gen-synapse-fixtures.ts`. Gera, de forma determinística, os esquemas JSON em `docs/integration/schemas/` e os exemplos em `docs/integration/exemplos/` a partir dos esquemas zod e do construtor real do bundle |

A validação final continua manual: instalar o pacote no Caido `0.60.0` do Windows e conferir a interface e os arquivos gerados.

---

## 10. Decisões e limites conhecidos

### 10.1 Decisões

| Decisão | Motivo |
|---|---|
| SQLite próprio em `sdk.meta.path()`, com uma conexão e fila de escrita | Transação real e uma escrita por vez. `sdk.meta.db()` fica só como alternativa |
| Um banco para todos os projetos, filtrado por `caido_project_id` | O Caido troca de projeto sem recarregar o plugin |
| Escopo do Caido não classifica endpoint | A classificação é decisão do auditor, pelo escopo declarado no cadastro ou à mão |
| Relatórios gerados no frontend | Bibliotecas de documento rodam no navegador do Caido, sem processo extra |
| Leitura pesada fora do gancho de resposta | Risco de travar o proxy (`caido#2211`) |
| Operação direta no lugar da fila de propostas | Decisão de 14/12/2026. O SYNAPSE grava marcado como não revisado e o auditor revisa na própria tela |
| Referência de autorização fora da tela e dos relatórios (0.4.1) | O campo `authorizationRef` saiu do cadastro e dos relatórios Word, Excel e HTML. A chave continua no banco, no backup, no pacote (`snapshot.json`), no `engagement.json` do bundle e na base de conhecimento. Em trabalho novo fica vazia |
| Caido em dia pelo GraphQL do frontend (0.4.3) | O SDK do backend só cria Finding e não muda a cor de requisição. `plugins/caidoSync.ts` usa `sdk.graphql.updateFinding` a cada salvamento da vulnerabilidade (oculta em Falso positivo, Rejeitada e na exclusão) e `sdk.graphql.updateRequestMetadata` para pintar de Francia as requisições que viram evidência. A preferência da cor fica em `sdk.storage`. Falha aqui só gera aviso |
| Funções novas só dentro das telas que existem (0.4.3) | Decisão de 21/12/2026. O que o Caido ou um plugin bom já faz fica de fora. Detalhes na R15 |
| CSS sem Tailwind (0.4.2) | O Caido põe o CSS dos plugins na camada `c-plugin`. A camada `c-vendor-fixes` dele vence e fixa `strong` em 600; o plugin usa `!important` só nessa regra. O resto do estilo é escrito à mão e escopado |
| Sem aba de guia no plugin | O Caido `0.60.0` não mostra README nem changelog de pacote instalado por arquivo: a tela de Plugins busca os dois na loja, pela internet. O `README.md` que vai no zip é descartado na instalação |

Em relação à proposta de [`TARGET_ARCHITECTURE.md`](TARGET_ARCHITECTURE.md): o banco seguiu a opção recomendada (SQLite próprio com uma conexão). O monorepo usa workspaces do npm, não pnpm. Não há exportação em Markdown nem em PDF. A operação direta do SYNAPSE, a análise passiva e a leitura de JavaScript não estavam na proposta.

### 10.2 Limites conhecidos

- **Texto original no banco.** `evidences.raw_text` guarda a captura sem sanitização. Não sai do banco, mas fica no disco da estação enquanto a evidência existir.
- **Fila de JavaScript em memória.** Itens pendentes se perdem ao fechar o Caido. O botão **Procurar no histórico**, na sub-aba JavaScript, recupera.
- **Análise passiva limitada** às 10 mil requisições mais recentes por execução.
- **Backup importado sem nova sanitização.** O texto das evidências do arquivo entra como veio. Um arquivo editado à mão pode trazer segredo sem ocultar.
- **Sincronização sem trava no backend.** A tela desabilita o botão durante a leitura, mas duas chamadas simultâneas pela API leriam o mesmo cursor e somariam as ocorrências duas vezes.
- **Valores de enumeração sem conferência em duas funções.** `updateEndpointScope` e `updateQueueItem` gravam `scopeClass` e `queueStatus` como chegam, sem passar pelo esquema zod.
- **Versão do backup não conferida.** A importação aceita qualquer `schemaVersion` que passe no esquema atual.
- **Alternativa `sdk.meta.db()` sem transação.** Uma falha no meio de uma importação pode deixar gravação parcial. O console avisa quando isso acontece.
- **Aba da planilha.** A aba se chama "Checklist Web" mesmo quando o trabalho inclui a checklist de API ou só ela.
- **Aba Inteligência retirada (0.4.3).** Era só um lugar reservado para ASM e CMDB. Volta quando houver formato de importação.
- **Finding e cor dependem do GraphQL do Caido.** `updateFinding` e `updateRequestMetadata` estão nos tipos do SDK 0.58.3 e do 0.60.0, mas ainda não foram testados no Caido homologado do Windows.
- **Bundle do SYNAPSE leva só a primeira requisição da evidência em cadeia.** O texto traz todos os passos, mas o índice de evidências tem só `caidoRequestId`. Incluir a lista `caidoRequestIds` depende de combinar com o SYNAPSE.
- **Alteração do SYNAPSE não atualiza o Finding do Caido.** Ele recebe o texto novo no próximo salvamento feito pelo auditor.
- **Arquivo de propostas** validado, mas sem importação (seção 8.3).
- **Chave do SYNAPSE não é controle de acesso** (seção 8.2).
