# Registro de trabalho e handoff — EHT Workbench

Registro curto para retomar o trabalho em outra sessão ou ferramenta. O estado oficial do produto continua em `PROJECT_STATE.md`. Este arquivo deve ser incorporado a ele quando a reconciliação documental for aprovada (P1-10 da revisão).

**Última atualização:** 15/12/2026 (0.4.1)

## Etapa atual

Fases 1 a 6 do roteiro implementadas no ramo `fix/estabilizacao-p0-p1` e levadas à `main`, agora na versão 0.4.3. **Aguardam uma conferência única no Caido 0.60.0 do Windows** (lista na seção "Fases 3 a 6"). A matriz de autorização por perfil saiu do plano desta etapa. O S07 passou em 14/12: o SYNAPSE chamou uma função do plugin de fora do Caido. A 0.4.0 trouxe a operação direta (contrato 2.0, seção 11). A 0.4.1 ajustou o cadastro do alvo, e a documentação do produto foi reescrita em 15/12 (`README.md`, `docs/README.md`). A 0.4.2 (21/12) fez o acabamento visual, revisado com o plugin aberto no Caido. A 0.4.3 (21/12) trouxe a evidência em cadeia, a situação do teste por endpoint e o Caido em dia com Finding e cor, sem tela nova; a aba Inteligência saiu. O próximo passo é o SYNAPSE implementar o pedido PS-12 e rodar o teste S08 (seção "Operação direta").

## Limites conhecidos corrigidos (23/12), versão 0.4.5

| Mudança | Onde |
|---|---|
| Confirmação em dois cliques ao remover endpoint, item da fila, evidência e vulnerabilidade. Sem `window.confirm`, que a janela do Caido pode não mostrar | `frontend/src/composables/useConfirmClick.ts`, `TabSurfaceQueue.vue`, `TabFindings.vue` |
| Backup sanitizado de novo na importação (texto, título e legenda), com contagem no registro do Caido | `backend/src/importer.ts`, `backend/src/index.ts` |
| Versão do backup conferida: mesma família e até a versão atual | `shared/src/index.ts` (`snapshotVersionProblem`) |
| Trava na leitura do histórico | `backend/src/index.ts` (`syncSurfaceFromHistory`) |
| `updateEndpointScope` e `updateQueueItem` com zod | `backend/src/index.ts`, `shared/src/index.ts` (`QueueItemUpdateSchema`) |
| Nome da aba da checklist conforme as checklists do trabalho | `shared/src/index.ts` (`checklistSheetName`), `renderer/xlsx.ts` |
| Ambiente em branco na linha nova de host e no cadastro inicial | `TabEngagement.vue`, `backend/src/db.ts` |

Conferido: 132 testes, checagem de tipos contra os SDKs 0.58.3 e 0.60.0 sem erro, `npm run verify` com a aba "Checklist Web e API" na planilha de amostra. A confirmação em dois cliques e as mensagens novas aguardam conferência visual no Windows.

## Banco no Windows e Caido 0.58.3 (23/12), versão 0.4.4

| Mudança | Onde |
|---|---|
| Migração com um comando por chamada e conferência do esquema a cada início, com reparo do que faltar | `backend/src/schema.ts` (`ensureSchema`, `missingSchema`, `splitSqlStatements`) |
| Abertura do arquivo próprio: cria a pasta e tenta de novo com opções mínimas antes do banco padrão | `backend/src/db.ts` |
| Replay compatível com o 0.58.3: id da requisição pela entrada atual e sessão nova achada pela lista | `frontend/src/index.ts`, `frontend/src/plugins/replay.ts` |
| Cinco testes novos, entre eles um banco que ignora comandos múltiplos e um marcado com a versão 8 sem tabelas. Os três de banco falham com o código anterior | `tests/importer.test.ts` |

Conferido: 127 testes, checagem de tipos contra os SDKs 0.58.3 e 0.60.0 sem erro, `npm run verify`. Falta o teste no Windows com o SYNAPSE.

O diagnóstico enviado pelo SYNAPSE dizia que o banco padrão não rodava as migrações. Elas rodavam: o código já chamava `runMigrations` nesse caminho. A causa mais provável é o banco padrão não executar um bloco com vários comandos, ainda não confirmada no Windows. A correção não depende dela: a conferência do esquema repara qualquer banco com a versão adiantada e sem tabelas.

## Concluído

| Data | Entrega | Onde |
|---|---|---|
| 11/12 | Revisão independente de arquitetura, código, metodologia, SYNAPSE e documentação | `docs/review/INDEPENDENT_REVIEW.md` |
| 11/12 | Quatro alternativas de ícone com prévias e iconografia interna (recomendação superada) | `docs/design/icon-proposals/ICON_PROPOSALS.md` |
| 11/12 | Direção Nexus: três variações, versão de 16 px, fallback FA e prévia local | `docs/design/icon-proposals/nexus/NEXUS.md` |
| 11/12 | Direção Bloco, a partir de referência do responsável: duas variações em três níveis de detalhe, fallback `fa-cube` | `docs/design/icon-proposals/bloco/BLOCO.md` |
| 11/12 | Fatia de estabilização P0-1 a P0-3 e P1-1 a P1-6, com ícone B2 aplicado | ramo `fix/estabilizacao-p0-p1`, seção abaixo |
| 11/12 | Fase 1: visual opção A, campo único de situação, formulário rápido de vulnerabilidade, checklists Web e API, OWASP Top 10:2025 | seção abaixo |

## Ajustes finos (15/12), versão 0.4.1

| Mudança | Onde |
|---|---|
| Campo Referência de autorização fora da tela e dos relatórios Word, Excel e HTML. A chave segue no banco e no bundle, vazia em trabalho novo | `TabEngagement.vue`, `renderer/*` |
| Exemplo do campo Ambiente: PRD | `TabEngagement.vue` |

O Caido 0.60.0 não mostra README nem changelog de pacote instalado por arquivo. A tela de Plugins busca os dois na loja, pela internet. O README.md que vai no zip é descartado na instalação. Por decisão do responsável, o plugin não ganha aba de guia.

## Operação direta (14/12), versão 0.4.0

O S07 passou no Caido 0.60.0. O relatório do SYNAPSE está em `EHT_INTEGRACAO/relatorios/RELATORIO-S07.md`, no repositório dele, e o resumo está no contrato, seção 7.7.

| Entrega | Onde |
|---|---|
| Seis funções `agent_*` com envelope, limpeza de texto, chaves proibidas e tabela 6.6 | `shared/src/agent.ts`, `backend/src/agentCore.ts`, `backend/src/agentApi.ts` |
| Marcas `agentOrigin` e `reviewState` em checklist e vulnerabilidade, `agentOrigin` em evidência, registro `agent_changes` só de inclusão | migração 7, backup 1.3 |
| Chave "Permitir que o SYNAPSE altere este projeto", desligada por padrão | aba SYNAPSE |
| Marcas, filtro "Quem preencheu", "Marcar como revisado" e aviso de edição concorrente | checklist e vulnerabilidades |
| Histórico com desfazer, filtros e "Marcar todos como revisados" com confirmação | aba SYNAPSE |
| Aviso de itens do SYNAPSE não revisados | conferência pré-entrega (aba Exportar) |
| Bundle 1.2: `*.x` sem expandir, sem o aviso de caminho excluído | `shared/src/synapse.ts`, exemplos regenerados |
| Contrato 2.0: seções 5.5, 7.7 e 11; esquemas `agente-*.schema.json` | `docs/integration/` |
| Pedido PS-12 e teste S08 para o SYNAPSE, com a pasta `entrega-plugin-0.4.0/` | `~/projetos/SYNAPSE/EHT_INTEGRACAO/` |

Duas coisas que não estavam no esboço:
- a chave por projeto, que evita gravar no projeto errado;
- o aviso quando o SYNAPSE grava um item que o auditor está editando.

Testes: 116 passam, 22 deles da operação direta (contagem depois das correções da revisão independente).

## SYNAPSE operando o plugin (14/12), versão 0.3.1

Decisão do responsável: o SYNAPSE preenche a checklist, cadastra vulnerabilidades, anexa evidências e adiciona endpoints direto no plugin, sem passar pelo arquivo de propostas.

| Regra | Como fica |
|---|---|
| Marca | Tudo o que o SYNAPSE cria ou altera fica marcado e "não revisado" até o auditor conferir. A exportação avisa se sobrar item assim |
| Apagar | O SYNAPSE não apaga nada |
| Vulnerabilidade | Sempre Rascunho. Só o auditor confirma |
| Item preenchido à mão | O SYNAPSE só altera com aprovação do auditor no chat, registrada no histórico |
| Histórico | Só de inclusão, com antes e depois, e desfazer por alteração |

Esboço das telas aprovado (checklist, vulnerabilidades, aba SYNAPSE com histórico, aviso na exportação). Antes de escrever as funções `agent_*` e o contrato 2.0, o SYNAPSE roda o teste S07: chamada de fora do Caido a uma função de leitura do plugin, `POST /plugin/backend/<id>/function`.

Também nesta versão:

- Nota CVSS 3.1 calculada a partir do vetor (`shared/src/cvss.ts`, fórmulas da especificação pública da FIRST). Com vetor, a nota não é digitada. Sem vetor, vale a nota informada. Vetor de outra versão é recusado ao salvar, com o motivo. A tela mostra a faixa da nota e avisa quando a criticidade escolhida é de outra faixa.
- Exemplos inválidos do contrato em uma pasta por caso, com o arquivo `<runId>.json`, para a conferência do nome não esconder a regra.
- Teste e frase no contrato para validador preenchido com classificação nula (matriz com casos divergentes).

## Entrega ao SYNAPSE (14/12)

| Mudança | Onde |
|---|---|
| Esquemas zod do bundle (abertos, regra L1) e esquemas JSON gerados deles | `shared/src/synapseSchemas.ts`, `docs/integration/schemas/` |
| Validador do arquivo de propostas: envelope e propostas estritos, chaves proibidas em qualquer nível, coerência de tráfego ativo, etapas I1 a I8, mapeamento de status 6.6 e limpeza de caracteres invisíveis. Função pura, ainda sem tela (item 7 da seção 9) | `shared/src/synapseProposals.ts` |
| Exemplos sintéticos gerados pelo construtor real: engagement com bundle 1.1 completo, propostas válidas com os quatro tipos e um arquivo inválido por etapa de recusa | `scripts/gen-synapse-fixtures.ts` (`npm run synapse:fixtures`), `docs/integration/exemplos/` |
| Contrato 1.1 marcado como versão de entrega, com três esclarecimentos sem mudança de formato: ponteiro `ultimo-bundle.json`, `surfaces[].applicable` e `evidenceRefs` | `docs/integration/SYNAPSE_CONTRATO.md` |
| Pedidos ao SYNAPSE revisados para a 1.1, com o PS-12 (usar sinais e vulnerabilidades), e documento de abertura com a mensagem para a sessão do SYNAPSE | `Harness/EHT_INTEGRACAO/`, fora do Git |

Revisão independente do pacote: três falhas graves, seis médias e ajustes de texto, todos tratados no mesmo dia.
- O validador recusaria `conforme` e `inconclusivo`, que os validadores do SYNAPSE emitem. O contrato passou a listar as classificações por validador.
- O contrato não dizia o que pôr em `recordStatus` quando o registro termina com a classificação literal.
- Um critério do PS-06 contradizia o contrato sobre tráfego ativo.
- `sinais.json` podia levar host fora do escopo no campo `where` da sessão. Corrigido no plugin, que precisa ser reinstalado.
- Outras correções no validador: estrutura muito funda derrubava a validação, rascunho podia se apoiar em evidência recusada e título só com caractere invisível passava.
- O contrato ganhou a lista das regras que o esquema JSON não expressa.

O pacote para entregar fica em `Harness/EHT_INTEGRACAO/entrega-synapse-2026-12-14/` e no zip de mesmo nome. O validador ainda não é chamado pelo backend. No plugin instalado, muda só o recorte de `sinais.json` e um texto da análise de JWT.

## Fases 3 a 6 (12/12), versão 0.3.0

| Fase | Mudança | Onde |
|---|---|---|
| 3 | Sub-aba "Análise do histórico" em Endpoints e fila: parâmetros que merecem teste, pontos de atenção por host e mecanismos de sessão, cada um com o item do WSTG. Lê só o histórico do Caido, até 10 mil requisições, dos hosts do escopo declarado e dos endpoints autorizados. Guarda nomes e forma dos valores, nunca o valor | `shared/src/passive.ts`, `backend/src/passiveWorker.ts`, `HistoryAnalysisPanel.vue` |
| 4 | JavaScript: sinks de DOM, ouvintes de `postMessage` com e sem conferência de origem, `postMessage` com destino `*`, chaves do armazenamento local, uso de WebSocket, rotas do roteador, fontes do source map embutido ou já presente no histórico. Botão Reanalisar relê os arquivos guardados e atualiza cada registro | `shared/src/jsextract.ts`, `backend/src/jsWorker.ts`, `JsAnalysisPanel.vue` |
| 5 | Checklist: "Sinais do tráfego" por item, filtro "Só itens com sinais do tráfego" e sugestão de N/A com rascunho de justificativa, que só grava ao salvar | `shared/src/assist.ts`, `TabChecklist.vue` |
| 6 | Contrato SYNAPSE 1.1: `sinais.json` (marcado por padrão) e `vulnerabilidades.json` (desmarcado por padrão) no bundle; guia de uso por IA | `shared/src/synapse.ts`, `SynapseExportPanel.vue`, `docs/integration/` |

Revisão independente das fases 3 a 6: oito defeitos e nove ajustes menores, todos tratados no mesmo dia.
- Reanalisar apagava leituras que não conseguia refazer. Agora relê pela requisição guardada e nada é apagado.
- SameSite=None aparecia como atributo ausente.
- Trecho de código podia mostrar pedaço de segredo cortado. Agora a ocultação roda antes do corte e o trecho passa pelo sanitizador.
- Source map embutido em arquivo grande se perdia.
- Parte de query sem `=` e chave JSON que é dado (e-mail, CPF, token) entravam como nome de parâmetro. Caminhos agora saem com `{id}`, `{token}` e `{email}`.
- Data do rascunho de N/A dependia da localidade.
- Decodificação de base64 dependia de `atob`.
- Mensagem errada de source map na tela.
- Ajustes menores: `valid` e `paid` deixaram de contar como referência a objeto; `location.origin` não conta como conferência de origem; CORS com porta; GraphQL reconhecido também pelo corpo; N/A de WebSocket só com JavaScript lido sem uso de WebSocket; `sinais.json` filtrado por `allowHosts`; expressão de erro PHP limitada; textos.

Conferir no Windows (Caido 0.60.0), com dados de teste:

1. Importar `plugin/dist/plugin_package.zip` e conferir a versão 0.3.0.
2. Alvo e escopo: salvar os hosts antes de "Sincronizar histórico". Host exato; subdomínios só com `*.dominio`.
3. Endpoints e fila > Análise do histórico: "Analisar o histórico". Conferir parâmetros, hosts e sessão; nenhum valor de cookie, token ou parâmetro na tela.
4. Endpoints e fila > JavaScript: "Reanalisar". Arquivos lidos antes passam a mostrar sinks, mensagens, armazenamento e rotas. A lista não pode encolher.
5. Checklist: itens com "Sinais do tráfego"; filtro "Só itens com sinais do tráfego"; num item com sugestão de N/A (WSTG-CLNT-08, por exemplo), "Usar como N/A" preenche situação e justificativa; trocar de item sem salvar pede confirmação.
6. Exportar > SYNAPSE: conferir com e sem as duas opções novas; abrir `sinais.json` e `vulnerabilidades.json` do bundle e confirmar que não há descrição, impacto, nota nem valores.
7. Tempo: analisar um projeto com histórico grande e observar se o Caido continua respondendo.

## Fase 2, primeira parte: Replay (12/12)

| Mudança | Onde |
|---|---|
| Botão "Abrir no Replay" na fila, em cada evidência capturada do histórico e na vulnerabilidade (usa a primeira evidência vinculada). Cria uma sessão nova no Replay e leva até ela. | `plugins/replay.ts`, `TabSurfaceQueue.vue`, `TabFindings.vue` |
| Na barra da sessão do Replay, dois botões: salvar na fila e capturar evidência. Valem para a requisição enviada que está na tela, com a resposta. Rascunho não enviado precisa ser enviado antes. | `frontend/src/index.ts` |

Ajustes do mesmo dia: aba Inteligência no fim da barra; Mobile de volta no cadastro do alvo, desabilitada e marcada "em construção"; a seção "Levar o trabalho para outro Caido" foi para o topo da aba Exportar, com os botões "Exportar trabalho" e "Importar trabalho" (o arquivo agora se chama `*_Trabalho_EHT.json`; o import aceita os antigos `*_Backup_EHT.json`).

Conferir no Windows:

1. "Abrir no Replay" na fila, numa evidência e numa vulnerabilidade com evidência vinculada.
2. No Replay, enviar uma requisição e usar os botões da barra: o item aparece na fila e a prévia da evidência abre com requisição e resposta.
3. Botões da barra sem requisição enviada: aviso pedindo para selecionar uma requisição.

## Fase 1, segunda leva (11/12)

Pedidos do responsável depois da primeira conferência da fase 1.

| Mudança | Onde |
|---|---|
| Checklist com OK, NOK, N/A e OOS, mais Pendente para item não avaliado. Registro antigo em andamento, parcial, bloqueado ou inconclusivo aparece como "Parcial (registro anterior)" até o auditor escolher outra situação. Planilha, Word, HTML e bundle usam OK e NOK. | `shared/src/index.ts`, `TabChecklist.vue`, `renderer/*.ts` |
| Requisição e resposta lado a lado na fila, nas evidências e na prévia antes de salvar. A resposta já era gravada; ficava escondida no fim do texto. | `HttpPairView.vue`, `EvidencePreviewDialog.vue`, `shared/src/scope.ts` |
| Tabela de endpoints com largura fixa: Hits e Escopo não cortam, e o host não deixa espaço vazio. | `TabSurfaceQueue.vue`, `styles/index.css` |
| Só Web e API no cadastro do alvo. Mobile, Wi-Fi e Active Directory ficam só no roteiro. | `TabEngagement.vue` |
| A importação de backup passou a trazer os endpoints. Na restauração do mesmo projeto, traz também a fila. | `backend/src/importer.ts` |
| Exportação para a base de conhecimento: um JSON por trabalho, em formato fixo. | `shared/src/knowledge.ts`, `docs/integration/BASE_CONHECIMENTO.md` |
| Aba Inteligência reservada para ASM e CMDB. | `TabIntelligence.vue` |

A revisão independente apontou seis problemas, todos corrigidos:

- a fila importada de outro projeto ia parar em outras requisições, porque o identificador de requisição é local ao projeto do Caido; agora a fila só volta na restauração do mesmo projeto;
- a base de conhecimento levava o perfil da evidência e vinha com evidências marcadas; o perfil saiu e as evidências vêm desmarcadas;
- a prévia aceitava salvar evidência vazia;
- separar e juntar requisição e resposta tirava quebras de linha do texto; agora volta byte a byte;
- os valores de `sheetStatus` mudaram sem registro no contrato; a revisão está anotada no topo, antes da entrega;
- o filtro da checklist podia ficar preso em "Parcial".

Conferir no Windows:

1. Checklist só com Pendente, OK, NOK, N/A e OOS. Campo de justificativa sempre visível, opcional, e obrigatório em NOK (ajuste de 12/12: antes era obrigatório em N/A e OOS).
2. Fila e evidências com requisição à esquerda e resposta à direita.
3. Tabela de endpoints sem corte em Hits e Escopo.
4. Backup exportado e importado em outro projeto: endpoints e decisões de escopo aparecem lá.
5. Base de conhecimento exportada com e sem evidências.
6. Aba Inteligência no fim, depois de Exportar.

## Fase 1: limpeza e simplificação (11/12)

| Mudança | Onde |
|---|---|
| Visual opção A: etiquetas coloridas viraram um quadrado de 8 px ao lado de texto neutro. Métricas do cabeçalho em texto. Plurais corretos em toda a interface. | `styles/index.css`, componentes |
| Checklist com um campo só, "Situação", no lugar de aplicabilidade, execução e resultado. O banco guarda os três campos, como antes. | `shared/src/index.ts`, `TabChecklist.vue` |
| Vulnerabilidade em formulário rápido: título, criticidade, situação, nota do analista, evidências e ativos. OWASP, CWE, CVSS, descrição, impacto e recomendação ficam em "Detalhes para confirmar". Criticidade nasce "A definir". | `TabFindings.vue` |
| Confirmar exige os campos do relatório. Vulnerabilidade já confirmada antes desta versão continua editável e aparece na conferência pré-entrega. | `backend/src/index.ts`, `shared/src/index.ts` |
| Checklists do trabalho: Web, API ou as duas. Mobile, Wi-Fi e Active Directory aparecem como planejadas. Tela, relatórios, conferências e bundle seguem a escolha. | `TabEngagement.vue`, `renderer/*.ts`, `shared/src/synapse.ts` |
| OWASP Top 10:2025 nas opções. Valor 2021 já gravado continua visível. | `shared/src/index.ts` |
| Migração 5: `checklists_json` no alvo e `analyst_note` na vulnerabilidade. Backup `1.2`. | `backend/src/schema.ts` |

A divisão da checklist de API (10 complementares e 56 cenários do WSTG) é proposta. Falta conferir com a checklist de API do banco.

A revisão independente apontou nove problemas. Todos foram corrigidos e têm teste quando cabe:

- a conferência pré-entrega contava itens de checklist desmarcada;
- o bundle vinculava evidências a itens fora de `checklist.json`;
- registro antigo com combinação inconsistente não podia ser salvo;
- vulnerabilidade confirmada antes da regra ficava travada;
- títulos dos relatórios citavam Web e API mesmo com uma só checklist;
- a descrição vinda da análise de JavaScript caía na nota do analista, que não sai no relatório;
- "A definir" saía com o estilo de Informativa na planilha e no HTML;
- dois textos ainda tinham plural com parênteses;
- justificativa escondida continuava saindo no relatório depois de trocar N/A por Ok.

Conferir no Windows:

1. Visual sem etiquetas coloridas em Endpoints, Checklist, Vulnerabilidades e Exportar.
2. Campo "Situação" na checklist, justificativa para N/A e limitação para Parcial ou Bloqueado.
3. Vulnerabilidade nova salva como rascunho só com título. Confirmar sem os detalhes mostra o que falta.
4. Desmarcar Web no alvo: a checklist cai para 66 itens e os relatórios mudam o título.
5. OWASP 2025 na lista. Criticidade "A definir" neutra na planilha, no Word e no HTML.

## Fatia de estabilização (11/12)

| Item | O que mudou | Onde |
|---|---|---|
| P0-1 | A importação de outro projeto copia os dados com novos identificadores e não toca no projeto de origem. Tudo grava em uma transação. A tela mostra a origem e as contagens e pede confirmação antes de gravar. | `backend/src/importer.ts`, `backend/src/index.ts`, `TabExport.vue` |
| P0-2 | A sanitização cobre parâmetros `chave=valor`, JSON, XML, cookies, JWT truncado, e-mail, CPF e CNPJ com dígito verificador e cartão com Luhn. É idempotente e marca o corte de capturas longas. Antes de salvar uma evidência, uma janela mostra o texto sanitizado e o que foi ocultado. | `shared/src/sanitize.ts`, `EvidencePreviewDialog.vue` |
| P0-3 | A sincronização continua do último cursor, com opção de ler de novo desde o início. A cobertura da leitura aparece na aba Endpoints, na planilha (aba Hosts e Endpoints) e no `manifest.json` do pacote. | `backend/src/index.ts`, `TabSurfaceQueue.vue`, `renderer/xlsx.ts` |
| P1-1 | As abas Alvo, Checklist e Vulnerabilidades não perdem edições quando os dados recarregam ao fundo. Trocar de item com alterações pendentes pede decisão. As abas ficam vivas ao alternar; trocar de projeto descarta tudo. | `composables/useDirty.ts`, `views/App.vue` |
| P1-2 | Migrações por `PRAGMA user_version`, cada uma em transação. Gravações em lote usam `withTransaction`. O caminho do banco aparece no log. | `backend/src/schema.ts`, `backend/src/db.ts` |
| P1-3 | Nome do auditor declarado por máquina. Evidências, execuções e vulnerabilidades registram autor e data da última alteração. | `TabEngagement.vue`, `backend/src/index.ts` |
| P1-4 | Vulnerabilidades nascem como Rascunho. O relatório tem a situação Rascunho ou Versão final, decidida na aba Exportar. Enquanto for rascunho, Word, HTML e planilha saem com "Rascunho · versão não submetida". | `TabExport.vue`, `renderer/*.ts` |
| P1-5 | Regras de coerência da checklist no backend. Novas conferências: falha sem vulnerabilidade, bloqueio sem limitação, vínculos órfãos, vulnerabilidade confirmada sem evidência, autoria ausente e leitura incompleta. Excluir evidência vinculada é bloqueado. | `shared/src/index.ts`, `backend/src/index.ts` |
| P1-6 | Endpoints novos entram como Pendente, tanto na sincronização quanto no cadastro manual. O escopo do Caido não classifica mais nada como Autorizado. | `backend/src/index.ts`, `TabSurfaceQueue.vue` |
| Ícone | Barra lateral com `fas fa-cube`. B2 compacto no cabeçalho do plugin, na cor Atlantic. Fora dos relatórios. | `frontend/src/index.ts`, `views/App.vue` |

Formato do backup: `1.1`. Backups `1.0` continuam importáveis.

Uma revisão independente do código, feita por subagente, apontou oito problemas. Todos foram tratados antes de gerar o pacote:

- a primeira sincronização depois da atualização recomeça do início, porque o cursor da 0.1.0 não servia para retomar;
- "Ler de novo desde o início" zera as contagens antes de somar;
- no banco padrão do plugin (caso de falha ao abrir o arquivo próprio), as transações explícitas ficam desligadas e o log avisa;
- a sanitização passou a cobrir também fragmento de URL, JSON escapado, JSON codificado em URL, atributos XML e CDATA;
- o texto revisado na prévia não é mais cortado sem aviso, e texto vazio é recusado;
- o aviso de "dados do alvo mudaram" só aparece quando o conteúdo mudou;
- na importação, vulnerabilidades novas no projeto recebem o próximo número da sequência. A tela diz que evidências existentes ficam como estão e que importar o mesmo arquivo de novo cria cópias.

Limitação conhecida: a importação não reconhece um backup já importado. Fica para decisão futura.

## Segunda leva (11/12): ajustes de uso, OpenAPI e JavaScript

Pedidos do responsável depois de usar o plugin:

| Pedido | O que mudou |
|---|---|
| Vincular evidência à vulnerabilidade | Cada evidência mostra a que vulnerabilidades está ligada e avisa quando não sai no relatório. Tem seletor para vincular, botão para remover o vínculo e botão para criar vulnerabilidade a partir dela. O vínculo pela tela da vulnerabilidade continua. |
| Domínio do escopo entra como Autorizado | Hosts declarados no cadastro do alvo e superfícies aplicáveis valem como escopo. Endpoint Pendente desses hosts passa a Autorizado na sincronização, no cadastro manual, ao salvar o alvo e nas importações. Regra: host exato, ou `*.dominio` para subdomínios. O escopo do Caido continua sem classificar nada. Classificação feita à mão nunca é rebaixada. |
| Dropdowns ilegíveis | As opções abertas passam a ter texto escuro sobre fundo claro. |
| Fila mais integrada | A fila virou lista com painel ao lado. Clicar abre o conteúdo sanitizado da requisição, as anotações e as ações: transformar em evidência e criar vulnerabilidade já vinculada à evidência capturada. A situação passa a Analisada. |
| Importar OpenAPI | Aceita OpenAPI 3 e Swagger 2.0, em JSON ou YAML. Mostra o resumo antes de gravar e pede host quando a especificação só tem caminho relativo. Rotas entram com zero ocorrências, marcadas como "Não visto no tráfego". |
| JavaScript no estilo do jxscout | Detecção passiva no gancho de interceptação (só caminho, status e Content-Type) e leitura em segundo plano. Extrai rotas, hosts citados, indícios de segredo mascarados e referência a source map. Rotas do mesmo host ou do escopo declarado entram no inventário com origem JavaScript. Tem opção de ligar ou desligar e varredura do histórico. Código escrito do zero. |

Dependência nova: `yaml` 2.9.1 (licença ISC, sem dependências), embutida no pacote para ler especificações em YAML.

Banco: migração 3 cria a tabela `js_assets`. Segredos ficam só como tipo, máscara e impressão; o valor nunca é gravado.

Uma revisão independente desta leva apontou nove problemas. Todos foram corrigidos antes do pacote:
- segredo curto mascarado podia ser adivinhado pelo trecho visível e pela impressão; agora valor curto não mostra nenhum caractere e não há impressão gravada;
- token dentro de caminho de URL ia para o inventário; agora vira `{segredo}`;
- cadastro manual sem escolha podia mudar classificação feita à mão; agora só mexe em Pendente;
- dois vínculos rápidos de evidência podiam perder um;
- rota de JavaScript sem método duplicava a mesma rota vista no tráfego ou no OpenAPI; agora a rota sem método some e a classificação passa adiante;
- "Ler de novo desde o início" inflava a contagem de rotas vindas de OpenAPI ou JavaScript;
- servidor OpenAPI sem esquema ou com usuário e senha na URL gerava host errado; as credenciais agora são descartadas;
- anotações da fila ainda não salvas sumiam quando a leitura de JavaScript recarregava a tela;
- vários hosts no mesmo campo do cadastro não eram reconhecidos, e um host citado depois de "exceto" em texto livre virava escopo.

Contrato com o SYNAPSE: `docs/integration/SYNAPSE_CONTRATO.md`. A exportação foi implementada depois, na versão 0.2.0 (seção abaixo). Os pedidos de mudança para quem mantém o SYNAPSE ficam fora do Git, em `Harness/EHT_INTEGRACAO/PEDIDOS_SYNAPSE.md`. A seção 10 do contrato lista as decisões pendentes do responsável.

Limitações desta leva:
- O plugin não baixa source map nem arquivo que não passou pelo Caido.
- Para JavaScript, o método da rota fica "?" quando não aparece perto dela no código.

## Exportação para o SYNAPSE (11/12), versão 0.2.0

Itens 2 a 6 da seção 9 do contrato, com os padrões propostos na seção 10.

- Aba Exportar, seção "Exportar para o SYNAPSE":
  - pasta do engagement conferida pelas regras P1 a P4: caminho completo, sem `intake`, com `.engagement.json` do mesmo projeto do Caido;
  - seleção de evidências, todas marcadas;
  - conferência antes de exportar, com contagens, hosts liberados e avisos de escopo;
  - caixa de destinos internos.
- Bundle em `4-Analysis/eht/bundles/<id>/`, gravado em pasta `.parcial` e renomeado no fim. O ponteiro `ultimo-bundle.json` é atualizado por último.
- Se a pasta do engagement falhar ou não estiver configurada, o bundle vai para `<pasta do plugin>/exports/synapse/` e a tela mostra o caminho para cópia manual.
- Ficam fora do bundle:
  - nomes de auditor e revisor;
  - usuário e origem de credencial dos perfis;
  - notas livres;
  - URL de amostra;
  - vulnerabilidades.
- Evidências, legendas, perfis e textos da checklist passam pela sanitização de novo.
- Banco: migração 4 cria `synapse_bundles`. `SANITIZER_VERSION` 2.1.

Uma revisão independente apontou sete problemas. Todos foram corrigidos:
- falha só no ponteiro gerava segunda cópia na pasta do plugin; agora vira aviso;
- falha também na pasta do plugin dizia que nada foi publicado mesmo com bundle gravado; agora a mensagem dá as duas causas;
- falha no registro do banco virava erro; agora vira aviso;
- identificador de evidência fora do padrão ou repetido só na caixa gerava arquivos com o mesmo nome; agora a exportação é recusada e pede para desmarcar a evidência;
- a caixa de destinos internos sumia ao ser marcada; os avisos do bundle gravado não apareciam; evidência apagada continuava na contagem;
- nome do perfil saía sem sanitização;
- curinga dentro de outro já coberto gerava host extra e aviso falso;
- a ordem dos endpoints dependia do idioma do runtime;
- caminho vazio ou relativo passava na conferência da pasta.

## Host com ou sem protocolo (11/12)

A versão 0.2.0 foi conferida no Windows pelo responsável, sem problemas.

Correção pedida depois do teste: o host passa a ser lido como no Burp e no Caido. Vale `app.exemplo.test`, `https://app.exemplo.test`, `app.exemplo.test:8443` ou a URL inteira.
- Inclusão manual de endpoint: o protocolo e a porta escritos no host valem. Sem eles, o plugin usa o que o tráfego já mostrou para o host; sem tráfego, HTTPS na 443. Antes, `http://` era descartado e o endpoint saía duplicado em HTTPS, e a porta ficava grudada no host.
- URL inteira colada no host: o caminho dela entra quando o campo de caminho ficou em `/`.
- Host das rotas sem servidor no OpenAPI: mesma leitura.
- Sincronizar escopo com o Caido: usa a mesma leitura de escopo do resto do plugin, sem porta nem caminho.
- Busca do inventário: aceita URL colada, com ou sem protocolo.

### Conferir no Windows (Caido 0.60.0)

1. Importar `plugin/dist/plugin_package.zip` sobre a versão anterior, com um projeto que já tenha dados. O plugin deve abrir sem erro e manter os dados (migração do banco).
2. Barra lateral: o cubo aparece e não se confunde com outro item.
3. Cabeçalho do plugin: o ícone B2 aparece ao lado do título.
4. Capturar evidência pelo menu de contexto de uma requisição: a janela de prévia abre, mostra o que foi ocultado e salva.
5. Sincronizar histórico duas vezes: a segunda rodada continua de onde parou e a contagem de requisições lidas aumenta.
6. Editar um campo na aba Alvo, ir para outra aba e voltar: a edição continua lá.
7. Exportar um backup em um projeto e importar em outro: a tela pede confirmação e o projeto de origem fica igual.
8. Declarar um host no cadastro do alvo e sincronizar: os endpoints desse host entram como Autorizado.
9. Abrir um dropdown: as opções aparecem legíveis.
10. Na fila, clicar numa requisição: o conteúdo aparece ao lado; criar vulnerabilidade a partir dela e conferir o vínculo da evidência.
11. Importar uma especificação OpenAPI sintética, em JSON e em YAML.
12. Navegar numa aplicação de teste com o Caido e abrir a sub-aba JavaScript: os arquivos .js aparecem lidos, sem travar o Caido.
13. Na aba Exportar, informar a pasta de um engagement de teste do SYNAPSE com o `.engagement.json` associado ao projeto e clicar em "Conferir e salvar".
14. Conferir e exportar um bundle. Ver se a pasta aparece em `4-Analysis/eht/bundles/` e se `ultimo-bundle.json` aponta para ela. Se a tela disser que gravou na pasta do plugin, anotar a mensagem: ela mostra se o Caido no Windows grava fora da própria pasta.

## Testes executados (somente locais, dados sintéticos)

- Estabilização (11/12): `npm run typecheck`, `npm test` (27 testes na segunda leva, 46 com a exportação), `npm run build` e `npm run verify` passaram.
- Exportação: os testes cobrem conversão de escopo, host interno, integridade do bundle, campos que ficam de fora, nova sanitização, conferência da pasta, gravação atômica e ponteiro, em pastas temporárias.
- `npm test` cobre importação entre projetos, transação com falha no meio, migração de banco 0.1.0 (incluindo o cursor antigo), numeração na importação, sanitização, idempotência, regras de coerência e conferências.
- Revisão anterior: `npm run typecheck` e `npm run verify` passaram.
- Varredura do `plugin_package.zip`: sem rede, subprocesso nem `eval`.
- Testes sintéticos que **confirmaram defeitos**:
  - importação entre projetos (D-01);
  - sanitização (E-01);
  - estados contraditórios (M-03);
  - verificação de ZIP (X-03);
  - CSS global (U-03).
- Os scripts ficaram na área temporária da sessão. A seção 13 da revisão descreve como recriá-los.

## Decisões pendentes (do responsável)

1. ~~Itens P0/P1~~: **decidido em 11/12.** P0-1 a P0-3 e P1-1 a P1-6. Implementados; falta a conferência no Windows.
2. Licença das fontes BV no repositório (G-02).
3. ~~Marca autoral~~: **decidida em 11/12.** B2 Superfície destacada, com `fas fa-cube` na barra lateral, em `design/icon-proposals/bloco/BLOCO.md`. A marca fica só no plugin; os relatórios levam a identidade do BV. Aplicada na fatia de estabilização. O responsável confere o ícone no Caido 0.60.0 depois de importar a próxima versão.
4. Reconciliação documental proposta na seção 6.3 da revisão.

## Próximas ações sugeridas (após decisão)

1. Conferência no Windows da fatia de estabilização (lista acima) e commit do ramo.
2. Higiene de entrega: P1-7, P1-9 e P1-10.
3. Roteiro de validação no Windows (seção 11 da revisão).

## Fatos verificados nesta etapa

- O Caido embarca a FontAwesome Free 6.5.1. A fonte foi o cache local do Caido desktop 0.58 no Linux; falta confirmar no 0.60.0 do Windows.
- A interface do Caido já usa `network-wired`, `project-diagram` e `sitemap`.

## Bloqueadores externos

- Autorização formal da Segurança da Informação para o plugin.
- Prazo de retenção das evidências originais.
- Modelo institucional da planilha e régua de criticidade.

## Notas de método

- Subagentes usados nesta etapa:
  - verificação do SYNAPSE;
  - fidelidade do catálogo;
  - avaliação independente dos ícones, em duas rodadas: conceitos iniciais e Nexus;
  - revisão independente do código da fatia de estabilização.
- Arquivos que não estão no Git: `spikes.zip` e `docs.zip` na raiz (G-04).
