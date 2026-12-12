# R13 — Novas funcionalidades: análise de JavaScript, interatividade e ideias de outras bancadas

**Data:** 11/12/2026
**Escopo:** pesquisa de funcionalidades candidatas. Nenhum código foi alterado.
**Base já existente (não repetida aqui):** inventário de endpoints com classes de escopo, fila de requisições, evidências sanitizadas, checklist de 107 itens, achados com Excel/Word/HTML, importação OpenAPI, leitura passiva de JavaScript (`jsextract.ts` e `jsWorker.ts`), sincronização do escopo declarado com o escopo do Caido, perfis de acesso declarados, matriz de cobertura por categoria, menu de contexto (fila e evidência), aba "EHT" nas respostas do HTTP History e do Replay, e exportação para o SYNAPSE.

## Como ler as marcas de verificação

| Marca | Significado |
|---|---|
| `TIPOS 0.60.0` | Conferido nos arquivos `.d.ts` de `@caido/sdk-frontend@0.60.0`, `@caido/sdk-backend@0.60.0` e `@caido/quickjs-types` instalados em `plugin/node_modules`. É a fonte mais confiável para a versão homologada. |
| `DOC` | Conferido em developer.caido.io ou docs.caido.io em 11/12/2026. A documentação não traz número de versão; pode descrever versão mais nova. |
| `README` | Afirmação do autor no README do projeto. Não executamos o projeto. |
| `INFERIDO` | Dedução nossa. Precisa de spike antes de virar compromisso. |

---

## 1. Resumo

1. O SDK 0.60.0 oferece mais pontos de integração do que o plugin usa hoje. Os mais úteis e ainda não usados são: criar sessão no Replay a partir de uma requisição, botões na barra do Replay, área no rodapé do Caido, contador na barra lateral, paleta de comandos com tela própria, atalhos de teclado, filtros HTTPQL salvos e indicadores no Sitemap. Tudo está nos tipos 0.60.0.
2. Na análise de JavaScript, o maior ganho está em três frentes passivas: sinks de DOM e listeners de `postMessage`, reconstrução de código a partir de source maps que já passaram pelo proxy, e rotas de SPA e chunks citados mas não carregados. Nenhuma delas exige rede.
3. Das bancadas de auditoria, as ideias que cabem nas restrições são: inventário de parâmetros do histórico, matriz de autorização passiva por perfil, comparação de respostas entre perfis, marcador "desde aqui" e canário passivo via HTTPQL.
4. O teste ativo de autorização no estilo Autorize gera tráfego a partir do plugin, pelo `sdk.requests.send` do Caido. Não é rede externa. O responsável é da auditoria interna de segurança da informação e testa com autorização explícita, então o teste ativo está liberado dentro do escopo declarado (decisão de 11/12/2026, abaixo).
5. Vários projetos de referência têm licença GPL, AGPL ou nenhuma licença detectada. Deles aproveitamos só a ideia descrita, nunca código ou listas de regex.

---

## 2. Pontos de integração do SDK 0.60.0 (verificados nos tipos)

| Ponto | API em 0.60.0 | Uso hoje | Observação |
|---|---|---|---|
| Comandos | `sdk.commands.register(id, { name, run, group?, when? })` | Sim (2 comandos) | `when` controla quando o comando e seus atalhos ficam ativos. `TIPOS 0.60.0`, `DOC`. |
| Paleta de comandos | `sdk.commandPalette.register(commandId)` e `pushView({ type: "Custom", definition })` | Não | `pushView` abre uma tela própria dentro da paleta, boa para um seletor de item WSTG. `TIPOS 0.60.0`. |
| Atalhos | `sdk.shortcuts.register(commandId, keys[])` | Não | Teclas no formato `KeyboardEvent.key`. A doc pede para evitar conflito com atalhos do Caido. Não há API para o usuário remapear: o plugin precisa de tela própria para isso. `TIPOS 0.60.0`, `DOC`. |
| Menu de contexto | `sdk.menu.registerItem({ type: "RequestRow" \| "Request" \| "Response" \| "Settings", ... })` | Sim | O tipo `Settings` cria entrada na tela de configurações do Caido. `TIPOS 0.60.0`. |
| Replay | `createSession({ type: "ID", id } \| { type: "Raw", raw, connectionInfo }, collectionId?)`, `openTab`, `renameSession`, `createCollection`, `moveSession`, `sendRequest(sessionId, { background? })`, `getSelectedExchange`, `addSessionIndicator`, `addCollectionIndicator`, `addToSlot` | Só a aba de resposta | Slots: `session-toolbar-primary`, `session-toolbar-secondary`, `topbar`. `TIPOS 0.60.0`. A doc mostra `sendRequest(requestId)`; os tipos 0.60.0 pedem `sessionId`. Vale o tipo. |
| Rodapé | `sdk.footer.addToSlot("footer-primary" \| "footer-secondary", ...)` | Não | Conteúdo sempre visível. `TIPOS 0.60.0`, `DOC`. |
| Barra lateral | `SidebarItem.setCount(n)` | Não | Contador numérico no item do plugin. `TIPOS 0.60.0`. |
| HTTP History | `setQuery`, `getQuery`, `scrollTo(id)`, `addToSlot("toolbar-primary")`, `addRequestEditorExtension`, `addResponseEditorExtension` | Só a aba de resposta | Continua sem coluna ou badge por linha. A única marca por linha é a cor via GraphQL (ver R01). `TIPOS 0.60.0`. |
| Search | `setQuery`, `scrollTo`, `addToSlot`, view modes | Não | `TIPOS 0.60.0`. |
| Sitemap | `getTreeEntries`, `getChildren`, `addEntryIndicator`, view modes | Não | Indicador visual por nó da árvore. `TIPOS 0.60.0`. |
| Automate | `getSessions`, `getEntries`, `addEntryIndicator`, view modes | Não | Somente leitura de sessões e entradas. `TIPOS 0.60.0`. |
| Findings (frontend) | `createFinding(requestId, { title, description?, reporter, dedupeKey? })`, view modes | Não (o backend já cria) | `TIPOS 0.60.0`. |
| Findings (backend) | `create`, `get`, `exists`, evento `onFindingCreated` | Só `create` | `onFindingCreated` permite receber achados de outros plugins. `TIPOS 0.60.0`. |
| Filtros salvos | `sdk.filters.getAll/create/update/delete`, `getCurrentFilter` | Não | Cada filtro tem `name`, `alias` e `query` HTTPQL. Gravam na configuração do usuário. `TIPOS 0.60.0`. |
| Escopos | `sdk.scopes.*` | Sim | Já sincroniza o escopo declarado. |
| Match & Replace | `sdk.matchReplace.createRule/toggleRule/...` | Não | Permitiria trocar credenciais por perfil no tráfego manual. Altera tráfego: ver riscos. `TIPOS 0.60.0`. |
| Ambiente | `sdk.env.getVar/getVars` (frontend), `setVar` (backend) | Não | `TIPOS 0.60.0`. |
| Contexto da janela | `sdk.window.getContext()` e `onContextChange` | Não | Informa a página ativa e a seleção. `TIPOS 0.60.0`. |
| WebSocket | `sdk.websocket.addMessageViewMode`, `replay.addWebsocketMessageViewMode` | Não | `TIPOS 0.60.0`. |
| Configurações | `sdk.settings.addToSlot` | Não | `TIPOS 0.60.0`. |
| IA e OOB | `sdk.ai.*`, `sdk.oob.*` | Não | Existem, mas dependem de provedores e servidores externos. Fora da política. `TIPOS 0.60.0` + `INFERIDO` quanto ao destino. |

HTTPQL tem os campos `req.raw`, `resp.raw`, `req.body`, `resp.body`, `row.id`, `source` e operadores `cont`, `like`, `regex`, `gt` e outros (`DOC`, docs.caido.io/reference/httpql). Isso permite buscar texto no histórico sem ler corpos no plugin.

---

## 3. Tabela de funcionalidades candidatas

Esforço: **S** até 3 dias, **M** até 2 semanas, **L** acima disso. Estimativas para uma pessoa que já conhece o código.

### 3.1 Análise de JavaScript

| Funcionalidade | O que resolve | Referência e licença | Viabilidade no Caido 0.60.0 | Esforço |
|---|---|---|---|---|
| Sinks de DOM e listeners de `postMessage` | Aponta trechos com `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, `setTimeout` com string, `location` atribuído, `v-html`, `dangerouslySetInnerHTML` e `addEventListener("message")` sem checagem de origem. Liga direto aos itens de teste do lado cliente (DOM XSS, execução de JavaScript, web messaging). | JS Analyzer (MIT, cita "security sinks", `README`); DOMLogger++ faz isso em tempo de execução (GPL-3.0, só ideia). | Viável. Regex lineares próprias no `jsextract.ts`, mesmo padrão atual. Sem rede. `INFERIDO`. | S |
| Reconstrução por source map | Mostra a árvore original de arquivos e o código antes da minificação. O auditor lê rotas, regras de permissão no cliente e comentários. | DefMiner (MIT, `README`: só mapas que já passaram pelo proxy, sem buscar nada); JS Miner (Apache-2.0, também tenta adivinhar `.map`, que é ativo); sourcemapper (BSD-3); jxscout (GPL-3.0, só ideia). | Viável para mapas inline (`data:` em base64) e para `.map` presentes no histórico. O navegador só baixa `.map` com DevTools aberto, então a cobertura é parcial. Parse de JSON e leitura de `sources` e `sourcesContent`. Processar no `jsWorker`, em lotes, por causa do `caido#2211`. `INFERIDO`. | M |
| Pacotes internos citados (indício de dependency confusion) | Lista nomes de pacotes com escopo privado vistos em caminhos `node_modules/@empresa/...` dos source maps. | JS Miner (Apache-2.0) confirma no registro npm, o que exige rede. | Viável só a listagem. A verificação no registro fica para o auditor, fora do plugin. Depende do item anterior. `INFERIDO`. | S |
| Rotas de SPA e chunks não carregados | Extrai rotas de cliente (configuração de rotas de Angular e React Router, `_buildManifest.js` do Next.js) e o mapa de chunks do webpack e do Vite. Mostra quais chunks foram citados e nunca apareceram no histórico. O auditor navega até eles. | jxscout (GPL-3.0) busca chunks ativamente, só ideia; Next.js Actions Analyzer (MIT) para o caso Next. | Viável em modo passivo. Não buscar chunks: só listar e cruzar com o histórico via HTTPQL. Formatos dos bundlers mudam entre versões. `INFERIDO`. | M |
| Nomes de parâmetros no JavaScript | Coleta chaves usadas em corpos de `fetch` e `axios`, `URLSearchParams.append`, nomes de query string em URLs montadas por concatenação. Alimenta o inventário de parâmetros (3.3). | jsluice (MIT) entende concatenação e devolve `queryParams` e `bodyParams` (`README`); xnLinkFinder e GAP (sem LICENSE detectada, só ideia). | Viável com regex simples. Sem AST, a precisão fica abaixo do jsluice. Bibliotecas de AST em JS puro (por exemplo `acorn`, MIT) rodariam no frontend, mas aumentam o pacote. `INFERIDO`. | M |
| Versão de bibliotecas e vulnerabilidades conhecidas | Identifica jQuery, Angular, Lodash e outras com versão e CVE conhecido. Gera achado de componente desatualizado. | retire.js (Apache-2.0, inclusive a base `jsrepository.json`); RetireJS Scanner para Caido (MIT, `README`, cria achado nativo). | Viável com cópia da base embarcada em `assets/`, atualizada a cada versão do plugin. Exige aviso de atribuição Apache-2.0. A base envelhece entre versões. Alternativa sem esforço: usar o plugin RetireJS e importar seus achados (3.2). `INFERIDO`. | M |
| Diferença entre versões do mesmo JavaScript | Detecta quando o mesmo caminho passa a servir conteúdo com outro hash. Mostra endpoints e segredos que entraram ou saíram. Útil em reteste. | DefMiner (MIT) guarda por hash de conteúdo (`README`). | Viável. Já calculamos hash no `jsWorker`. Comparar conjuntos de achados, não o texto inteiro. `INFERIDO`. | S |
| Operações GraphQL no cliente | Extrai `query`, `mutation` e `subscription` nomeadas em literais `gql` e hashes de persisted queries. Mostra operações que o histórico ainda não exercitou. | InQL (Apache-2.0) e GraphQL Analyzer (MIT) trabalham com o schema. | Viável com regex sobre literais de template. Precisão média em código minificado. `INFERIDO`. | M |
| Feature flags e chaves de configuração | Lista nomes de flags (`isEnabled("x")`, objetos `featureFlags`, `enable_*`) e chaves públicas de serviços de flag. Indica funcionalidade escondida para testar lógica de negócio. | Ideia geral de várias ferramentas; sem código de referência necessário. | Viável. Lista curta de padrões próprios. Gera ruído; mostrar como indício, não como achado. `INFERIDO`. | S |
| Análise retroativa por HTTPQL | Analisa JavaScript que chegou por Replay, Automate ou antes da instalação. O gancho de interceptação não vê esse tráfego. | DefMiner (MIT, `README`) e JS Secrets (MIT, `README`) oferecem "rescan". | Viável com `sdk.requests.query().filter(...)` paginado, já validado no projeto. Verificar se o `jsWorker` atual já cobre esse caso. `INFERIDO`. | S |

### 3.2 Interatividade e uso diário no Caido

| Funcionalidade | O que resolve | Referência e licença | Viabilidade no Caido 0.60.0 | Esforço |
|---|---|---|---|---|
| Enviar ao Replay a partir da fila e do achado | Um clique abre a requisição no Replay, numa coleção do trabalho, com nome que traz o item WSTG. Evita copiar e colar. | Stash (MIT, `README`: "send to Replay"); ReDocs (MIT). | Viável: `replay.createCollection`, `createSession({ type: "ID", id })`, `renameSession`, `openTab`. `TIPOS 0.60.0`. | S |
| Botão "Salvar como evidência" na barra do Replay | Captura a troca selecionada no Replay como evidência do item WSTG em teste, sem sair da tela. | Padrão de slots da doc Caido. | Viável: `replay.addToSlot("session-toolbar-primary", { type: "Command", ... })` e `replay.getSelectedExchange()`. `TIPOS 0.60.0`. | S |
| Indicador nas sessões do Replay | Marca sessões ligadas a achado ou evidência. O auditor sabe o que já foi documentado. | API nativa. | Viável: `addSessionIndicator`, `addCollectionIndicator`. `TIPOS 0.60.0`. | S |
| Paleta de comandos e atalhos | Comandos "Abrir EHT Workbench", "Ir para item WSTG…" (seletor dentro da paleta), "Marcar item como testado", "Capturar evidência", "Enviar à fila". Atalhos com `Control` e `Shift`, com tela própria para remapear. | Stash (MIT, `Alt+Shift+S`); Quick Highlight (MIT, tela de remapeamento). | Viável: `commandPalette.register`, `pushView`, `shortcuts.register`. `TIPOS 0.60.0`, `DOC`. | S |
| Mais itens no menu de contexto | "Vincular a item WSTG…", "Abrir no Replay do trabalho", "Comparar com…". | Padrão já usado no plugin. | Viável. `TIPOS 0.60.0`. | S |
| Progresso no rodapé e contador na barra lateral | Mostra "WSTG 34/107 · 3 achados · fila 12" em qualquer tela do Caido. Clique leva ao plugin. | API nativa. | Viável: `footer.addToSlot`, `SidebarItem.setCount`. Manter texto curto. `TIPOS 0.60.0`. | S |
| Aba "EHT" em mais páginas | Mostra vínculos da requisição também em Sitemap, Search, Findings, Automate e Intercept. | API nativa. | Viável. Registro estático em `init()`, sem `unregister` (ver R01). `TIPOS 0.60.0`. | S |
| Filtros HTTPQL do trabalho | Cria, sob demanda, filtros salvos com prefixo `eht-`: escopo declarado, JavaScript, autenticação, ainda não triados. Botão na barra do HTTP History aplica o filtro. | Logger++ (AGPL-3.0, só ideia); NewRequests (MIT). | Viável: `filters.create`, `httpHistory.setQuery`, `httpHistory.addToSlot("toolbar-primary")`. Grava na configuração do usuário; criar só com confirmação. `TIPOS 0.60.0`. | S |
| Entrada do plugin nas configurações do Caido | Acesso às preferências do EHT pela tela padrão de configurações. | API nativa. | Viável: `menu.registerItem({ type: "Settings" })` ou `settings.addToSlot`. `TIPOS 0.60.0`. | S |
| Caixa de entrada de achados nativos | Recebe achados criados por outros plugins aprovados (RetireJS, CSP Auditor, Scanner) e pelo próprio Caido. O auditor aceita ou descarta e vincula ao checklist. | RetireJS Scanner (MIT) e CSP Auditor (MIT) criam achados nativos (`README`). | Viável: evento `onFindingCreated` no backend e consulta GraphQL para os já existentes. Depende de quais plugins o banco homologar. `TIPOS 0.60.0`. | M |
| Indicadores no Sitemap | Marca nós com achado ou com item testado. | API nativa. | Viável: `sitemap.addEntryIndicator`. Exige mapear IDs da árvore para endpoints normalizados. `TIPOS 0.60.0` + `INFERIDO` quanto ao mapeamento. | M |
| Destaque no editor de requisição | Realça parâmetros já testados ou marcados como sensíveis no editor nativo. | API nativa (extensão CodeMirror). | Viável: `addRequestEditorExtension`. Risco de desempenho em requisições grandes. `TIPOS 0.60.0`. | M |
| Leitura de resultados do Automate | Resume uma sessão do Automate (códigos, tamanhos) como evidência de teste de força bruta ou fuzzing. | API nativa. | Viável: `automate.getSessions`, `getEntries`. Somente leitura. `TIPOS 0.60.0`. | M |
| Evidência de mensagem WebSocket | Captura mensagens WebSocket como evidência. | API nativa. | Viável: `websocket.addMessageViewMode`. `TIPOS 0.60.0`. | M |

### 3.3 Ideias de outras bancadas de auditoria

| Funcionalidade | O que resolve | Referência e licença | Viabilidade no Caido 0.60.0 | Esforço |
|---|---|---|---|---|
| Inventário de parâmetros do histórico | Tabela de parâmetros por endpoint e local (query, JSON, formulário, cookie, cabeçalho, caminho), com tipo de valor e marcas: autorização (`user_id`, `org_id`), redirecionamento (`next`, `redirect_uri`), arquivo (`path`, `template`), sensível. Cada marca sugere o item WSTG correspondente. | Param Logger (MIT, `README`); GAP (sem LICENSE detectada, só ideia); Param Miner (licença não identificada pelo GitHub, só ideia). | Viável. Reaproveita o sync paginado do inventário de endpoints. Guardar só nomes e tipo, não valores. `INFERIDO`. | M |
| Matriz de autorização passiva por perfil | Para cada endpoint normalizado, mostra o que cada perfil declarado recebeu no histórico (código, tamanho). Destaca quando um perfil sem permissão teve resposta igual à de um perfil com permissão. Não envia nada. | AuthMatrix (MIT); Autorize para Caido (MIT); Autorize original (sem LICENSE detectada, só ideia). | Viável. O perfil é identificado por impressão do cookie ou do `Authorization` (hash, nunca o valor). Depende de o auditor navegar com cada perfil. `INFERIDO`. | M |
| Comparação de respostas entre perfis | Diferença lado a lado entre duas respostas, com opção de ignorar espaços e campos voláteis. Resultado vira evidência. | Compare (MIT, `README`). | Viável no frontend. Algoritmo de diff próprio ou biblioteca MIT/BSD embarcada. Para corpos grandes, rodar fora da thread principal. `INFERIDO`. | M |
| Mapa de calor endpoint × categoria WSTG | Mostra quais endpoints têm evidência ou achado em cada categoria. Revela áreas sem teste. | Ideia recorrente em bancadas de auditoria; a matriz atual é só por categoria. | Viável a partir dos vínculos que já existem entre evidência, achado e endpoint. Cores só do Design System BV. `INFERIDO`. | M |
| Marcador "desde aqui" | Um atalho grava o maior `row.id` atual. Depois aplica `row.id.gt:N` no HTTP History para ver só o que um passo de teste gerou. Ajuda a montar a evidência de um fluxo. | NewRequests (MIT, `README`). | Viável: HTTPQL `row.id` (`DOC`) e `httpHistory.setQuery` (`TIPOS 0.60.0`). | S |
| Canário passivo | Gera um valor único, o auditor injeta onde quiser. O plugin procura o valor no histórico com HTTPQL (`resp.raw.cont:"..."`) e avisa onde reapareceu. Ajuda em XSS armazenado e vazamento entre usuários. | Resurface (MIT, `README`; tem webhook, que não usaremos). | Viável. A busca roda no Caido via HTTPQL, sem ler corpos no gancho. Consulta periódica leve ou por botão. `DOC` + `INFERIDO`. | S |
| Troca rápida de perfil no tráfego manual | Ativa uma regra de Match & Replace que troca o cookie ou o token pelo de outro perfil. O auditor navega como outro usuário sem relogar. | Authswap (MIT); Authify (MIT). | Viável tecnicamente: `matchReplace.createRule`, `toggleRule`. Guarda credencial de teste e altera tráfego: exige decisão de política. `TIPOS 0.60.0`. | M |
| Teste ativo de autorização (estilo Autorize) | Reenvia cada requisição com o token de outro perfil e compara. | Autorize para Caido (MIT); AuthMatrix (MIT). | Possível com `sdk.requests.send` no backend ou com sessões do Replay disparadas pelo auditor. O plugin passaria a gerar tráfego. Ver riscos. | L |
| Pacote de reteste | Abre todas as requisições de um achado numa coleção "Reteste" do Replay e registra o resultado novo como evidência. | Previsto no roadmap F3; API do Replay. | Viável com as mesmas APIs do envio ao Replay. `TIPOS 0.60.0`. | S |

---

## 4. Ordem recomendada (top 10)

1. **Enviar ao Replay a partir da fila e do achado.** Ganho diário imediato, API confirmada nos tipos, esforço S.
2. **Botão "Salvar como evidência" na barra do Replay.** Fecha o ciclo testar e documentar na tela onde o teste acontece.
3. **Paleta de comandos, atalhos e "Vincular a item WSTG…" no menu.** Reduz cliques em todo o fluxo; base para os demais itens.
4. **Progresso no rodapé e contador na barra lateral.** Esforço mínimo e visibilidade constante do andamento.
5. **Sinks de DOM e listeners de `postMessage` no `jsextract`.** Cobre itens do lado cliente que hoje dependem só de leitura manual.
6. **Marcador "desde aqui" e canário passivo via HTTPQL.** Duas ferramentas pequenas, sem custo no gancho, úteis para evidência de fluxo e XSS armazenado.
7. **Inventário de parâmetros com marcas ligadas ao WSTG.** Transforma o histórico em lista de testes de autorização, redirecionamento e arquivo.
8. **Matriz de autorização passiva por perfil com comparação de respostas.** Ataca IDOR e escalada de privilégio, a classe de falha mais comum em API bancária, sem gerar tráfego.
9. **Reconstrução por source map e lista de pacotes internos.** Alto valor quando o mapa existe; depende de cobertura parcial, por isso vem depois.
10. **Rotas de SPA e chunks não carregados.** Amplia a superfície conhecida; formatos de bundler variam e pedem spike antes.

Ficam para depois: versão de bibliotecas (ou importar do plugin RetireJS), caixa de entrada de achados nativos, mapa de calor endpoint × categoria, diferença entre versões de JavaScript e pacote de reteste.

---

## 5. Riscos de restrição encontrados

1. **Doc diferente dos tipos 0.60.0.** A doc mostra `replay.sendRequest(requestId)` e slots com `kind:`. Os tipos 0.60.0 pedem `sendRequest(sessionId, options)` e `type:`. Implementar sempre pelos tipos instalados.
2. **Tráfego gerado pelo plugin.** Teste ativo de autorização e busca de `.map` ou chunks fazem o plugin enviar requisições ao alvo, pelo `sdk.requests.send` do Caido 0.60.0. Não é rede externa. **Decidido em 11/12/2026:** o responsável tem autorização explícita para teste ativo. Cuidados de projeto, que não são restrição de política:
   - só hosts do escopo declarado marcados como Autorizado;
   - disparo sempre pelo auditor, nunca automático;
   - limite de requisições por segundo configurável;
   - método que altera dado (POST, PUT, PATCH, DELETE) pede confirmação, porque o sistema pode ser de produção;
   - cada requisição enviada fica no histórico do Caido e no registro do plugin, pronta para virar evidência.
3. **`sdk.ai` e `sdk.oob`.** Existem em 0.60.0, mas dependem de provedores e servidores externos. Não usar.
4. **Escrita na configuração global do Caido.** Filtros salvos, regras de Match & Replace e coleções do Replay ficam visíveis fora do plugin. Criar só com confirmação, com prefixo `eht-`, e oferecer limpeza.
5. **Match & Replace com credenciais de teste.** Guardar token de outro perfil no Caido é dado sensível. Se adotado, nunca exportar e nunca enviar ao SYNAPSE.
6. **Volume e sensibilidade do código reconstruído.** Source maps trazem o código completo do cliente. Limitar tamanho, processar em lotes no `jsWorker` (`caido#2211`) e excluir de relatórios e do bundle SYNAPSE por padrão.
7. **Base do retire.js desatualiza.** Sem rede, a base só muda com nova versão do plugin. Exige aviso de atribuição Apache-2.0 e data da base visível na tela.
8. **Cobertura passiva incompleta.** O gancho de interceptação não vê Replay, Automate nem cache do navegador (afirmado no README do DefMiner, `README`). Toda análise passiva precisa também de varredura retroativa por HTTPQL.
9. **Sem `unregister` para view modes e sem remapeamento nativo de atalhos.** Registrar tudo de forma estática em `init()` e manter tela própria para atalhos, evitando conflito com `Control+C`, `Control+V` e `Control+Z`.
10. **Licenças.** jxscout (GPL-3.0), SecretFinder (GPL-3.0), Logger++ (AGPL-3.0) e DOMLogger++ (GPL-3.0) não podem ser copiados. xnLinkFinder, GAP e o Autorize original não têm LICENSE detectada; Param Miner aparece como licença não identificada. Deles usamos só a ideia. As regex do plugin continuam escritas do zero.

---

## 6. Fontes

### SDK Caido (versão homologada)
- `plugin/node_modules/@caido/sdk-frontend/src/types/sdks/*.d.ts` e `src/types/types/*.d.ts` (`@caido/sdk-frontend@0.60.0`)
- `plugin/node_modules/@caido/sdk-backend/src/typing.d.ts` (`@caido/sdk-backend@0.60.0`)
- `plugin/node_modules/@caido/quickjs-types/src/caido/requests.d.ts`, `findings.d.ts`, `replay.d.ts`
- `Referencias/caido-store/plugin_packages.json` (lista local da loja de plugins, com licenças)

### Documentação Caido
- https://developer.caido.io/guides/
- https://developer.caido.io/plugins/guides/command
- https://developer.caido.io/plugins/guides/command_palette_advanced
- https://developer.caido.io/plugins/guides/shortcuts
- https://developer.caido.io/plugins/guides/menu
- https://developer.caido.io/plugins/guides/slots
- https://developer.caido.io/plugins/guides/replay
- https://developer.caido.io/plugins/guides/findings
- https://developer.caido.io/plugins/guides/filters
- https://docs.caido.io/reference/httpql

### Análise de JavaScript
- jsluice (MIT): https://github.com/BishopFox/jsluice
- LinkFinder (MIT): https://github.com/GerbenJavado/LinkFinder
- xnLinkFinder (sem LICENSE detectada): https://github.com/xnl-h4ck3r/xnLinkFinder
- GAP para Burp (sem LICENSE detectada): https://github.com/xnl-h4ck3r/GAP-Burp-Extension
- JS Miner para Burp (Apache-2.0): https://github.com/PortSwigger/js-miner
- SecretFinder (GPL-3.0): https://github.com/m4ll0k/SecretFinder
- retire.js (Apache-2.0): https://github.com/RetireJS/retire.js
- jxscout (GPL-3.0): https://github.com/francisconeves97/jxscout
- jxscout para Caido (MIT): https://github.com/francisconeves97/jxscout-caido
- sourcemapper (BSD-3-Clause): https://github.com/denandz/sourcemapper
- unwebpack-sourcemap (MIT): https://github.com/rarecoil/unwebpack-sourcemap
- InQL (Apache-2.0): https://github.com/doyensec/inql

### Plugins Caido citados
- JS Analyzer (MIT): https://github.com/caido-community/JS-Analyzer
- DefMiner (MIT): https://github.com/six2dez/DefMiner
- JS Secrets (MIT): https://github.com/diegoespindola/jssecrets-caido-plugin
- RetireJS Scanner (MIT): https://github.com/bensh/caido-retirejs
- Param Logger (MIT): https://github.com/davidus27/ParamLogger
- Path Crawler (MIT): https://github.com/0x2458bughunt/caido-path-crawler
- AuthMatrix (MIT): https://github.com/caido-community/authmatrix
- Autorize (MIT): https://github.com/caido-community/autorize
- Authswap (MIT): https://github.com/caido-community/authswap
- Authify (MIT): https://github.com/saltify7/Authify
- Compare (MIT): https://github.com/caido-community/Compare
- Resurface (MIT): https://github.com/amrelsagaei/Resurface
- Stash (MIT): https://github.com/TypeError/stash
- Quick Highlight (MIT): https://github.com/commandoption1/quick-highlight
- NewRequests (MIT): https://github.com/martinhaunschmid/caido-newrequests
- CSP Auditor (MIT): https://github.com/caido-community/csp-auditor
- GraphQL Analyzer (MIT): https://github.com/caido-community/GraphQL-Analyzer
- Next.js Actions Analyzer (MIT): https://github.com/yassinebk/CaidoNextJSActionsAnalyzer
- DOMLogger++ para Caido (GPL-3.0): https://github.com/kevin-mizu/domloggerpp-caido

### Extensões Burp de referência para ideias
- Autorize original (sem LICENSE detectada): https://github.com/Quitten/Autorize
- AuthMatrix original (MIT): https://github.com/SecurityInnovation/AuthMatrix
- Logger++ (AGPL-3.0): https://github.com/nccgroup/LoggerPlusPlus
- Param Miner (licença não identificada pelo GitHub): https://github.com/PortSwigger/param-miner

Licenças conferidas pela API do GitHub (`license.spdx_id`) em 11/12/2026, exceto quando a lista local da loja Caido traz o valor.
