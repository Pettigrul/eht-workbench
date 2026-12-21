> Anexo da [R15](../R15-plugins-caido-burp.md). Levantamento bruto feito em 21/12/2026. A síntese e a ordem de prioridade valem na R15.

# Pesquisa C: recursos nativos do Caido e plataformas de gestão de pentest

**Data:** 21/12/2026
**Escopo:** o que o Caido oferece até a 0.60.0 e o que um plugin alcança pelo SDK 0.60.0; funcionalidades de plataformas de relatório e gestão de pentest; versão atual das metodologias. Objetivo: escolher o que vale acrescentar ao EHT Workbench 0.4.2.
**Método:** tipos `.d.ts` do SDK 0.60.0 no clone local, documentação oficial do Caido, notas de versão, README e documentação oficial das plataformas. Nenhum código de terceiro foi instalado ou executado. Buscas feitas com termos genéricos.

Marcas usadas no texto:

| Marca | Significado |
|---|---|
| `TIPOS` | Conferido nos `.d.ts` do SDK 0.60.0 em `Referencias/caido-sdk` (commit `0788cf7`, 09/12/2026, pacotes `sdk-frontend` e `sdk-backend` em `0.60.0`, `quickjs-types` em `0.26.0`) |
| `DOC` | Conferido em docs.caido.io, developer.caido.io ou no blog de versões do Caido em 21/12/2026 |
| `README` | Afirmação do README ou da documentação do próprio projeto |
| `BUSCA` | Só resumo de resultado de busca. Página não lida na íntegra |
| não verificado | Não foi possível confirmar |

Leitura complementar já existente no repositório: `docs/research/R13-features-interatividade.md` cobre pontos de integração de UI (paleta de comandos, atalhos, rodapé, indicadores) e plugins da comunidade. Este documento não repete aquela lista. Foca no que falta: dados nativos do Caido e o lado de gestão e relatório.

---

## 1. Fontes

### 1.1 Locais

| Fonte | Caminho | Data do clone |
|---|---|---|
| SDK do Caido (frontend, backend, workflow, QuickJS) | `Referencias/caido-sdk/packages/*` | 09/12/2026 |
| Tipos GraphQL gerados do frontend | `Referencias/caido-sdk/packages/sdk-frontend/src/types/__generated__/graphql-sdk.d.ts` | 09/12/2026 |
| Documentação de desenvolvedor do Caido | `Referencias/caido-docs/src/plugins/**` (inclui `reference/manifest.md`, `concepts/workflow.md`, `guides/workflows.md`) | 08/12/2026 |
| Ferramenta de build | `plugin/node_modules/@caido-community/dev/dist/index.d.ts` (aceita `kind: "workflow"`) | versão 0.1.7 |
| SysReptor | `Referencias/sysreptor/README.md`, `docs/docs/**`, `plugins/scanimport/` | 10/12/2026 |
| PwnDoc | `Referencias/pwndoc/README.md`, `docs/audits.md` | 13/11/2026 |
| Dradis CE | `Referencias/dradis/README.md`, `app/models/` (só nomes de arquivo) | 10/12/2026 |
| Faraday | `Referencias/faraday/README.md`, `faraday/server/models.py` (só nomes de estado) | 27/11/2026 |
| OWASP ASVS | `Referencias/asvs/5.0/docs_en/*.csv`, `5.0/mappings/*` | 08/12/2026 |
| OWASP WSTG | `Referencias/wstg/README.md`, `RELEASES.md`, `checklists/checklist.json`, `checklists/README.md` | 09/12/2026 |
| OWASP MASVS | `Referencias/masvs/` | 06/12/2026 |
| Estado do plugin | `README.md`, `docs/manual/MANUAL_DE_USO.md`, `docs/architecture/ARQUITETURA.md`, `PROJECT_STATE.md` | 21/12/2026 |

### 1.2 Externas (acessadas em 21/12/2026)

Caido:
- Notas de versão: https://github.com/caido/caido/releases e https://github.com/caido/caido/releases?page=2
- Blog de versões: https://www.caido.io/blog (posts v0.51.0 de 26/08/2025, v0.52.0 de 24/09/2025, v0.53.0 de 06/11/2025, v0.54.0 de 09/12/2025, v0.55.0 de 23/01/2026, v0.59.0 de 26/10/2026, v0.60.0 de 27/11/2026)
- Guias: https://docs.caido.io/app/guides/ (índice), `workflows_findings`, `http_history_colors`, `exports_requests`, `environment_variables`, `files_uploading`
- HTTPQL: https://docs.caido.io/app/reference/httpql
- Referência: https://docs.caido.io/app/reference/

Plataformas:
- Ghostwriter: https://github.com/GhostManager/Ghostwriter e https://www.ghostwriter.wiki/features/reporting
- PwnDoc-ng: https://github.com/pwndoc-ng/pwndoc-ng
- Reconmap: https://github.com/reconmap/reconmap
- WriteHat: https://github.com/blacklanternsecurity/writehat
- Serpico: https://github.com/SerpicoProject/Serpico e `LICENSE.TXT`
- PlexTrac: https://plextrac.com/platform/
- AttackForge: busca genérica que retornou https://support.attackforge.com/attackforge-enterprise/getting-started/vulnerability-slas, https://blog.attackforge.com/blog/march2022 e https://support.attackforge.com/release-notes/2026 (`BUSCA`). A página https://attackforge.com/features devolveu 404

Metodologias:
- WSTG: https://github.com/OWASP/wstg/releases
- ASVS: https://github.com/OWASP/ASVS/releases
- MASVS: https://github.com/OWASP/masvs/releases
- API Security Top 10: https://api-security.owasp.org/
- CVSS 4.0: https://www.first.org/cvss/v4-0/ e https://github.com/RedHatProductSecurity/cvss-v4-calculator
- Checklist em planilha: https://github.com/tanprathan/OWASP-Testing-Checklist
- PTES: http://www.pentest-standard.org/ (sem resposta em duas tentativas; não verificado)

---

## 2. Parte 1: recursos nativos do Caido até a 0.60.0

### 2.1 Tabela por recurso

Abreviações: **FE** = SDK do frontend (`sdk-frontend/src/types/sdks/<arquivo>.d.ts`); **BE** = SDK do backend (`quickjs-types/src/caido/<arquivo>.d.ts` e `sdk-backend/src/typing.d.ts`); **GQL** = operação disponível em `sdk.graphql` no frontend (`graphql-sdk.d.ts`) ou por `sdk.graphql.execute` no backend (`quickjs-types/src/caido/graphql.d.ts`, desde a 0.51.0). GraphQL fala com a própria instância do Caido, não é rede externa.

| Recurso | O que o Caido oferece (até 0.60.0) | O que o plugin lê ou escreve | EHT hoje | Recomendação |
|---|---|---|---|---|
| **Findings** | Achado por projeto, ligado a uma requisição. Campos: título, descrição em Markdown, reporter (agrupa), dedupe key, oculto. Indicador de não lido (0.53). Exportação JSON (0.51). Importação e exportação entre instâncias e projetos (0.55). `DOC` | FE `findings.d.ts`: só `createFinding(requestId, {title, description?, reporter, dedupeKey?})`. BE `findings.d.ts`: `create`, `get`, `exists`; `typing.d.ts`: evento `onFindingCreated`. GQL: `getFindingsByOffset`, `getFindingsCount`, `getFinding`, `updateFinding` (título, descrição, `hidden`), `deleteFindings`, `exportFindings` (filtro só por `reporter`), `importFinding`. Tipo `Finding`: `host`, `path`, `request`, `createdAt`, `hidden`. Sem campo de severidade. `TIPOS` | Cria finding nativo uma vez por vulnerabilidade (botão "Marcar nos Findings do Caido", `backend/src/index.ts:1087`). Não lê os findings existentes | **Integrar, não duplicar.** (1) Manter o finding nativo como espelho e passar a atualizá-lo (`updateFinding`) quando título ou descrição mudam e a escondê-lo (`hidden`) quando a vulnerabilidade vira Falso positivo ou Rejeitada. (2) Caixa de entrada: listar findings de outros reporters (workflows passivos, plugins homologados) e permitir "Converter em vulnerabilidade" com a requisição já como evidência. O Finding nativo não substitui a vulnerabilidade do EHT: não tem criticidade, CWE, CVSS nem vínculo com a checklist |
| **Workflows** | Três tipos: passivo (roda sobre o tráfego), ativo (disparado pelo usuário sobre uma requisição), convert (transforma texto). Nós prontos, nó JavaScript, nó Shell, nó de Finding, interpolação `<% %>` (0.55), nó de Logging (0.57), histórico de execuções (0.51), geração por IA (0.59). `DOC` | FE `workflows.d.ts`: só leitura (`getWorkflows`, eventos de criação, alteração e exclusão; `Workflow` tem `id`, `name`, `description`, `kind`). GQL: `createWorkflow({definition, global})`, `updateWorkflow`, `toggleWorkflow`, `runActiveWorkflow({id, requestId})`, `runConvertWorkflow`, `testWorkflowPassive/Active/Convert`. Pacote: `manifest.json` aceita plugin `kind: "workflow"` com `definition` JSON (`caido-docs/src/plugins/reference/manifest.md`); o `@caido-community/dev` 0.1.7 aceita o mesmo tipo (`index.d.ts`, linhas 83 a 98). `TIPOS` | Não usa | **Integrar com cuidado.** Empacotar dois ou três workflows prontos no mesmo zip: (a) convert "Ocultar segredos" que aplica a mesma sanitização do plugin a um trecho colado; (b) passivo leve que cria Finding com reporter `EHT` para sinais baratos (cabeçalho de segurança ausente, cookie sem `Secure`/`HttpOnly`) só em hosts do escopo. Proibido usar o nó Shell (executa processo do sistema). Workflow passivo roda em todo o tráfego: medir custo antes, por causa do `caido#2211`. Validar no Windows se o 0.60.0 instala workflow vindo de pacote local (não verificado) |
| **Scopes** | Allowlist e denylist por nome, aplicáveis em HTTP History, Search, Sitemap e Intercept. Desde a 0.59, Intercept > Capture pode gravar só o tráfego em escopo (experimental). `DOC` | FE `scopes.d.ts`: `getScopes`, `createScope`, `updateScope`, `deleteScope`, `getCurrentScope`, `onCurrentScopeChange`. BE `scope.d.ts`: `getAll`; `requests.d.ts`: `inScope(request, scopeIds?)` (opção de escopo desde a 0.53). FE `httpHistory.d.ts`, `search.d.ts`, `sitemap.d.ts`, `intercept.d.ts`: `setScope`/`getScopeId`. `TIPOS` | Sincroniza o escopo declarado (`TabEngagement.vue:173-175`) | **Ampliar.** Depois de sincronizar, oferecer "Aplicar escopo do trabalho" no HTTP History, Search e Sitemap (`setScope`). Usar `inScope` no backend para classificar endpoints, em vez de repetir a regra. Mostrar ao auditor a opção nativa de gravar só tráfego em escopo, com aviso de que é experimental |
| **Filters (HTTPQL)** | Filtros salvos com nome, alias e consulta. Filtro global entre projetos (0.57). HTTPQL com `req.*`, `resp.*`, `row.id`, `preset:"alias"` e `source:` (só em Search). Campos de cabeçalho e corpo (0.58). Não há campo de cor, escopo ou finding. `DOC` | FE `filters.d.ts`: `getAll`, `create`, `update`, `delete`, `getCurrentFilter`, `onCurrentFilterChange`. FE `httpHistory.d.ts`/`search.d.ts`: `setQuery`, `getQuery`, `scrollTo`. BE `requests.d.ts`: `query()` e `matches(filter, request, response?)`. `TIPOS` | Usa `query()` paginado para ler o histórico | **Integrar.** Criar sob demanda filtros com prefixo `eht-` (escopo do trabalho, autenticação, JavaScript, respostas de erro). Ligar cada item da checklist a uma consulta HTTPQL de partida e um botão "Ver no histórico" que chama `setQuery`. Usar `preset:` para compor consultas |
| **Environment e variáveis** | Ambiente global e ambientes nomeados; variável comum ou `SECRET` (ofuscada na tela e no disco). Uso em Replay, Automate, workflows e, desde a 0.60, em Match & Replace com `{{nome}}`. Duplicação de ambiente (0.52). `DOC` | FE `environment.d.ts`: só leitura (`getVar`, `getVars`). BE `environment.d.ts`: `setVar`, `getEnvironments`, `createEnvironment`, `updateEnvironment`, `deleteEnvironment`. GQL: `createEnvironment`, `selectEnvironment`, `environmentContext`. Tipo de variável `PLAIN` ou `SECRET`. `TIPOS` | Não usa. Perfis de acesso ficam só no cadastro do alvo | **Integrar, sem guardar segredo no plugin.** Criar um ambiente "EHT - <trabalho>" com uma variável por perfil declarado (`perfil_admin_token`, `perfil_cliente_token`) marcada como `SECRET`, valor vazio, para o auditor preencher. Combinado com Match & Replace 0.60, o auditor troca de perfil trocando de ambiente. O plugin nunca lê nem exporta o valor. Ver risco 6.3 |
| **Automate** | Fuzzing com wordlist, números, nulo, múltiplos payloads, pré-processadores, limitação de taxa, extratores por regex (0.57), Match & Replace no Automate (0.54), seguir redirecionamento (0.53). `DOC` | FE `automate.d.ts`: `getSessions`, `getEntries(sessionId)`, `addEntryIndicator`, view modes. GQL: `createAutomateSession`, `updateAutomateSession`, `startAutomateTask`, `automateEntryRequests`, `exportAutomateEntries`. `TIPOS` | Não usa | **Ler, não reimplementar.** Resumir uma sessão do Automate (quantas requisições, distribuição de status e tamanho, entradas destoantes) como evidência de teste de força bruta, enumeração ou limite de taxa. Já listado no R13 (seção 3.2) |
| **Replay e coleções** | Sessões HTTP e WebSocket (0.57), coleções com reordenação (0.56), pipelines para condição de corrida (0.58), criação a partir de cURL (0.59), selo de método (0.60). `DOC` | FE `replay.d.ts`: `createSession`, `openTab`, `renameSession`, `moveSession`, `createCollection`, `renameCollection`, `getCollections`, `sendRequest(sessionId, ...)`, `getEntry`, `addSessionIndicator`, `addCollectionIndicator`, eventos. BE `replay.d.ts`: `createSession`, `getCollections`. `TIPOS` | Abre requisição em sessão nova e tem botões na barra da sessão | **Ampliar.** Uma coleção por trabalho ("EHT - <trabalho>") e uma subcoleção ou prefixo por vulnerabilidade; indicador nas sessões já documentadas; coleção "Reteste" montada a partir das evidências (ideia 3 da seção 4) |
| **Search** | Busca em todo o tráfego com HTTPQL, inclusive `source:` (automate, intercept, plugin, replay, workflow). Visualização de modificações. `DOC` | FE `search.d.ts`: `setQuery`, `getQuery`, `setScope`, `scrollTo`, view modes, `addToSlot`. `TIPOS` | Não usa | **Integrar.** Para tráfego que não passou pelo HTTP History (Replay, Automate), mandar o auditor ao Search com a consulta pronta |
| **Sitemap** | Árvore por host e caminho, expansão completa com Shift (0.58), exclusão de ramos. `DOC` | FE `sitemap.d.ts`: `getTreeEntries`, `getChildren`, `onEntryChildStateUpdate`, `addEntryIndicator`, `setScope`. GQL: `sitemapRootEntries`, `sitemapEntryChildren`, `sitemapEntryRequests`, `exportSitemapEntries`. `TIPOS` | Monta inventário próprio a partir do histórico | **Manter o inventário próprio** (normalização e escopo do EHT são diferentes) e usar `addEntryIndicator` para marcar nós com vulnerabilidade ou já testados. Já listado no R13 |
| **Match & Replace** | Regras em coleções, com fonte de tráfego, cabeçalho, grupo de captura, codificação, teste de regra, WebSocket (0.57), Replay (0.56), Automate (0.54), SNI (0.53), variáveis de ambiente (0.60). `DOC` | FE `matchReplace.d.ts`: CRUD de coleção e regra (`createRule({name, query, section, collectionId, sources})`), `toggleRule`, `getActiveRules`, `addRuleIndicator`. GQL: `exportTamper`, `importTamper`. `TIPOS` | Não usa | **Integrar como opção do auditor.** Criar, desligada, uma coleção "EHT - troca de perfil" com uma regra por perfil que substitui `Authorization` ou o cookie por `{{perfil_x_token}}`. O valor fica no ambiente do Caido, não no plugin. Registrar na evidência qual regra estava ativa (`getActiveRules`) no momento da captura |
| **Assistant (IA)** | Explica requisições e gera PoC de CSRF. Provedores configuráveis desde a 0.59 (OpenAI, Anthropic, Gemini, OpenRouter, Bedrock, provedor customizado com URL própria). `DOC` | FE `ai.d.ts`: `createProvider`, `getUpstreamProviders`, `getUpstreamModels`, `onUpstreamModelsChange`. GQL: `assistantSessions`, `sendAssistantMessage`. `TIPOS` | Não usa | **Não integrar.** Os provedores são externos. Provedor customizado em rede interna seria a única via e depende de decisão da segurança corporativa. Também exige plano pago (não verificado para o contrato do banco) |
| **Exports** | Exportação de tabelas de tráfego em JSON ou CSV com `raw` em base64; "exportar linhas atuais" é recurso pago. Interface Exports guarda os arquivos. Exportação de findings, sitemap, Automate e Match & Replace. `DOC` | GQL: `startExportRequestsTask({format: CSV/JSON, includeRaw, selection})`, `dataExports`, `dataExport`, `deleteDataExport`, `exportFindings`, `exportSitemapEntries`, `exportAutomateEntries`. Sem método tipado no FE. `TIPOS` | Gera entregáveis próprios | **Usar só como anexo opcional.** O pacote ZIP do EHT pode citar ou incluir uma exportação nativa das requisições ligadas às evidências, mas ela leva o tráfego bruto, sem sanitização. Manter desligado por padrão |
| **Files (Hosted Files)** | Arquivos enviados à instância, usados como wordlist no Automate. `DOC` | FE `files.d.ts`: `getAll`, `create(file)`, `rename`, `delete`, eventos. BE `hostedFile.d.ts`: `getAll`, `create(spec)`. `TIPOS` | Não usa | **Integrar pouco.** Publicar wordlists pequenas e próprias por tipo de teste (nomes de parâmetro de autorização, valores de limite) para uso no Automate. Sem copiar listas de terceiros sem licença compatível |
| **Projects** | Projeto por trabalho, backup gratuito (0.52), seleção múltipla de backups, upgrade com confirmação (0.53), compressão para projetos novos (0.60), instância compartilhada entre usuários (0.53). `DOC` | FE `projects.d.ts`: `onCurrentProjectChange`. BE `projects.d.ts`: `getCurrent()` com `getId`, `getName`, `getPath` (0.52), `getVersion`, `getStatus`. GQL: `projects`, `createProject`, `selectProject`, `renameProject`, `createBackup`, `backups`, `restoreBackup`. `TIPOS` | Isola o SQLite por `caido_project_id` | **Ampliar.** Lembrar no fechamento do trabalho de gerar o backup nativo do projeto, que é a evidência bruta completa, e registrar no manifesto do ZIP o nome do backup e a data. Não automatizar o backup sem pedido do auditor |
| **Cor de requisição** | Destaque por cor em linhas do HTTP History (menu Highlight) e, desde a 0.60, em streams do WS History. `DOC` | GQL: `updateRequestMetadata({id, input: {color}})` e evento `updatedRequestMetadata`. `RequestMetadata` só tem `id` e `color`. Não há método tipado no FE nem filtro HTTPQL por cor. `TIPOS` | Não usa (citado no R01) | **Integrar.** Pintar a linha ao salvar na fila ou capturar evidência (uma cor por situação: na fila, evidência, ligada a vulnerabilidade). Configurável e desligável, porque a cor é visível para quem compartilha a instância. Usar só cores que o Caido oferece |
| **Tags** | Não existem como recurso nativo em 0.60.0. Nenhum guia, nenhuma operação GraphQL. `DOC` + `TIPOS` (busca por `tags` sem resultado no `graphql-sdk.d.ts`) | Nada | Não se aplica | Manter marcação dentro do plugin (fila, situação do endpoint) |
| **Anotações** | Não existem como recurso nativo em 0.60.0. `UpdateRequestMetadataInput` só aceita `color`. `TIPOS` | Nada | A fila do EHT já guarda nota por requisição | Manter no plugin. Mostrar a nota da fila na aba "EHT" da resposta, que já existe |
| **Intercept** | Pausar, encaminhar e descartar mensagens; captura só em escopo ou por regras (0.59, experimental); passthrough TLS (0.59). `DOC` | FE `intercept.d.ts`: `getScopeId`, `setScope`, `getSelectedRequest/Response`, view modes. GQL: `pauseIntercept`, `resumeIntercept`, `forwardInterceptMessage`, `dropInterceptMesage`, `setInterceptOptions`. BE: `onInterceptRequest`, `onInterceptResponse`, `onUpstream`. `TIPOS` | Usa `onInterceptResponse` só para anotar ID de JavaScript | **Não ampliar.** Interceptar é tarefa do auditor. O gancho continua leve. No máximo, registrar a view mode "EHT" também no Intercept |
| **OOB (0.60)** | Painel OOB nativo: hostname para interações DNS e HTTP. `DOC` | FE `oob.d.ts`: `getSession`, `createSession`, `getInteractions`, `onInteraction`, `clearInteractions`. `TIPOS` | Não usa | **Não integrar** sem confirmar onde roda o servidor OOB. O blog não diz se é infraestrutura do Caido na internet (não verificado). Se for externo, viola a regra de rede |

### 2.2 O que mudou nas versões recentes e abre possibilidade para plugins

| Versão (data) | Mudança | Possibilidade para o EHT |
|---|---|---|
| 0.51.0 (26/08/2025) | Backend pode chamar GraphQL; exportação de findings; histórico de execução de workflows | Ler e atualizar findings e cores a partir do backend, sem depender da tela aberta |
| 0.52.0 (24/09/2025) | `project.getPath()`; abas próprias no editor de requisição; `scrollTo(id)`; backups gratuitos | Abrir a requisição da evidência direto na linha do HTTP History; citar o backup no manifesto |
| 0.53.0 (06/11/2025) | `commandPalette.pushView`, `projects.onCurrentProjectChange` no FE, `replay.onCurrentSessionChange`, `inScope` com escopo escolhido; instância compartilhada | Seletor de item WSTG na paleta; reação à sessão ativa do Replay; instância compartilhada viabiliza revisão no mesmo Caido (ver 6.4) |
| 0.54.0 (09/12/2025) | Slots e estado de filtros, Match & Replace, Replay, Scope e Search no FE; `sdk.hostedFile` no BE | Botões do EHT na barra do HTTP History; publicar wordlists |
| 0.55.0 (23/01/2026) | Importação e exportação de findings e Match & Replace entre projetos; interpolação em workflows; APIs do Automate; indicadores; `onUpstream`; `window` context | Ler Automate como evidência; indicadores no Replay e no Sitemap |
| 0.56.0 (10/04/2026) | Match & Replace no Replay; reordenação de coleções | Troca de perfil vale também no Replay, onde o reteste acontece |
| 0.57.0 (05/06/2026) | WebSocket no Replay; StreamQL; extratores no Automate; filtros globais | Evidência de WebSocket; filtros `eht-` globais reaproveitáveis entre trabalhos |
| 0.58.0 (24/08/2026 no blog; o GitHub mostra 20 de agosto, sem ano) | Pipelines do Replay; HTTPQL com cabeçalho e corpo; barra lateral configurável | Consultas HTTPQL de partida por item da checklist ficam mais precisas (ex.: `resp.header["set-cookie"].ncont:"HttpOnly"`, sintaxe não testada) |
| 0.59.0 (26/10/2026) | Provedores de IA, workflows gerados por IA, captura só em escopo | Nada para o EHT sem decisão de política sobre IA |
| 0.60.0 (27/11/2026) | OOB nativo, variáveis de ambiente em Match & Replace, compressão de projeto, cor em WS History | Troca de perfil por ambiente, sem guardar segredo no plugin |

Nenhuma nota de versão da 0.57 à 0.60 cita mudança de SDK.

---

## 3. Parte 2: plataformas e metodologias

### 3.1 Plataformas: licença e funcionalidades

Nenhuma delas roda dentro do Caido. Todas dependem de servidor web e banco (Docker, Rails, Django, Node ou PHP). Servem só como fonte de ideia.

| Plataforma | Licença | Estado | Funcionalidades relevantes (fonte) |
|---|---|---|---|
| **SysReptor** | SysReptor Community License 1.1 (restritiva; não copiar) | Ativo (clone de 10/12/2026) | Templates de achado em biblioteca, com permissão de editor e criação a partir de achado; templates multilíngues; campo CVSS 3.1 ou 4.0 com cálculo pelo vetor; comentários por campo ou trecho; estados In progress, Ready for review, Needs improvement, Finished, com fluxo configurável e responsável (Pro); histórico de versões por objeto (Pro); notas livres e pacote de notas com checklist WSTG; editor de imagem com tarja; verificação ortográfica; arquivamento cifrado (Pro); campos `is_retest`, `retest_status` (Open, Resolved, Partially Resolved, Changed, Accepted, New) e `retest_notes`; importação de Burp, ZAP, Nessus, Nmap, OpenVAS, Qualys e outros (Pro). `README` |
| **PwnDoc** | MIT | Ativo (clone de 13/11/2026) | Banco de vulnerabilidades reutilizável e multilíngue; botão "propor criação ou atualização" no banco a partir do achado; CVSS 3 e 4; auditoria de reteste com situação por achado (corrigido, não corrigido, parcial, não verificável) e visão lado a lado do original; revisão com número mínimo de aprovações e estados REVIEW e APPROVED; comentários com respostas; QA embutido (completude, links, legendas) e QA por IA; recuperação de rascunho local; backup cifrado. `README` |
| **PwnDoc-ng** | MIT | Fork ativo, sem versão publicada | Coedição em tempo real; referências entre achados; CVSS 3.1; importação de Nmap e Nessus; clonagem de auditoria; revisão com bloqueio de aprovação enquanto houver comentário aberto; propostas ao banco de vulnerabilidades a partir de campos revisados; interface em português do Brasil. `README` |
| **Ghostwriter** | BSD-3-Clause | Ativo (versão não confirmada) | Biblioteca de achados; relatórios DOCX por template Jinja2, mais XLSX, PPTX e JSON; registro de evidências; dados de cliente e projeto; oplog integrado a C2; rastreio de infraestrutura; API GraphQL. CVSS, revisão e controle de horas não confirmados na página lida (não verificado). `README` |
| **Dradis CE** | GPL-2.0 (não copiar) | Ativo (clone de 10/12/2026) | Um projeto por trabalho; estados Draft, Ready for Review, Published em issue e evidência; calculadoras CVSS, DREAD, MITRE, STRIDE; metodologias em quadros (há `board.rb`, `methodology.rb`); revisões com diff (`diffed_revision.rb`, `recoverable_revision.rb`); tags; comentários em linha; importação de cerca de 20 scanners e CSV genérico; funciona sem conectividade externa. `README` + nomes de arquivo |
| **Faraday** | GPL-3.0 (não copiar) | Ativo (clone de 27/11/2026) | Gestão de vulnerabilidades multiusuário; mais de 80 importadores; templates de vulnerabilidade; campos customizados; estados open, closed, re-opened, risk-accepted; CVSS 4 (presente no modelo); histórico de risco do workspace por 30 dias; painéis. `README` + nomes de estado |
| **Reconmap** | MIT (segundo a página atual; não verificado se mudou de licença) | Ativo | Projetos, catálogo de comandos, triagem automática de achados, relatórios Word, Markdown e HTML, importação de SARIF, CycloneDX, Nmap, testssl, Subfinder. `README` |
| **WriteHat** | AGPL-3.0 (não copiar) | Sem release | Banco de achados em grupos; montagem de relatório por componentes; CVSS 3.1 e DREAD; responsável e situação por seção; revisão aparece só como plano futuro. `README` |
| **Serpico** | BSD-3-Clause | Arquivado desde 09/04/2020 | Banco de achados compartilhado; templates Word editáveis; anexos. `README` |
| **AttackForge** | Comercial | Ativo | Suítes de teste pré-carregadas (OWASP, MITRE, OSSTMM) com casos de teste por projeto e evidência no caso; situação Passed, Failed, Remediated; vincular vulnerabilidade ao caso reprova o caso; mais de 2.500 templates de vulnerabilidade; CVSS 3.1 e 4.0; SLA por regra (ex.: Crítica em produção, 7 dias) com contagem regressiva; planos de remediação; rodadas de reteste com aba consolidada; pedido de reteste com nota de remediação obrigatória. `BUSCA` |
| **PlexTrac** | Comercial | Ativo | Biblioteca de conteúdo; reteste embutido; integração com Jira e ServiceNow; QA com comentários e controle de alterações; painéis; procedimentos reutilizáveis que reportam contra frameworks; agenda da equipe; ingestão de scanners com deduplicação. Versionamento, controle de horas e CVSS não descritos. Página oficial |

### 3.2 Funcionalidades por área, avaliadas para o EHT

Colunas: (a) o EHT já tem algo equivalente; (b) cabe num plugin do Caido sem servidor e sem rede; (c) valor para auditoria interna; (d) esforço P, M ou G.

| Área | Como as plataformas fazem | (a) No EHT 0.4.2 | (b) Cabe no plugin | (c) Valor | (d) |
|---|---|---|---|---|---|
| Biblioteca de vulnerabilidades | SysReptor, PwnDoc, Ghostwriter, Faraday, AttackForge, PlexTrac: modelo com título, descrição, impacto, recomendação, referências, CWE e CVSS sugerido; achado nasce do modelo e o auditor ajusta | Parcial. A base de conhecimento exporta JSON por trabalho; não há importação como modelo nem "nova vulnerabilidade a partir de modelo" | Sim. Modelos em arquivo JSON importável e exportável, guardados fora do isolamento por projeto (ver 6.1) ou empacotados como asset do plugin | Alto. Padroniza texto entre auditores e reduz retrabalho de redação | M |
| Reteste e acompanhamento | PwnDoc e SysReptor: projeto de reteste com situação por achado e texto de reteste. AttackForge: rodadas, SLA, plano de remediação | Não. Situações são Rascunho, Confirmada, Falso positivo, Rejeitada | Sim. Importar trabalho anterior como base, situação de reteste por vulnerabilidade, coleção do Replay montada das evidências, relatório de reteste | Muito alto. Auditoria interna acompanha plano de ação; reteste é rotina | M |
| Revisão em pares e aprovação | PwnDoc: mínimo de aprovações. SysReptor: estados e responsável por item, comentário por campo. Dradis: Draft, Ready for Review, Published | Parcial. Campo Revisor, rascunho e versão final, conferência pré-entrega, revisão de itens do SYNAPSE | Parcial. Sem servidor, o revisor recebe o JSON ou usa a instância compartilhada. Dá para ter comentários por campo e estado por item, com exportação de "pacote de revisão" e retorno | Alto | M |
| Versionamento do relatório | SysReptor: versões por objeto e por ação (Pro). Dradis: revisões com diff | Parcial. Situação do relatório; registro de alterações só para o SYNAPSE (`agent_changes`) | Sim. A cada "Marcar como versão final", gravar snapshot com número, data, autor e SHA-256; tela de diferenças entre versões | Alto. Rastreabilidade do que foi entregue | M |
| Métricas e painel | Faraday, PlexTrac: painéis por criticidade, situação, ativo e tempo | Parcial. Cobertura por categoria | Sim | Médio | P |
| Matriz de cobertura | AttackForge: casos de teste por projeto, aprovados e reprovados. SysReptor: checklist WSTG em notas | Parcial. Cobertura por categoria e situação por item; sem cruzamento com endpoint | Sim. Matriz endpoint × categoria WSTG a partir dos vínculos existentes | Alto. Mostra onde não houve teste | M |
| Controle de tempo e esforço | PlexTrac: agenda da equipe. Ghostwriter: projetos e designações (não verificado). Nenhuma lida registra horas de forma clara | Não | Sim. Lançamento manual por dia e, de forma passiva, janela de teste tirada do histórico (primeira e última requisição por dia nos hosts do escopo) | Médio. A janela de teste comprova execução dentro do período autorizado | P |
| Gestão de evidências | SysReptor: arquivamento cifrado, tarja em imagem. Dradis: evidência com estado de QA | Parcial. SHA-256 do texto sanitizado, `SHA256SUMS.txt` no ZIP, autoria, original só no banco local | Parcial. Sem carimbo de tempo de terceiro (exige rede). Cabe: SHA-256 do bruto na captura, ID e `createdAt` da requisição no Caido, encadeamento de hashes, registro só de inclusão, evidência de imagem com tarja | Alto | P a M |
| CWE, CVSS 4.0 e frameworks | SysReptor, PwnDoc, Faraday, AttackForge: CVSS 3.1 e 4.0. AttackForge: CWE e CAPEC. PlexTrac: frameworks | Parcial. CWE em texto livre, CVSS 3.1 calculado, OWASP Top 10:2025 e API Top 10:2023 | Sim. Catálogo CWE embarcado; calculadora CVSS 4.0 escrita a partir da especificação; mapeamento para ASVS 5.0 (CC BY-SA 4.0) | Alto | M |
| Recorrência entre trabalhos | Faraday e PlexTrac: deduplicação e histórico por ativo | Parcial. Base de conhecimento por trabalho, em arquivos soltos | Sim. Importar arquivos de base de conhecimento de trabalhos anteriores e comparar por sistema, CWE, endpoint e título normalizado | Alto. Recorrência é indicador de auditoria | M |
| Importação de scanners | Dradis, Faraday, SysReptor: Burp, ZAP, Nessus, Nmap e outros | Só OpenAPI. Findings nativos do Caido não são lidos | Sim, com parser no frontend: Findings do Caido via GraphQL (P), SARIF e JSON do ZAP (M cada), XML de issues do Burp (M) | Médio. O EHT é manual; varredura é complemento | M |
| Colaboração | PwnDoc-ng e SysReptor: coedição em tempo real | Exporta e importa o trabalho; alerta de edição concorrente | Parcial. A instância compartilhada do Caido (0.53) dá base única; o plugin ainda grava `auditor_name` por instalação | Médio | G |
| QA automático do texto | PwnDoc: QA embutido de completude, links e legendas | Parcial. Conferência pré-entrega cobre completude | Sim. Regras de redação do guia do projeto: caixa alta, exclamação, termos proibidos, campos repetidos entre achados, CVSS incoerente | Médio | P |
| SLA e plano de ação | AttackForge: SLA por regra e plano de remediação | Não | Sim. Prazo por criticidade, área responsável e data de compromisso, exportados na planilha | Alto para auditoria interna, se o processo do banco pedir (não verificado) | P |

### 3.3 Metodologias e versões

| Metodologia | Versão estável | Em desenvolvimento | Licença | Observação para o EHT |
|---|---|---|---|---|
| OWASP WSTG | v4.2, de 03/12/2020 (marcada Latest no GitHub). Pré-release `20230928` | 5.0. O `checklist.json` do `master` (clone de 09/12/2026) tem 134 testes em 13 categorias, contra 97 da v4.2 usados no catálogo do EHT. Novas categorias: API Testing (`WSTG-APIT-01` a `10`) e WebAssembly Testing (`WSTG-WASM-01` a `06`). O README diz que os identificadores `WSTG-<categoria>-<número>` não mudam e que links `latest` vão quebrar | CC BY-SA 4.0 | Os 10 itens de API próprios do EHT podem ser mapeados para `WSTG-APIT-*` quando a 5.0 sair. Citar sempre link versionado (`v42`) |
| OWASP ASVS | 5.0.0, de 30/05/2025. Sem 5.0.x | "Bleeding edge" gerado em 08/12/2026, instável | CC BY-SA 4.0 | O repositório traz CSV e JSON da 5.0.0 com nível L1 a L3 por requisito (cerca de 345 linhas), mapeamento 4.0.3 para 5.0.0 e mapeamento para NIST 800-63B. O mapeamento CWE existe só para a versão "be" (`v5.0.be_cwe_mapping.json`) |
| OWASP API Security Top 10 | 2023 | Nenhuma edição nova anunciada na página oficial | CC BY-SA 4.0 | Já usado pelo EHT |
| OWASP Top 10 | 2025 | | CC BY-SA 4.0 | Já usado pelo EHT |
| OWASP MASVS | v2.1.0, de 18/01/2024 (data inferida pela ordem de releases; o GitHub mostra só dia e mês). Adiciona MASVS-PRIVACY e formato CycloneDX | | CC BY-SA 4.0 (`License.md` local; não aberto) | Base para a checklist Mobile marcada "em construção" |
| PTES | Publicação de 2014, sem versão nova conhecida (não verificado; site sem resposta em 21/12/2026) | | Não verificado | Útil só como estrutura de fases (pré-engajamento, coleta, modelagem de ameaça, análise de vulnerabilidade, exploração, pós-exploração, relatório) |
| CVSS | 4.0 da FIRST, publicada em 01/11/2023 (data não confirmada na página lida). Grupos Base, Threat, Environmental, Supplemental; nomenclatura CVSS-B, CVSS-BT, CVSS-BE, CVSS-BTE | | Especificação da FIRST (termos de uso não lidos). Calculadora de referência da Red Hat em BSD-2-Clause | O EHT calcula 3.1. A 4.0 exige a tabela de macrovetores da especificação |
| Checklist em planilha | WSTG `checklists/checklist.xlsx` e `WSTG-Checklist_v4.2.xlsx` (abas Testing Checklist, Summary Findings, Risk Assessment Calculator, References) | | CC BY-SA 4.0 | Tem calculadora de risco OWASP (probabilidade × impacto). Ideia para criticidade de achado sem CVSS |
| OWASP Testing Checklist (tanprathan) | Sem data visível. README diz que é baseado no "Testing Guide v5" | | CC BY 4.0 | Mesma estrutura de planilha com calculadora de risco e resumo de achados |

---

## 4. Ideias mais promissoras, em ordem

Critério: valor para a auditoria interna, encaixe nas restrições do Caido 0.60.0 no Windows e esforço. As que dependem de dado nativo do Caido foram priorizadas quando evitam duplicar algo que o Caido já faz.

| # | Ideia | Por que nesta posição | Origem | (d) |
|---|---|---|---|---|
| 1 | **Reteste de trabalho anterior.** Importar o JSON do trabalho original como base do reteste; cada vulnerabilidade ganha situação de reteste (Corrigida, Não corrigida, Corrigida em parte, Não verificável) e texto do reteste ao lado do original; coleção "Reteste - <trabalho>" no Replay montada das evidências; relatório de reteste com a tabela antes e depois | Rotina da auditoria interna e hoje não tem suporte. Usa coisas que já existem: importação de trabalho, Replay, geradores de relatório | PwnDoc (MIT), SysReptor (só ideia), AttackForge | M |
| 2 | **Biblioteca de modelos de vulnerabilidade.** Modelos com título, descrição, impacto, recomendação, CWE, OWASP e vetor CVSS sugerido. "Nova vulnerabilidade a partir de modelo" e "Salvar como modelo". Importação e exportação em JSON para a equipe compartilhar a mesma base | Padroniza a redação em pt-BR, que é regra do projeto, e acelera o fechamento. Sem servidor, o arquivo JSON circula como já circula a base de conhecimento | SysReptor, PwnDoc, Ghostwriter | M |
| 3 | **Espelho completo nos Findings do Caido e caixa de entrada.** Atualizar o finding nativo quando a vulnerabilidade muda (`updateFinding`), esconder quando vira Falso positivo ou Rejeitada (`hidden`), e listar findings de outros reporters para converter em vulnerabilidade | Usa o recurso nativo em vez de duplicar. Hoje o espelho fica desatualizado depois da primeira gravação | Caido GQL, R13 | P |
| 4 | **Versões do relatório.** Cada "Marcar como versão final" grava um snapshot numerado com data, autor e SHA-256, e o manifesto do ZIP passa a citar o número da versão. Tela de diferenças entre versões | Responde à pergunta "o que foi entregue e quando" numa revisão posterior da auditoria. O registro só de inclusão já existe para o SYNAPSE e pode ser reaproveitado | SysReptor, Dradis | M |
| 5 | **Cadeia de custódia da evidência.** Na captura, gravar SHA-256 do texto bruto, ID da requisição e `createdAt` do Caido, e o hash da evidência anterior (encadeamento). Registro só de inclusão de criação, alteração de legenda e remoção. O manifesto do ZIP leva o hash final da cadeia | Fortalece a integridade sem depender de carimbo de tempo externo, que a regra de rede proíbe | Prática de perícia; nenhuma plataforma lida faz igual | P |
| 6 | **CVSS 4.0 ao lado do 3.1.** Campo de vetor 4.0 com nota calculada, CVSS-B por padrão, e regra de coerência com a criticidade igual à atual | Mercado e plataformas já oferecem 3.1 e 4.0. Implementar a partir da especificação; a calculadora da Red Hat (BSD-2) pode servir de referência com atribuição | FIRST, SysReptor, PwnDoc, Faraday | M |
| 7 | **Catálogo CWE embarcado e mapeamento ASVS 5.0.** Seletor de CWE com nome em vez de texto livre; para cada item da checklist, requisitos ASVS 5.0 relacionados e nível L1 a L3 | Reduz erro de digitação e dá ao relatório a referência de controle que a área dona do sistema usa. ASVS tem CSV pronto em CC BY-SA 4.0; o catálogo CWE da MITRE tem termos de uso próprios (não verificado) | ASVS 5.0, AttackForge | M |
| 8 | **Matriz de cobertura endpoint × categoria WSTG.** A partir dos vínculos que já existem entre endpoint, evidência, item e vulnerabilidade. Célula vazia em endpoint autorizado vira aviso na conferência pré-entrega | Mostra onde não houve teste, que é a primeira pergunta de quem revisa um EHT | AttackForge, R13 | M |
| 9 | **Troca de perfil com ambiente e Match & Replace do Caido.** O plugin cria, desligados, um ambiente com uma variável `SECRET` por perfil e uma coleção de regras que usa `{{perfil_x_token}}`. O auditor preenche o valor no Caido. A evidência registra qual regra estava ativa | Ataca teste de autorização sem o plugin guardar credencial. Só ficou possível com a 0.60.0 | Caido 0.60.0 | M |
| 10 | **Recorrência entre trabalhos.** Importar arquivos de base de conhecimento de trabalhos anteriores do mesmo sistema e marcar vulnerabilidade repetida (mesmo CWE e endpoint, ou título parecido). A planilha e o Word ganham a coluna "Recorrente" | Recorrência é indicador que a auditoria interna reporta. O formato do arquivo já existe e é estável | Faraday, PlexTrac | M |
| 11 | **Consulta HTTPQL de partida por item da checklist e filtros `eht-`.** Cada item ganha "Ver no histórico", que aplica a consulta no HTTP History ou Search com o escopo do trabalho | Liga a checklist ao tráfego com recurso nativo. HTTPQL ganhou cabeçalho e corpo na 0.58 | Caido, R13 | P |
| 12 | **Janela de teste e esforço.** Tirar do histórico, por dia, a primeira e a última requisição nos hosts do escopo e o total. Lançamento manual de horas opcional. Sai no relatório como período efetivo de execução | Comprova que o teste ficou dentro do período autorizado. Leitura passiva e barata, usa a sincronização que já existe | Ideia própria; PlexTrac só agenda | P |
| 13 | **Cor nas linhas do HTTP History.** Ao salvar na fila ou capturar evidência, pintar a linha (`updateRequestMetadata`). Opção para desligar | Marca visual nativa no lugar onde o auditor trabalha. Tags e anotações não existem no 0.60.0 | Caido GQL | P |
| 14 | **Revisão com comentários por campo.** Estados por vulnerabilidade (Em andamento, Pronta para revisão, Precisa ajuste, Aprovada), comentário do revisor por campo e exportação de um arquivo de revisão que o auditor importa | Formaliza a revisão que hoje acontece fora do plugin. Cabe sem servidor; ganha força com instância compartilhada | PwnDoc, SysReptor, Dradis | M |
| 15 | **Evidência de imagem com tarja.** Colar captura de tela, cobrir trechos no próprio plugin (canvas), gravar só a versão com tarja e o SHA-256 | Fluxos de tela e regra de negócio são difíceis de provar só com HTTP. Hoje a evidência é só texto | SysReptor (só ideia) | M |

Ficam fora do topo: importação de scanners (útil, mas o EHT é manual; começar pela caixa de entrada da ideia 3), SLA e plano de ação (depende de o processo do banco exigir, não verificado), QA de redação (pequeno, pode entrar junto com a ideia 2), workflows empacotados no zip (dependem de teste de instalação no Windows), coedição em tempo real (exige servidor).

---

## 5. Lacunas

1. **Instalação de workflow por pacote local.** O manifesto e o `@caido-community/dev` aceitam `kind: "workflow"`, mas não testamos se o Caido 0.60.0 no Windows instala e liga o workflow vindo de zip local. Precisa de um spike.
2. **Servidor OOB do Caido 0.60.0.** Não confirmamos se o hostname OOB depende de infraestrutura do Caido na internet. Até confirmar, tratar como rede externa.
3. **`updateFinding` e `updateRequestMetadata` em runtime.** Os tipos existem no GraphQL, mas o comportamento no 0.60.0 (permissão do plugin, efeito imediato na tela) não foi testado.
4. **Instância compartilhada.** A 0.53 fala em vários usuários na mesma instância. Não verificamos se o plano do banco permite, nem como o plugin separa autores quando dois auditores usam a mesma instância (`auditor_name` é por instalação).
5. **Exportação de tráfego.** "Exportar linhas atuais" é recurso pago. Não sabemos o plano contratado.
6. **AttackForge.** Informações vieram de resumo de busca. A página de recursos deu 404.
7. **Ghostwriter.** CVSS, revisão e controle de horas não confirmados.
8. **PTES.** Site sem resposta. Versão e licença não verificadas.
9. **MASVS.** Ano da v2.1.0 inferido; licença local não aberta.
10. **CVSS 4.0.** Data de publicação e termos de uso da tabela de macrovetores não lidos na página da FIRST.
11. **Catálogo CWE da MITRE.** Termos de uso para embarcar a lista não lidos.
12. **WSTG 5.0.** Sem data de lançamento. O `checklist.json` do `master` pode mudar antes da versão estável.
13. **Processo interno do banco.** Não sabemos se a auditoria exige SLA, plano de ação ou número mínimo de revisores. Isso muda a ordem das ideias 10, 14 e do SLA.

## 6. Riscos de projeto ligados às ideias

1. **Biblioteca de modelos e isolamento por projeto.** A regra do `AGENTS.md` manda isolar o SQLite por `caido_project_id`. Modelos não são dado do trabalho. Opções: tabela sem projeto, com decisão registrada; `sdk.kv` (FE e BE `kv.d.ts`); ou arquivo JSON empacotado como asset e importado. Decidir antes de codificar.
2. **Escrita na configuração do Caido.** Filtros, regras de Match & Replace, ambientes, coleções, workflows e cores ficam visíveis fora do plugin. Criar só com confirmação, com prefixo `eht-` ou "EHT - ", e oferecer limpeza.
3. **Credenciais de perfil.** Na ideia 9, o valor fica só no ambiente do Caido, como `SECRET`. O plugin nunca lê, exporta nem envia ao SYNAPSE. O backup nativo do projeto pode levar o segredo (a 0.55.2 corrigiu importação de backup com segredo); avisar o auditor.
4. **Revisão sem servidor.** Arquivo de revisão que vai e volta precisa de identificador de versão do trabalho, para não aplicar comentário em versão errada.
5. **Workflow passivo.** Roda sobre todo o tráfego. Manter regras simples, restritas ao escopo, e medir antes, pelo mesmo motivo do `caido#2211`.
6. **Licenças.** SysReptor, Dradis, Faraday e WriteHat: só a ideia. PwnDoc, PwnDoc-ng, Reconmap (MIT), Ghostwriter e Serpico (BSD-3) e a calculadora CVSS 4.0 da Red Hat (BSD-2) permitem reaproveitar código com atribuição, mas a escrita própria continua preferível. Conteúdo OWASP (WSTG, ASVS, MASVS, Top 10) é CC BY-SA 4.0: o catálogo derivado precisa manter atribuição e a mesma licença.
