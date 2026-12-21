> Anexo da [R15](../R15-plugins-caido-burp.md). Levantamento bruto feito em 21/12/2026. A síntese e a ordem de prioridade valem na R15.

# B. Burp Suite: extensões da BApp Store e recursos nativos do Professional, vistos pelo EHT Workbench

Pesquisa feita em 21/12/2026. Objetivo: achar funções do Burp e das extensões mais usadas que valem a pena trazer para o EHT Workbench (Caido 0.60.0, Windows corporativo, sem rede externa e sem processo auxiliar).

Convenções usadas neste documento:

- **Popularidade** e **Nota** vêm do HTML da BApp Store (atributos `data-executionscore` e `data-rating` de cada linha). A loja mostra os dois só como barra e estrelas. A popularidade é um índice relativo de 0 a 100. A loja não explica como calcula. O MCP Server tem 100 e serve de referência.
- **Licença** é a que a API do GitHub informa para o espelho `github.com/PortSwigger/<repo>` indicado na página da BApp. "sem LICENSE" quer dizer que o espelho não tem arquivo de licença reconhecido. Nesse caso o código fica tratado como "todos os direitos reservados": só descrever a função, nunca copiar. O upstream do autor pode ter licença diferente (não verificado, salvo onde indicado).
- **(a)** o EHT Workbench já tem algo parecido? **(b)** o Caido 0.60.0 cobre nativamente, ou existe plugin do Caido? **(c)** cabe nas restrições? Precisa de rede externa? **(d)** vale trazer e de que forma? **(e)** esforço: P (dias), M (uma a duas semanas), G (mais que isso).
- Decisões do usuário já registradas e respeitadas aqui: a matriz de autorização (reenvio de requisições com a sessão de outro perfil) ficou fora do plano, e o teste de outro perfil segue manual pelo Replay (`docs/architecture/ARQUITETURA.md`, seção 1). Também não haverá função de diferença entre respostas [corrigido na síntese R15: essa decisão não está registrada no repositório; a comparação de respostas fica como ponto aberto]. E vale a regra de projeto de que o plugin "lê o histórico do Caido e nunca envia requisição ao alvo" (mesma seção). Toda ideia que exige envio ativo aparece marcada.

## 1. Fontes

Todas acessadas em 21/12/2026.

**BApp Store e repositórios**

| Fonte | URL |
|---|---|
| BApp Store, lista completa (442 extensões, HTML salvo e lido por script) | https://portswigger.net/bappstore |
| Página de cada BApp citada (82 páginas baixadas) | `https://portswigger.net/bappstore/<id>`, link em cada linha da seção 2 |
| Licença, estrelas e último push de cada espelho | API do GitHub, `repos/PortSwigger/<repo>` e `repos/PortSwigger/<repo>/license` |
| Licença do Param Miner, HTTP Request Smuggler e Backslash Powered Scanner (o GitHub mostra NOASSERTION; o arquivo diz Apache 2.0) | https://github.com/PortSwigger/param-miner/blob/master/LICENSE, https://github.com/PortSwigger/http-request-smuggler, https://github.com/PortSwigger/backslash-powered-scanner |
| Licença da base do Retire.js (Apache-2.0) | https://github.com/RetireJS/retire.js |

**Documentação do Burp Suite Professional**

| Tema | URL |
|---|---|
| Organizer | https://portswigger.net/burp/documentation/desktop/tools/organizer |
| Organizer, situações e notas | https://portswigger.net/burp/documentation/desktop/tools/organizer/annotate |
| Logger | https://portswigger.net/burp/documentation/desktop/tools/logger |
| Task Logger | https://portswigger.net/burp/documentation/desktop/tools/logger/task |
| Bambdas | https://portswigger.net/burp/documentation/desktop/extend-burp/bambdas |
| Colunas customizadas do HTTP history | https://portswigger.net/burp/documentation/desktop/tools/proxy/http-history/custom-columns |
| Comparer | https://portswigger.net/burp/documentation/desktop/tools/comparer |
| Sequencer | https://portswigger.net/burp/documentation/desktop/tools/sequencer |
| Sequencer, testes estatísticos | https://portswigger.net/burp/documentation/desktop/tools/sequencer/results/tests |
| Site map | https://portswigger.net/burp/documentation/desktop/tools/target/site-map |
| Site map, filtro e anotações | https://portswigger.net/burp/documentation/desktop/tools/target/site-map/site-map-filter |
| Comparação de site maps | https://portswigger.net/burp/documentation/desktop/tools/target/site-map/comparing |
| Relatórios | https://portswigger.net/burp/documentation/desktop/running-scans/reporting |
| Opções do relatório | https://portswigger.net/burp/documentation/desktop/running-scans/reporting/report-settings |
| Definição de achado (exemplo: XSS refletido) | https://portswigger.net/kb/issues/00200300_cross-site-scripting-reflected |
| Lista de vulnerabilidades do scanner | https://portswigger.net/burp/documentation/scanner/vulnerabilities-list |
| Live tasks | https://portswigger.net/burp/documentation/desktop/running-scans/live-tasks |
| Audit items | https://portswigger.net/burp/documentation/desktop/running-scans/results/audit-items |
| DOM Invader | https://portswigger.net/burp/documentation/desktop/tools/dom-invader |
| Collaborator | https://portswigger.net/burp/documentation/collaborator |
| Criação de extensões (Montoya) | https://portswigger.net/burp/documentation/desktop/extend-burp/extensions/creating |
| Javadoc `MontoyaApi` | https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/MontoyaApi.html |
| Javadoc `HttpRequestResponse` (marcadores e anotações) | https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/http/message/HttpRequestResponse.html |
| Javadoc `AuditIssue` | https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/scanner/audit/issues/AuditIssue.html |
| Burp AI | https://portswigger.net/burp/documentation/desktop/burp-ai |
| Burp AT | https://portswigger.net/burp/documentation/desktop/burp-at |
| IA, dados e confiança | https://portswigger.net/burp/documentation/ai-features/trust |
| Projetos | https://portswigger.net/burp/documentation/desktop/projects |
| Sessões, regras e macros | https://portswigger.net/burp/documentation/desktop/settings/sessions |
| Logins gravados | https://portswigger.net/burp/documentation/desktop/running-scans/configuring-app-logins/adding-recorded-logins |

**Caido**

| Fonte | URL ou caminho |
|---|---|
| Migração do Burp, ferramentas | https://docs.caido.io/burp-suite/core/tools |
| Migração do Burp, extensões (tabela BApp para plugin) | https://docs.caido.io/burp-suite/extensibility/extensions |
| Migração do Burp, Bambdas | https://docs.caido.io/burp-suite/extensibility/bambdas |
| Migração do Burp, projeto e configuração | https://docs.caido.io/burp-suite/core/project-and-configuration |
| Migração do Burp, alvo e escopo | https://docs.caido.io/burp-suite/core/target-and-scope |
| Migração do Burp, relatório | https://docs.caido.io/burp-suite/core/reporting |
| Migração do Burp, IA | https://docs.caido.io/burp-suite/core/ai |
| Catálogo da loja de plugins (88 pacotes, com licença) | `Referencias/caido-store/plugin_packages.json` (commit `5a6526c`, 10/12/2026) |
| Tipos do SDK 0.60.0 | `Referencias/caido-sdk/packages/sdk-frontend/src/types/sdks/*.d.ts` e `quickjs-types/src/caido/requests.d.ts` (commit `0788cf7`) |
| Guias de plugin | `Referencias/caido-docs/src/plugins/guides/` (`filters.md`, `findings.md`, `ai.md`, `replay.md`, `sitemap.md`) |
| Pesquisa anterior do projeto | `docs/research/R01-sdk-runtime.md` |

**EHT Workbench**

`README.md`, `docs/manual/MANUAL_DE_USO.md` (sumário e seções 5, 7, 8 e 11), `docs/architecture/ARQUITETURA.md` (seções 1 a 5 e 10), `plugin/packages/backend/src/schema.ts` (tabelas) e `plugin/packages/shared/src/passive.ts` (verificações passivas).

## 2. Inventário das extensões

82 extensões, escolhidas entre as 442 da loja pelas áreas pedidas e pela popularidade. A ordem dentro de cada grupo segue a relevância para o EHT. "Secret Finder" não existe na BApp Store com esse nome. O equivalente mais próximo é o Sensitive Discoverer, e há integrações com TruffleHog e Gitleaks que dependem de executável externo.

As 15 mais populares da loja inteira, para referência: MCP Server (100), JWT Editor (96,4), JS Miner (89,0), JSON Web Tokens (88,6), Param Miner (85,6), Autorize (82,1), Active Scan++ (81,0), Retire.js (79,2), Turbo Intruder (78,1), Logger++ (75,6), HTTP Request Smuggler (75,5), Content Type Converter (73,9), Hackvertor (70,0), InQL (69,2), Auth Analyzer (68,5).

**Autorização e controle de acesso**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Autorize](https://portswigger.net/bappstore/f9bbac8c4acf4aefa4d7dc92a991af2f) | [sem LICENSE](https://github.com/PortSwigger/autorize) | 82,06 | 4,56 | Pro, Community | 2026-02-24 | Repete as requisições do usuário privilegiado com a sessão de outro perfil ou sem sessão e marca se a autorização foi aplicada. |
| [Auth Analyzer](https://portswigger.net/bappstore/7db49799266c4f85866f54d9eab82c89) | [MIT](https://github.com/PortSwigger/auth-analyzer) | 68,51 | 4,75 | Pro, Community | 2024-05-08 | Repete requisições com cabeçalhos e tokens de outros perfis, extrai e troca CSRF e sessão, e classifica cada resposta. |
| [AuthMatrix](https://portswigger.net/bappstore/30d8ee9f40c041b0bfec67441aad158e) | [MIT](https://github.com/PortSwigger/auth-matrix) | 26,75 | 4,63 | Pro, Community | 2021-10-15 | Matriz de usuários, papéis e requisições definida antes do teste; executa todas as combinações e colore o resultado. |
| [AutoRepeater](https://portswigger.net/bappstore/f89f2837c22c4ab4b772f31522647ed8) | [MIT](https://github.com/PortSwigger/auto-repeater) | 34,56 | 3,87 | Pro, Community | 2023-06-06 | Duplica e modifica requisições por regras e mostra a diferença entre original e modificada. |
| [Multi Session Replay](https://portswigger.net/bappstore/47319d00cae2447e8319db423913e19c) | [sem LICENSE](https://github.com/PortSwigger/multi-session-replay) | 5,32 | 4,66 | Pro, Community | 2017-10-03 | Reenvia um conjunto de requisições em várias sessões para procurar escalada de privilégio. |
| [Permitter](https://portswigger.net/bappstore/16c6952955d24498856b307eb4fb05ad) | [AGPL-3.0](https://github.com/PortSwigger/permitter) | 0,61 | 3 | Pro, Community | 2026-11-19 | Testa autorização por papel a partir do histórico ou do site map; exporta CSV e HTML com requisição e resposta. |
| [403 Bypasser](https://portswigger.net/bappstore/444407b96d9c4de0adb7aed89e826122) | [sem LICENSE](https://github.com/PortSwigger/403-bypasser) | 62,14 | 4,3 | Pro | 2022-09-27 | Gera variações de caminho, cabeçalho e método para tentar contornar respostas 403. |

**Sessão e tokens**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [JWT Editor](https://portswigger.net/bappstore/26aaa5ded2f74beea19e2ed8345a93dd) | [Apache-2.0](https://github.com/PortSwigger/jwt-editor) | 96,36 | 4,18 | Pro, Community | 2026-09-07 | Edita, assina, verifica e cifra JWT; destaca JWT no histórico; ataques comuns a JWS. |
| [JSON Web Tokens](https://portswigger.net/bappstore/f923cbf91698420890354c1d8958fee6) | [GPL-3.0](https://github.com/PortSwigger/json-web-tokens) | 88,56 | 4,33 | Pro, Community | 2025-06-13 | Decodifica e altera JWT, confere validade (exp, nbf, iat) e automatiza ataques como alg none. |
| [JWT Scanner](https://portswigger.net/bappstore/be6af6a556df4423846b25080dbde88c) | [MIT](https://github.com/PortSwigger/jwt-scanner) | 61,34 | 4,42 | Pro | 2026-11-19 | Testes automáticos de JWT: assinatura ausente, alg none, confusão de algoritmo, chave pública exposta. |
| [Session Timeout Test](https://portswigger.net/bappstore/c4bfd29882974712a1d69c6d8f05874e) | [sem LICENSE](https://github.com/PortSwigger/session-timeout-test) | 9,23 | 3,82 | Pro, Community | 2014-07-01 | Repete a mesma requisição com intervalos crescentes até a resposta indicar sessão expirada. |
| [Token Extractor](https://portswigger.net/bappstore/f24211fa6fcd4bbea6b21f99c5cad27a) | [sem LICENSE](https://github.com/PortSwigger/token-extractor) | 13,37 | 4,39 | Pro, Community | 2022-02-10 | Extrai um valor da resposta por regex e troca nas requisições seguintes. |
| [Stepper](https://portswigger.net/bappstore/065d156ecefd480fa3efa36e05d55f77) | [AGPL-3.0](https://github.com/PortSwigger/stepper) | 16,42 | 4,81 | Pro, Community | 2026-12-18 | Sequências de várias etapas com variáveis extraídas, para login e renovação de token. |
| [Swapper](https://portswigger.net/bappstore/0077e9930f0147679b6c5ddbedac52be) | [AGPL-3.0](https://github.com/PortSwigger/swapper) | 5,7 | 5 | Pro, Community | 2026-04-30 | Renova token periodicamente num endpoint e troca nas requisições de saída. |
| [SAML Raider](https://portswigger.net/bappstore/c61cfa893bb14db4b01775554f7b802e) | [MIT](https://github.com/PortSwigger/saml-raider) | 44,48 | 4,78 | Pro, Community | 2026-02-24 | Editor de mensagens SAML, ataques XSW, remoção e falsificação de assinatura, gestão de certificados. |
| [OAUTH Scan](https://portswigger.net/bappstore/8ef2db1173e8432c8797831c2e730727) | [GPL-3.0](https://github.com/PortSwigger/oauth-scan) | 38,24 | 4,45 | Pro, DAST | 2024-12-03 | Verificações passivas e ativas de OAuth 2.0 e OpenID Connect. |

**Registro, organização e anotação**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Logger++](https://portswigger.net/bappstore/470b7057b86f41c396a97903377f3d81) | [AGPL-3.0](https://github.com/PortSwigger/logger-plus-plus) | 75,55 | 4,76 | Pro, Community | 2023-07-06 | Registra o tráfego de todas as ferramentas, com filtros avançados, grep com grupos de captura e exportação CSV. |
| [Flow](https://portswigger.net/bappstore/ee1c45f4cc084304b2af4b7e92c0a49d) | [MIT](https://github.com/PortSwigger/flow) | 35,57 | 4,82 | Pro, Community | 2022-02-10 | Visão de histórico para todas as ferramentas, inclusive requisições ainda sem resposta. |
| [Request Highlighter](https://portswigger.net/bappstore/11729a617d8d4d3b87c82e34b71885c3) | [MIT](https://github.com/PortSwigger/request-highlighter) | 21,15 | 4,38 | Pro, Community | 2018-07-23 | Colore automaticamente as requisições do histórico pelo conteúdo de um cabeçalho (sessão, host, navegador). |
| [Highlighter And Extractor](https://portswigger.net/bappstore/a7609ae2055342e9b6ffcf7cbcacf019) | [Apache-2.0](https://github.com/PortSwigger/highlighter-and-extractor) | 50,57 | 4,54 | Pro, Community | 2026-07-23 | Marca e extrai informações das mensagens por regras de regex agrupadas. |
| [Bookmarks](https://portswigger.net/bappstore/ef6d970f0d11452ea024691dffb4b39c) | [MIT](https://github.com/PortSwigger/bookmarks) | 2,38 | 4,81 | Pro, Community | 2020-05-21 | Guarda requisições para revisitar, com busca e destaque no histórico. |
| [Scope Monitor](https://portswigger.net/bappstore/15124a42560944878ee4bc5e53104733) | [sem LICENSE](https://github.com/PortSwigger/scope-monitor) | 1,64 | 5 | Pro, Community | 2019-10-07 | Mantém a lista de endpoints únicos e marca cada um como analisado ou não; avisa quando aparece endpoint novo. |
| [Progress Tracker](https://portswigger.net/bappstore/17544cadcec64dcf8ed68df8518592e4) | [GPL-3.0](https://github.com/PortSwigger/progress-tracker) | 1,4 | 4,61 | Pro, Community | 2020-03-04 | Itens únicos por host, caminho e método, com situação, comentário e etiquetas editáveis. |
| [Commentator](https://portswigger.net/bappstore/fc5658afca9144d7b49f611aac557539) | [MIT](https://github.com/PortSwigger/commentator) | 0,85 | 4,8 | Pro, Community | 2022-02-10 | Gera comentários nas requisições selecionadas a partir de regex. |
| [Organizer Notes](https://portswigger.net/bappstore/bb614d01ab55447d88647bbc8ec09b51) | [MIT](https://github.com/PortSwigger/organizer-notes) | 4,79 | 5 | Pro, Community | 2026-12-18 | Notas com categorias anexadas às requisições do Organizer; importa e exporta JSON. |
| [Notes](https://portswigger.net/bappstore/b150353ea3d54f61bdc482a4a8470356) | [GPL-3.0](https://github.com/PortSwigger/notes) | 14,06 | 4,16 | Pro, Community | 2014-07-01 | Aba de notas e planilhas dentro do Burp, com envio de requisições para os documentos. |
| [Logic Mapper](https://portswigger.net/bappstore/ecc8609971b34364a16e8804e9e276be) | [sem LICENSE](https://github.com/PortSwigger/logic-mapper) | 9,5 | 5 | Pro | 2026-07-30 | Desenha o fluxo de negócio como nós de requisição num quadro, com notas por etapa. |
| [Pentest Mapper](https://portswigger.net/bappstore/af490ae7e79546fa81a28d8d0b90874e) | [Apache-2.0](https://github.com/PortSwigger/pentest-mapper) | 6,17 | 4,8 | Pro, Community | 2023-11-23 | Liga cada chamada de API a um fluxo, a uma checklist própria e às vulnerabilidades. |
| [Autowasp](https://portswigger.net/bappstore/b89968942a3e4cab916b6c761beb2003) | [MIT](https://github.com/PortSwigger/autowasp) | 16,67 | 4,51 | Pro | 2022-02-10 | Checklist do OWASP WSTG ligada aos achados do Burp, com exportação para Excel. |
| [MindMap Exporter](https://portswigger.net/bappstore/676b2e91c5a347289fca66fa67cca545) | [sem LICENSE](https://github.com/PortSwigger/mind-map-exporter) | 2,62 | 2,7 | Pro, Community | 2017-01-25 | Ajuda a documentar os testes de mapeamento de caminhos e pontos de entrada do guia OWASP v4. |
| [Request Timer](https://portswigger.net/bappstore/56675bcf2a804d3096465b2868ec1d65) | [MIT](https://github.com/PortSwigger/request-timer) | 24,66 | 4,51 | Pro, Community | 2017-11-08 | Registra o tempo de resposta das requisições de todas as ferramentas. |

**Descoberta de superfície e parâmetros**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Param Miner](https://portswigger.net/bappstore/17d2949a985c4b7ca092728dba871943) | [Apache-2.0](https://github.com/PortSwigger/param-miner) | 85,6 | 4,55 | Pro, Community | 2026-08-05 | Descobre parâmetros, cabeçalhos e cookies ocultos por adivinhação com busca binária. |
| [Backslash Powered Scanner](https://portswigger.net/bappstore/9cff8c55432a45808432e26dbb2b41d8) | [Apache-2.0](https://github.com/PortSwigger/backslash-powered-scanner) | 65,27 | 4,74 | Pro, DAST | 2025-04-30 | Procura classes conhecidas e desconhecidas de injeção do lado do servidor por comparação de respostas. |
| [Content Type Converter](https://portswigger.net/bappstore/db57ecbe2cb7446292a94aa6181c9278) | [sem LICENSE](https://github.com/PortSwigger/content-type-converter) | 73,93 | 4,61 | Pro, Community | 2017-01-23 | Converte o corpo entre JSON, XML e formulário para testar se o servidor aceita outro formato. |
| [GAP (Get All Parameters, Links, and Words)](https://portswigger.net/bappstore/815bb4ab64e240618dc673d65016e919) | [sem LICENSE](https://github.com/PortSwigger/get-all-parameters) | 48,06 | 4,68 | Pro, Community | 2026-01-07 | Reúne nomes de parâmetros, links e palavras do tráfego e gera lista para o alvo. |
| [Reflected Parameters](https://portswigger.net/bappstore/8e8f6bb313db46ba9e0a7539d3726651) | [sem LICENSE](https://github.com/PortSwigger/reflected-parameters) | 45,14 | 4,61 | Pro | 2014-11-10 | Aponta valores de parâmetros de requisição que voltam na resposta. |
| [Paramalyzer](https://portswigger.net/bappstore/0ac13c45adff4e31a3ca8dc76dd6286c) | [sem LICENSE](https://github.com/PortSwigger/paramalyzer) | 29,24 | 4,85 | Pro, Community | 2022-10-25 | Análise de parâmetros do tráfego em escopo: dado sensível, hash, decodificação e reflexão. |
| [Response Overview](https://portswigger.net/bappstore/e63f09f290ad4d9ea20031e84767b303) | [sem LICENSE](https://github.com/PortSwigger/response-overview) | 16,81 | 5 | Pro, Community | 2026-01-20 | Agrupa respostas por semelhança do corpo e mostra um exemplo por grupo, para achar respostas raras. |
| [Packet Purifier](https://portswigger.net/bappstore/8eac0db6c905449ea747398a229fbf6b) | [sem LICENSE](https://github.com/PortSwigger/packet-purifier) | 4,7 | 5 | Pro, Community | 2026-03-03 | Remove cada parâmetro, cookie e cabeçalho e compara com a linha de base para achar o que influencia a resposta. |
| [UUID Detector](https://portswigger.net/bappstore/65f32f209a72480ea5f1a0dac4f38248) | [MIT](https://github.com/PortSwigger/uuid-detector) | 15,3 | 4,18 | Pro, Community | 2017-02-23 | Aponta UUID e GUID vistos nas requisições. |

**JavaScript e segredos**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [JS Miner](https://portswigger.net/bappstore/0ab7a94d8e11449daaf0fb387431225b) | [Apache-2.0](https://github.com/PortSwigger/js-miner) | 88,97 | 4,21 | Pro | 2023-07-20 | Procura segredos (com entropia), subdomínios, URLs de nuvem e outros itens em JS e JSON estáticos. |
| [JS Link Finder](https://portswigger.net/bappstore/0e61c786db0c4ac787a08c4516d52ccf) | [MIT](https://github.com/PortSwigger/js-link-finder) | 66,18 | 4,36 | Pro | 2019-09-05 | Extrai endpoints de arquivos JavaScript de forma passiva. |
| [Retire.js](https://portswigger.net/bappstore/36238b534a78494db9bf2d03f112265c) | [Apache-2.0](https://github.com/PortSwigger/retire-js) | 79,17 | 4,7 | Pro | 2021-12-14 | Identifica bibliotecas JavaScript com versão vulnerável pela base do Retire.js. |
| [Sensitive Discoverer](https://portswigger.net/bappstore/81e073a640964b2ea3af0da93d048dbd) | [Apache-2.0](https://github.com/PortSwigger/sensitive-discoverer) | 59,4 | 4,76 | Pro, Community | 2024-11-15 | Aplica listas de regex a todas as mensagens para achar dado sensível; exporta CSV e JSON. |

**API**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [OpenAPI Parser](https://portswigger.net/bappstore/6bf7574b632847faaaa4eb5e42f1757c) | [Apache-2.0](https://github.com/PortSwigger/openapi-parser) | 44,28 | 3,05 | Pro, Community | 2024-02-22 | Lê OpenAPI 2.0, 3.0 e 3.1 de arquivo ou URL e monta as requisições para as ferramentas. |
| [SpecOps, OpenAPI/Swagger Workbench](https://portswigger.net/bappstore/a7244f1092db4db3a609e4c306307312) | [Apache-2.0](https://github.com/PortSwigger/spec-ops-openapi-swagger-workbench) | 12,62 | 4,33 | Pro | 2026-08-27 | Bancada de teste por especificação: parâmetros globais, perfis de autenticação, envio em lote. |
| [InQL - GraphQL Scanner](https://portswigger.net/bappstore/296e9a0730384be4b2fffef7b4e19b1f) | [Apache-2.0](https://github.com/PortSwigger/inql) | 69,2 | 4,25 | Pro, Community | 2026-02-16 | Analisa o esquema GraphQL, gera consultas e mutações e aponta pontos de interesse. |
| [GraphQL Raider](https://portswigger.net/bappstore/4841f0d78a554ca381c65b26d48207e6) | [sem LICENSE](https://github.com/PortSwigger/graphql-raider) | 58,62 | 4,69 | Pro | 2019-08-12 | Separa consulta e variáveis GraphQL em abas e cria pontos de inserção para o scanner. |
| [Postman Burp Importer](https://portswigger.net/bappstore/8370c8ea741e4dbabe892a561e10544a) | [MIT](https://github.com/PortSwigger/postman-burp-importer) | 34,16 | 5 | Pro, Community | 2025-11-27 | Importa coleções e ambientes do Postman para o Repeater ou o site map. |
| [Postman Integration](https://portswigger.net/bappstore/6ae9ede3630949748842a43518e840a7) | [MIT](https://github.com/PortSwigger/postman-integration) | 19,97 | 4,35 | Pro, Community | 2022-09-07 | Gera uma coleção do Postman a partir das requisições escolhidas. |
| [API Exporter](https://portswigger.net/bappstore/71548f4df67945fdb81177db1f5e8984) | [sem LICENSE](https://github.com/PortSwigger/api-exporter) | 30,59 | 4,2 | Pro, Community | 2025-06-13 | Gera documentação OpenAPI 3.1 e Postman 2.1 a partir do tráfego. |
| [Wsdler](https://portswigger.net/bappstore/594a49bb233748f2bc80a9eb18a2e08f) | [sem LICENSE](https://github.com/PortSwigger/wsdler) | 46,32 | 4,48 | Pro, Community | 2016-11-01 | Lê WSDL e gera requisições SOAP para cada operação. |
| [OWASP API Security Top 10 Scanner](https://portswigger.net/bappstore/4894a4ba29ec4303990196a6bbc5d67b) | [MIT](https://github.com/PortSwigger/owasp-api-security-top-ten-scanner) | 43,01 | 5 | Pro, DAST | 2026-07-14 | Verificações passivas e ativas rotuladas pelas dez categorias do OWASP API Top 10:2023. |

**Relatório, notas e evidência**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Report Generator](https://portswigger.net/bappstore/a1e1c3e2d80a4db5b5f0fff8b09441e6) | [MIT](https://github.com/PortSwigger/report-generator) | 9,57 | 4,5 | Pro | 2025-07-31 | Relatório de vulnerabilidades em PDF ou Word com categorias do OWASP Top 10 2021, evidência e imagens. |
| [Exporter++](https://portswigger.net/bappstore/a6517c5a526f46719b8b4f6ebca2144f) | [sem LICENSE](https://github.com/PortSwigger/exporter-plus-plus) | 10,0 | 5 | Pro | 2025-12-11 | Exporta achados para Pwndoc, CSV, JSON, XML, Markdown e Docx, com modelos próprios. |
| [Add & Track Custom Issues](https://portswigger.net/bappstore/404965964a5b402d975b19da5f0abeec) | [MIT](https://github.com/PortSwigger/add-track-custom-issues) | 3,04 | 4,62 | Pro | 2022-02-25 | Cria achados manuais a partir de modelos predefinidos de achado. |
| [Manual Scan Issues](https://portswigger.net/bappstore/3ebca77f69434faea1e3e97e0269fe17) | [sem LICENSE](https://github.com/PortSwigger/manual-scan-issues) | 9,1 | 3,95 | Pro | 2017-05-23 | Cria achado manual com todos os campos de um achado nativo do Burp. |
| [Copy Request Response](https://portswigger.net/bappstore/0d05f52c00a64cb2b2bea68744f6316c) | [sem LICENSE](https://github.com/PortSwigger/copy-request-response) | 13,62 | 4,84 | Pro, Community | 2026-02-16 | Copia requisição e resposta, ou só cabeçalhos com o trecho escolhido, para colar no relatório. |
| [Request Redactor X](https://portswigger.net/bappstore/a26e2cd0dc1a4fb89010e46d3924b5a4) | [sem LICENSE](https://github.com/PortSwigger/request-redactor-x) | 2,81 | 5 | Pro, Community | 2026-06-29 | Oculta cabeçalhos e parâmetros sensíveis antes de copiar a requisição para fora. |
| [Hackvertor](https://portswigger.net/bappstore/65033cbd2c344fbabe57ac060b5dd100) | [sem LICENSE](https://github.com/PortSwigger/hackvertor) | 69,97 | 4,76 | Pro, Community | 2026-12-21 | Conversões por etiquetas aninhadas (codificação, hash, cifra) dentro das requisições. |
| [Turbo Intruder](https://portswigger.net/bappstore/9abaa233088242e8be252cd4ff534988) | [AGPL-3.0](https://github.com/PortSwigger/turbo-intruder) | 78,14 | 4,69 | Pro, Community | 2026-10-07 | Envio de grande volume de requisições com scripts em Python e filtragem de resultados. |

**Comparação de respostas**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Diff Last Response](https://portswigger.net/bappstore/902ef17f5aaa4f8eabe00491de3b241d) | [sem LICENSE](https://github.com/PortSwigger/diff-last-response) | 8,5 | 4,2 | Pro, Community | 2022-09-27 | Mostra a diferença entre a resposta anterior e a atual no Repeater. |
| [Sequence Comparer](https://portswigger.net/bappstore/fd75bc61c9364dab833a61312fdaa07d) | [MIT](https://github.com/PortSwigger/sequence-comparer) | 0,0 | 0 | Pro, Community | 2025-05-22 | Compara duas sequências de requisições e respostas, com subsequência comum e diferença por item. |

**Cabeçalhos e configuração**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Additional Scanner Checks](https://portswigger.net/bappstore/a158fd3fc9394253be3aa0bc4c181d1f) | [sem LICENSE](https://github.com/PortSwigger/additional-scanner-checks) | 43,98 | 4,45 | Pro | 2018-12-21 | Verificações passivas extras: sinais de DOM XSS, cabeçalhos de segurança ausentes, redirecionamento para HTTPS. |
| [Software Vulnerability Scanner](https://portswigger.net/bappstore/c9fb79369b56407792a7104e3c4352fb) | [LGPL-3.0](https://github.com/PortSwigger/software-vulnerability-scanner) | 60,27 | 4,45 | Pro | 2025-10-21 | Identifica versões de software e consulta CVEs na API externa do Vulners. |
| [Software Version Reporter](https://portswigger.net/bappstore/ae62baff8fa24150991bad5eaf6d4d38) | [sem LICENSE](https://github.com/PortSwigger/software-version-reporter) | 51,72 | 4,62 | Pro | 2021-04-22 | Aponta versões de software em cabeçalhos e páginas de erro. |
| [Error Message Checks](https://portswigger.net/bappstore/4f01db4b668c4126a68e4673df796f0f) | [sem LICENSE](https://github.com/PortSwigger/error-message-checks) | 48,84 | 4,43 | Pro | 2023-08-15 | Aponta mensagens de erro detalhadas de Java, ASP.NET, PHP e outras. |
| [CSP Auditor](https://portswigger.net/bappstore/35237408a06043e9945a11016fcbac18) | [sem LICENSE](https://github.com/PortSwigger/csp-auditor) | 39,13 | 3,6 | Pro, Community | 2022-02-11 | Mostra a CSP de forma legível e aponta configurações fracas. |
| [CORS*, Additional CORS Checks](https://portswigger.net/bappstore/420a28400bad4c9d85052f8d66d3bbd8) | [sem LICENSE](https://github.com/PortSwigger/additional-cors-checks) | 45,14 | 4,33 | Pro | 2022-06-08 | Envia origens diferentes e aponta reflexão de origem, com ou sem credenciais. |
| [Header Guardian](https://portswigger.net/bappstore/096df707a309468488bc9f7d3340bdba) | [AGPL-3.0](https://github.com/PortSwigger/header-guardian) | 13,29 | 3,25 | Pro | 2024-10-30 | Cabeçalhos de segurança ausentes, mal configurados ou desnecessários. |
| [Headers Analyzer](https://portswigger.net/bappstore/8b4fe2571ec54983b6d6c21fbfe17cb2) | [BSD-3-Clause](https://github.com/PortSwigger/headers-analyzer) | 26,27 | 2,76 | Pro | 2014-11-24 | Verificação passiva de problemas em cabeçalhos HTTP. |
| [Header Change Notifier](https://portswigger.net/bappstore/93af1c4356884fbe9bb470aae6f8e6e0) | [MIT](https://github.com/PortSwigger/header-change-notifier) | 2,72 | 5 | Pro | 2026-03-30 | Avisa quando cabeçalhos de segurança mudam entre respostas do mesmo URL. |
| [SameSite Reporter](https://portswigger.net/bappstore/ea1aa264b86d424ba35760d7e24c9e60) | [MIT](https://github.com/PortSwigger/samesite-reporter) | 8,82 | 4,66 | Pro | 2020-06-12 | Aponta cookies com SameSite ausente ou igual a None. |
| [CSRF Scanner](https://portswigger.net/bappstore/60f172f27a9b49a1b538ed414f9f27c3) | [GPL-3.0](https://github.com/PortSwigger/csrf-scanner) | 51,07 | 4,18 | Pro | 2022-02-04 | Verificação passiva de CSRF. |

**Testes ativos especializados**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [Active Scan++](https://portswigger.net/bappstore/3123d5b5f25c4128894d97ea1acc4976) | [Apache-2.0](https://github.com/PortSwigger/active-scan-plus-plus) | 80,99 | 4,71 | Pro, DAST | 2026-10-22 | Amplia o scanner com verificações de host header, ESI, transformações de entrada e CVEs específicas. |
| [HTTP Request Smuggler](https://portswigger.net/bappstore/aaaa60ef945341e8a450217a54a11646) | [Apache-2.0](https://github.com/PortSwigger/http-request-smuggler) | 75,51 | 4,68 | Pro, Community, DAST | 2026-08-05 | Detecta e explora request smuggling e dessincronização HTTP/1.1 e HTTP/2. |
| [Collaborator Everywhere](https://portswigger.net/bappstore/2495f6fb364d48c3b6c984e226c02968) | [sem LICENSE](https://github.com/PortSwigger/collaborator-everywhere) | 54,88 | 4,65 | Pro | 2025-08-29 | Injeta cargas do Collaborator em cabeçalhos e parâmetros para detectar SSRF e interações cegas. |
| [Upload Scanner](https://portswigger.net/bappstore/b2244cbb6953442cb3c82fa0a0d908fa) | [sem LICENSE](https://github.com/PortSwigger/upload-scanner) | 40,62 | 4,4 | Pro | 2022-02-21 | Testa envio de arquivo com cargas embutidas nos metadados de vários formatos. |

**Inteligência artificial**

| Extensão | Licença (espelho PortSwigger) | Popularidade | Nota | Edições | Atualizada | O que faz |
|---|---|---:|---:|---|---|---|
| [MCP Server](https://portswigger.net/bappstore/9952290f04ed4f628e624d0aa9dccebc) | [GPL-3.0](https://github.com/PortSwigger/mcp-server) | 100,0 | 4,5 | Pro, Community | 2026-12-17 | Expõe funções do Burp a clientes de IA pelo Model Context Protocol. |
| [AI HTTP Analyzer](https://portswigger.net/bappstore/36cb140ac1a6449bbab1bafc18df8cfa) | [MIT](https://github.com/PortSwigger/ai-http-analyzer) | 24,02 | 3,57 | Pro | 2025-03-12 | Envia requisição e resposta a um modelo de IA para apontar vulnerabilidades e gerar PoC. |
| [Repeater Strike](https://portswigger.net/bappstore/c3f3fbf07b724c22908035ce4439ba39) | [sem LICENSE](https://github.com/PortSwigger/repeater-strike) | 13,74 | 5 | Pro | 2025-07-14 | Usa o Burp AI para gerar regex a partir de um teste no Repeater e procurar casos parecidos no histórico. |
| [Document My Pentest](https://portswigger.net/bappstore/bc746627d8494445bf91988e2e20ede1) | [sem LICENSE](https://github.com/PortSwigger/document-my-pentest) | 13,34 | 5 | Pro | 2025-08-05 | Usa o Burp AI para descrever o que o testador fez e enviar a nota ao Organizer. |


## 3. Recursos nativos do Burp Suite Professional relevantes

| Recurso | O que oferece | Fonte |
|---|---|---|
| Organizer | Caixa de entrada de mensagens enviadas por `Ctrl+O` ou menu. Cópias somente leitura com notas e destaque. Situação de trabalho por item: New, In progress, Postponed, Done, Ignored. Coleções, filtro, colunas (incluindo Status e Notes), exportação CSV com proteção contra fórmula do Excel (valor iniciado por `-`, `+`, `=` ou `@` ganha aspa simples) | [Organizer](https://portswigger.net/burp/documentation/desktop/tools/organizer), [situações](https://portswigger.net/burp/documentation/desktop/tools/organizer/annotate) |
| Logger | Registra em tempo real todo o tráfego gerado pelo Burp (ferramentas, scanner, extensões), com filtro de captura, filtro de visão, versões por script e colunas customizadas | [Logger](https://portswigger.net/burp/documentation/desktop/tools/logger) |
| Task Logger | Logger restrito ao tráfego de uma tarefa, aberto pelo Dashboard | [Task Logger](https://portswigger.net/burp/documentation/desktop/tools/logger/task) |
| Audit items | Tabela por item auditado: host, URL, situação, fases, achados por severidade, requisições, erros, pontos de inserção, início, fim e comentário do usuário | [Audit items](https://portswigger.net/burp/documentation/desktop/running-scans/results/audit-items) |
| Bambdas | Scripts Java curtos para filtros (HTTP history, WebSockets, Logger, site map), colunas customizadas, match and replace, ações customizadas no Repeater e verificações de scan. Biblioteca própria e repositório público `PortSwigger/bambdas` | [Bambdas](https://portswigger.net/burp/documentation/desktop/extend-burp/bambdas), [colunas](https://portswigger.net/burp/documentation/desktop/tools/proxy/http-history/custom-columns) |
| Comparer | Diferença entre dois itens em texto, hexadecimal e "semântico" (cabeçalhos, cookies e parâmetros diferentes). "Compare masked responses" reenvia e oculta o que varia sozinho | [Comparer](https://portswigger.net/burp/documentation/desktop/tools/comparer) |
| Sequencer | Testes de aleatoriedade em tokens de sessão, anti-CSRF e redefinição de senha: contagem e transição de caracteres, FIPS monobit, poker, runs, long runs, espectral, correlação e compressão. Entropia efetiva em bits. Para resultado conforme FIPS, 20.000 tokens | [Sequencer](https://portswigger.net/burp/documentation/desktop/tools/sequencer), [testes](https://portswigger.net/burp/documentation/desktop/tools/sequencer/results/tests) |
| Site map | Árvore e tabela do alvo, nota e cor por item, filtro "itens com notas ou destaque", filtro por escopo, método, MIME, status, extensão e busca | [Site map](https://portswigger.net/burp/documentation/desktop/tools/target/site-map), [filtro](https://portswigger.net/burp/documentation/desktop/tools/target/site-map/site-map-filter) |
| Comparação de site maps | Compara o que dois usuários veem. Pareia por caminho, método e nomes de parâmetro. Pode reenviar o mapa de um usuário com a sessão de outro | [Comparar site maps](https://portswigger.net/burp/documentation/desktop/tools/target/site-map/comparing) |
| Definições de achado | Cada tipo tem descrição, correção, referências, classificação (CWE, CAPEC), severidade típica e índice de tipo. Ex.: XSS refletido, severidade típica High, CWE-79, CWE-80, CWE-116, CWE-159, CAPEC-591, índice `0x00200300` | [XSS refletido](https://portswigger.net/kb/issues/00200300_cross-site-scripting-reflected) |
| Relatórios | HTML ou XML. Escolha de seções (fundo do achado, fundo da correção, detalhe do achado, detalhe da correção, classificações). Mensagens HTTP: não incluir, incluir trecho relevante, incluir inteira com limite. Organização por tipo, severidade ou URL. Níveis do índice | [Relatórios](https://portswigger.net/burp/documentation/desktop/running-scans/reporting), [opções](https://portswigger.net/burp/documentation/desktop/running-scans/reporting/report-settings) |
| DOM Invader | Extensão do navegador embutido do Burp: sinks e fontes de DOM XSS, `postMessage`, poluição de protótipo, DOM clobbering | [DOM Invader](https://portswigger.net/burp/documentation/desktop/tools/dom-invader) |
| Collaborator | Servidor externo de OAST. O alvo precisa alcançá-lo. Servidor privado é opcional | [Collaborator](https://portswigger.net/burp/documentation/collaborator) |
| Montoya API | `ai`, `bambda`, `burpSuite`, `collaborator`, `comparer`, `decoder`, `extension`, `http`, `intruder`, `logging`, `organizer`, `persistence`, `project`, `proxy`, `repeater`, `scanner`, `scope`, `siteMap`, `userInterface`, `utilities`, `websockets`. Mensagens com marcadores de trecho (`withRequestMarkers`, `withResponseMarkers`) e anotações | [MontoyaApi](https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/MontoyaApi.html), [HttpRequestResponse](https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/http/message/HttpRequestResponse.html), [AuditIssue](https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/scanner/audit/issues/AuditIssue.html) |
| Burp AI e Burp AT | Explicar trecho selecionado, explorar achado, IA no Repeater. Burp AT trabalha por tarefas, com permissão por ferramenta. Os dados vão para a infraestrutura da PortSwigger na AWS e de lá para provedores do catálogo Amazon Bedrock e Fireworks AI. Pode ser desligado em Settings > AI | [Burp AI](https://portswigger.net/burp/documentation/desktop/burp-ai), [Burp AT](https://portswigger.net/burp/documentation/desktop/burp-at), [dados](https://portswigger.net/burp/documentation/ai-features/trust) |
| Projetos | Projeto temporário ou em disco (só Pro), gravação incremental, aviso de arquivo não confiável, pausa de tarefas ao abrir | [Projetos](https://portswigger.net/burp/documentation/desktop/projects) |
| Sessões | Regras com escopo e ações (cookie jar, macro, validar sessão e relogar), macros, rastreador de regras | [Sessões](https://portswigger.net/burp/documentation/desktop/settings/sessions) |
| Logins gravados | Sequência de eventos gravada por extensão do Chrome ou gerada por IA, editável em JSON, usada na aba Application login do scan | [Logins gravados](https://portswigger.net/burp/documentation/desktop/running-scans/configuring-app-logins/adding-recorded-logins) |

## 4. Análise detalhada dos itens relevantes

Para o lado do Caido, a referência principal é a tabela oficial de migração ([ferramentas](https://docs.caido.io/burp-suite/core/tools), [extensões](https://docs.caido.io/burp-suite/extensibility/extensions)) e o catálogo local da loja (`Referencias/caido-store/plugin_packages.json`). Para o EHT, o manual e a arquitetura do repositório.

### 4.1 Organização do trabalho e anotação

**Organizer, Scope Monitor, Progress Tracker, Bookmarks, Commentator, Organizer Notes**

- O Organizer tem situação por item com cinco valores e notas ([situações](https://portswigger.net/burp/documentation/desktop/tools/organizer/annotate)). O [Scope Monitor](https://portswigger.net/bappstore/15124a42560944878ee4bc5e53104733) marca cada endpoint único como analisado ou não e avisa quando aparece um novo. O [Progress Tracker](https://portswigger.net/bappstore/17544cadcec64dcf8ed68df8518592e4) usa host, caminho e método como chave e guarda situação (Blocked, Done, Ignored, In progress, New, Postponed), comentário e etiquetas.
- (a) Parcial. A fila de análise tem situação (Na fila, Em análise, Analisada, Arquivada) e anotações por **requisição** (manual, seção 5.2). O inventário de endpoints só tem classificação de escopo. A tabela `endpoints` não tem situação nem nota (`schema.ts`).
- (b) O Caido não tem situação nem nota por requisição. A única marca nativa por linha é a cor (`UpdateRequestMetadataInput` só tem `color`, no `graphql-sdk.d.ts` do SDK 0.60). A tabela de migração aponta Findings como equivalente do Organizer ([ferramentas](https://docs.caido.io/burp-suite/core/tools)). Plugins da loja: Cerebrum ("organizer-like", MIT), Stash (MIT), Inspector (MIT), Notes++ (MIT).
- (c) Cabe. Só banco local.
- (d) Sim. Situação e nota por endpoint, contador de cobertura e aviso de endpoint novo desde a última revisão. Ver ideia 1 da seção 5.
- (e) P a M.

**Request Highlighter, Highlighter And Extractor, destaque do Organizer e do site map**

- O [Request Highlighter](https://portswigger.net/bappstore/11729a617d8d4d3b87c82e34b71885c3) colore o histórico pelo conteúdo de um cabeçalho. O site map aceita cor e nota por item e filtra por "itens com notas ou destaque" ([filtro](https://portswigger.net/burp/documentation/desktop/tools/target/site-map/site-map-filter)).
- (a) Não. O EHT não pinta nada no HTTP History.
- (b) Cor nativa por requisição, alterável pelo SDK com `sdk.graphql.updateRequestMetadata` (R01, seção 2). O plugin Quick Highlight (MIT) dá atalhos de cor.
- (c) Cabe.
- (d) Sim, de forma simples: quando a requisição entra na fila, vira evidência ou vai para uma vulnerabilidade, o EHT pinta a linha com uma cor fixa por tipo. Opcional, desligado por padrão, porque a cor é do usuário. Ideia 4.
- (e) P.

**Notes, Logic Mapper, Pentest Mapper, MindMap Exporter**

- O [Logic Mapper](https://portswigger.net/bappstore/ecc8609971b34364a16e8804e9e276be) desenha o fluxo de negócio com uma requisição por nó e notas por etapa. O [Pentest Mapper](https://portswigger.net/bappstore/af490ae7e79546fa81a28d8d0b90874e) liga cada chamada de API a um fluxo, a uma checklist e a vulnerabilidades.
- (a) Não há agrupamento de endpoints por fluxo de negócio. Há vínculo endpoint, evidência, item e vulnerabilidade.
- (b) Não nativo. Replay tem coleções, que servem de agrupamento informal. Notes++ (MIT) faz notas em Markdown.
- (c) Cabe.
- (d) Sim, na versão de lista (fluxo com nome e etapas ordenadas, cada etapa ligada a um endpoint e a uma nota), sem quadro gráfico. Ajuda nos itens WSTG-BUSL. Ideia 13.
- (e) M. O quadro gráfico seria G e não compensa.

**Autowasp**

- Liga a checklist do WSTG aos achados e exporta para Excel ([Autowasp](https://portswigger.net/bappstore/b89968942a3e4cab916b6c761beb2003), MIT). A tabela de migração do Caido diz que não há equivalente ([extensões](https://docs.caido.io/burp-suite/extensibility/extensions)).
- (a) Sim, e mais completo: 97 itens do WSTG 4.2 em pt-BR, 10 de API, situação, justificativa, sinais do tráfego e planilha de quatro abas.
- (d) Não há o que trazer. Serve de confirmação de que o EHT preenche uma lacuna do Caido.

### 4.2 Registro do tráfego e trilha do trabalho

**Logger, Logger++, Flow, Task Logger, Audit items, Request Timer**

- O Logger registra todo o tráfego do Burp, inclusive o das extensões ([Logger](https://portswigger.net/burp/documentation/desktop/tools/logger)). O [Logger++](https://portswigger.net/bappstore/470b7057b86f41c396a97903377f3d81) acrescenta grep com grupos de captura e exportação CSV. Audit items guardam, por item, início, fim, requisições e um comentário do usuário ([audit items](https://portswigger.net/burp/documentation/desktop/running-scans/results/audit-items)).
- (a) O EHT lê o histórico do Caido, mas não tem registro do próprio trabalho do auditor. A tabela `agent_changes` registra só o que o SYNAPSE gravou (`schema.ts`).
- (b) HTTP History, Search com HTTPQL e o plugin Data Grep cobrem o registro de tráfego. A tabela de migração aponta Search e Cerebrum para o Logger++ ([extensões](https://docs.caido.io/burp-suite/extensibility/extensions)).
- (c) Cabe.
- (d) Não vale copiar o Logger, porque o Caido já registra o tráfego. Vale uma **trilha de atividades do auditor** dentro do EHT: quem fez o quê e quando (evidência capturada, item marcado, vulnerabilidade confirmada, relatório gerado), exportada no pacote de revisão. É a parte "audit log" que interessa a uma auditoria interna. Ideia 3.
- (e) P a M.

**Bambdas, filtros e colunas customizadas**

- Filtros por script em HTTP history, Logger e site map, e colunas customizadas no HTTP history, que mostram um valor calculado por linha ([Bambdas](https://portswigger.net/burp/documentation/desktop/extend-burp/bambdas), [colunas](https://portswigger.net/burp/documentation/desktop/tools/proxy/http-history/custom-columns)).
- (a) Não.
- (b) O Caido usa HTTPQL e filtros salvos com alias `preset:`. O SDK 0.60 cria filtros pelo plugin com `sdk.filters.create({ name, alias, query })` (`Referencias/caido-docs/src/plugins/guides/filters.md`; `filters.d.ts` existe no SDK 0.60). Coluna customizada no HTTP History não existe (R01, seção 2). A tabela de migração aponta Workflows para a lógica de tráfego dos Bambdas ([Bambdas](https://docs.caido.io/burp-suite/extensibility/bambdas)).
- (c) Cabe.
- (d) Sim: o EHT cria e mantém filtros prontos ligados ao trabalho, por exemplo hosts do escopo declarado, respostas 5xx, tráfego sem TLS, requisições com Authorization, uploads. O auditor usa no HTTP History com `preset:eht-...`. Ideia 5.
- (e) P.

### 4.3 Vulnerabilidade, relatório e evidência

**Definições de achado do Burp, Add & Track Custom Issues, Manual Scan Issues, Report Generator, Exporter++**

- Cada definição de achado do Burp traz descrição, correção, referências, CWE e CAPEC, severidade típica e índice ([exemplo](https://portswigger.net/kb/issues/00200300_cross-site-scripting-reflected)). O [Add & Track Custom Issues](https://portswigger.net/bappstore/404965964a5b402d975b19da5f0abeec) cria achado manual a partir de modelos predefinidos. O [Report Generator](https://portswigger.net/bappstore/a1e1c3e2d80a4db5b5f0fff8b09441e6) organiza por categoria do OWASP Top 10 2021. O [Exporter++](https://portswigger.net/bappstore/a6517c5a526f46719b8b4f6ebca2144f) usa modelos de documento próprios.
- (a) O EHT tem formulário completo (OWASP Top 10:2025 e API Top 10:2023, CWE, CVSS 3.1 pelo vetor, descrição, impacto, recomendação), conferência pré-entrega e Word, Excel e HTML. Não tem **modelos de vulnerabilidade**: todo texto nasce em branco.
- (b) Findings do Caido têm só título, descrição, reporter, dedupeKey e uma requisição (R01, seção 3). O Caido não gera relatório formatado ([relatório](https://docs.caido.io/burp-suite/core/reporting)).
- (c) Cabe. Os textos têm de ser escritos pela equipe: o texto das definições da PortSwigger tem direitos autorais e não deve ser copiado.
- (d) Sim. Biblioteca de modelos em pt-BR (título, descrição, impacto, recomendação, CWE, classificação OWASP, vetor CVSS típico, criticidade típica, referências), aplicada ao criar a vulnerabilidade e editável depois. Pode nascer da base de conhecimento que o EHT já exporta (manual, seção 8.5). Ideia 2.
- (e) M.

**Opções do relatório do Burp: trecho relevante e organização**

- O relatório do Burp permite incluir a mensagem inteira, só o trecho relevante ou nada, e organizar por tipo, severidade ou URL ([opções](https://portswigger.net/burp/documentation/desktop/running-scans/reporting/report-settings)). O trecho relevante vem dos marcadores da mensagem (`withRequestMarkers`, `withResponseMarkers` em [HttpRequestResponse](https://portswigger.github.io/burp-extensions-montoya-api/javadoc/burp/api/montoya/http/message/HttpRequestResponse.html)).
- (a) O EHT guarda a evidência inteira sanitizada (até 64.000 caracteres) e ordena os apontamentos por criticidade. Não há marcação de trecho.
- (b) Não há no Caido.
- (c) Cabe.
- (d) Sim. Na prévia da evidência, o auditor marca um ou mais trechos. Word e HTML mostram o trecho com destaque e uma linha "evidência completa no pacote". O ZIP continua com o texto inteiro. Ideia 6.
- (e) M.

**Copy Request Response, Request Redactor X**

- O [Copy Request Response](https://portswigger.net/bappstore/0d05f52c00a64cb2b2bea68744f6316c) copia requisição e resposta, ou só cabeçalhos com o trecho escolhido. O [Request Redactor X](https://portswigger.net/bappstore/a26e2cd0dc1a4fb89010e46d3924b5a4) oculta cabeçalhos e parâmetros antes de copiar.
- (a) A sanitização existe e é a mesma da evidência. Falta só a saída para a área de transferência.
- (b) O plugin ReqRes Exporter (MIT) copia requisição e resposta, sem sanitização (não verificado em detalhe).
- (c) Cabe. Depende de a área de transferência estar acessível ao frontend do plugin no Caido para Windows (não verificado).
- (d) Sim: comando "EHT: Copiar sanitizado" no menu de contexto, para chamado ou e-mail. Ideia 14.
- (e) P.

**CVSS v3.1 Calculator e similares**

- Há três calculadoras na loja ([CVSS v3.1 Calculator](https://portswigger.net/bappstore/647dbf0dac704f24864ae4bfc09fb692), [CVSSv3.1 Visual Calculator](https://portswigger.net/bappstore/8232ca9381db40489acd9bc14733f2b1)). (a) O EHT já calcula a nota pelo vetor. (d) Nada a trazer.

### 4.4 Análise passiva do tráfego

**Retire.js**

- Identifica bibliotecas JS vulneráveis por URL, nome de arquivo, conteúdo ou hash ([Retire.js](https://portswigger.net/bappstore/36238b534a78494db9bf2d03f112265c), Apache-2.0). É a oitava mais popular da loja.
- (a) Não. A leitura de JS procura rotas, segredos e sinks, mas não versão de biblioteca (`jsextract.ts`).
- (b) Plugin RetireJS Scanner (MIT) na loja do Caido. Mapeado como equivalente na tabela oficial ([extensões](https://docs.caido.io/burp-suite/extensibility/extensions)).
- (c) Cabe se a base de assinaturas for empacotada no zip (`sdk.meta.assetsPath()`), sem baixar nada. A base do [retire.js](https://github.com/RetireJS/retire.js) é Apache-2.0, o que permite empacotar com aviso de licença. A base envelhece. A atualização seria manual, a cada versão do plugin.
- (d) Sim, ligado ao que o EHT já faz: biblioteca e versão no painel JavaScript, CVE e data da base, botão de criar vulnerabilidade já com CWE-1104 e A03:2025 (Software Supply Chain Failures). Ideia 8.
- (e) M.

**Reflected Parameters, Paramalyzer, GAP, UUID Detector**

- O [Reflected Parameters](https://portswigger.net/bappstore/8e8f6bb313db46ba9e0a7539d3726651) aponta valores com mais de três caracteres que voltam na resposta. O [Paramalyzer](https://portswigger.net/bappstore/0ac13c45adff4e31a3ca8dc76dd6286c) também indica dado sensível, hash e reflexão.
- (a) Parcial. A análise do histórico lista parâmetros, onde aparecem, forma do valor e motivo para testar (manual, seção 5.5). Não confere reflexão. UUID e ID já viram "Referência a objeto".
- (b) A tabela de migração aponta Passive Workflows ([extensões](https://docs.caido.io/burp-suite/extensibility/extensions)). O plugin Param Logger (MIT) registra parâmetros.
- (c) Cabe, rodando no worker passivo em páginas, fora do gancho de resposta. Os valores ficam só em memória durante a leitura. O banco guarda nome, endpoint e contexto da reflexão (HTML, atributo, script, JSON).
- (d) Sim, como nova coluna ou marca na tabela de parâmetros, com ligação a WSTG-INPV-01 e WSTG-CLNT-01. Ideia 9.
- (e) P a M.

**Additional Scanner Checks, Header Guardian, Headers Analyzer, CSP Auditor, CORS\*, SameSite Reporter, Error Message Checks, Software Version Reporter**

- Todas verificam cabeçalhos de segurança, CSP, CORS, cookies, mensagens de erro e versão de software ([Additional Scanner Checks](https://portswigger.net/bappstore/a158fd3fc9394253be3aa0bc4c181d1f), [CSP Auditor](https://portswigger.net/bappstore/35237408a06043e9945a11016fcbac18), [CORS\*](https://portswigger.net/bappstore/420a28400bad4c9d85052f8d66d3bbd8), [Error Message Checks](https://portswigger.net/bappstore/4f01db4b668c4126a68e4673df796f0f)).
- (a) Sim. A conferência por host já aponta HSTS, CSP ausente, iframe, cookie sem Secure, HttpOnly ou SameSite, SameSite=None, CORS que reflete origem ou usa `*`, versão em `Server` e `X-Powered-By`, mensagem de erro detalhada e tráfego sem TLS (`passive.ts`).
- (b) Plugin CSP Auditor (MIT) no Caido. As demais, por Workflows ou pelo plugin Scanner.
- (d) Pouco a trazer. Duas lacunas pequenas: análise da qualidade da CSP (diretivas com `unsafe-inline`, `*`, sem `object-src` ou `base-uri`) e a versão ativa do CORS\*, que exige envio e fica fora. A análise de CSP entra junto com a ideia 11.
- (e) P.

**Header Change Notifier**

- Avisa quando cabeçalhos de segurança mudam entre respostas do mesmo URL, com risco maior para remoção de `Secure` ou `HttpOnly` ([Header Change Notifier](https://portswigger.net/bappstore/93af1c4356884fbe9bb470aae6f8e6e0), MIT).
- (a) Não. A conferência é por host e pelo que falta, não pela inconsistência.
- (b) Não há plugin no Caido.
- (c) Cabe, no worker passivo.
- (d) Sim, como novo tipo de ponto de atenção: "cabeçalho de segurança inconsistente no mesmo endpoint". Comum em aplicação atrás de vários servidores. Ideia 11.
- (e) P.

**Response Overview**

- Agrupa respostas por semelhança do corpo e mostra um exemplo por grupo, para revelar mensagem de erro rara e função esquecida ([Response Overview](https://portswigger.net/bappstore/e63f09f290ad4d9ea20031e84767b303)).
- (a) Não.
- (b) Não há plugin no Caido.
- (c) Cabe no worker passivo, com assinatura barata por resposta (status, tipo, faixa de tamanho, hash do corpo normalizado).
- (d) Talvez. Não é diferença entre duas respostas, é agrupamento, mas fica perto da comparação de respostas, que é ponto aberto (ver R15). Precisa de confirmação do usuário. Ideia 12.
- (e) M.

**JWT Editor, JSON Web Tokens, JWT Scanner**

- (a) O EHT já lê o algoritmo, as claims presentes, a validade, `kid` e `jku` sem guardar o valor e aponta `alg none` (`passive.ts`). (b) Plugin JWT Analyzer (MIT) no Caido para edição e ataque. (d) Edição e reassinatura ficam com o JWT Analyzer e o Replay. Nada a trazer.

**Sequencer**

- (a) Não. (b) Plugin Sequencer (MIT) no Caido ([ferramentas](https://docs.caido.io/burp-suite/core/tools)). (c) A coleta de amostra exige pedir milhares de tokens ao alvo, o que é envio ativo. Uma estimativa só com os tokens do histórico daria amostra pequena demais (o Burp pede 20.000 para resultado FIPS, [testes](https://portswigger.net/burp/documentation/desktop/tools/sequencer/results/tests)). (d) Não trazer. No item WSTG-SESS-01, sugerir o plugin Sequencer e registrar o resultado como evidência manual. (e) P, só texto de apoio.

**Session Timeout Test**

- Repete a mesma requisição com intervalos crescentes até a sessão expirar ([Session Timeout Test](https://portswigger.net/bappstore/c4bfd29882974712a1d69c6d8f05874e)).
- (a) Não. (b) Não há plugin no Caido. (c) A versão original é ativa e fica fora. Uma versão passiva lê o histórico: para cada sessão (identificada por hash em memória, nunca o valor), quando foi a última resposta 2xx e quando apareceu o primeiro 401, 403 ou redirecionamento para login. Dá uma estimativa, não uma medida. (d) Talvez, como apoio ao WSTG-SESS-07. Ideia 15. (e) M. Viabilidade ainda não validada.

### 4.5 Superfície de API

**OpenAPI Parser, SpecOps, Postman Burp Importer, Postman Integration, HAR Importer, Wsdler, API Exporter**

- O [Postman Burp Importer](https://portswigger.net/bappstore/8370c8ea741e4dbabe892a561e10544a) importa coleções 2.0 e 2.1 e ambientes. O [Wsdler](https://portswigger.net/bappstore/594a49bb233748f2bc80a9eb18a2e08f) gera uma requisição SOAP por operação. O [HAR Importer](https://portswigger.net/bappstore/67c8a830b8de492b91f41b4eac5ab021) importa arquivo HAR.
- (a) O EHT importa OpenAPI 3.x e Swagger 2.0 (até 5.000 operações). Não importa Postman, HAR nem WSDL.
- (b) Plugins do Caido: ReDocs (Postman e OpenAPI para Replay, MIT), Wsdler (MIT), OpenAPI (MIT), Caido Postman Integration (busca coleções públicas, usa rede externa).
- (c) Cabe com arquivo local. Sem buscar nada pela rede.
- (d) Sim, como novas origens do inventário (Postman, HAR, WSDL), com o mesmo comportamento do OpenAPI: endpoint entra com origem e "sem tráfego" até aparecer no histórico. Ideia 10.
- (e) M (Postman e HAR são JSON; WSDL exige leitor de XML no frontend).

**InQL, GraphQL Raider**

- (a) O EHT normaliza a operação GraphQL na chave do endpoint e conta GraphQL na análise do histórico. (b) Plugin GraphQL Analyzer (MIT). (d) Possível extensão: importar um esquema de introspecção salvo em arquivo para o inventário, uma linha por consulta e mutação. Fica fora do topo, porque o GraphQL Analyzer já faz a parte de teste. (e) M.

**OWASP API Security Top 10 Scanner**

- Verificações rotuladas pelas dez categorias de 2023 ([OWASP API Security Top 10 Scanner](https://portswigger.net/bappstore/4894a4ba29ec4303990196a6bbc5d67b), MIT). (a) O EHT já classifica pelo API Top 10:2023 e tem 10 itens de API na checklist. (d) A parte passiva (inventário impróprio, versões antigas visíveis no histórico, como `/v1/` ao lado de `/v2/`) poderia virar sinal da checklist. Fora do topo. (e) P.

### 4.6 Itens fora por decisão ou por restrição

| Grupo | Exemplos | Motivo | Onde fica no Caido |
|---|---|---|---|
| Autorização por reenvio | [Autorize](https://portswigger.net/bappstore/f9bbac8c4acf4aefa4d7dc92a991af2f), [Auth Analyzer](https://portswigger.net/bappstore/7db49799266c4f85866f54d9eab82c89), [AuthMatrix](https://portswigger.net/bappstore/30d8ee9f40c041b0bfec67441aad158e), [AutoRepeater](https://portswigger.net/bappstore/f89f2837c22c4ab4b772f31522647ed8), [Permitter](https://portswigger.net/bappstore/16c6952955d24498856b307eb4fb05ad), comparação de site maps | Decisão do usuário: matriz de autorização fora do plano, teste de outro perfil manual pelo Replay | Plugins Autorize, AuthMatrix, Authify, Authswap (todos MIT) |
| Diferença entre respostas | Comparer, [Diff Last Response](https://portswigger.net/bappstore/902ef17f5aaa4f8eabe00491de3b241d), [Sequence Comparer](https://portswigger.net/bappstore/fd75bc61c9364dab833a61312fdaa07d) | Preferência do usuário: sem função de diff | Plugin Compare (MIT) |
| Testes ativos | [Param Miner](https://portswigger.net/bappstore/17d2949a985c4b7ca092728dba871943), [Backslash Powered Scanner](https://portswigger.net/bappstore/9cff8c55432a45808432e26dbb2b41d8), [HTTP Request Smuggler](https://portswigger.net/bappstore/aaaa60ef945341e8a450217a54a11646), [403 Bypasser](https://portswigger.net/bappstore/444407b96d9c4de0adb7aed89e826122), [Turbo Intruder](https://portswigger.net/bappstore/9abaa233088242e8be252cd4ff534988), [Upload Scanner](https://portswigger.net/bappstore/b2244cbb6953442cb3c82fa0a0d908fa), [Content Type Converter](https://portswigger.net/bappstore/db57ecbe2cb7446292a94aa6181c9278), [Packet Purifier](https://portswigger.net/bappstore/8eac0db6c905449ea747398a229fbf6b) | O EHT nunca envia requisição ao alvo. O SDK permitiria (`sdk.requests.send` em `requests.d.ts`), mas isso muda uma regra do projeto | ParamFinder, 403Bypasser, Convert Tools, Squash, UploadSmith, Race, Automate. Sem equivalente para Smuggler, Turbo Intruder e Backslash ([extensões](https://docs.caido.io/burp-suite/extensibility/extensions)) |
| OAST | Collaborator, [Collaborator Everywhere](https://portswigger.net/bappstore/2495f6fb364d48c3b6c984e226c02968) | Precisa de servidor externo que o alvo alcance | O SDK 0.60 tem `sdk.oob` (servidor OOB do projeto, `oob.d.ts`). Onde esse servidor roda não foi verificado. Plugins QuickSSRF e OmniOAST usam Interactsh externo |
| Consulta externa de CVE | [Software Vulnerability Scanner](https://portswigger.net/bappstore/c9fb79369b56407792a7104e3c4352fb) | Usa a API do Vulners, rede externa. Licença LGPL-3.0 | Sem equivalente |
| IA | [MCP Server](https://portswigger.net/bappstore/9952290f04ed4f628e624d0aa9dccebc) (GPL-3.0), [Document My Pentest](https://portswigger.net/bappstore/bc746627d8494445bf91988e2e20ede1), [Repeater Strike](https://portswigger.net/bappstore/c3f3fbf07b724c22908035ce4439ba39), [AI HTTP Analyzer](https://portswigger.net/bappstore/36cb140ac1a6449bbab1bafc18df8cfa), Burp AI | Provedor externo. O Burp AI manda os dados para a PortSwigger e provedores na AWS ([dados](https://portswigger.net/burp/documentation/ai-features/trust)) | O SDK 0.60 tem `sdk.ai`, que usa os provedores configurados pelo usuário em Settings > AI (OpenAI, Anthropic, Google, xAI, OpenRouter, Bedrock; `ai.md`). Todos externos. O SYNAPSE já cobre a parte de IA do EHT fora do Caido |
| DOM Invader | — | Depende do navegador embutido do Burp | DOMLogger++ (GPL-3.0, cobertura parcial). O EHT já aponta sinks e `postMessage` na leitura estática de JS |
| Sessão e login gravado | Regras de sessão, macros, logins gravados, [Stepper](https://portswigger.net/bappstore/065d156ecefd480fa3efa36e05d55f77), [Token Extractor](https://portswigger.net/bappstore/f24211fa6fcd4bbea6b21f99c5cad27a), [Swapper](https://portswigger.net/bappstore/0077e9930f0147679b6c5ddbedac52be) | Servem a testes automatizados e reenvio | Environment, Workflows, Match & Replace e Authswap ([projeto e configuração](https://docs.caido.io/burp-suite/core/project-and-configuration)) |
| Conversão | [Hackvertor](https://portswigger.net/bappstore/65033cbd2c344fbabe57ac060b5dd100) | Nada a ver com registro do trabalho | Convert Workflows, Convert Tools, HackerUtils |
| SAML e OAuth ativos | [SAML Raider](https://portswigger.net/bappstore/c61cfa893bb14db4b01775554f7b802e), [OAUTH Scan](https://portswigger.net/bappstore/8ef2db1173e8432c8797831c2e730727) (GPL-3.0) | Edição e ataque. O EHT já reconhece SAML, OAuth e OpenID no histórico | Plugin SAML Raider (MIT). OAuth sem equivalente |

## 5. As ideias mais promissoras para o EHT Workbench

Critérios, nesta ordem: ajuda direta na prova de cobertura e na qualidade do entregável; cabe sem rede e sem envio ao alvo; esforço baixo; não repete o que o Caido ou um plugin já fazem bem.

| # | Ideia | Inspiração | Esforço |
|---|---|---|---|
| 1 | Situação e nota por endpoint, com cobertura | Organizer, Scope Monitor, Progress Tracker | P a M |
| 2 | Biblioteca de modelos de vulnerabilidade em pt-BR | Definições de achado, Add & Track Custom Issues | M |
| 3 | Trilha de atividades do auditor no pacote de revisão | Task Logger, Audit items, Logger | P a M |
| 4 | Cor no HTTP History para o que entrou no EHT | Request Highlighter, destaque do Organizer | P |
| 5 | Filtros HTTPQL prontos do trabalho | Filtros por Bambda | P |
| 6 | Trecho destacado na evidência | Opção "trecho relevante" e marcadores do Burp | M |
| 7 | Opções de organização do relatório | Opções do relatório do Burp | M |
| 8 | Bibliotecas JavaScript com versão vulnerável, base empacotada | Retire.js | M |
| 9 | Parâmetros refletidos na análise do histórico | Reflected Parameters, Paramalyzer | P a M |
| 10 | Importar Postman, HAR e WSDL para o inventário | Postman Burp Importer, HAR Importer, Wsdler | M |
| 11 | Cabeçalho de segurança inconsistente e qualidade da CSP | Header Change Notifier, CSP Auditor | P |
| 12 | Respostas raras por agrupamento | Response Overview | M |
| 13 | Fluxos de negócio em lista | Logic Mapper, Pentest Mapper | M |
| 14 | Copiar requisição sanitizada | Copy Request Response, Request Redactor X | P |
| 15 | Estimativa passiva de expiração de sessão | Session Timeout Test | M |

**1. Situação e nota por endpoint, com cobertura.** O auditor precisa mostrar ao revisor que passou por todos os endpoints autorizados. Hoje a situação existe só na fila, por requisição. Proposta: na tabela de endpoints, situação (Novo, Em análise, Adiado, Concluído, Ignorado, seguindo os cinco valores do [Organizer](https://portswigger.net/burp/documentation/desktop/tools/organizer/annotate)) e nota curta. O cabeçalho mostra "endpoints autorizados concluídos: X de Y". Endpoint que aparece depois da última revisão vem marcado como novo, como no [Scope Monitor](https://portswigger.net/bappstore/15124a42560944878ee4bc5e53104733). A planilha ganha a coluna. É uma migração com duas colunas e um filtro. O Caido não tem nada parecido.

**2. Biblioteca de modelos de vulnerabilidade em pt-BR.** É a maior economia de tempo no fim do teste e padroniza o texto entre auditores. Cada modelo traz título, descrição, impacto, recomendação, CWE, classificação OWASP, vetor CVSS típico, criticidade típica e referências, como nas [definições do Burp](https://portswigger.net/kb/issues/00200300_cross-site-scripting-reflected). Os modelos vão como asset do pacote e o auditor importa os próprios a partir da base de conhecimento (manual, seção 8.5). Os textos têm de ser escritos pela equipe. A vulnerabilidade continua nascendo como Rascunho.

**3. Trilha de atividades do auditor.** Registro só de inclusão, com data, hora, auditor e ação: evidência capturada, item marcado, vulnerabilidade criada ou confirmada, relatório gerado, situação do relatório alterada. Entra no pacote ZIP com hash, ao lado do `manifest.json`. Para auditoria interna, é a resposta a "quando isso foi testado e por quem". Não guarda conteúdo HTTP. A tabela `agent_changes` do SYNAPSE já mostra o padrão.

**4. Cor no HTTP History.** Quando a requisição entra na fila, vira evidência ou é ligada a uma vulnerabilidade, o EHT pinta a linha (três cores fixas, legenda no manual). Usa `sdk.graphql.updateRequestMetadata`, a única marca nativa por linha (R01, seção 2). Fica desligado por padrão e não apaga cor que o auditor já pôs.

**5. Filtros HTTPQL prontos.** O EHT cria filtros com alias `eht-` a partir do escopo declarado: só hosts autorizados, 5xx dos hosts autorizados, sem TLS, com Authorization, com upload. Usa `sdk.filters.create` (`filters.md`). Atualiza quando o escopo muda. Falta conferir se os filtros salvos do Caido são por projeto ou globais (não verificado).

**6. Trecho destacado na evidência.** Na prévia, o auditor marca os trechos que provam o achado. Word e HTML mostram só esses trechos, com destaque. O ZIP guarda a evidência inteira. Segue a opção "Include relevant extract" do [relatório do Burp](https://portswigger.net/burp/documentation/desktop/running-scans/reporting/report-settings). Reduz relatório de 30 páginas de resposta HTTP para o que interessa.

**7. Opções de organização do relatório.** Escolha, no momento de exportar, entre ordenar por criticidade, por classificação OWASP ou por endpoint, e incluir ou não a seção de cobertura e as evidências. Segue as opções do [relatório do Burp](https://portswigger.net/burp/documentation/desktop/running-scans/reporting/report-settings). Vale só se o modelo do banco aceitar variação. Confirmar com o usuário antes.

**8. Bibliotecas JS com versão vulnerável.** O JS já é lido. Falta comparar com uma base de assinaturas. Empacotar um retrato da base do [retire.js](https://github.com/RetireJS/retire.js) (Apache-2.0) como asset, com a data no painel. Mostrar biblioteca, versão, CVE e o botão de criar vulnerabilidade. A base precisa ser atualizada a cada versão do plugin. Sem isso, o painel avisa que a base está velha.

**9. Parâmetros refletidos.** Na análise do histórico, marcar o parâmetro cujo valor volta na resposta e em que contexto (HTML, atributo, script, JSON). O valor fica só em memória durante a leitura. Liga a WSTG-INPV-01 e WSTG-CLNT-01. Dá ao auditor a lista curta de onde começar o teste de XSS.

**10. Importar Postman, HAR e WSDL.** Muitas equipes de desenvolvimento entregam coleção do Postman em vez de OpenAPI. HAR é o que o usuário de negócio consegue gerar no navegador. Os três viram origem do inventário, como o OpenAPI já é. Arquivo local, sem rede.

**11. Cabeçalho inconsistente e qualidade da CSP.** Dois pontos de atenção novos na conferência por host: cabeçalho de segurança que muda entre respostas do mesmo endpoint ([Header Change Notifier](https://portswigger.net/bappstore/93af1c4356884fbe9bb470aae6f8e6e0)) e CSP presente mas fraca (`unsafe-inline`, `unsafe-eval`, curinga, sem `object-src` ou `base-uri`). Custo baixo, porque o worker passivo já lê esses cabeçalhos.

**12. Respostas raras.** Agrupar as respostas dos hosts autorizados por uma assinatura barata e listar os grupos com uma ou duas respostas, como o [Response Overview](https://portswigger.net/bappstore/e63f09f290ad4d9ea20031e84767b303). Revela erro de aplicação e página esquecida. Antes de qualquer trabalho, confirmar com o usuário, porque fica perto da preferência "sem diff".

**13. Fluxos de negócio em lista.** Um fluxo tem nome (ex.: "transferência entre contas") e etapas ordenadas, cada uma com endpoint e nota. Ligação com os itens WSTG-BUSL e com vulnerabilidades. Sai no relatório como apoio à descrição do cenário. Sem quadro gráfico.

**14. Copiar requisição sanitizada.** Comando de menu que põe na área de transferência o mesmo texto da evidência sanitizada. Serve para abrir chamado ou mandar e-mail sem vazar token. Depende de confirmar a área de transferência no Caido para Windows.

**15. Estimativa passiva de expiração de sessão.** A partir do histórico, estimar o tempo entre a última resposta válida e a primeira recusa para a mesma sessão, identificada por hash em memória. Apoio ao WSTG-SESS-07, apresentado como estimativa. Precisa de prova de viabilidade com tráfego sintético antes de entrar no plano.

## 6. Lacunas

- **Popularidade sem método.** A BApp Store mostra o índice como barra e não explica o cálculo. O número foi tirado do HTML da página e só serve para comparar extensões entre si.
- **Licenças pelo espelho.** A licença foi lida no espelho `github.com/PortSwigger/<repo>`. O repositório do autor pode ter licença diferente. Para o Autorize, o repositório do autor (`Quitten/Autorize`) também não tem licença reconhecida pela API do GitHub. Nada disso muda a regra: o EHT não copia código de nenhuma extensão.
- **Burp não executado.** Os recursos nativos foram levantados só pela documentação oficial. Algumas páginas não foram lidas: amostra e resultados do Sequencer, subpáginas do DOM Invader, formato JSON do login gravado, configurações do Comparer.
- **Burp AI e Burp AT.** A documentação de dezembro de 2026 usa os dois nomes. Não ficou claro se o Burp AT substitui o Burp AI.
- **Conferências pendentes no Caido 0.60.0.** Se os filtros salvos são por projeto ou globais; se a área de transferência funciona no frontend do plugin no Windows; onde roda o servidor de `sdk.oob`; se `sdk.ai` aceita um provedor interno do banco. Todas precisam de teste no Caido homologado.
- **Tabela de migração do Caido.** As páginas de `docs.caido.io/burp-suite` são atuais e podem citar recursos posteriores à 0.60.0. Os plugins citados não foram testados na 0.60.0.
- **Base do Retire.js.** A licença Apache-2.0 é do repositório. A licença da base de assinaturas em si e o processo de atualização sem rede não foram conferidos.
- **"Secret Finder".** Não existe na BApp Store com esse nome. Foi coberto por Sensitive Discoverer e JS Miner. TruffleHog Integration e Gitleaks Integration exigem executável externo e ficaram fora.
- **Peso das ideias.** A ordem da seção 5 é julgamento do pesquisador. Ainda não passou pelo usuário, que decide o escopo item por item.
