# Histórico de versões

As versões seguem o campo `version` de `plugin/caido.config.ts`. Datas em DD/MM/AAAA. Até a 0.3.0, várias entregas saíram sem trocar o número da versão. Cada uma aparece na primeira versão numerada publicada depois dela.

## 0.4.5 · 23/12/2026

Correção de limites conhecidos, sem função nova.

- Remover endpoint, item da fila, evidência ou vulnerabilidade pede um segundo clique. O botão passa a mostrar "Confirmar" por 4 segundos.
- Backup importado passa de novo pelo sanitizador: texto, título e legenda de cada evidência. Um arquivo editado à mão não traz mais segredo em claro. Texto já sanitizado entra sem mudança.
- Backup gerado por uma versão mais nova do plugin, ou de outra família de formato, é recusado com o motivo. Antes, entrava se passasse no esquema atual.
- Uma leitura do histórico por vez. Duas chamadas ao mesmo tempo partiam do mesmo cursor e somavam as ocorrências duas vezes.
- Classificação de escopo do endpoint e dados da fila conferidos antes de gravar. Valor fora da lista é recusado.
- A aba da checklist na planilha segue as checklists do trabalho: Checklist Web, Checklist API ou Checklist Web e API.
- Linha nova de host, e o host do cadastro inicial, vêm com o ambiente em branco. Antes vinham com HML, que muitas vezes ficava errado no relatório.

## 0.4.4 · 23/12/2026

Correção do banco no Windows e compatibilidade com o Caido 0.58.3, a versão homologada no banco.

- O SYNAPSE recebia "no such table: engagements". O banco marcava a versão do esquema como em dia sem ter as tabelas, e todo início seguinte pulava a criação. A causa mais provável: quando o plugin não abre o próprio arquivo e passa para o banco padrão do Caido, esse banco não executa todos os comandos de um bloco. A correção cobre esse caso e qualquer outro que deixe a versão adiantada.
- Cada comando da migração vai agora ao banco numa chamada própria.
- Depois das migrações, o plugin confere se todas as tabelas e colunas existem. Se faltar alguma, ele recria o que falta sem apagar dados, mesmo que o banco já marque a versão atual. O registro do Caido mostra o que foi reparado.
- Antes de usar o banco padrão do Caido, o plugin cria a pasta de dados e tenta abrir o próprio arquivo uma segunda vez, só com o nome do arquivo.
- Salvar na fila ou como evidência a partir do Replay e abrir no Replay funcionam também no Caido 0.58.3. Duas funções do Replay só existem a partir do 0.60.
- O plugin foi conferido contra os tipos do SDK 0.58.3 e do 0.60.0, sem erro nos dois.

## 0.4.3 · 21/12/2026

Funções novas só dentro das telas que já existem. Nenhuma aba nova; uma a menos.

- Evidência em cadeia. Com várias requisições selecionadas no HTTP History, até 10, a captura monta uma evidência só, em passos numerados, na ordem em que as requisições aconteceram. Cada passo tem legenda e pode ser removido na prévia. Antes, o plugin usava só a primeira requisição e descartava as outras sem avisar.
- Evidência em cadeia no Word, no HTML, no pacote de revisão e na tela, com um bloco por passo. Na fila de análise, ela aparece em cada requisição da sequência.
- Situação do teste em cada endpoint: Não testado, Em teste, Testado ou Não se aplica. Coluna e filtro na tabela, contagem "X de Y endpoints autorizados testados" no topo e na aba Hosts e Endpoints da planilha.
- Finding do Caido em dia. Depois de marcada nos Findings, a vulnerabilidade atualiza título e descrição a cada salvamento. Falso positivo, Rejeitada e vulnerabilidade excluída ficam ocultos no Caido.
- Requisição usada como evidência fica azul no HTTP History, menos a que já tiver cor posta à mão. Pode desligar na sub-aba Evidências sanitizadas.
- Botão Copiar texto sanitizado em cada evidência.
- Saiu a aba Inteligência, que só dizia "Em estudo". Volta quando houver formato para importar ASM e CMDB.
- Evidência sanitizada antes do corte de tamanho. Antes, um corte no meio de um token podia deixar o pedaço em claro. O problema vinha de versões anteriores e valia também para as evidências gravadas pelo SYNAPSE.
- Título e legenda da evidência passam pelo sanitizador. Um caminho com e-mail ou CPF não sai mais em claro no título.
- Banco na versão 8 e backup na versão 1.4 do esquema. Arquivos antigos continuam aceitos.

## 0.4.2 · 21/12/2026

Acabamento visual, revisado no Caido com o plugin aberto.

- Sem Tailwind no CSS do plugin. As utilidades geravam regras globais (`.flex`, `.table`, `.border`) que valiam para o Caido inteiro. Todo estilo agora fica preso a `#plugin--eht-workbench`.
- Negrito sempre com peso 700. A camada de CSS do Caido fixava `strong` em 600.
- Avisos e erros legíveis no tema escuro: texto na cor do tema, com a marca de cor na borda. O aviso de "Há N avisos" em Exportar praticamente sumia.
- Selects com seta própria, placeholders mais discretos e na fonte do texto. Botões e abas não quebram linha; em janela estreita, as abas rolam na horizontal.
- Botão de remover linha (×) maior, com rótulo para leitor de tela e dica ao passar o mouse.
- Situação sem marca de cor (Pendente, A definir, Sem mudança) com quadradinho cheio e apagado. Vazio, ele parecia caixa de seleção.
- Cabeçalho: ícone visível no tema escuro, sistema avaliado só quando o nome difere do projeto e sem o botão Exportar, que repetia a aba.
- Endpoints e fila: inclusão manual de endpoint num bloco próprio, com rótulos, separado dos filtros.
- Vulnerabilidades: o título de Detalhes para confirmar mostra quantos campos faltam. A lista aparece ao abrir o bloco.
- Exportar: Levar o trabalho para outro Caido foi para o fim da aba, com botões secundários. Entregáveis e SYNAPSE vêm antes.
- Exportar para o SYNAPSE: o texto agora diz que o resumo das vulnerabilidades vai quando a opção é marcada.

## 0.4.1 · 15/12/2026

- Alvo e escopo: o campo Referência de autorização saiu da tela e dos relatórios Word, Excel e HTML. A chave `authorizationRef` continua no banco, no arquivo do trabalho, na exportação para a base de conhecimento e no bundle do SYNAPSE, vazia em trabalho novo.
- Alvo e escopo: o texto de exemplo do campo Ambiente passou a ser PRD. Linhas novas de host ainda vêm preenchidas com HML.

## 0.4.0 · 14/12/2026

- Operação direta pelo SYNAPSE (contrato 2.0): ele preenche a checklist, cadastra vulnerabilidades em rascunho, anexa evidências e inclui endpoints. Só funciona com a chave do projeto ligada na aba SYNAPSE, que começa desligada.
- Tudo o que o SYNAPSE grava fica marcado como não revisado até o auditor conferir. A conferência pré-entrega avisa se sobrar item assim.
- O SYNAPSE não apaga nada e não confirma vulnerabilidade. Item preenchido à mão só muda com aprovação do auditor, registrada no histórico.
- Aba SYNAPSE com o histórico das alterações, desfazer por alteração e marcação em lote como revisado.
- Filtro Quem preencheu na checklist. Marcas SYNAPSE e Não revisado na checklist e nas vulnerabilidades, e aviso quando o registro muda enquanto o auditor edita.
- Bundle 1.2: domínio com curinga sai como `*.dominio`, sem expandir. Saiu o aviso de caminho excluído.
- Backup do trabalho na versão 1.3 do esquema. Arquivos antigos continuam aceitos.

## 0.3.1 · 14/12/2026

- Nota CVSS 3.1 calculada a partir do vetor. Sem vetor, vale a nota informada. Vetor de outra versão é recusado.
- Aviso quando a criticidade escolhida não bate com a faixa da nota.
- Pacote de entrega ao SYNAPSE com esquemas JSON, exemplos sintéticos e validador do arquivo de propostas.

## 0.3.0 · 12/12/2026

- Visual mais limpo, checklists Web e API escolhidas por trabalho e situação única OK, NOK, N/A ou OOS. Justificativa opcional, obrigatória só em NOK.
- Classificação OWASP Top 10:2025, formulário rápido de vulnerabilidade e resposta ao lado da requisição nas evidências.
- Exportação para a base de conhecimento.
- Checklist do WSTG em português e modalidade Blackbox, Graybox ou Whitebox.
- Integração com o Replay: abrir requisição e, na barra da sessão, salvar na fila ou capturar evidência.
- Exportar e importar o trabalho em `*_Trabalho_EHT.json`, inclusive para outro Caido.
- Endpoints e fila, sub-aba Análise do histórico: parâmetros que merecem teste, pontos de atenção por host e mecanismos de sessão, sem guardar valores.
- Leitura de JavaScript ampliada: sinks de DOM, `postMessage`, armazenamento local, WebSocket, rotas e source maps. Botão para reanalisar os arquivos já lidos.
- Checklist com os sinais do tráfego por item e sugestão de N/A com rascunho de justificativa.
- Bundle do SYNAPSE 1.1 com `sinais.json` e `vulnerabilidades.json`.
- Host do escopo e do endpoint lido com ou sem protocolo.

## 0.2.0 · 11/12/2026

- Estabilização P0/P1 da revisão independente, com o ícone novo.
- Escopo declarado com sincronização no Caido, fila integrada, importação de OpenAPI e leitura de JavaScript.
- Exportação do bundle para o SYNAPSE (contrato 1.0).

## 0.1.0 · 10/12/2026

- Primeira versão: cadastro do alvo, inventário de endpoints, fila de análise, evidências sanitizadas, checklist OWASP, vulnerabilidades e relatórios Excel, Word, HTML e pacote ZIP gerados dentro do Caido.
