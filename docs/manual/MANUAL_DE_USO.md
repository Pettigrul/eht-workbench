# EHT Workbench: manual de uso

Versão do plugin: 0.4.5. Caido homologado: 0.58.3 no Windows. O plugin também funciona no 0.60.0.

Este manual descreve o plugin como ele é hoje. Os nomes de abas, botões e campos aparecem aqui com o mesmo texto da tela. Os exemplos usam dados fictícios (`app.exemplo.test`, `api.exemplo.test`).

## Sumário

1. [Antes de começar](#1-antes-de-começar)
2. [Fluxo recomendado do trabalho](#2-fluxo-recomendado-do-trabalho)
3. [Cabeçalho do plugin](#3-cabeçalho-do-plugin)
4. [Aba Alvo e escopo](#4-aba-alvo-e-escopo)
5. [Aba Endpoints e fila](#5-aba-endpoints-e-fila)
6. [Aba Checklist OWASP](#6-aba-checklist-owasp)
7. [Aba Vulnerabilidades](#7-aba-vulnerabilidades)
8. [Aba Exportar](#8-aba-exportar)
9. [Aba SYNAPSE](#9-aba-synapse)
10. [Comandos do menu de contexto e do Replay](#10-comandos-do-menu-de-contexto-e-do-replay)
11. [Evidências e sanitização](#11-evidências-e-sanitização)
12. [Perguntas frequentes e problemas comuns](#12-perguntas-frequentes-e-problemas-comuns)

---

## 1. Antes de começar

### 1.1 Instalação

1. Pegue o arquivo `plugin_package.zip` da versão homologada.
2. No Caido, abra **Plugins** e clique em **Install Package**.
3. Escolha o zip e confirme.
4. Confira na lista de plugins se a versão instalada é a 0.4.1.
5. O item **EHT Workbench** aparece na barra lateral do Caido, com ícone de cubo.

O plugin roda inteiro dentro do Caido. Não precisa de programa extra, servidor ou acesso à internet.

Antes de atualizar ou remover o plugin, exporte o trabalho em **Exportar > Exportar trabalho (.json)**. O arquivo serve de backup.

### 1.2 Projeto do Caido

O plugin só funciona com um projeto do Caido aberto. Sem projeto, a tela mostra **Selecione um projeto no Caido** e nada pode ser salvo.

Use um projeto do Caido por trabalho de EHT. O histórico HTTP, a fila e as evidências dependem do histórico desse projeto.

### 1.3 Dados isolados por projeto

Cada projeto do Caido tem os próprios dados no plugin: alvo, endpoints, fila, evidências, checklist, vulnerabilidades e histórico do SYNAPSE.

| Situação | O que acontece |
|---|---|
| Você troca de projeto no Caido | O plugin recarrega e mostra os dados do novo projeto |
| Havia edição não salva na troca | A edição é descartada. Salve antes de trocar de projeto |
| Você abre um projeto novo | O plugin cria um cadastro com valores iniciais: sistema com o nome do projeto, data de início de hoje, Graybox, CONFIDENCIAL, checklists Web e API, uma linha de host com o ambiente em branco e as superfícies Web e API como aplicáveis. Revise tudo antes de salvar |

### 1.4 Seu nome de auditor

Na aba **Alvo e escopo**, seção **Autoria nesta máquina**, preencha **Seu nome** e clique em **Registrar nome**.

- O nome vale para esta máquina, em todos os projetos.
- Cada evidência, item da checklist e vulnerabilidade salvos a partir daí registram o seu nome e a data da alteração.
- Sem nome registrado, a conferência pré-entrega mostra um aviso de autoria.

---

## 2. Fluxo recomendado do trabalho

| Passo | Onde | O que fazer |
|---|---|---|
| 1 | Caido | Abra ou crie o projeto do trabalho |
| 2 | Alvo e escopo | Registre seu nome. Preencha identificação, hosts, superfícies e perfis. Clique em **Salvar alterações** |
| 3 | Alvo e escopo | Se quiser o escopo também no Caido, clique em **Sincronizar escopo no Caido** |
| 4 | Navegador com proxy do Caido | Navegue pela aplicação com cada perfil de teste. Os arquivos JavaScript são lidos em segundo plano |
| 5 | Endpoints e fila > Endpoints | Clique em **Sincronizar histórico**. Importe a especificação OpenAPI, se houver. Classifique os endpoints Pendentes |
| 6 | Endpoints e fila > Análise do histórico e JavaScript | Rode **Analisar o histórico** e confira os pontos de atenção |
| 7 | HTTP History e Replay | Durante os testes, use **EHT: Salvar na fila de análise** e **EHT: Capturar evidência sanitizada** |
| 8 | Checklist OWASP | Preencha a situação de cada item. Use os sinais do tráfego como ponto de partida |
| 9 | Vulnerabilidades | Registre cada achado, vincule as evidências e confirme quando os detalhes estiverem completos |
| 10 | SYNAPSE | Se o SYNAPSE trabalhou no projeto, revise o que ele gravou |
| 11 | Exportar | Leia a conferência pré-entrega, marque a versão final e gere os entregáveis. Envie o pacote ZIP ao revisor |
| 12 | Exportar | Exporte o trabalho (.json) para guardar o backup |

---

## 3. Cabeçalho do plugin

O topo do plugin mostra:

- o **Nome do trabalho relacionado**, ou "EHT Workbench" enquanto ele estiver vazio;
- a linha **Projeto Caido: <nome do projeto>**, seguida do sistema avaliado quando o nome dele é diferente do projeto;
- três contadores: itens da checklist avaliados, endpoints e vulnerabilidades.

| Contador | O que conta |
|---|---|
| **X de Y itens avaliados** | Itens das checklists escolhidas com situação diferente de Pendente |
| **endpoints** | Endpoints do inventário, sem arquivos estáticos e sem os classificados como Fora de escopo |
| **vulnerabilidades** | Vulnerabilidades, sem as marcadas como Falso positivo ou Rejeitada |

As abas ficam nesta ordem: **Alvo e escopo**, **Endpoints e fila**, **Checklist OWASP**, **Vulnerabilidades**, **Exportar** e **SYNAPSE**. Quando há registros do SYNAPSE sem revisão, a última aba mostra a contagem, por exemplo **SYNAPSE (3 não revisados)**.

Trocar de aba não apaga o que você está digitando. O rascunho de cada aba fica guardado até você salvar ou trocar de projeto.

---

## 4. Aba Alvo e escopo

Esta aba guarda o cadastro do trabalho. O que você declara aqui decide quais endpoints entram como Autorizado.

### 4.1 Autoria nesta máquina

| Campo ou botão | Uso |
|---|---|
| **Seu nome** | Nome que vai em evidências, itens da checklist e vulnerabilidades |
| **Registrar nome** | Grava o nome. Fica habilitado quando o nome muda |

### 4.2 Identificação do engajamento

| Campo | Preenchimento |
|---|---|
| **Nome do trabalho relacionado** | Código e nome do trabalho. Ex.: `2026_099 - EHT Portal de Exemplo`. Também dá nome aos arquivos exportados |
| **Sistema / Aplicação** | Nome da aplicação avaliada |
| **Data de início** e **Data de conclusão** | Texto livre no formato DD/MM/AAAA |
| **Responsável técnico** | Auditor responsável pelo trabalho |
| **Revisor** | Revisor designado |
| **Modalidade** | Blackbox, Graybox ou Whitebox |
| **Classificação do documento** | CONFIDENCIAL ou INTERNO. Vai para os relatórios |
| **Checklists do trabalho** | Web, API ou as duas. Mobile aparece desabilitada, marcada como em construção |

Sobre as checklists:

- Web traz os 97 itens do OWASP WSTG.
- API traz os itens complementares de API e os itens do WSTG que valem sem navegador.
- Pelo menos uma checklist fica marcada. O plugin não deixa desmarcar a última.
- A aba Checklist OWASP, a conferência pré-entrega e os relatórios seguem a escolha.

Botões da seção:

| Botão | O que faz |
|---|---|
| **Salvar alterações** | Grava o cadastro. Endpoints Pendentes dos hosts declarados passam a Autorizado |
| **Sincronizar escopo no Caido** | Cria ou atualiza no Caido um escopo chamado `EHT: <Nome do trabalho>`, com os domínios declarados. Usa o que está na tela, mesmo sem salvar. Sem nome do trabalho, o escopo leva o nome do sistema ou "Trabalho ativo" |

A marca **Alterações não salvas** aparece ao lado do título enquanto houver edição pendente.

O escopo do Caido serve para filtrar o histórico e o proxy. Ele não classifica endpoint no plugin. Quem decide o que é Autorizado é o cadastro salvo nesta aba.

### 4.3 Dados do host alvo

Clique em **Adicionar host** para cada ativo. O botão **×**, no fim da linha, remove o host.

| Coluna | Exemplo |
|---|---|
| **Host / Ativo alvo** | Portal Web e API |
| **IP / Domínio** | `app.exemplo.test` ou `*.exemplo.test` |
| **Ambiente** | PRD. Linha nova vem em branco; preencha com o ambiente testado |
| **Observações** | Backends, gateways ou restrições |

Regras de correspondência do escopo declarado:

| O que você escreve | O que fica coberto |
|---|---|
| `app.exemplo.test` | Só esse host, em qualquer porta |
| `*.exemplo.test` | Os subdomínios, mas não `exemplo.test` |
| Um IP | Só aquele IP |
| `https://app.exemplo.test/login` | O plugin descarta protocolo, porta e caminho e fica com `app.exemplo.test` |

Vários hosts no mesmo campo, separados por vírgula, ponto e vírgula ou espaço, são reconhecidos.

### 4.4 Superfície coberta

Clique em **Adicionar superfície**. Colunas: **Superfície**, **Aplicável** (Sim ou Não), **Escopo específico** e **Observações**.

Domínios escritos em **Escopo específico** de uma superfície com **Aplicável** igual a Sim também contam como escopo declarado. Uma palavra de exclusão, como "exceto", "menos" ou "fora", encerra a leitura do campo. O que vem depois dela não entra no escopo.

### 4.5 Credenciais utilizadas em teste

Clique em **Adicionar perfil**. Colunas: **Perfil / Papel**, **Usuário**, **Origem da credencial** e **Nível de privilégio**.

- Não registre senha em texto claro. Informe só a referência do cofre ou do gerenciador de segredos.
- Os nomes em **Perfil / Papel** aparecem como sugestão no campo **Perfil** da fila de análise.

### 4.6 Edição em paralelo

Se os dados do alvo mudarem fora da tela enquanto você edita, aparece um aviso. Suas alterações continuam no formulário. Salve para mantê-las ou clique em **Descartar minhas alterações** para carregar a versão gravada.

---

## 5. Aba Endpoints e fila

A aba tem cinco sub-abas: **Endpoints**, **Fila de análise**, **Evidências sanitizadas**, **JavaScript** e **Análise do histórico**. As três primeiras mostram a contagem entre parênteses.

### 5.1 Sub-aba Endpoints

Título da seção: **Inventário de hosts e endpoints**.

#### Sincronizar o histórico

| Botão | O que faz |
|---|---|
| **Sincronizar histórico** | Lê o histórico HTTP do projeto e monta o inventário. Continua do ponto onde a última leitura parou |
| **Ler de novo desde o início** | Recomeça a leitura do primeiro registro |

Cada clique lê uma rodada do histórico. A linha logo abaixo dos botões mostra quantas requisições já foram lidas, se a leitura chegou ao fim e a data da última leitura. Se ainda houver requisições a ler, clique de novo em **Sincronizar histórico**.

Classificação na entrada:

- endpoint de host declarado em Alvo e escopo entra como **Autorizado**;
- o resto entra como **Pendente**, até você classificar.

A sincronização usa o cadastro salvo. Se Alvo e escopo tiver edição não salva, aparece o aviso **Alvo e escopo tem alterações não salvas.** Salve lá antes de sincronizar.

#### Importar OpenAPI

1. Clique em **Importar OpenAPI** e escolha o arquivo `.json`, `.yaml` ou `.yml` (até 20 MB).
2. O plugin aceita OpenAPI 3 e Swagger 2.0. Ele mostra o tipo, a quantidade de operações e os servidores declarados.
3. Se a especificação tiver rotas sem servidor absoluto, preencha **Host para as rotas sem servidor absoluto**. Ex.: `api.exemplo.test`.
4. Clique em **Incluir no inventário**, ou em **Cancelar**.

Os endpoints importados entram com zero ocorrências, como documentados e ainda não vistos no tráfego. A regra de Autorizado e Pendente é a mesma da sincronização. Depois da importação, o filtro **Origem** passa para OpenAPI.

#### Filtros

| Filtro | Uso |
|---|---|
| **Buscar rota ou host** | Procura no caminho, no host, no método e no discriminador da operação. Aceita URL colada com `https://` |
| **Host** | Um host do inventário, ou **Todos os hosts** |
| **Classificação de escopo** | Autorizado, Dependência, Fora de escopo ou Pendente |
| **Origem** | Histórico, Manual, OpenAPI ou JavaScript |
| **Teste** | Não testado, Em teste, Testado ou Não se aplica |
| **Ocultar arquivos estáticos (.png, .css, fontes)** | Marcado por padrão |

A tabela mostra até 300 endpoints. Use a busca ou o filtro de host para achar o restante.

#### Incluir endpoint à mão

No bloco **Adicionar endpoint à mão**, logo abaixo dos filtros:

1. Escolha o **Método** (GET, POST, PUT, PATCH ou DELETE).
2. Preencha o **Host**. Também aceita a URL inteira.
3. Preencha o **Caminho**, por exemplo `/v1/contratos/{id}`.
4. Escolha o **Escopo**: **Pelo escopo declarado**, Pendente, Autorizado ou Dependência.
5. Clique em **Adicionar**.

Com **Pelo escopo declarado**, o plugin usa a regra do cadastro do alvo. Um endpoint já existente só tem a classificação alterada se estava Pendente.

#### Tabela de endpoints

| Coluna | Conteúdo |
|---|---|
| **Método** | Método HTTP |
| **Host** | Host do endpoint |
| **Endpoint normalizado** | Caminho com identificadores trocados por marcadores como `{id}`. Pode trazer o nome da operação, como em GraphQL |
| **Origem** | Histórico, Manual, OpenAPI ou JavaScript. Com zero ocorrências, aparece ", sem tráfego" |
| **Hits** | Quantas vezes o endpoint apareceu no histórico |
| **Escopo** | Seletor para mudar a classificação |
| **Teste** | Seletor da situação do teste no endpoint |
| **×** | Remove o endpoint do inventário. O botão vira **Confirmar**; clique de novo em até 4 segundos |

Classificações de escopo:

| Classificação | Quando usar |
|---|---|
| **Autorizado** | Faz parte do alvo autorizado |
| **Dependência** | Serviço de apoio que a aplicação chama, sem ser alvo do teste |
| **Fora de escopo** | Não entra no trabalho. Sai da planilha e do contador do cabeçalho |
| **Pendente** | Ainda não classificado |

Uma classificação feita à mão nunca é rebaixada pela sincronização.

#### Situação do teste

A coluna **Teste** registra onde você está em cada endpoint. Todo endpoint começa como **Não testado**. O plugin não muda a situação sozinho.

| Situação | Quando usar |
|---|---|
| **Não testado** | Ainda não passou pelos testes |
| **Em teste** | Você está trabalhando nele |
| **Testado** | Os testes previstos foram feitos |
| **Não se aplica** | O endpoint não entra na conta da cobertura, por exemplo uma rota de saúde |

Abaixo do título da seção aparece a cobertura, por exemplo **12 de 30 endpoints autorizados testados, 3 em teste.** A conta usa só endpoints **Autorizado**, sem arquivos estáticos e sem os marcados como **Não se aplica**. A mesma linha sai na aba **Hosts e Endpoints** da planilha, que também ganhou a coluna **Teste**.

### 5.2 Sub-aba Fila de análise

Título da seção: **Fila de requisições para análise**.

A fila guarda requisições que você quer analisar com calma. Para incluir, use o comando **EHT: Salvar na fila de análise** no HTTP History ou no Replay (seção 10). Uma requisição que já está na fila não é incluída de novo.

A lista mostra método, host, caminho, status HTTP, perfil, quantidade de evidências e a situação:

| Situação | Significado |
|---|---|
| **Na fila** | Ainda não analisada |
| **Em análise** | Você está trabalhando nela |
| **Analisada** | Análise concluída |
| **Arquivada** | Guardada sem ação |

Clique numa requisição para abrir o painel ao lado. Ele mostra a requisição e a resposta lado a lado, com a mesma sanitização das evidências, e a contagem de trechos ocultados.

| Campo ou botão | Uso |
|---|---|
| **Perfil** | Perfil usado na requisição. Sugere os perfis do cadastro do alvo |
| **Situação** | Na fila, Em análise, Analisada ou Arquivada |
| **Anotações** | Hipótese ou observação |
| **Salvar anotações** | Grava perfil, situação e anotações. Depois de salvar, o botão mostra **Anotações salvas** |
| **Transformar em evidência** | Abre a prévia da evidência sanitizada, já com perfil e anotações como legenda |
| **Criar vulnerabilidade com esta requisição** | Abre a prévia. Ao salvar a evidência, marca a requisição como Analisada e abre uma vulnerabilidade nova já vinculada a ela |
| **Abrir no Replay** | Cria uma sessão nova no Replay com a requisição e leva você até ela |
| **Remover da fila** | Tira a requisição da fila. Pede um segundo clique em **Confirmar remoção** |

Se você abrir outra requisição com anotações não salvas, o plugin salva as anotações antes de trocar.

O painel também lista as evidências já capturadas daquela requisição e diz se cada uma está vinculada a alguma vulnerabilidade.

### 5.3 Sub-aba Evidências sanitizadas

Título da seção: **Evidências materializadas (variante sanitizada)**.

Cada evidência mostra título, perfil, quantidade de passos (quando há mais de um), quantidade de trechos ocultados, o início do SHA-256 do texto sanitizado, a legenda e a requisição e a resposta lado a lado. Evidência em cadeia mostra um par por passo, na ordem (seção 11.5).

| Elemento | Uso |
|---|---|
| **Vulnerabilidades:** | Lista as vulnerabilidades vinculadas. O **×** ao lado de cada uma remove o vínculo |
| **Sem vínculo; não sai no relatório** | Aviso de evidência sem vulnerabilidade. Ela não entra no Word nem no HTML |
| **Vincular a uma vulnerabilidade…** | Seletor para criar o vínculo |
| **Criar vulnerabilidade com esta evidência** | Abre uma vulnerabilidade nova já vinculada |
| **Copiar texto sanitizado** | Copia título, legenda e texto sanitizado, para colar num chamado ou e-mail. O original nunca é copiado |
| **Abrir no Replay** | Aparece em evidência capturada do histórico. Em evidência em cadeia, abre o passo 1 |
| **Remover** | Apaga a evidência. Pede um segundo clique em **Confirmar remoção**. Fica bloqueado enquanto houver vínculo com item da checklist ou vulnerabilidade |

#### Marcar no HTTP History

A caixa **Marcar no HTTP History as requisições usadas como evidência**, no alto da sub-aba, vem marcada. Com ela marcada, cada requisição que vira evidência fica com a linha azul no HTTP History do Caido. Assim você vê, no lugar onde trabalha, o que já foi documentado. Requisição que já tem cor fica como está, para não trocar uma cor que você pôs à mão. Pelo mesmo motivo, apagar a evidência não tira a cor. A preferência vale para esta instalação do Caido.

#### Evidência manual

Para registrar um trecho que não está no histórico do Caido:

1. Clique em **Adicionar evidência manual**.
2. Preencha **Título da evidência**, **Perfil utilizado** e **Legenda / Contexto**.
3. Cole o texto em **Conteúdo HTTP ou trecho técnico**.
4. Clique em **Salvar evidência sanitizada**. A prévia abre antes de gravar (seção 11.4).

### 5.4 Sub-aba JavaScript

Título da seção: **JavaScript do tráfego**.

Os arquivos `.js` que passam pelo Caido são lidos em segundo plano. Rotas do mesmo host ou de hosts do escopo declarado entram no inventário com a origem JavaScript.

| Controle | O que faz |
|---|---|
| **Ler automaticamente enquanto navego** | Liga ou desliga a leitura em segundo plano. Vem ligada |
| **Atualizar** | Recarrega a lista |
| **Reanalisar** | Lê de novo os arquivos já guardados e atualiza cada registro. Nada é apagado |
| **Procurar no histórico** | Procura arquivos JavaScript no histórico do projeto e põe na fila de leitura |
| **Só arquivos com algum indício** | Filtra a lista |

A lista mostra, por arquivo, o nome, o host, o tamanho, a quantidade de rotas e os indícios. Clique num arquivo para ver o detalhe:

| Bloco | Conteúdo |
|---|---|
| **Indícios de segredo** | Tipo, valor mascarado e linha. O valor nunca é gravado em claro. Confira no Caido antes de registrar |
| **Source map** | Endereço do source map e, se lido, a lista de arquivos de código próprio. O plugin só lê source map embutido ou que já está no histórico. Ele não baixa nada |
| **Onde o código monta HTML, executa texto ou redireciona** | Pontos do código com o item do WSTG. Muitos são seguros. Confira se chega dado controlado pelo usuário |
| **Mensagens entre janelas** (WSTG-CLNT-11) | Ouvintes de mensagens, com **Confere a origem** ou **Sem conferência de origem**, e envios com destino `*` |
| **Armazenamento do navegador** (WSTG-CLNT-12) | Nomes das chaves de localStorage e sessionStorage. **Nome sugere dado sensível** marca as suspeitas |
| **Rotas do roteador do cliente** | Telas da aplicação. Vale abrir as administrativas com perfis diferentes |
| **Rotas encontradas** | Rotas com **No inventário** ou **Fora do inventário**. Método "?" quando o código não mostra o método perto da rota |
| **Hosts citados no arquivo** | Endereços externos citados |

O botão **Criar vulnerabilidade** aparece em indícios de segredo, no source map, em ouvinte sem conferência de origem e no armazenamento com nome sensível. Ele abre um rascunho já com título, ativo afetado e descrição. Revise o texto antes de salvar.

Arquivo lido por versão anterior do plugin aparece com aviso. Use **Reanalisar** para ver os pontos do lado do cliente.

### 5.5 Sub-aba Análise do histórico

A análise lê o histórico do Caido, das requisições mais recentes para as mais antigas, até 10 mil requisições. Não envia nada ao alvo.

- Entram só os hosts do escopo declarado e os de endpoints Autorizados. Sem escopo declarado e sem endpoint Autorizado, entra todo o histórico.
- Valores de parâmetros, cookies e tokens não são guardados. Ficam só nomes, forma do valor e atributos.
- Cada ponto indica o item da checklist. A decisão continua sendo sua.

Clique em **Analisar o histórico**. Depois da primeira vez, o botão vira **Analisar de novo**.

O resultado tem quatro partes:

| Parte | Conteúdo |
|---|---|
| Resumo | Requisições analisadas e contagem de GraphQL, WebSocket, envio de arquivo, corpo XML e requisições sem TLS |
| **Sessão e autenticação** | Mecanismos reconhecidos, como cookie de sessão, JWT, token no Authorization, autenticação Basic, chave de API, OAuth 2.0 ou OpenID Connect e SAML. Para cada um: onde foi visto e **O que testar**, com o item do WSTG |
| **Conferência por host** | **Ponto de atenção**, **Item da checklist**, **Vezes** e **Exemplo**, por host. Ex.: cabeçalho de segurança ausente, mensagem de erro com pilha de chamadas |
| **Parâmetros** | **Parâmetro**, **Onde**, **Forma do valor**, **Por que testar** e **Endpoints**. Busque com **Buscar parâmetro**. **Só os que merecem teste** vem marcado |

Exemplos de motivo em **Por que testar**: Referência a objeto, URL ou redirecionamento, Arquivo ou caminho, Papel ou privilégio, Valor de negócio.

---

## 6. Aba Checklist OWASP

A aba tem duas sub-abas: **Checklist (N itens)** e **Cobertura por categoria**. Só aparecem os itens das checklists escolhidas em Alvo e escopo.

### 6.1 Lista e filtros

À esquerda fica a lista de itens, com código, título e situação. À direita, o formulário do item escolhido.

| Filtro | Opções |
|---|---|
| Busca | Código ou tema. Ex.: ATHZ, IDOR, API |
| Categoria | **Todas categorias** ou uma categoria do WSTG |
| Situação | **Todas as situações**, Pendente, OK, NOK, N/A ou OOS |
| Quem preencheu | **Quem preencheu: todos**, **Você**, **SYNAPSE** ou **SYNAPSE, não revisados (N)** |
| **Só itens com sinais do tráfego** | Mostra só itens com algo vindo da análise do histórico ou do JavaScript |

O botão **Atualizar sinais** recalcula os sinais depois de uma nova análise.

Na lista, cada item pode trazer:

- **Sinais do tráfego**, quando há sinal para ele;
- a marca **SYNAPSE**, quando o SYNAPSE gravou o item, e **Não revisado**, enquanto você não revisar.

### 6.2 Situação do item

O campo **Situação** resume o resultado do item. É o mesmo valor que sai na planilha.

| Situação | Quando usar |
|---|---|
| **Pendente** | Item ainda não avaliado |
| **OK** | Testado, sem falha observada |
| **NOK** | Testado, com falha identificada |
| **N/A** | O cenário não se aplica ao sistema |
| **OOS** | O cenário ficou fora do escopo |

**Parcial** só aparece em registro antigo, feito antes da versão atual. Ele não pode ser escolhido de novo. Troque por outra situação e salve.

### 6.3 Campos do formulário

| Campo | Regra |
|---|---|
| **Situação** | Pendente, OK, NOK, N/A ou OOS |
| **Evidência / Observações (exportado na coluna da planilha)** | O que foi testado, perfis usados e o que foi observado |
| **Justificativa** | Obrigatória em NOK. Opcional nas demais. A dica do campo muda conforme a situação |
| **Limitações (opcional)** | Ex.: massa de dados indisponível, WAF bloqueou payloads |
| **Evidências vinculadas** | Marque as evidências que sustentam o item |

O plugin recusa salvar NOK sem justificativa, com a mensagem "Item NOK precisa de justificativa".

Acima dos campos aparecem a descrição do item, os objetivos e, quando houver, o título no guia original. Depois do primeiro salvamento, o formulário mostra quem fez a última alteração e quando.

| Botão | O que faz |
|---|---|
| **Salvar item** | Grava o item. Vira **Salvar item (alterado)** quando há edição pendente |
| **Registrar vulnerabilidade para este teste** | Abre a aba Vulnerabilidades com um rascunho cujo título é o código e o nome do item, já ligado a ele |

Para item NOK, use **Registrar vulnerabilidade para este teste**. É esse botão que liga a vulnerabilidade ao item. Sem a ligação, a conferência pré-entrega avisa que há falha identificada sem vulnerabilidade vinculada.

### 6.4 Sinais do tráfego e sugestão de N/A

Quando a análise do histórico ou a leitura de JavaScript encontra algo ligado ao item, o formulário mostra o quadro **Sinais do tráfego**:

- a lista de motivos;
- **Por onde começar**, com endpoints ou pontos do código. **Mostrar todos (N)** abre a lista inteira.

Quando não há sinal e o tráfego indica que o cenário não existe, o quadro vira **Sugestão de N/A**, com um texto pronto. O botão **Usar como N/A** preenche a situação N/A e a justificativa. Nada é gravado até você clicar em **Salvar item**. Se a justificativa já tinha texto, o seu texto é mantido.

Os sinais orientam o teste. A situação continua sendo decisão sua.

### 6.5 Troca de item com edição pendente

Se você clicar em outro item sem salvar, aparece **Há alterações não salvas em <código>**, com três opções:

- **Salvar e continuar**;
- **Descartar alterações**;
- **Continuar editando**.

### 6.6 Itens preenchidos pelo SYNAPSE

Num item gravado pelo SYNAPSE, o formulário mostra uma faixa:

- **Preenchido pelo SYNAPSE em <data>. Você ainda não revisou.**, com o botão **Marcar como revisado**;
- depois da revisão, **Preenchido pelo SYNAPSE e revisado por você.**

Salvar o item pela tela também conta como revisão.

Se o SYNAPSE gravar o item enquanto você edita, aparece o aviso **Este item mudou enquanto você editava**. Se salvar, sua versão substitui a gravada. Para ver a versão gravada, clique em **Descartar minhas alterações e ver a gravada**.

### 6.7 Cobertura por categoria

A sub-aba mostra a **Matriz de cobertura derivada da checklist**, calculada a partir dos itens preenchidos.

| Coluna | Conteúdo |
|---|---|
| **Categoria** | Código e nome da categoria |
| **Total** | Itens da categoria |
| **OK** e **NOK** | Itens em cada situação |
| **Parcial** | Só aparece se houver registro antigo parcial |
| **N/A · OOS** | Soma das duas situações |
| **Pendente** | Itens não avaliados |
| **Andamento** | Percentual de itens fora de Pendente |

A cobertura representa só o escopo e os fluxos conhecidos durante o trabalho.

---

## 7. Aba Vulnerabilidades

À esquerda fica a lista **Apontamentos (N)**, ordenada por criticidade e depois por número. Cada linha mostra a referência, o título, a situação, o CWE e a criticidade. À direita fica o formulário.

### 7.1 Criar uma vulnerabilidade

Há cinco caminhos:

| Onde | Botão |
|---|---|
| Vulnerabilidades | **Nova vulnerabilidade** |
| Checklist OWASP | **Registrar vulnerabilidade para este teste** |
| Fila de análise | **Criar vulnerabilidade com esta requisição** |
| Evidências sanitizadas | **Criar vulnerabilidade com esta evidência** |
| JavaScript | **Criar vulnerabilidade**, nos indícios de segredo, source map, ouvinte sem conferência de origem e armazenamento com nome sensível |

Toda vulnerabilidade nasce como **Rascunho**, com criticidade **A definir**. O conteúdo trazido de outra tela conta como alteração não salva. Clique em **Salvar vulnerabilidade** para gravar.

### 7.2 Formulário rápido

| Campo | Regra |
|---|---|
| **Nome da vulnerabilidade** | Obrigatório para salvar |
| **Criticidade** | A definir, Crítica, Alta, Média, Baixa ou Informativa |
| **Situação** | Rascunho, Confirmada, Falso positivo ou Rejeitada |
| **Ponto de auditoria (opcional)** | Ex.: Ponto 01. Aparece antes do título na lista |
| **Nota do analista** | O que você fez, com qual perfil e o que viu. Não sai nos relatórios |
| **Evidências vinculadas** | Marque as evidências do achado |
| **Endpoints ou ativos afetados** | Um por linha. **Inserir do inventário:** mostra os seis primeiros endpoints do inventário, sem estáticos. Para outros, digite |

Quando a vulnerabilidade veio de um item da checklist, o formulário mostra **Item da checklist:** com o código.

### 7.3 Detalhes para confirmar

O bloco **Detalhes para confirmar** guarda os campos do relatório. Enquanto faltar algo, o título do bloco mostra quantos campos faltam, e a lista aparece ao abrir o bloco.

| Campo | Regra |
|---|---|
| **Classificação OWASP** | Lista do OWASP Top 10 e do OWASP API Top 10. Valor antigo, de 2021, continua aparecendo se já estava gravado |
| **CWE (opcional)** | Ex.: CWE-639 |
| **Nota CVSS 3.1 (opcional)** | Digitada só quando não há vetor |
| **Vetor CVSS 3.1 (opcional)** | Ex.: `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H` |
| **Descrição técnica** | Cenário reproduzido, parâmetros manipulados e resposta obtida |
| **Impacto** | Impacto técnico e de negócio |
| **Recomendação** | Ação corretiva sugerida |

Para salvar como **Confirmada**, o plugin exige:

- criticidade diferente de A definir;
- classificação OWASP;
- descrição técnica;
- impacto;
- recomendação;
- endpoint ou ativo afetado;
- pelo menos uma evidência vinculada.

Se faltar algo, o plugin recusa e lista o que falta. Enquanto isso, salve como Rascunho. Uma vulnerabilidade confirmada antes dessa regra continua editável, e a conferência pré-entrega aponta o que falta nela.

### 7.4 CVSS 3.1 calculado pelo vetor

| Situação | Comportamento |
|---|---|
| Vetor preenchido e válido | A nota é calculada pelo vetor e o campo da nota fica só de leitura. A tela mostra a nota e a faixa |
| Vetor preenchido e inválido | A tela mostra o motivo. O plugin recusa salvar até você corrigir ou apagar o vetor |
| Sem vetor | Vale a nota digitada |
| Nota e criticidade de faixas diferentes | Aviso. Ex.: "A nota 9.8 fica na faixa Crítica, e a criticidade está Alta." A criticidade continua sendo decisão sua |

Regras do vetor:

- precisa começar com `CVSS:3.1/`;
- usa só as métricas base: AV, AC, PR, UI, S, C, I e A;
- todas as oito métricas são obrigatórias, sem repetição.

Faixas usadas: abaixo de 4,0 Baixa; de 4,0 a 6,9 Média; de 7,0 a 8,9 Alta; 9,0 ou mais Crítica. Nota 0,0 corresponde a Informativa.

### 7.5 Outros botões

| Botão | Quando aparece | O que faz |
|---|---|---|
| **Marcar nos Findings do Caido** | Vulnerabilidade salva, com evidência capturada do histórico e ainda não marcada | Cria um finding nativo no Caido com o título `[Criticidade] Nome`, ligado à requisição da primeira evidência vinculada |
| **Abrir no Replay** | Há evidência vinculada capturada do histórico | Abre a requisição da primeira evidência vinculada numa sessão nova do Replay |
| **Remover** | Vulnerabilidade já salva | Apaga a vulnerabilidade. Pede um segundo clique em **Confirmar remoção** |
| **Salvar vulnerabilidade** | Sempre | Grava o formulário |

O finding nativo é criado uma vez só. Ele leva a classificação OWASP, o CWE e a descrição técnica.

Depois de marcada, a vulnerabilidade segue em dia no Caido. Cada vez que você salva, o Finding recebe o título e a descrição atuais. Uma vulnerabilidade com situação **Falso positivo** ou **Rejeitada** fica oculta na página Findings do Caido. Ao excluir a vulnerabilidade no plugin, o Finding fica oculto, e não apagado. Se o Finding tiver sido apagado no Caido, o plugin avisa uma vez e segue sem ele. Alterações feitas pelo SYNAPSE não atualizam o Finding. Elas chegam ao Caido na próxima vez que você salvar a vulnerabilidade.

### 7.6 Edição pendente, edição concorrente e SYNAPSE

- A marca **Alterações não salvas** aparece no título enquanto houver edição pendente.
- Ao trocar de vulnerabilidade sem salvar, aparece **Há alterações não salvas nesta vulnerabilidade.**, com **Salvar e continuar**, **Descartar alterações** e **Continuar editando**.
- Se a vulnerabilidade mudar enquanto você edita, aparece **Esta vulnerabilidade mudou enquanto você editava**, com **Descartar minhas alterações e ver a gravada**.
- Vulnerabilidade gravada pelo SYNAPSE mostra a marca **SYNAPSE** e **Não revisada** na lista, e a faixa com **Marcar como revisado** no formulário.

### 7.7 O que sai nos relatórios

| Situação | Nos relatórios |
|---|---|
| Rascunho | Sai, marcada como rascunho |
| Confirmada | Sai |
| Falso positivo | Não sai |
| Rejeitada | Não sai |

---

## 8. Aba Exportar

A aba tem seis seções, nesta ordem.

### 8.1 Conferência pré-entrega

Lista as pendências do trabalho, com a seção de origem. Sem pendências, aparece **Nenhuma pendência encontrada na conferência básica.**

| Seção | Aviso |
|---|---|
| SYNAPSE | Itens da checklist ou vulnerabilidades preenchidos pelo SYNAPSE e ainda não revisados. Aparece em primeiro lugar |
| Alvo e escopo | Nome do trabalho ou sistema em branco |
| Alvo e escopo | Responsável técnico ou revisor em branco |
| Checklist OWASP | Item NOK sem justificativa |
| Checklist OWASP | Nenhum item preenchido (informativo) |
| Checklist OWASP | Item com falha identificada sem vulnerabilidade vinculada |
| Checklist OWASP | Item bloqueado ou parcial sem limitação descrita |
| Vínculos | Vínculo para evidência ou item que não existe mais |
| Vulnerabilidades | Confirmada sem evidência vinculada |
| Vulnerabilidades | Confirmada com detalhes faltando |
| Vulnerabilidades | Criticidade a definir |
| Vulnerabilidades | Ainda em rascunho (informativo) |
| Vulnerabilidades | Sem endpoint ou ativo afetado |
| Autoria | Nome do auditor não registrado |
| Endpoints | Leitura do histórico ainda não chegou ao fim (informativo) |

Os avisos não impedem exportar rascunhos intermediários.

### 8.2 Situação do relatório

| Situação | Efeito |
|---|---|
| **Rascunho** | Planilha, Word, HTML e pacote ZIP saem com a marca "Rascunho · versão não submetida" |
| **Versão final** | Os arquivos saem sem a marca |

Botões: **Marcar como versão final** e **Voltar para rascunho**. Se houver avisos na conferência, a tela lembra de revisá-los antes. Marque como versão final só quando for enviar ao revisor.

A situação do relatório é diferente da situação de cada vulnerabilidade. Vulnerabilidade em Rascunho continua aparecendo como rascunho, mesmo na versão final do relatório.

### 8.3 Gerar entregáveis

| Entregável | Botão | Conteúdo |
|---|---|---|
| Planilha de auditoria (.xlsx) | **Exportar planilha Excel** | Quatro abas: Dados do Alvo, checklist, Hosts e Endpoints e Vulnerabilidades. A aba da checklist se chama Checklist Web, Checklist API ou Checklist Web e API, conforme as checklists do trabalho |
| Relatório editável (.docx) | **Exportar relatório Word** | Identificação do alvo, resumo de criticidades, detalhamento dos apontamentos, evidências sanitizadas e cobertura |
| Relatório de leitura (.html) | **Exportar HTML** | Arquivo único para leitura e impressão em PDF pelo navegador |
| Pacote de revisão (.zip) | **Exportar pacote ZIP** | Planilha, Word, HTML, evidências sanitizadas, dados estruturados, manifesto e arquivo de checksums SHA-256 |

Os arquivos levam o nome do trabalho no início, por exemplo `<nome>_Planilha_EHT.xlsx` e `<nome>_Pacote_Revisao.zip`.

Detalhes que valem para os relatórios:

- só sai evidência vinculada a vulnerabilidade;
- a aba Hosts e Endpoints da planilha deixa de fora arquivos estáticos e endpoints Fora de escopo, e informa até onde o histórico foi lido;
- a nota do analista não sai.

O pacote ZIP tem esta estrutura:

| Caminho | Conteúdo |
|---|---|
| `relatorios/` | Planilha, Word e HTML |
| `evidencias/` | Um arquivo `.sanitized.txt` por evidência, com título, perfil, SHA-256 e texto |
| `dados/` | Endpoints, checklist e vulnerabilidades em JSONL |
| `snapshot.json` | Retrato completo do trabalho |
| `manifest.json` | Lista dos arquivos com hash e tamanho |
| `SHA256SUMS.txt` | Hash SHA-256 de cada arquivo |

**Verificar integridade de um pacote** confere um ZIP recebido contra o próprio manifesto. A linha de situação abaixo dos botões mostra o resultado e o SHA-256 do último pacote gerado.

### 8.4 Exportar para o SYNAPSE

Grava um bundle com alvo, escopo, endpoints, checklist e as evidências escolhidas, já sanitizadas, na pasta `4-Analysis/eht/bundles/` do engagement do SYNAPSE.

Passos:

1. Em **Pasta do engagement no SYNAPSE (a que contém .engagement.json)**, informe o caminho completo. Ex.: `C:\SYNAPSE\engagements\app-exemplo`.
2. Clique em **Conferir e salvar**. A pasta precisa ter o `.engagement.json` deste projeto do Caido. A pasta fica salva por projeto.
3. Em **Evidências no pacote**, marque as evidências. **Todas** e **Nenhuma** ajudam na seleção. Evidência nova já entra marcada.
4. Escolha as opções:
   - **Incluir os sinais do tráfego**: vem marcada. Leva só nomes de parâmetros, cookies e cabeçalhos, sem valores;
   - **Incluir o resumo das vulnerabilidades registradas**: vem desmarcada. Leva título, situação, criticidade, CWE, ativos e itens vinculados. Descrição, impacto e notas ficam fora.
5. Clique em **Conferir antes de exportar**. A tela mostra contagens, hosts autorizados para o SYNAPSE e avisos.
6. Se o escopo tiver destinos internos, aparece a caixa **O escopo autorizado inclui destinos internos (...)**. Marque só se o escopo realmente os inclui.
7. Clique em **Exportar bundle**. O botão só habilita depois da conferência.

Ficam fora do bundle: nomes de pessoas, usuários e origem de credencial dos perfis, notas livres e o texto original das evidências.

Se a pasta do engagement não estiver configurada ou falhar, o bundle vai para a pasta do plugin. A tela mostra o caminho. Copie a pasta inteira para `4-Analysis/eht/bundles/` do engagement.

O resultado mostra o identificador do bundle, o local, as contagens, os hosts autorizados e o hash. Sem exportação nova, a seção mostra a última exportação.

### 8.5 Base de conhecimento

**Exportar para a base de conhecimento** baixa `<nome>_Base_Conhecimento_EHT.json`. É um arquivo por trabalho, sempre no mesmo formato: alvo, hosts, endpoints autorizados, situação da checklist e vulnerabilidades com CWE, OWASP, descrição e recomendação. Os textos livres passam de novo pela sanitização.

A caixa **Incluir as evidências vinculadas às vulnerabilidades** vem desmarcada. Marque só depois de revisar: as evidências podem ter usuário de teste e dado de cliente.

Guarde os arquivos de todos os trabalhos numa pasta só, para consolidação posterior.

### 8.6 Levar o trabalho para outro Caido

O arquivo de trabalho leva tudo: alvo, endpoints, evidências, checklist, vulnerabilidades e fila. Ele serve também de backup.

| Botão | O que faz |
|---|---|
| **Exportar trabalho (.json)** | Baixa `<nome>_Trabalho_EHT.json` |
| **Importar trabalho (.json)** | Lê o arquivo e mostra o resumo antes de gravar |

Antes de gravar, o plugin mostra a origem do arquivo, as contagens e a versão do formato. Confirme ou clique em **Cancelar**.

| Origem do arquivo | Botão de confirmação | O que acontece |
|---|---|---|
| Mesmo projeto | **Restaurar trabalho** | Alvo, checklist, vulnerabilidades e anotações da fila voltam ao conteúdo do arquivo. Evidências existentes ficam como estão; as que faltam são recriadas. Endpoints existentes recebem a classificação do arquivo, menos quando ela é Pendente |
| Outro projeto | **Importar para o projeto atual** | Alvo, checklist, vulnerabilidades e evidências são copiados. Se o projeto de origem estiver no mesmo Caido, os registros recebem identificadores novos. Endpoints entram sem repetir os existentes. A fila fica de fora, porque aponta para o histórico do outro Caido. O projeto de origem não muda |

Cuidados:

- Se o projeto de origem está no mesmo Caido, importar o mesmo arquivo duas vezes cria cópias repetidas. Em outro Caido, os identificadores se mantêm e a segunda importação atualiza os registros em vez de duplicar.
- Depois da importação, o relatório volta para Rascunho.
- A importação é feita de uma vez. Se falhar, nada é gravado.
- O texto, o título e a legenda das evidências passam de novo pelo sanitizador. O que já veio sanitizado não muda.
- Arquivo gerado por uma versão mais nova do plugin é recusado. Atualize o plugin antes de importar.
- O arquivo traz evidências sanitizadas, nomes de perfis e usuários de teste. Guarde-o com a mesma classificação do trabalho.

Para continuar em outra máquina: exporte aqui, abra ou crie um projeto no outro Caido, vá à mesma aba e importe.

---

## 9. Aba SYNAPSE

Na operação direta, o SYNAPSE grava no projeto durante a investigação. Ele pode:

- preencher itens da checklist;
- criar ou atualizar rascunhos de vulnerabilidade;
- incluir evidências, capturadas do histórico do Caido ou a partir de texto, sempre sanitizadas;
- incluir endpoints no inventário;
- mudar a classificação de escopo de um endpoint.

Regras que o plugin aplica:

| Regra | Como fica |
|---|---|
| O SYNAPSE não apaga nada | Só você remove registros |
| O SYNAPSE não confirma vulnerabilidade | Tudo o que ele cria é Rascunho. Vulnerabilidade fora de Rascunho não muda por ele |
| O que você preencheu não muda sem você | Alterar um registro seu exige a sua autorização na conversa com o SYNAPSE |
| Escopo não cresce sozinho | Marcar endpoint como Autorizado sempre exige a sua autorização |
| Tudo fica marcado | O que o SYNAPSE grava fica com a marca SYNAPSE e não revisado até você salvar ou marcar como revisado |
| Tudo fica registrado | Cada pedido, atendido ou recusado, vira uma linha no histórico |

### 9.1 Chave por projeto

**Permitir que o SYNAPSE altere este projeto** vem desligada.

- Desligada, o plugin recusa todo pedido de gravação do SYNAPSE neste projeto e registra a recusa.
- A chave vale só para o projeto atual. Ela evita gravação no projeto errado.
- A chave não é controle de acesso. Ela não impede quem tem o token do Caido de chamar o plugin.

### 9.2 Histórico

A seção **O que o SYNAPSE fez neste projeto** lista cada pedido. O histórico só cresce. Desfazer grava uma linha nova.

| Coluna | Conteúdo |
|---|---|
| **Quando** | Data e hora |
| **Onde** | Checklist, Vulnerabilidade, Evidência ou Endpoint, com o identificador |
| **O que mudou** | Resumo da mudança e **Motivo do SYNAPSE** |
| **Base** | Investigação do SYNAPSE, autorização usada e indicação de tráfego ativo |
| **Situação** | Não revisado, Revisado, Gravado, Recusado, Sem mudança ou Desfeito |
| **Ação** | **Desfazer**, quando possível |

Filtros: **Todas as execuções** ou uma execução específica, e **Mostrar tudo**, **Só o que foi gravado** ou **Só recusas**.

### 9.3 Revisão

Há três formas de revisar o que o SYNAPSE gravou:

1. Abrir o item na checklist ou a vulnerabilidade e salvar.
2. Clicar em **Marcar como revisado** na faixa do formulário.
3. Clicar em **Marcar todos como revisados** na aba SYNAPSE e confirmar em **Marcar todos**.

A marca de revisado diz que você conferiu o conteúdo. Ela vale só para a versão que estava na tela. Se o SYNAPSE gravou depois, o registro continua não revisado e o plugin avisa.

Use o filtro **Quem preencheu** da checklist para achar os itens pendentes de revisão.

### 9.4 Desfazer

**Desfazer** volta o valor anterior. Só funciona se o registro ainda está como o SYNAPSE deixou.

| Caso | Resultado |
|---|---|
| Item da checklist | Volta ao valor anterior, ou a Pendente se era novo |
| Vulnerabilidade atualizada | Volta ao valor anterior |
| Rascunho criado pelo SYNAPSE | É removido |
| Evidência | É removida, se não tiver vínculo |
| Endpoint incluído | É removido, se não apareceu no tráfego depois |
| Escopo de endpoint | Volta à classificação anterior |
| Você editou o registro depois | O plugin recusa e o ajuste fica com você |
| Vulnerabilidade marcada nos Findings do Caido depois da alteração | O plugin recusa. Ajuste à mão |

---

## 10. Comandos do menu de contexto e do Replay

### 10.1 Menu de contexto

Os dois comandos aparecem no grupo **EHT Workbench**, ao clicar com o botão direito numa linha do HTTP History, no painel da requisição ou no painel da resposta.

| Comando | O que faz |
|---|---|
| **EHT: Salvar na fila de análise** | Inclui as requisições selecionadas na fila. Aceita várias de uma vez, até 100 por comando. Requisição já presente não é repetida |
| **EHT: Capturar evidência sanitizada** | Abre a prévia da evidência sanitizada com requisição e resposta. Com várias selecionadas, monta uma evidência em cadeia (seção 11.5) |

### 10.2 Barra do Replay

Na barra da sessão do Replay há dois botões com os mesmos comandos: lista (salvar na fila) e câmera (capturar evidência).

- Eles valem para a requisição já enviada que está na tela, com a resposta.
- Rascunho ainda não enviado não está no histórico. Envie a requisição antes.

### 10.3 Visualização EHT da resposta

No HTTP History e no Replay, o painel da resposta ganha a visualização **EHT**. Ela mostra a **Prévia sanitizada de evidência (EHT)**: os primeiros 6.000 caracteres da resposta, já sanitizados, com o status HTTP e a contagem de dados ocultados. Use para conferir o que sairia numa evidência antes de capturar.

### 10.4 Abrir no Replay

O botão **Abrir no Replay** aparece na fila, nas evidências capturadas do histórico e nas vulnerabilidades com evidência vinculada. Ele cria uma sessão nova no Replay com a requisição e leva você até ela.

---

## 11. Evidências e sanitização

### 11.1 Como a evidência é guardada

| Versão | Onde fica |
|---|---|
| Texto original | Só no banco local do plugin, no projeto. Não sai em nenhuma exportação |
| Texto sanitizado | Na tela, nos relatórios, no pacote ZIP, no arquivo de trabalho e no bundle do SYNAPSE |
| SHA-256 do texto sanitizado | Na evidência e no pacote ZIP, para conferência de integridade |

A captura junta requisição e resposta. Texto acima de 64.000 caracteres é cortado, e o corte fica marcado no fim com `[TRUNCADO: ...]`.

### 11.2 O que é ocultado automaticamente

Cada trecho ocultado vira um marcador no formato `[OCULTADO:TIPO:xxxxxx]`. O código final é sempre o mesmo para o mesmo valor dentro do projeto. Assim dá para ver que dois trechos tinham o mesmo valor sem expor o valor.

| Tipo | O que cobre |
|---|---|
| Cabeçalhos de autenticação | Authorization, Proxy-Authorization, chaves de API, tokens de sessão, CSRF e qualquer cabeçalho cujo nome contenha token, secret, session, password, api-key, signature ou credential |
| Cookie | Valor de cada cookie. O nome do cookie fica visível |
| Set-Cookie | Valor do cookie. O nome e os atributos (HttpOnly, Secure, SameSite) ficam visíveis, porque costumam ser a própria evidência |
| JWT | Token completo ou truncado |
| Token em Bearer, Basic, Token ou Digest | O valor depois do esquema |
| Campos com nome sensível | Em JSON, XML, CDATA, atributos, formulário, query string, JSON escapado e JSON codificado em URL. Nomes como password, senha, secret, token, apikey, session, credential, signature, cvv, cpf, cnpj, pin, otp, code e key |
| Chave privada | Bloco PEM de chave privada |
| Chave de nuvem | Chave de acesso no padrão AWS |
| E-mail | Qualquer endereço de e-mail |
| CPF e CNPJ | Só números com dígito verificador válido |
| Cartão | Números com bandeira conhecida e dígito verificador válido |

### 11.3 O que não é ocultado

A sanitização não reconhece tudo. Revise o texto antes de salvar. Ficam visíveis, entre outros:

- nomes de pessoas, endereços e telefones;
- números de conta, contrato ou protocolo;
- identificadores em caminhos de URL;
- hosts e IPs internos;
- dados em campos com nome comum, como `nome` ou `descricao`.

### 11.4 A prévia antes de salvar

Toda captura abre a janela **Prévia da evidência sanitizada**. Nada é gravado antes de você confirmar.

| Elemento | Uso |
|---|---|
| Resumo | Quantos trechos foram ocultados e de que tipo. Sem nada reconhecido, a tela pede revisão atenta |
| **Título** | Sugerido com método, host e caminho. Obrigatório |
| **Legenda (opcional)** | O que a evidência demonstra |
| **Requisição** e **Resposta** | Texto que será salvo, em dois campos |
| **Cancelar** | Fecha sem gravar |
| **Salvar evidência** | Grava a evidência |

O título e a legenda também passam pelo sanitizador ao salvar. Um caminho com e-mail ou CPF não fica em claro só porque está no título. Quando a captura passa do limite de tamanho, o plugin sanitiza o texto inteiro antes de cortar, para o corte não partir um segredo no meio.

Na captura do histórico, você pode editar o texto para ocultar mais. Ao salvar, o texto editado passa de novo pelo sanitizador. Texto vazio é recusado.

Na evidência manual, o texto da prévia é só de leitura. Para mudar, feche a prévia e edite o texto original.

### 11.5 Evidência em cadeia

Algumas provas só fazem sentido em sequência. Por exemplo: login como perfil A, leitura do id de um contrato e a mesma leitura feita com o perfil B. Para guardar a sequência como uma evidência só:

1. No HTTP History, selecione as requisições da sequência, até 10. Envios feitos no Replay também aparecem no HTTP History.
2. Use **EHT: Capturar evidência sanitizada** no menu de contexto.
3. A prévia mostra um bloco por passo, na ordem em que as requisições aconteceram, e não na ordem em que você clicou.
4. Em cada passo, escreva uma legenda curta, como "login como perfil A". Pode editar o texto para ocultar mais e usar **Remover passo** para tirar uma requisição que entrou por engano.
5. Clique em **Salvar evidência**.

A evidência fica com o título sugerido **Sequência de N requisições em host**, que você pode trocar. Se você remover passos sem mexer no título, a contagem do título acompanha. Cada passo passa pelo sanitizador em separado, e a legenda também. O mesmo token ou cookie recebe o mesmo marcador em todos os passos, então dá para ver que a sessão é a mesma sem expor o valor.

Nos entregáveis:

| Onde | Como aparece |
|---|---|
| **Sub-aba Evidências sanitizadas** | Um par de requisição e resposta por passo, com **Passo 1 de 3** e a legenda |
| **Fila de análise** | A evidência aparece em cada requisição da sequência que estiver na fila |
| **Word** | Um bloco por passo. Passo muito longo sai cortado, com a indicação de que o texto inteiro está no pacote |
| **HTML** | Um bloco por passo, com o texto inteiro |
| **Pacote de revisão** | O arquivo da evidência lista as requisições do Caido na ordem dos passos |

Com uma requisição só selecionada, a captura funciona como sempre.

---

## 12. Perguntas frequentes e problemas comuns

### A tela mostra "Selecione um projeto no Caido"

Nenhum projeto está aberto. Abra ou crie um projeto no menu lateral do Caido. O cabeçalho mostra **Nenhum projeto selecionado no Caido** enquanto isso. As ações de gravação respondem "Selecione um projeto no Caido" ou "Nenhum projeto ativo".

### Todos os endpoints entraram como Pendente

- O cadastro do alvo não tem host salvo. A mensagem da sincronização avisa: "Nenhum host salvo em Alvo e escopo".
- Ou o host foi digitado e não salvo. Salve em Alvo e escopo. Os Pendentes dos hosts declarados passam a Autorizado.
- Para subdomínios, use `*.exemplo.test`. `exemplo.test` cobre só o próprio domínio.

### A leitura do histórico não chegou ao fim

Cada clique em **Sincronizar histórico** lê uma rodada. Clique de novo até a linha de cobertura dizer que a leitura chegou ao fim do histórico.

### Não consigo salvar um item NOK

NOK exige justificativa. Explique o que foi testado, com qual perfil e o que aconteceu.

### Não consigo confirmar a vulnerabilidade

Falta algum campo do relatório. A mensagem lista o que falta, e o bloco **Detalhes para confirmar** mostra quantos campos faltam e, aberto, quais são. Enquanto isso, salve como Rascunho.

### O vetor CVSS é recusado

O vetor precisa começar com `CVSS:3.1/` e ter as oito métricas base, sem repetição. Corrija o vetor ou apague-o e informe só a nota.

### Não consigo remover uma evidência

A evidência está vinculada a item da checklist ou a vulnerabilidade. A mensagem lista os vínculos. Remova os vínculos e tente de novo.

### Troquei de item e apareceu "Há alterações não salvas"

Você editou o item ou a vulnerabilidade e não salvou. Escolha **Salvar e continuar**, **Descartar alterações** ou **Continuar editando**.

### Apareceu "mudou enquanto você editava"

Outra gravação, em geral do SYNAPSE, alterou o registro depois que você abriu. Se salvar, sua versão substitui a gravada. Para ver a gravada, clique em **Descartar minhas alterações e ver a gravada**.

### "Marcar como revisado" não funcionou

O registro mudou depois que você abriu. Confira a versão gravada e marque de novo.

### "Abrir no Replay" deu erro

A requisição não existe no histórico deste projeto. Isso acontece, por exemplo, com evidência importada de outro projeto.

### O botão do Replay pede "Selecione ao menos uma requisição" ou "Selecione uma requisição para capturar como evidência"

A primeira mensagem vem do botão da fila; a segunda, do botão de evidência. Nos dois casos, a sessão do Replay está com rascunho não enviado. Envie a requisição e use o botão de novo.

### A fila veio vazia depois de importar o trabalho

É o esperado quando o arquivo veio de outro projeto. A fila aponta para o histórico do Caido de origem. As evidências vêm completas, com requisição e resposta.

### Importei o mesmo arquivo duas vezes e tudo duplicou

Isso acontece quando o projeto de origem está no mesmo Caido. Nesse caso, cada importação cria cópias com identificadores novos. Importe cada arquivo uma vez só. Em outro Caido, a segunda importação atualiza os registros e não duplica.

### "Marcar nos Findings do Caido" não aparece

O botão só aparece em vulnerabilidade salva, com evidência capturada do histórico vinculada e ainda não marcada no Caido.

### Um arquivo JavaScript aparece como "lido por uma versão anterior"

Clique em **Reanalisar**. O plugin lê de novo os arquivos guardados e mostra os pontos do lado do cliente.

### O source map não foi lido

O plugin não baixa arquivos. Para conferir se o `.map` está acessível, abra a URL no Replay. Se ele passar pelo Caido, entra no histórico e pode ser lido.

### O bundle do SYNAPSE foi gravado na pasta do plugin

A pasta do engagement não foi configurada ou falhou na conferência. Copie a pasta do bundle, pelo caminho mostrado na tela, para `4-Analysis/eht/bundles/` do engagement.

### O SYNAPSE não consegue gravar no projeto

Confira se **Permitir que o SYNAPSE altere este projeto** está ligada na aba SYNAPSE do projeto certo. As recusas aparecem no histórico com **Só recusas**.

### "Desfazer" foi recusado

O registro mudou depois da alteração do SYNAPSE, a evidência tem vínculo, o endpoint apareceu no tráfego ou a vulnerabilidade foi marcada nos Findings do Caido. A mensagem diz o motivo. Faça o ajuste à mão.
