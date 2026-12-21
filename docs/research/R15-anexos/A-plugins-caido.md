> Anexo da [R15](../R15-plugins-caido-burp.md). Levantamento bruto feito em 21/12/2026. A síntese e a ordem de prioridade valem na R15.

# A — Ecossistema de plugins do Caido: o que vale trazer para o EHT Workbench

**Data:** 21/12/2026
**Escopo:** pesquisa de funcionalidades. Nenhum arquivo do repositório foi alterado.
**Complementa:** `docs/research/R13-features-interatividade.md` (11/12/2026). Desde a R13, o plugin passou a ter: abrir no Replay, botões na barra do Replay, sinks de DOM e `postMessage`, source maps, inventário de parâmetros com marcas WSTG, mecanismos de sessão (inclusive leitura de JWT) e conferência por host (CHANGELOG 0.3.0). Este documento não repete o que a R13 já cobriu, exceto quando o ecossistema mudou a prioridade.

## Como ler as marcas

| Marca | Significado |
|---|---|
| `README` | Afirmação do autor no README. Não executamos o plugin. |
| `CÓDIGO` | Lido no código-fonte baixado do GitHub em 21/12/2026 (só leitura, nada foi instalado ou executado). |
| `TIPOS 0.60.0` | Conferido em `plugin/node_modules/@caido/sdk-frontend@0.60.0` e `@caido/sdk-backend` do projeto. |
| `INFERIDO` | Dedução nossa. Precisa de confirmação antes de virar compromisso. |
| `NÃO VERIFICADO` | Não conseguimos confirmar. |

Esforço: **P** até 3 dias, **M** até 2 semanas, **G** acima disso, para uma pessoa que já conhece o código.

---

## 1. Fontes consultadas

| Fonte | URL | Acesso | Resultado |
|---|---|---|---|
| Loja oficial, cópia local | `Referencias/caido-store/plugin_packages.json` (último commit local de 10/12/2026) | 21/12/2026 | **88 plugins** |
| Loja oficial, versão atual | https://raw.githubusercontent.com/caido/store/main/plugin_packages.json (último commit 20/12/2026, PR #117) | 21/12/2026 | **91 plugins**. Três novos: Tagvertor, BetterScreenshot e Shovel. Nenhum removido. `plugin_packages_removed.json` só lista o `starterkit-plugin` |
| Lista awesome, cópia local | `Referencias/caido-awesome/README.md` | 21/12/2026 | Igual à versão atual |
| Lista awesome, versão atual | https://github.com/caido-community/awesome | 21/12/2026 | 4 plugins fora da loja (EvenBetterExtensions, LiveCaidoReload, Primate Pack e o próprio EvenBetter), ferramentas de desenvolvimento e migração. Nada novo relevante para o EHT |
| Metadados de cada repositório | API do GitHub (`repos/{dono}/{repo}`): licença SPDX, data do último push, arquivado | 21/12/2026 | 91 de 91 lidos |
| README de cada repositório | API do GitHub (`repos/{dono}/{repo}/readme`) | 21/12/2026 | 90 de 91. Quick Highlight não tem README |
| Código-fonte | Tarball do GitHub de 37 plugins, só para leitura com `grep` | 21/12/2026 | APIs do SDK usadas, uso de `caido:http`, `child_process`, `onInterceptResponse` |
| Tipos do SDK homologado | `plugin/node_modules/@caido/sdk-frontend` (`0.60.0`) e `@caido/sdk-backend` | 21/12/2026 | Confirmação de `onFindingCreated`, `onUpstream`, `footer.addToSlot`, `getActiveEditor` e `updateRequestMetadata` |

Licença: quando a loja e o GitHub divergem, a tabela mostra as duas. Três casos: EvenBetter (loja CC0-1.0, GitHub MIT), H1Caido (loja MIT, repositório sem arquivo LICENSE) e Hirdman Radar (PolyForm Shield 1.0.0, que o GitHub não reconhece). CSRF PoC Generator, Font Selector, DOMLogger++ e Ebka AI são GPL-3.0.

---

## 2. Inventário completo da loja (91 plugins)

| # | Plugin | Autor | Licença (loja / GitHub) | O que faz |
|---|---|---|---|---|
| 1 | [Inspector](https://github.com/v0xyc0n/caido-inspector) | Jakob Pachmann | MIT | Lista persistente de requisições interessantes para rever depois, por menu de contexto ou atalho. |
| 2 | [Next.js Actions Analyzer](https://github.com/yassinebk/CaidoNextJSActionsAnalyzer) | fir3cr4ckers | MIT | Acha Server Actions do Next.js no tráfego (cabeçalho `Next-Action` e chunks JS) e aponta as nunca executadas. |
| 3 | [AuthMatrix](https://github.com/caido-community/authmatrix) | Caido Labs Inc. | MIT | Matriz de autorização: usuários, papéis e acesso esperado por requisição. Reenvia como cada usuário e marca Enforced ou Bypassed. |
| 4 | [SAML Raider](https://github.com/caido-community/saml-raider) | Caido Labs Inc. | MIT | Decodifica SAML no tráfego. Ataques XSW1 a XSW8, nova assinatura e gestão de certificados. |
| 5 | [403Bypasser](https://github.com/caido-community/Caido403Bypasser) | bebiks | CC0-1.0 | Tenta passar por respostas 403 com variações da requisição geradas por templates em JavaScript. |
| 6 | [EvenBetter](https://github.com/caido-community/EvenBetter) | bebiks | CC0-1.0 / MIT | Ajustes de interface do Caido: decodificação rápida no Replay, fonte, compartilhar escopo, enviar seleção ao Match & Replace. |
| 7 | [Caido Themes](https://github.com/caido-community/CaidoThemes) | bebiks | CC0-1.0 | Edita as cores do Caido nos temas claro e escuro. |
| 8 | [Screen Drawing](https://github.com/BugBountyzip/CaidoDrawing) | Tur24Tur / BugBountyZip | MIT | Desenho livre por cima da tela do Caido. |
| 9 | [DOMLogger++](https://github.com/kevin-mizu/domloggerpp-caido) | kevin-mizu | GPL-3.0 | Ponte com a extensão de navegador DOMLogger++, que monitora sinks JavaScript em execução. |
| 10 | [PwnFox](https://github.com/caido-community/pwnfox) | SyzikSecu | MIT | Workflow passivo que colore requisições conforme o container do Firefox marcado pela extensão PwnFox. |
| 11 | [CSRF PoC Generator](https://github.com/BugBountyzip/CaidoCSRF) | Tur24Tur / BugBountyZip | GPL-3.0 | Gera prova de conceito de CSRF em vários formatos (formulário, XHR, iframe, SVG e outros). |
| 12 | [Font Selector](https://github.com/BugBountyzip/CaidoFonts) | Tur24Tur / BugBountyZip | GPL-3.0 | Troca a fonte da interface do Caido e aplica efeitos de texto. |
| 13 | [QuickSSRF](https://github.com/caido-community/quickssrf) | Caido Labs Inc. | MIT | Gera URLs de OAST e mostra interações DNS, HTTP, SMTP e outras recebidas pelo provedor. |
| 14 | [Sequencer](https://github.com/caido-community/sequencer) | w2xim3 | MIT | Mede a aleatoriedade de tokens (sessão, CSRF, reset) com 10 testes estatísticos. Coleta por reenvio ou colagem. |
| 15 | [Notes++](https://github.com/caido-community/NotesPlusPlus) | StaticFlow | MIT | Notas em Markdown dentro do Caido, com referência a sessões do Replay. |
| 16 | [Convert Tools](https://github.com/caido-community/convert-tools) | Caido Labs Inc. | MIT | Pacote de workflows de conversão (JSON e XML, form-data e JSON, escapes, HTML encode). |
| 17 | [Shift](https://github.com/caido-community/shift) | Caido Labs Inc. | MIT | Assistente de IA que altera requisições no Replay e cria regras e escopo a partir de instruções em texto. |
| 18 | [ParamFinder](https://github.com/caido-community/ParamFinder) | bebiks | CC0-1.0 | Descobre parâmetros ocultos em query, corpo e cabeçalhos com listas de palavras. Envia requisições. |
| 19 | [DevTools](https://github.com/caido-community/devtools) | Caido Labs Inc. | MIT | Recarga automática para quem desenvolve plugins. |
| 20 | [Workflows Store](https://github.com/caido-community/workflows) | Caido Labs Inc. | MIT | Loja de workflows da comunidade (43 no código: CORS, SameSite, reflexão de cookie, segredos, conversões). |
| 21 | [JXScout](https://github.com/francisconeves97/jxscout-caido) | Francisco Neves | MIT | Envia requisições do Caido para a ferramenta externa jxscout. |
| 22 | [Data Grep](https://github.com/caido-community/data-grep) | Caido Labs Inc. | MIT | Busca por regex ou padrões prontos de segredos em todo o histórico, com exportação. |
| 23 | [Drop](https://github.com/caido-community/drop) | Caido Labs Inc. | MIT | Compartilha sessões do Replay, regras, escopos e filtros entre usuários por um servidor central, com PGP. |
| 24 | [JWT Analyzer](https://github.com/caido-community/JWT-Analyzer) | Amr Elsagaei | MIT | Detecta, decodifica, avalia e edita JWT. Ataques alg none, confusão RS256 e HS256, JWK embutido, assinatura psíquica e força bruta da chave. |
| 25 | [Squash](https://github.com/evanconnelly/squash) | Evan Connelly | MIT | Minimiza uma requisição: retira parâmetros, campos e cabeçalhos que não mudam a resposta. Envia requisições. |
| 26 | [Exploit Generator](https://github.com/stealthcopter/CaidoExploitGenerator) | stealthcopter | MIT | Gera script de prova de conceito (Python, JavaScript, Bash e cURL) a partir de uma requisição. |
| 27 | [NewRequests](https://github.com/martinhaunschmid/caido-newrequests) | Martin Haunschmid | MIT | Atalho que filtra o HTTP History para mostrar só o que chegou depois do ponto marcado (`row.id.gt`). |
| 28 | [YesWeCaido](https://github.com/yeswehack/yeswecaido) | yeswehack | MIT | Importa programas e escopo do YesWeHack pela API da plataforma. |
| 29 | [Cerebrum](https://github.com/DewSecOff/Caido-Plugin-Cerebrum) | DewSecOff | MIT | Organizador de requisições com notas e situação (Important, Pending, Finished), em SQLite. |
| 30 | [OmniOAST](https://github.com/hahwul/OmniOAST) | hahwul | MIT | Gerencia provedores de OAST públicos e próprios e junta as interações num registro só. |
| 31 | [Compare](https://github.com/caido-community/Compare) | Amr Elsagaei | MIT | Comparação lado a lado de requisições, respostas e arquivos, por palavra, byte ou linha, guardada por projeto. |
| 32 | [ReDocs](https://github.com/caido-community/ReDocs) | Amr Elsagaei | MIT | Importa Postman, OpenAPI, Insomnia e Bruno como sessões do Replay, com variáveis e autenticação. |
| 33 | [Chatio](https://github.com/caido-community/Chatio) | Amr Elsagaei | MIT | Chat de IA para segurança, usando os provedores de IA configurados no Caido. |
| 34 | [Scanner](https://github.com/caido-community/scanner) | Caido Labs Inc. | MIT | Scanner passivo e ativo (69 verificações no código: XSS, SQLi, SSTI, CORS, cookies, CSP, chaves expostas). Gera Findings. |
| 35 | [ByteCap](https://github.com/GangGreenTemperTatum/ByteCap) | ads dawson | MIT | Divide arquivos do workspace por tamanho para upload com limite. |
| 36 | [GraphQL Analyzer](https://github.com/caido-community/GraphQL-Analyzer) | Amr Elsagaei | MIT | Introspecção GraphQL, explorador e grafo do schema e bateria de testes de segurança. Envia requisições. |
| 37 | [Ebka AI Assistant](https://github.com/Slonser/Ebka-Caido-AI) | Slonser | GPL-3.0 | Liga o Claude ao Caido por MCP para buscar requisições, criar findings e regras. |
| 38 | [CSP Auditor](https://github.com/caido-community/csp-auditor) | Caido Labs Inc. | MIT | Analisa CSP com mais de 20 verificações e base de 205 bypasses. Exporta JSON e CSV e cria Findings. |
| 39 | [Tab Renamer](https://github.com/serizao/tab-renammer) | Serizao | MIT | Renomeia abas do Replay por uma função JavaScript configurável. |
| 40 | [OpenAPI](https://github.com/MDGDSS/caido-openapi) | xvffdos | MIT | Importa OpenAPI ou Postman e testa endpoints com combinações de variáveis. Envia ao Replay. |
| 41 | [Authify](https://github.com/saltify7/Authify) | Saltify | MIT | Reenvia requisições trocando cabeçalhos de autenticação e classifica a resposta como igual, parecida ou diferente. |
| 42 | [Autorize](https://github.com/caido-community/autorize) | Caido Labs Inc. | MIT | Reenvia cada requisição como usuário de menor privilégio e sem autenticação. Classifica ALLOW, DENY ou incerto. |
| 43 | [Hex](https://github.com/hahwul/Hex) | hahwul | MIT | Visualizador e editor hexadecimal no History e no Replay. |
| 44 | [Authswap](https://github.com/caido-community/authswap) | Caido Labs Inc. | MIT | Botões na barra do Replay que trocam cabeçalhos, cookies ou parâmetros pelos do perfil escolhido, sem enviar. |
| 45 | [RetireJS Scanner](https://github.com/bensh/caido-retirejs) | bensh | MIT | Aponta bibliotecas JavaScript desatualizadas com vulnerabilidade conhecida, ao vivo ou sob demanda. |
| 46 | [Screenshot Mode](https://github.com/caido-community/screenshot-mode) | Caido Labs Inc. | MIT | Imagem estilizada de requisição e resposta. |
| 47 | [SLCyber Tools](https://github.com/caido-community/slcyber-tools) | Caido Labs Inc. | MIT | Busca alvos de SSRF (Surf) e baixa listas de palavras da SLCyber. |
| 48 | [Caido Postman Integration](https://github.com/KingOfBugbounty/caido-postman) | OFJAAAH | MIT | Busca coleções públicas do Postman, importa e reenvia pelo Caido. |
| 49 | [NTLM Authentication](https://github.com/caido-community/ntlm) | Caido Labs Inc. | MIT | Plugin upstream que faz autenticação NTLM nas requisições. |
| 50 | [Tor](https://github.com/caido-community/tor) | Caido Labs Inc. | MIT | Mantém upstream SOCKS para a rede Tor. |
| 51 | [Crawler](https://github.com/caido-community/crawler) | Caido Labs Inc. | MIT | Crawler que mapeia o site enviando requisições. |
| 52 | [Panes](https://github.com/caido-community/panes) | Caido Labs Inc. | MIT | Modos de visualização próprios para requisição e resposta, por transformação, workflow ou comando de shell. |
| 53 | [Nomad-ip](https://github.com/caido-community/nomad-ip) | Caido Labs Inc. | MIT | Troca o IP de origem pelo AWS API Gateway. |
| 54 | [HackerUtils](https://github.com/caido-community/hackerutils) | Caido Labs Inc. | MIT | Utilitários de Base64, JSON, escape, timestamp, URL, UUID e listas de palavras. |
| 55 | [Template](https://github.com/MDGDSS/caido-template) | xvffdos | MIT | Coleções de regras de Match & Replace sincronizadas entre projetos. |
| 56 | [Notify](https://github.com/MDGDSS/caido-notify) | xvffdos | MIT | Envia Findings para Slack, Discord ou Telegram via ProjectDiscovery Notify. |
| 57 | [Vibe Hacking](https://github.com/vvvvvvvvvvel/VibeHacking) | vvvvvvvvvvel | MIT | Servidor MCP dentro do Caido, com ferramentas para agentes e controle por grupo. |
| 58 | [JQ](https://github.com/aleister1102/jq-caido) | aleister1102 | MIT | Modo de visualização JQ para consultar corpos JSON. |
| 59 | [Host Header Injector](https://github.com/oksuzkayra/host-header-injector) | Kayra Oksuz | MIT | Injeta variações em `Host` e `X-Forwarded-Host` e cria Finding quando o marcador volta na resposta. |
| 60 | [Mass Assignment Radar](https://github.com/sp1r1tt/Mass-Assignment-Radar) | sp1r1t | MIT | Muta requisições JSON com campos candidatos e compara respostas para achar mass assignment. |
| 61 | [JS Analyzer](https://github.com/caido-community/JS-Analyzer) | Caido Labs Inc. | MIT | Lê JS, JSON e `.map` do proxy e aponta segredos, endpoints, URLs de nuvem, subdomínios e sinks. |
| 62 | [RepoExplorer](https://github.com/ChrisCZ2/RepoExplorer) | Chriscz | MIT | Navega repositórios do GitHub, como PayloadsAllTheThings, dentro do Caido. |
| 63 | [IIS Tilde Enumeration](https://github.com/Hackerest/CaidoIISTildeEnumeration) | Hackerest | MIT | Detecta e enumera nomes curtos 8.3 do IIS com sondas de til. |
| 64 | [Resurface](https://github.com/amrelsagaei/Resurface) | Amr Elsagaei | MIT | Gera um canário e avisa quando ele reaparece no tráfego posterior. |
| 65 | [Project Minify](https://github.com/saltify7/Project-Minify) | Saltify | MIT | Copia escopos, filtros, sessões do Replay e regras para um projeto novo e menor. |
| 66 | [Param Logger](https://github.com/davidus27/ParamLogger) | David Drobny | MIT | Inventário passivo de parâmetros por domínio e endpoint, com forma do valor e marcas (sensível, auth, redirect, arquivo, novo). |
| 67 | [UploadSmith](https://github.com/Waariss/uploadsmith-caido) | Waris Damkham | MIT | Mutações de upload no editor: Content-Type, extensões e bytes mágicos. Não envia nada. |
| 68 | [Drift](https://github.com/six2dez/drift) | six2dez | MIT | Roda CLIs de IA locais (Claude Code, Gemini, Codex, Copilot) dentro do Caido, com servidor MCP. |
| 69 | [ReqRes Exporter](https://github.com/v0xyc0n/caido-reqres-exporter) | Jakob Pachmann | MIT | Copia ou salva pares de requisição e resposta com templates e exclusão de cabeçalhos. |
| 70 | [Stash](https://github.com/TypeError/stash) | Caleb Kinney | MIT | Marca requisições do histórico para voltar depois. Reabre, envia ao Replay e mostra no History. |
| 71 | [PDF Preview](https://github.com/serizao/caidoPDF) | William Le Berre | MIT | Mostra respostas PDF no visualizador, com pdf.js. |
| 72 | [SupaScan](https://github.com/imnotcha0s/supascan-caido) | Cha0s | MIT | Reconhece Supabase no tráfego e roda verificações de RLS, autenticação, storage e RPC. |
| 73 | [H1Caido](https://github.com/V3locidad/h1-caido) | V3locidad | MIT / sem LICENSE detectada | Importa programas e escopo do HackerOne pela API. |
| 74 | [Disclosure Lookup](https://github.com/disclose/caido-lookup) | disclose.io | MIT | Consulta o contato de divulgação de vulnerabilidades do host em lookup.disclose.io. |
| 75 | [Path Crawler](https://github.com/0x2458bughunt/caido-path-crawler) | 0x2458 | MIT | Mapa de caminhos por domínio e host a partir do tráfego, do HTML e do JS. Baixa cada JS uma vez. Exporta Markdown. |
| 76 | [Vigolium](https://github.com/vigolium/caido-vigolium) | Vigolium | MIT | Envia tráfego ao motor de varredura externo Vigolium e mostra os achados. |
| 77 | [JS Secrets](https://github.com/diegoespindola/jssecrets-caido-plugin) | Diego Espindola | MIT | Procura chaves e tokens no JS do proxy, com máscara, padrões próprios e nova varredura do histórico. |
| 78 | [Race](https://github.com/amrelsagaei/race) | Amr Elsagaei | MIT | Rajadas sincronizadas (last-byte sync, single packet) para testar condição de corrida. |
| 79 | [ShadowShell](https://github.com/hahwul/ShadowShell) | hahwul | MIT | Terminais dentro do Caido com atalhos para CLIs de IA. |
| 80 | [AI Recon Watcher](https://github.com/ajayvb03/ai-recon-watcher) | ajayvb03 | MIT | Observa o tráfego e registra sinais de stack, sistemas de IA, chamadas de ferramenta de LLM e segredos como Findings. |
| 81 | [Dispatch](https://github.com/six2dez/dispatch) | six2dez | MIT | Envia a requisição para ferramentas de linha de comando (sqlmap, ffuf, nuclei) e mostra a saída. |
| 82 | [Automate Payload Extractor](https://github.com/infat0x/cape) | Infat | MIT | Extrai payloads de sessões do Automate para a área de transferência ou para lista de palavras. |
| 83 | [DefMiner](https://github.com/six2dez/DefMiner) | six2dez | MIT | Inventário passivo de JavaScript por hash, reconstrução por source map, varredura retroativa e exportação com redação. |
| 84 | [Pixel Coordinate](https://github.com/ruzfi/pixel-coordinate) | ruzfi | MIT | Mostra a coordenada do pixel em respostas de imagem. |
| 85 | [Wsdler](https://github.com/burkocyigit/wsdler-caido) | burkocyigit | MIT | Lê WSDL do tráfego ou de arquivo e gera requisições SOAP para cada operação. Envia ao Replay. |
| 86 | [Quick Highlight](https://github.com/commandoption1/quick-highlight) | sam | MIT | Atalhos para trocar a cor de destaque de requisições no History. |
| 87 | [Hirdman Radar](https://github.com/grimnir/hirdman-radar-caido) | HIRDMAN | PolyForm-Shield-1.0.0 / não identificada pelo GitHub | Lista subdomínios do alvo e conta registros vazados por host, a partir de base externa. |
| 88 | [Git Explorer](https://github.com/kaimi-/caido-git-explorer) | Sergey Belov (Kaimi) | MIT | Navega um `.git` exposto por HTTP, buscando cada objeto sob demanda. |
| 89 | [Tagvertor](https://github.com/novakele/tagvertor) (novo) | novakele | MIT | Tags no estilo Hackvertor (`<@base64>`) convertidas no envio, só para hosts habilitados. |
| 90 | [BetterScreenshot](https://github.com/novakele/BetterScreenshot) (novo) | novakele | MIT | Imagem de requisição e resposta pronta para relatório: redação de segredos, foco, corte e numeração de linhas. |
| 91 | [Shovel](https://github.com/1xPwn/shovel) (novo) | MNM | MIT | Descoberta recursiva de conteúdo com detecção de soft-404. Gera Findings. |

Resumo por licença, segundo a loja: 82 MIT, 4 CC0-1.0 (o EvenBetter aparece como MIT no GitHub), 4 GPL-3.0 e 1 PolyForm Shield. Os GPL, o PolyForm e o H1Caido, que não tem arquivo LICENSE, ficam proibidos para cópia; dos MIT e CC0 copiar seria permitido pela licença, mas a regra do projeto é escrever do zero e aproveitar a ideia.

---

## 3. Análise dos plugins relevantes para o EHT manual

Critério de seleção: plugins que ajudam o auditor a testar e documentar um EHT de aplicação web ou API. Ficaram de fora os cosméticos (temas, fontes, desenho na tela, coordenada de pixel), os de plataforma de bug bounty e os de desenvolvimento de plugin.

Cada bloco responde: **(a)** o EHT já tem algo equivalente; **(b)** cabe nas restrições (rede externa, binário, processo); **(c)** trazer para o EHT ou recomendar ao lado; **(d)** esforço.

### 3.1 Autorização e controle de acesso

**Contexto do projeto.** O `PROJECT_STATE.md` diz que a matriz de autorização por perfil está fora do plano desta etapa e que o teste com outro perfil segue manual pelo Replay. A R13 registrou, em 11/12/2026, que o teste ativo está liberado no escopo declarado. As ideias abaixo respeitam a decisão atual: nenhuma faz o EHT reenviar tráfego sozinho.

#### Autorize (MIT) — https://github.com/caido-community/autorize

- **O que faz.** Para cada requisição, cria até três versões: a original (baseline), a mutada com credencial de menor privilégio e a sem autenticação, que remove `Authorization` e `Cookie`. Funciona no modo passivo, sobre todo o tráfego do proxy, ou pelo menu de contexto. Estados ALLOW, DENY e incerto. `CÓDIGO` [Usage/Content.vue](https://github.com/caido-community/autorize/blob/HEAD/packages/frontend/src/components/Usage/Content.vue)
- **Como decide.** Mesmo tamanho de resposta conta como autorizado; 401 e 403 como negado; mesmo código com similaridade acima de 0,9 como autorizado; 404 só na mutada como negado; o resto fica incerto. `CÓDIGO` [core/comparasion.ts](https://github.com/caido-community/autorize/blob/HEAD/packages/backend/src/core/comparasion.ts)
- **APIs.** `sdk.events.onInterceptResponse`, `sdk.requests.send`, `sdk.requests.inScope`, `sdk.replay.createSession`. `CÓDIGO` [core/requests-gate.ts](https://github.com/caido-community/autorize/blob/HEAD/packages/backend/src/core/requests-gate.ts)
- **Exportação.** Tabela Markdown para a área de transferência e CSV com requisição e resposta brutas de cada versão, código, tamanho e estado por perfil. `CÓDIGO` [TemplatesList/useExport.ts](https://github.com/caido-community/autorize/blob/HEAD/packages/frontend/src/components/Dashboard/TemplatesList/useExport.ts)
- **(a)** Não. O EHT tem perfis declarados (só nome, usuário, origem da credencial e privilégio) e a fila registra o perfil à mão.
- **(b)** Cabe: tráfego pelo próprio Caido, sem rede externa. Gera tráfego automático ao alvo, o que pede decisão de política.
- **(c)** Recomendar ao lado. Duplicar o motor seria desperdício e contraria o plano atual. O que falta no EHT é a ponte: importar o CSV do Autorize como evidências sanitizadas ligadas aos itens WSTG-ATHZ (ideia 5 da seção 4).
- **(d)** Importação do CSV: M. Reimplementar o Autorize: G.

#### AuthMatrix (MIT) — https://github.com/caido-community/authmatrix

- **O que faz.** Grade de usuários e papéis. Cada requisição vira um template com regra de acesso esperada por papel ou por usuário, expressão regular de sucesso e tamanho original. A análise reenvia como cada usuário e marca Untested, Enforced, Bypassed ou Unexpected. `CÓDIGO` [shared/src/types.ts](https://github.com/caido-community/authmatrix/blob/HEAD/packages/shared/src/types.ts), [services/analysis.ts](https://github.com/caido-community/authmatrix/blob/HEAD/packages/backend/src/services/analysis.ts)
- **APIs.** `sdk.requests.send`, `sdk.meta.db`, `sdk.replay.createSession`. Usuário definido por atributos do tipo Cookie ou Header. `CÓDIGO`
- **(a)** Não.
- **(b)** Cabe, com tráfego ativo. Guarda token de cada usuário no banco do plugin: dado sensível. `INFERIDO`
- **(c)** Recomendar ao lado quando o trabalho tiver muitos papéis. A ideia de "acesso esperado por papel" é útil para o EHT como papel de trabalho, sem reenvio: uma tabela endpoint × perfil com o esperado e o observado, preenchida pelo auditor (ideia 10).
- **(d)** Tabela manual endpoint × perfil: M.

#### Authify (MIT) — https://github.com/saltify7/Authify

- **O que faz.** Repete requisições com cabeçalhos trocados e classifica Same, Similar ou Different por código e tamanho ou conteúdo (ou `Location` em 3xx). Tem Match & Replace para tokens CSRF nas requisições repetidas, filtro HTTPQL, "Send headers to Authify" no menu e atalhos. `README`
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado; funcionalidade quase igual ao Autorize. Os dois juntos seriam redundantes, escolher um. **(d)** Não se aplica.

#### Authswap (MIT) — https://github.com/caido-community/authswap

- **O que faz.** Cada perfil vira um botão na barra do Replay (`session-toolbar-primary`). O clique reescreve a requisição do editor ativo com as mutações do perfil: adicionar, trocar ou remover cabeçalho, cookie, parâmetro de query ou de corpo, ou match and replace no texto bruto. Não envia nada: o auditor envia. `CÓDIGO` [frontend/src/index.ts](https://github.com/caido-community/authswap/blob/HEAD/packages/frontend/src/index.ts), [core/mutations.ts](https://github.com/caido-community/authswap/blob/HEAD/packages/backend/src/core/mutations.ts)
- **APIs.** `sdk.replay.addToSlot` com `type: "Button"`, `sdk.window.getActiveEditor()`. As duas existem no 0.60.0. `TIPOS 0.60.0`
- **(a)** Parcial. O EHT já põe dois botões na mesma barra do Replay e já tem perfis declarados. Falta a troca.
- **(b)** Cabe. Não gera tráfego por conta própria. O ponto sensível é guardar o token de teste: não deve ir para o banco, backup, bundle nem relatório. `INFERIDO`
- **(c)** Trazer, ligado aos perfis do cadastro. É o passo que mantém o teste de autorização manual, como o plano manda, e tira o atrito de colar token. Ganho extra: a evidência capturada depois da troca já sai com o perfil certo. Se o banco preferir não guardar credencial nem em memória, recomendar o Authswap ao lado.
- **(d)** M.

### 3.2 Sessão e tokens

#### JWT Analyzer (MIT) — https://github.com/caido-community/JWT-Analyzer

- **O que faz.** Detecção automática, decodificação, modo de visualização JWT em requisição e resposta, avaliação de risco, editor e ataques: alg none, confusão RS256 para HS256, JWK embutido, assinatura psíquica (CVE-2022-21449), força bruta da chave simétrica, alerta para `jku` e `kid`. Exporta em JSON e Markdown. `README`, `CÓDIGO` [utils/crypto](https://github.com/caido-community/JWT-Analyzer/tree/HEAD/packages/frontend/src/utils/crypto), [TokenDetails](https://github.com/caido-community/JWT-Analyzer/tree/HEAD/packages/frontend/src/components/TokenDetails)
- **APIs.** Só frontend: `sdk.storage`, menu, comandos. Não encontramos `sdk.requests.send` nem `caido:http`. `CÓDIGO`
- **(a)** Parcial. A análise passiva do EHT já lê algoritmo, claims, validade, `kid` e `jku` do JWT e sugere o item WSTG (`passive.ts`, `inspectJwt`). Não forja token.
- **(b)** Cabe por inteiro.
- **(c)** Recomendar ao lado. A parte passiva já existe no EHT; a parte de ataque é especializada e o plugin é bem mantido pela comunidade do Caido. Duplicar seria desperdício.
- **(d)** Não se aplica.

#### Sequencer (MIT) — https://github.com/caido-community/sequencer

- **O que faz.** Coleta tokens por reenvio (10 a 10.000 requisições), colagem ou captura ao vivo, extrai por regex, cookie, cabeçalho, posição ou JSONPath e roda 10 testes estatísticos com nota Secure, Moderate, Weak ou Critical. `README`
- **APIs.** `sdk.requests.send` no backend. `CÓDIGO` [backend/src/index.ts](https://github.com/caido-community/sequencer/blob/HEAD/packages/backend/src/index.ts)
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado. O resultado entra no EHT como evidência manual do item WSTG-SESS-01. **(d)** Não se aplica.

#### SAML Raider (MIT) — https://github.com/caido-community/saml-raider

- **O que faz.** Modo de visualização SAML em History, Replay, Intercept, Search, Sitemap, Automate e Findings, com mensagem decodificada, informações e ataques XSW1 a XSW8, nova assinatura e gestão de certificados. `README`, `CÓDIGO` [frontend/src/index.ts](https://github.com/caido-community/saml-raider/blob/HEAD/packages/frontend/src/index.ts)
- **Nota.** `child_process` aparece só em arquivos de teste (`*.spec.ts`), não no plugin. `CÓDIGO`
- **(a)** O EHT só reconhece SAML como mecanismo de sessão. **(b)** Cabe. **(c)** Recomendar ao lado quando houver SSO SAML. **(d)** Não se aplica.

#### NTLM Authentication (MIT) — https://github.com/caido-community/ntlm

- **O que faz.** Plugin upstream que responde ao desafio NTLM. Usa `sdk.events.onUpstream` e cria o plugin upstream por GraphQL. `CÓDIGO` [backend/src/index.ts](https://github.com/caido-community/ntlm/blob/HEAD/packages/backend/src/index.ts); `onUpstream` existe no 0.60.0. `TIPOS 0.60.0`
- **(a)** Não. **(b)** Cabe: JavaScript no runtime do Caido, sem binário encontrado. **(c)** Recomendar ao lado em aplicações de intranet com autenticação integrada do Windows, cenário provável em ambiente corporativo. `INFERIDO` **(d)** Não se aplica.

### 3.3 Descoberta de parâmetros e de conteúdo

#### Param Logger (MIT) — https://github.com/davidus27/ParamLogger

- **O que faz.** Inventário passivo de parâmetros (query, caminho, JSON achatado, formulário, multipart, cookie, cabeçalhos) com forma do valor e marcas sensitive, auth, redirect, file e new. Detalhe com exemplos e salto ao HTTP History. Exporta a lista de nomes. `README`
- **APIs.** `onInterceptRequest`, `onInterceptResponse` e `sdk.requests.query`. `CÓDIGO`
- **(a)** Sim. A sub-aba Análise do histórico já faz isso, com a vantagem de ligar cada marca ao item WSTG e de não guardar valores.
- **(c)** Não trazer. Duas ideias pequenas valem: a marca "novo desde a última análise" e exportar a lista de nomes para o Automate. **(d)** P.

#### ParamFinder (CC0-1.0) — https://github.com/caido-community/ParamFinder

- **O que faz.** Descoberta ativa de parâmetros ocultos em query, corpo e cabeçalhos com listas de palavras importadas, pela paleta de comandos, atalho ou menu. `README`
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado. **(d)** Não se aplica.

#### Shovel (MIT, novo) — https://github.com/1xPwn/shovel

- **O que faz.** Descoberta recursiva de conteúdo com detecção de soft-404 por impressão da resposta, listas Common e API embutidas, pula caminhos já presentes no histórico, pausa e retoma, cria Findings com deduplicação. Diz que foi desenvolvido e testado no Caido 0.60.0 e não tem telemetria. `README`
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado. Os Findings que ele cria são candidatos naturais à caixa de entrada (ideia 1). **(d)** Não se aplica.

#### Path Crawler (MIT) — https://github.com/0x2458bughunt/caido-path-crawler

- **O que faz.** Árvore de caminhos por domínio raiz e host, a partir do tráfego, do HTML e do JavaScript. Rotula hosts de CDN pela origem. Baixa cada JS descoberto uma vez. Exporta Markdown. `README`
- **(a)** Sim, quase tudo: inventário do histórico, rotas do JavaScript e OpenAPI. **(b)** A busca ativa do JS fere a regra do EHT de nunca buscar nada no alvo. **(c)** Não trazer. **(d)** Não se aplica.

#### Crawler (MIT) — https://github.com/caido-community/crawler

- **O que faz.** Crawler que envia requisições para mapear o site. `README`, `CÓDIGO` (`sdk.requests.send`).
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado só em laboratório; em produção, o mapeamento manual do EHT é mais seguro. `INFERIDO` **(d)** Não se aplica.

#### Squash (MIT) — https://github.com/evanconnelly/squash

- **O que faz.** Reenvia a requisição tirando, um por vez, parâmetros, campos JSON, cabeçalhos e cookies que não mudam a resposta, e abre o resultado mínimo no Replay. `README`
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado. A requisição mínima dá evidência mais limpa e passo de reprodução mais curto no relatório. **(d)** Não se aplica.

#### Mass Assignment Radar, 403Bypasser, Host Header Injector, IIS Tilde Enumeration

- **O que fazem.** Testes ativos dirigidos: mutação de JSON com campos candidatos ([README](https://github.com/sp1r1tt/Mass-Assignment-Radar)), variações de requisição para passar por 403 ([README](https://github.com/caido-community/Caido403Bypasser)), injeção em cabeçalhos de host com Finding quando reflete ([README](https://github.com/oksuzkayra/host-header-injector)), nomes curtos 8.3 do IIS ([README](https://github.com/Hackerest/CaidoIISTildeEnumeration)). Todos MIT ou CC0.
- **(a)** Não. **(b)** Cabem, com tráfego ativo. **(c)** Recomendar ao lado conforme o alvo. Três deles criam Findings nativos, o que reforça a ideia 1. **(d)** Não se aplica.

### 3.4 JavaScript e segredos

#### JS Analyzer (MIT) — https://github.com/caido-community/JS-Analyzer

- **O que faz.** Varredura passiva de `.js`, `.mjs`, `.cjs`, `.json` e `.map` do proxy: segredos, endpoints, URLs de nuvem, subdomínios e sinks. `README`. Cria Findings, registra modos de visualização em History, Replay, Intercept e Sitemap e usa `httpHistory.addResponseEditorExtension`. `CÓDIGO`
- **(a)** Sim. O `jsextract.ts` e o `jsWorker.ts` do EHT cobrem rotas, URLs externas, indícios de segredo mascarados, sinks, `postMessage`, armazenamento local e source map. **(c)** Não trazer. Usar ao lado só se o banco quiser um segundo olhar. **(d)** Não se aplica.

#### DefMiner (MIT) — https://github.com/six2dez/DefMiner

- **O que faz.** Inventário de JavaScript por hash de conteúdo, reconstrução do código original por source map embutido, varredura retroativa do histórico, exportação com modo de redação e aba de saúde com fila, descartes e maior fatia síncrona. Nunca envia requisição. Diz que Replay, Automate, workflows e envios de plugins não passam pelo gancho passivo. `README`
- **(a)** Sim no essencial (hash, source map, "Procurar no histórico"). Falta a tela de saúde da fila.
- **(c)** Trazer só a ideia da saúde: mostrar na sub-aba JavaScript a fila, os descartados e o tempo da maior leitura. Ajuda a explicar ao auditor por que um arquivo ainda não apareceu. **(d)** P.

#### JS Secrets (MIT) e Data Grep (MIT)

- **JS Secrets.** Varre o JS do proxy, mascara o valor por padrão, aceita padrões próprios, tem "Rescan History" e corta em 2 MB por resposta. [README](https://github.com/diegoespindola/jssecrets-caido-plugin)
- **Data Grep.** Busca por regex ou por uma lista grande de padrões de segredo (provedores de nuvem, chaves de IA, tokens de CI) sobre o histórico, com `sdk.requests.query`, e exporta o resultado. `CÓDIGO` [data/secret-patterns.ts](https://github.com/caido-community/data-grep/blob/HEAD/packages/frontend/src/data/secret-patterns.ts), [services/grep.ts](https://github.com/caido-community/data-grep/blob/HEAD/packages/backend/src/services/grep.ts)
- **(a)** O EHT procura indícios de segredo só no JavaScript. Não procura em respostas de API nem em corpo HTML.
- **(b)** Cabe. Leitura do histórico, fora do gancho.
- **(c)** Recomendar o Data Grep ao lado para busca livre. No EHT, a ideia útil é outra: uma busca no histórico por HTTPQL que vira evidência sanitizada, com o resultado ligado a um item (ideia 12). Não copiar a lista de padrões; escrever a nossa.
- **(d)** P a M.

#### RetireJS Scanner (MIT) — https://github.com/bensh/caido-retirejs

- **O que faz.** Aponta bibliotecas JavaScript desatualizadas pela URL, nome do arquivo e versão no corpo, ao vivo ou manual. `README`
- **(a)** Não. **(b)** Cabe; a base de vulnerabilidades fica embutida e envelhece entre versões (R13). **(c)** Recomendar ao lado e receber os achados pela caixa de entrada (ideia 1), como a R13 já sugeria. **(d)** Não se aplica.

### 3.5 GraphQL, documentação de API e SOAP

#### GraphQL Analyzer (MIT) — https://github.com/caido-community/GraphQL-Analyzer

- **O que faz.** Introspecção a partir de uma requisição POST, explorador de tipos, grafo Voyager e aba de ataques. Cria sessões e coleção no Replay e Findings. `README`, `CÓDIGO` [services/attacks/IntrospectionAttack.ts](https://github.com/caido-community/GraphQL-Analyzer/blob/HEAD/packages/backend/src/services/attacks/IntrospectionAttack.ts)
- **(a)** Parcial. O EHT identifica a operação GraphQL na chave do endpoint e conta GraphQL na análise do histórico. Não lê schema.
- **(b)** Cabe; introspecção e ataques são tráfego ativo.
- **(c)** Recomendar ao lado. No EHT, só faz sentido importar o resultado de uma introspecção (arquivo ou resposta já no histórico) para listar no inventário as operações ainda não vistas. **(d)** M.

#### ReDocs (MIT) — https://github.com/caido-community/ReDocs

- **O que faz.** Importa Postman Collection v2.1, OpenAPI 3.x em JSON, Insomnia, Bruno e Postman Environment como sessões do Replay, com detecção e troca de autenticação e variáveis de ambiente. `README`
- **(a)** Parcial. O EHT importa OpenAPI 3.x e Swagger 2.0 para o inventário, não Postman, Insomnia nem Bruno.
- **(b)** Cabe: leitura de arquivo, sem rede.
- **(c)** Trazer a importação de Postman para o inventário (não para o Replay). Times de desenvolvimento costumam entregar coleção Postman em vez de OpenAPI. `INFERIDO` Recomendar o ReDocs ao lado para gerar as sessões do Replay.
- **(d)** M.

#### OpenAPI (MIT) — https://github.com/MDGDSS/caido-openapi

- **O que faz.** Importa OpenAPI ou Postman e testa todas as combinações de variáveis, com atraso e número de workers, e manda os resultados ao Replay. `README`
- **(a)** O EHT importa a especificação, mas não testa. **(c)** Recomendar ao lado; testar em massa é outra função. **(d)** Não se aplica.

#### Wsdler (MIT) — https://github.com/burkocyigit/wsdler-caido

- **O que faz.** Lê WSDL a partir de uma requisição do histórico ou de arquivo local, cria uma linha por operação SOAP 1.1 ou 1.2 com corpo de exemplo e manda tudo para uma coleção do Replay. Busca de novo o WSDL e os `import` pela URL, com os cabeçalhos da requisição original, pelo cliente HTTP do Caido. `README`
- **(a)** Não. O EHT só marca corpo XML, SOAP ou WSDL como sinal para WSTG-INPV-07 (`passive.ts`).
- **(b)** Cabe se o EHT ler só o arquivo ou a resposta que já está no histórico, sem buscar os `import`.
- **(c)** Trazer a importação de WSDL para o inventário, no mesmo molde da OpenAPI. Sistemas bancários antigos ainda expõem SOAP. `INFERIDO` Recomendar o Wsdler ao lado para gerar as requisições.
- **(d)** M.

#### Next.js Actions Analyzer (MIT) — https://github.com/yassinebk/CaidoNextJSActionsAnalyzer

- **O que faz.** Liga o cabeçalho `Next-Action` às funções declaradas nos chunks (`createServerReference`) e lista ações nunca executadas. `README`
- **(a)** Não. A R13 já o citava para rotas de SPA. **(c)** Recomendar ao lado quando o alvo for Next.js. **(d)** Não se aplica.

### 3.6 Anotações e organização de requisições

#### Notes++ (MIT) — https://github.com/caido-community/NotesPlusPlus

- **O que faz.** Notas em Markdown, referência a sessões do Replay com `@`, janela flutuante por atalho e envio do texto selecionado para a nota atual. `README`. Usa `commandPalette.register`, `shortcuts.register` e `replay.openTab`. `CÓDIGO`
- **(a)** Parcial. O EHT tem anotações por item da fila, justificativa e limitações na checklist, e legenda na evidência. Não tem um diário do trabalho.
- **(b)** Cabe.
- **(c)** Trazer uma versão enxuta: diário do teste com data, hora, texto curto e vínculo opcional a requisição, evidência, item ou vulnerabilidade. Na auditoria interna isso vira papel de trabalho e explica o que foi tentado e não deu resultado. Notes++ ao lado serve para rascunho livre.
- **(d)** M.

#### Stash, Inspector e Cerebrum (MIT)

- **Stash.** Marca requisições do HTTP History, busca por ID, método, host ou caminho, reabre, manda ao Replay e mostra de novo no History. Atalho `Alt+Shift+S` e paleta de comandos. Guarda em `sdk.meta.db`. [README](https://github.com/TypeError/stash), `CÓDIGO`
- **Inspector.** Lista de requisições "interessantes, mas ainda não reportáveis", com atalho `Cmd/Ctrl+Shift+I`. [README](https://github.com/v0xyc0n/caido-inspector)
- **Cerebrum.** Requisições com nota e situação (Important, Not touched, Pending, Finished). Interface em React com Tailwind. [README](https://github.com/DewSecOff/Caido-Plugin-Cerebrum)
- **(a)** Sim. A fila de análise do EHT faz o mesmo, com perfil, situação, anotações e caminho direto para evidência e vulnerabilidade.
- **(c)** Não trazer. Copiar dois detalhes: atalho de teclado e paleta de comandos para "Salvar na fila" (ideia 6) e o botão "Mostrar no HTTP History" (`httpHistory.scrollTo`). **(d)** P.

#### Quick Highlight e PwnFox (MIT)

- **Quick Highlight.** Atalhos que trocam a cor de destaque da requisição selecionada. Usa `sdk.graphql.updateRequestMetadata`. `CÓDIGO` [frontend/src/index.ts](https://github.com/commandoption1/quick-highlight/blob/HEAD/packages/frontend/src/index.ts). A mutação existe no SDK 0.60.0 (`graphql-sdk.d.ts`). `TIPOS 0.60.0`
- **PwnFox.** Workflow passivo que pinta requisições conforme o container do Firefox. [README](https://github.com/caido-community/pwnfox)
- **(a)** Não. O EHT não marca nada no HTTP History.
- **(b)** Cabe. Mexe em dado do Caido (a cor da linha), então deve ser opcional.
- **(c)** Trazer: pintar a linha quando a requisição entra na fila ou vira evidência. O auditor passa a ver no próprio History o que já foi tratado (ideia 9). A ideia do PwnFox, perfil por container, depende de extensão de navegador; deixar como nota.
- **(d)** P.

#### NewRequests (MIT) — https://github.com/martinhaunschmid/caido-newrequests

- **O que faz.** Atalho que procura o maior `row.id`, aplica `row.id.gt:` no HTTPQL do History e remove o filtro depois. `README`, `CÓDIGO` (`httpHistory.setQuery`, `shortcuts.register`).
- **(a)** Não. A R13 já listava como "marcador desde aqui".
- **(c)** Trazer e ir além: marcar o início de um fluxo (troca de senha, aprovação de transferência) e capturar todas as requisições do intervalo como uma evidência só, em ordem (ideia 4). **(d)** P a M.

### 3.7 Relatórios e exportação de requisições

#### BetterScreenshot (MIT, novo) — https://github.com/novakele/BetterScreenshot

- **O que faz.** Imagem de requisição e resposta para relatório. Modo Foco mostra só a primeira linha, `Host` e `Content-Type` na requisição e status, `Location`, `Content-Type` e `Content-Length` na resposta, com nota cinza do que saiu (`[6 headers hidden]`). Encurta valores acima de 64 caracteres. Corta o corpo da resposta em N linhas. Numeração de linhas que salta quando algo foi omitido. Tema claro para impressão. Redação por nome de segredos sempre ativa, inclusive no `Set-Cookie`, mantendo os atributos `Secure` e `HttpOnly`. A imagem é desenhada a partir do texto, então o valor ocultado não existe no arquivo. Não envia nada e não carrega nada da internet. Testado no Caido 0.60.1. `README`
- **APIs.** Frontend com menu, paleta, `sdk.storage`, `graphql.activeReplayEntryBySession`; backend lê a troca. `CÓDIGO` [frontend/src/screenshot.ts](https://github.com/novakele/BetterScreenshot/blob/HEAD/packages/frontend/src/screenshot.ts)
- **(a)** Parcial. O EHT já sanitiza a evidência e põe o texto no Word e no HTML. Não tem imagem, nem modo foco, nem corte por linhas, nem numeração.
- **(b)** Cabe: desenho em canvas no frontend e `ImageRun` da biblioteca `docx` que o EHT já usa. `INFERIDO`
- **(c)** Trazer a ideia, escrita do zero. É a funcionalidade com melhor relação entre custo e ganho visível no entregável. A sanitização continua sendo a do EHT; a imagem só formata o texto já sanitizado. Ponto de decisão: a fonte do bloco de código. O Design System pede BV Leve; um bloco HTTP pede fonte monoespaçada.
- **(d)** M.

#### Screenshot Mode (MIT) — https://github.com/caido-community/screenshot-mode

- **O que faz.** Imagem estilizada de requisição e resposta, com botão na barra do Replay. `README`, `CÓDIGO`
- **(c)** Superado pelo BetterScreenshot como referência. **(d)** Não se aplica.

#### ReqRes Exporter (MIT) — https://github.com/v0xyc0n/caido-reqres-exporter

- **O que faz.** Copia ou salva pares de requisição e resposta com templates, exclusão de cabeçalhos (`Cookie`, `Authorization`), rótulos, separador, numeração. JSON formatado, corpo binário substituído por marcador, confirmação acima de 1 MB ou 5 requisições. O autor diz que o uso principal é escrever relatório. `README`
- **(a)** Parcial. A evidência do EHT tem o texto sanitizado, mas não um "copiar no formato do relatório".
- **(c)** Trazer só o botão "Copiar evidência", já sanitizada, para colar em e-mail ou ticket. **(d)** P.

#### Exploit Generator (MIT) e CSRF PoC Generator (GPL-3.0)

- **Exploit Generator.** Gera script de prova de conceito em Python, JavaScript ou Bash com cURL a partir da requisição. [README](https://github.com/stealthcopter/CaidoExploitGenerator)
- **CSRF PoC Generator.** Dez formatos de PoC de CSRF. GPL-3.0: só a ideia. [README](https://github.com/BugBountyzip/CaidoCSRF)
- **(a)** Não. **(b)** Cabe.
- **(c)** Trazer só "passos para reproduzir em cURL", gerado da evidência sanitizada, no detalhe da vulnerabilidade. Ajuda o time que vai corrigir a repetir o teste. Gerar exploit completo não é papel do EHT; recomendar o Exploit Generator ao lado.
- **(d)** P.

### 3.8 Comparação de respostas

#### Compare (MIT) — https://github.com/caido-community/Compare

- **O que faz.** Dois painéis, Original e Modificado, com vários itens cada. Diferença por palavra, byte ou linha, alinhada lado a lado, ignorando espaços ou caixa. Contagem de adições, remoções e alterações. Roda em segundo plano com botão de cancelar. Recebe até 25 linhas do HTTP History pelo menu. Guarda por projeto do Caido. Exige Caido 0.57 ou mais novo. `README`
- **(a)** Não.
- **(b)** Cabe: diff no frontend, sem rede.
- **(c)** Recomendar o Compare ao lado para análise exploratória. Trazer para o EHT só a comparação que vira evidência: duas requisições (perfil A e perfil B, antes e depois da correção), diff por linha já sanitizado, resultado gravado como evidência ligada ao item. Diff interativo completo seria duplicação.
- **(d)** M.

### 3.9 Codificação e visualização

- **Convert Tools** (MIT): workflows de conversão nativos do Caido. [CÓDIGO](https://github.com/caido-community/convert-tools/tree/HEAD/packages/workflows/src)
- **HackerUtils** (MIT): Base64, JSON, escape, timestamp, URL, UUID e listas de palavras, só no frontend. [CÓDIGO](https://github.com/caido-community/hackerutils/tree/HEAD/packages/frontend/src/components)
- **Tagvertor** (MIT, novo): tags convertidas no envio, só para hosts habilitados; testado no 0.60.1 no Linux e no Windows. [README](https://github.com/novakele/tagvertor)
- **Hex** (MIT), **JQ** (MIT; tem caminho opcional que executa `jq` nativo do `PATH` no host do backend, [README](https://github.com/aleister1102/jq-caido)), **Panes** (MIT; permite comando de shell, [README](https://github.com/caido-community/panes)), **PDF Preview** (MIT), **UploadSmith** (MIT; não envia nada).
- **(a)** Não, e não é papel do EHT. **(c)** Recomendar ao lado os que o banco homologar. Atenção: o JQ com `jq` nativo e o Panes com comando de shell executam processos no host; usar só o modo interno. `INFERIDO` **(d)** Não se aplica.

### 3.10 Fluxos (workflows), scanners e o que gera Findings

#### Workflows Store (MIT) — https://github.com/caido-community/workflows

- **O que faz.** Loja de workflows. O código tem 43, entre eles `cors-checker`, `samesite-finder`, `cookie-reflection`, `secret-sniffer`, `redirect-to-param`, `url-in-param`, `json-with-wrong-content-type`, `http-method-checker` e `introspection-query`. Usa `sdk.findings.create` e `sdk.workflows.*`. `CÓDIGO` [packages/workflows/src](https://github.com/caido-community/workflows/tree/HEAD/packages/workflows/src)
- **(a)** Parcial. A conferência por host do EHT cobre parte (cabeçalhos ausentes, erros com pilha).
- **(c)** Recomendar ao lado os workflows passivos. Os Findings que eles criam alimentam a ideia 1.

#### Scanner (MIT) — https://github.com/caido-community/scanner

- **O que faz.** 69 verificações no código, cerca de metade passivas (cookies `HttpOnly` e `Secure`, CSP, clickjacking, vazamento de chave, IP privado, e-mail, cartão, erros de banco) e metade ativas (XSS, SQLi, SSTI, travessia de caminho, injeção de comando, CORS, host header). Cria Findings. `README`, `CÓDIGO` [backend/src/checks](https://github.com/caido-community/scanner/tree/HEAD/packages/backend/src/checks)
- **(a)** Parcial na parte passiva. **(b)** Cabe; a parte ativa é tráfego. **(c)** Recomendar ao lado, com as verificações passivas ligadas e as ativas só com autorização explícita. Não duplicar: o EHT recebe os Findings (ideia 1).

#### CSP Auditor (MIT) — https://github.com/caido-community/csp-auditor

- **O que faz.** Mais de 20 verificações de CSP em 7 categorias, 205 bypasses conhecidos, presets, exportação JSON e CSV e criação de Findings. `README`
- **(a)** O EHT só aponta cabeçalho ausente. **(c)** Recomendar ao lado; receber os Findings. **(d)** Não se aplica.

#### Resurface (MIT) — https://github.com/amrelsagaei/Resurface

- **O que faz.** Gera um canário pela paleta, observa o tráfego e avisa por toast, Finding opcional e webhook opcional quando ele reaparece. `README`. A detecção roda dentro de `onInterceptResponse` ([scanService.ts](https://github.com/amrelsagaei/Resurface/blob/HEAD/packages/backend/src/services/scanService.ts)); o webhook usa `caido:http` ([webhookService.ts](https://github.com/amrelsagaei/Resurface/blob/HEAD/packages/backend/src/services/webhookService.ts)); há item no rodapé (`footer.addToSlot`). `CÓDIGO`
- **(a)** Não. **(b)** O webhook fere a regra de rede; a busca no gancho fere a regra do `caido#2211`. A versão do EHT faria a busca sob demanda por HTTPQL (`resp.raw.cont:`), como a R13 propôs. **(c)** Trazer na forma da R13 (ideia 11). **(d)** P a M.

#### Race (MIT) — https://github.com/amrelsagaei/race

- **O que faz.** Rajadas sincronizadas pelo motor do Caido (last-byte sync, sequencial como controle, single packet com HTTP/2), com script de transformação por requisição e resultados salvos. `README`. Usa `sdk.graphql.startReplayTask` e `replay.addCollectionIndicator`. `CÓDIGO`
- **(a)** Não. **(b)** Cabe, com tráfego ativo. **(c)** Recomendar ao lado para WSTG-BUSL. **(d)** Não se aplica.

### 3.11 IA e assistentes

| Plugin | Como funciona | Por que não cabe |
|---|---|---|
| Shift (MIT) | Fala com o backend do autor e modelos de LLM ([README](https://github.com/caido-community/shift)); `caido:http` no backend ([skills/index.ts](https://github.com/caido-community/shift/blob/HEAD/packages/backend/src/skills/index.ts)) | Rede externa |
| Chatio (MIT) | Usa `sdk.ai` e os provedores de IA do Caido ([caidoAi.ts](https://github.com/caido-community/Chatio/blob/HEAD/packages/frontend/src/utils/caidoAi.ts)) | O provedor é externo (R13) |
| Ebka AI (GPL-3.0) | Claude Desktop por MCP ([README](https://github.com/Slonser/Ebka-Caido-AI)) | Programa externo; GPL |
| Vibe Hacking (MIT) | Servidor MCP por HTTP dentro do Caido ([README](https://github.com/vvvvvvvvvvel/VibeHacking)) | Servidor auxiliar e cliente externo |
| Drift (MIT) | Executa CLIs de IA locais e servidor MCP em `node` ([README](https://github.com/six2dez/drift)) | Processo externo e Node em runtime |
| ShadowShell (MIT) | Terminais PTY com Python configurável ([README](https://github.com/hahwul/ShadowShell)) | Processo externo |
| Dispatch (MIT) | Executa sqlmap, ffuf, nuclei e outros ([README](https://github.com/six2dez/dispatch)) | Executáveis extras |
| Vigolium, JXScout (MIT) | Motor externo ([README](https://github.com/vigolium/caido-vigolium)) | Serviço externo |
| AI Recon Watcher (MIT) | Passivo, grava cada troca em JSON e marca sinais de IA ([README](https://github.com/ajayvb03/ai-recon-watcher)) | Cabe, mas é nicho; recomendar ao lado só em alvo com chatbot ou RAG |

- **(a)** O papel de assistente já está com o SYNAPSE, por contrato próprio e com revisão do auditor.
- **(c)** Não trazer nenhum. Duas ideias de governança do Vibe Hacking e do Drift já estão no contrato do SYNAPSE (modos por ferramenta, confirmação de ação sensível, rastro de cada chamada). Vale conferir se o histórico do SYNAPSE mostra a ferramenta usada em cada pedido. `INFERIDO`

### 3.12 Fora das restrições ou do propósito

- **Rede externa ou servidor de terceiros:** Drop, Notify, QuickSSRF, OmniOAST, YesWeCaido, H1Caido, Disclosure Lookup, Hirdman Radar, RepoExplorer, SLCyber Tools (download de listas), Caido Postman Integration.
- **Infraestrutura de anonimização:** Tor, Nomad-ip. O próprio README do Nomad-ip lembra que a política da AWS proíbe o uso para burlar controles.
- **Teste em tecnologia específica, ativo:** SupaScan, Git Explorer. Recomendar ao lado só quando o alvo pedir.
- **Cosméticos e desenvolvimento:** Caido Themes, Font Selector (GPL), Screen Drawing, Pixel Coordinate, EvenBetter, DevTools, Tab Renamer, ByteCap, Project Minify, Template, Automate Payload Extractor.

### 3.13 Risco de convivência

O EHT 0.4.2 tirou o Tailwind porque as utilidades viravam regras globais que valiam para o Caido inteiro (CHANGELOG). Plugins que declaram Tailwind, como Cerebrum ([README](https://github.com/DewSecOff/Caido-Plugin-Cerebrum)) e Mass Assignment Radar ([README](https://github.com/sp1r1tt/Mass-Assignment-Radar)), podem pôr classes globais como `.flex` ou `.table` no Caido e alterar a tela do EHT. Os plugins da Caido Labs usam `@caido/tailwindcss`; não conferimos se escopam o CSS. Antes de recomendar um plugin ao lado, abrir o EHT com ele instalado e comparar a tela. `INFERIDO`

---

## 4. As 14 ideias mais promissoras para o EHT Workbench

Ordem: ganho para o auditor e para o entregável, dividido pelo esforço, dentro das restrições e sem duplicar o que já tem plugin bom.

| # | Ideia | Inspiração | Esforço |
|---|---|---|---|
| 1 | Caixa de entrada dos Findings do Caido | Scanner, CSP Auditor, JS Analyzer, Shovel, workflows | M |
| 2 | Imagem da evidência no Word e no HTML | BetterScreenshot | M |
| 3 | Troca de perfil no Replay ligada aos perfis do cadastro | Authswap | M |
| 4 | Evidência de fluxo a partir de um marcador "desde aqui" | NewRequests | P a M |
| 5 | Importar o CSV do Autorize como evidências | Autorize | M |
| 6 | Paleta de comandos e atalhos | Stash, Notes++, ParamFinder | P |
| 7 | Comparação de duas respostas gravada como evidência | Compare | M |
| 8 | Importar Postman e WSDL no inventário | ReDocs, Wsdler | M |
| 9 | Cor na linha do HTTP History para o que já foi tratado | Quick Highlight | P |
| 10 | Diário do teste e tabela de acesso esperado por perfil | Notes++, AuthMatrix | M |
| 11 | Canário passivo por HTTPQL | Resurface | P a M |
| 12 | Busca no histórico que vira evidência | Data Grep | P a M |
| 13 | Copiar evidência e passos para reproduzir em cURL | ReqRes Exporter, Exploit Generator | P |
| 14 | Saúde da fila de JavaScript e progresso no rodapé | DefMiner, Resurface | P |

### Justificativas

1. **Caixa de entrada dos Findings do Caido.** Pelo menos 12 plugins da loja criam Findings nativos (Scanner, CSP Auditor, JS Analyzer, GraphQL Analyzer, Host Header Injector, Shovel, IIS Tilde, SupaScan, Mass Assignment Radar, Resurface, AI Recon Watcher e os workflows). Com uma tela de triagem, o EHT passa a consolidar o que esses plugins acham. O auditor aceita ou descarta cada um, liga ao item WSTG e captura a evidência sanitizada. Isso evita reescrever scanners e respeita a regra de que o auditor decide. API `sdk.events.onFindingCreated` no 0.60.0 (`TIPOS 0.60.0`). A R13 deixou para depois; o ecossistema cresceu e a prioridade subiu.
2. **Imagem da evidência.** Melhora o entregável que o cliente lê. O modo foco, o corte por linhas, a numeração que salta e o tema claro resolvem o problema real de evidência longa no Word. Desenho em canvas no frontend, a partir do texto já sanitizado pelo EHT. Fica em aberto a fonte monoespaçada diante do Design System.
3. **Troca de perfil no Replay.** O teste de autorização continua manual, como o plano manda, mas sem colar token à mão. Usa os perfis já declarados e a barra do Replay, onde o EHT já tem botões. O token fica só em memória da sessão e nunca vai para banco, backup, bundle ou relatório.
4. **Evidência de fluxo.** Falhas de lógica de negócio e de autorização aparecem em sequências de requisições. Marcar o início, aplicar `row.id.gt:` no History e capturar o intervalo como uma evidência ordenada dá prova mais clara do que requisições soltas.
5. **Importar o CSV do Autorize.** O Autorize já exporta requisição e resposta brutas de cada versão (baseline, por perfil e sem autenticação) com o estado. O EHT importa, sanitiza e liga aos itens WSTG-ATHZ. O auditor usa a ferramenta especializada ao lado, se o banco liberar, e o EHT fica com a documentação. Sem motor de autorização próprio.
6. **Paleta e atalhos.** Quase todo plugin de organização usa `commandPalette.register` e `shortcuts.register`. O EHT tem dois comandos sem atalho. Custo baixo e ganho em todo o teste.
7. **Comparação como evidência.** A prova de IDOR ou de escalada costuma ser "as duas respostas são iguais". Um diff por linha entre duas requisições, já sanitizado, gravado como evidência, resolve isso no relatório. O Compare continua ao lado para exploração.
8. **Postman e WSDL no inventário.** Hoje só OpenAPI entra. Postman é o formato que times de desenvolvimento costumam entregar, e SOAP ainda existe em sistemas legados de banco (`INFERIDO` nos dois casos). Leitura local de arquivo, sem buscar `import` no alvo.
9. **Cor no HTTP History.** O auditor vê no próprio History o que já está na fila ou virou evidência. `updateRequestMetadata` está no SDK 0.60.0. Deve ser opcional, porque altera dado do Caido.
10. **Diário e acesso esperado.** A auditoria interna precisa de papel de trabalho: o que foi testado, quando, com que perfil, e o que não deu resultado. Um diário curto com vínculos e uma tabela endpoint × perfil com o acesso esperado e o observado cobrem isso sem reenvio automático.
11. **Canário passivo.** Ajuda em XSS armazenado e vazamento entre usuários. A versão do EHT busca sob demanda por HTTPQL, sem webhook e sem ler corpo no gancho.
12. **Busca no histórico como evidência.** Responde perguntas como "o CPF aparece em alguma resposta?" com uma consulta HTTPQL e grava o resultado sanitizado ligado ao item. Lista de padrões escrita por nós.
13. **Copiar evidência e cURL.** Dois botões pequenos. O cURL sanitizado no detalhe da vulnerabilidade ajuda o time de correção a repetir o teste.
14. **Saúde da fila e rodapé.** A fila de JavaScript é em memória e o auditor não vê o que está pendente. Mostrar fila, descartes e tempo, e um resumo curto no rodapé (`footer.addToSlot`, `TIPOS 0.60.0`).

### Recomendar ao lado, sem duplicar

| Necessidade | Plugin | Observação |
|---|---|---|
| Ataques em JWT | JWT Analyzer | Só frontend, sem rede |
| Aleatoriedade de token | Sequencer | Tráfego ativo |
| SSO SAML | SAML Raider | |
| Autenticação integrada do Windows | NTLM Authentication | Plugin upstream, sem binário encontrado |
| Autorização automatizada | Autorize ou Authify (um dos dois) | Depende de decisão de política; o EHT importa o CSV do Autorize |
| Condição de corrida | Race | |
| GraphQL | GraphQL Analyzer | |
| Diff exploratório | Compare | |
| Descoberta ativa | ParamFinder, Shovel, Squash | Só com autorização explícita |
| CSP e bibliotecas JS | CSP Auditor, RetireJS Scanner | Findings entram pela ideia 1 |
| Codificação | Convert Tools, HackerUtils, Tagvertor, Hex | JQ só com o motor interno |

Cada plugin ao lado é mais um pacote para homologar no Windows corporativo, e a homologação pode ser o fator que decide. `INFERIDO`

---

## 5. Lacunas

- **Compatibilidade com o Caido 0.60.0.** A loja não informa versão mínima. Só BetterScreenshot (0.60.1), Tagvertor (0.60.1), Shovel (0.60.0), Compare (0.57 ou mais), Vibe Hacking (0.59 ou mais) e Hirdman Radar (0.59 ou mais) declaram versão no README. A versão do SDK no `package.json` de cada repositório (de 0.46 a 0.60) não garante que o pacote publicado rode no 0.60.0. `NÃO VERIFICADO` para os demais.
- **Plugins não instalados.** Nada foi executado. As descrições vêm do README e de leitura de código.
- **Código lido.** 37 dos 91 repositórios. Os outros 54 foram avaliados só pelo README. Nesses, uso de rede ou de processo externo não declarado no README pode ter passado.
- **Requisições enviadas por plugin no HTTP History.** Não confirmamos se o que o Autorize, o AuthMatrix ou o Scanner enviam por `sdk.requests.send` aparece no HTTP History. O DefMiner diz que não passa pelo gancho passivo. Isso afeta a ideia 5 e a cobertura do inventário. `NÃO VERIFICADO`
- **Formato de exportação do AuthMatrix, do JWT Analyzer e do GraphQL Analyzer.** Vimos menções a JSON e Markdown no código do JWT e do GraphQL, mas não o esquema. `NÃO VERIFICADO`
- **Quick Highlight** não tem README. A descrição vem do código e da loja.
- **Escopo de CSS dos plugins da Caido Labs** que usam `@caido/tailwindcss`. `NÃO VERIFICADO`
- **Uso de Postman e SOAP no banco.** As ideias 8 dependem de o banco de fato receber coleções Postman e ter serviços SOAP no escopo dos EHTs. `INFERIDO`
- **Plugins fora da loja.** Só a lista awesome foi consultada. Plugins publicados apenas no GitHub, sem PR na loja, não foram procurados.
