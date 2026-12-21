# R15 — Plugins do Caido, extensões do Burp e plataformas de pentest: o que vale trazer para o EHT Workbench

**Data:** 21/12/2026
**Versão de referência do plugin:** 0.4.2 (decisão da seção 8 aplicada na 0.4.3)
**Escopo:** pesquisa de funcionalidades. Nenhum código foi alterado. Esta é a síntese. Os levantamentos completos, com link para cada afirmação, estão nos anexos:

- [A — Plugins do Caido](R15-anexos/A-plugins-caido.md): os 91 plugins da loja, com autor, licença e função, e análise dos relevantes;
- [B — Burp Suite](R15-anexos/B-burp.md): 82 extensões da BApp Store e 18 recursos nativos do Burp Pro;
- [C — Caido nativo e plataformas](R15-anexos/C-caido-nativo-e-plataformas.md): o que o Caido 0.60.0 oferece e o que o SDK expõe, as plataformas de gestão de pentest e as metodologias com a versão atual.

A R13 (11/12/2026) fez um levantamento parecido. Esta pesquisa parte do que já foi construído desde então e não repete o que a R13 já cobriu sem novidade.

## 1. Resumo

- O ecossistema cresceu. A loja do Caido tem 91 plugins, dos quais 82 são MIT. A BApp Store tem 442 extensões.
- Grande parte do que um plugin de pentest faz já está no EHT ou fica melhor num plugin ao lado. A maior alavanca agora não é escrever scanner. É integrar o EHT ao que o Caido e os outros plugins já produzem e melhorar o papel de trabalho da auditoria.
- Pelo menos 12 plugins da loja criam Findings nativos do Caido. O EHT hoje escreve um Finding por vulnerabilidade e nunca mais o atualiza, nem lê os que outros criam.
- As plataformas de relatório (SysReptor, PwnDoc, Ghostwriter, Dradis) têm em comum quatro coisas que o EHT não tem:
  - biblioteca de modelos de vulnerabilidade;
  - reteste;
  - versões do relatório;
  - fluxo de revisão.
- Ficam de fora por restrição:
  - tudo que é IA, porque os provedores são externos;
  - OAST, porque depende de servidor que o alvo alcança;
  - consulta de CVE online.
- O que gera tráfego ao alvo pede decisão sua. A autorização para teste ativo existe, mas hoje a regra de projeto registrada é que o plugin não envia requisição.

## 2. O que já existe e o que a R13 deixou no papel

Já construído e confirmado no código:
- abrir no Replay;
- botões do EHT na barra do Replay;
- marcar vulnerabilidade nos Findings do Caido;
- sinks de DOM e `postMessage`;
- leitura de source map;
- análise passiva do histórico.

Ainda no papel, vindo da R13 e reforçado por esta pesquisa:
- paleta de comandos e atalhos;
- contador na barra lateral;
- filtros HTTPQL do trabalho;
- marcador "desde aqui";
- canário passivo;
- inventário de parâmetros;
- pacote de reteste;
- caixa de entrada de Findings.

## 3. Ideias consolidadas

Esforço: **P** até 3 dias, **M** até 2 semanas, **G** acima disso. "Fonte" aponta o anexo e o número da ideia lá.

### 3.1 Integração com o Caido (custo baixo, ganho diário)

| # | Ideia | O que resolve | Fonte | API 0.60.0 | Esforço |
|---|---|---|---|---|---|
| 1 | **Findings do Caido em mão dupla** | Mantém o Finding nativo atualizado quando a vulnerabilidade muda e o esconde quando ela vira Falso positivo ou Rejeitada. Uma caixa de entrada lista os Findings de outros plugins e workflows, e o auditor converte em vulnerabilidade, com a requisição como evidência, ou descarta. | A1, C3 | `onFindingCreated` (backend `typing.d.ts`), `updateFinding` e listagem pelo GraphQL da própria instância | M |
| 2 | **Cor no HTTP History** | Pinta a linha da requisição que entrou na fila, virou evidência ou está ligada a vulnerabilidade. Desligado por padrão, sem apagar cor posta pelo auditor. | A9, B4, C13 | `updateRequestMetadata` (só cor) | P |
| 3 | **Filtros e consultas do trabalho** | Cria filtros HTTPQL com prefixo `eht-` a partir do escopo declarado: só autorizados, 5xx, com `Authorization`, uploads. Cada item da checklist ganha "Ver no histórico". | B5, C11 | `filters.create` e `update`, `httpHistory.setQuery` | P |
| 4 | **Paleta de comandos, atalhos e contador** | Ações do EHT na paleta do Caido, com atalhos. A barra lateral mostra a quantidade de itens pendentes, e o rodapé mostra o andamento e a fila de JavaScript. | A6, A14 | `commandPalette.register`, `shortcuts.register`, `SidebarItem.setCount`, `footer.addToSlot` | P |
| 5 | **Copiar evidência sanitizada e cURL** | Copia a evidência já sanitizada, ou os passos em cURL, para abrir chamado ou orientar a correção sem vazar token. | A13, B14 | Área de transferência do navegador | P |

### 3.2 Papel de trabalho e entregável (o que as plataformas têm e o EHT não)

| # | Ideia | O que resolve | Fonte | Esforço |
|---|---|---|---|---|
| 6 | **Situação por endpoint e cobertura** | Cada endpoint ganha situação (Novo, Em análise, Adiado, Concluído, Ignorado) e nota curta. O topo mostra "autorizados concluídos: X de Y". Uma matriz endpoint × categoria WSTG aponta onde não houve teste, e célula vazia vira aviso na conferência pré-entrega. | B1, C8 | P a M |
| 7 | **Biblioteca de modelos de vulnerabilidade** | Modelos em pt-BR com título, descrição, impacto, recomendação, CWE, OWASP e CVSS sugerido. Ações "Nova a partir de modelo" e "Salvar como modelo", e importação e exportação em JSON para a equipe usar a mesma base. Padroniza a escrita e encurta o fechamento. | B2, C2 | M |
| 8 | **Reteste** | Importa o trabalho original como base. Cada vulnerabilidade ganha situação de reteste (Corrigida, Não corrigida, Corrigida em parte, Não verificável) e texto novo ao lado do original. Uma coleção do Replay é montada com as evidências, e o relatório de reteste traz a tabela antes e depois. | C1, R13 | M |
| 9 | **Trilha e integridade** | Registro só de inclusão das ações do auditor: evidência capturada, item marcado, relatório gerado, situação alterada. Cadeia de hash das evidências. Cada "versão final" vira um snapshot numerado com SHA-256. Tudo entra no pacote ZIP. Responde "quem testou o quê, quando, e o que foi entregue". | B3, C4, C5 | M |
| 10 | **Evidência mais legível no relatório** | O auditor marca os trechos que provam o achado, e o Word e o HTML mostram só esses trechos, com destaque; o ZIP guarda a evidência inteira. Opção de evidência em imagem, com tarja aplicada no próprio plugin. | B6, A2, C15 | M |
| 11 | **Classificação mais rica** | CVSS 4.0 ao lado do 3.1, catálogo CWE com nome em vez de texto livre e, por item da checklist, os requisitos do ASVS 5.0 relacionados. | C6, C7 | M |

### 3.3 Mais análise passiva (sem enviar nada ao alvo)

| # | Ideia | O que resolve | Fonte | Esforço |
|---|---|---|---|---|
| 12 | **Parâmetros refletidos** | Marca parâmetros cujo valor volta na resposta e em que contexto (HTML, atributo, script, JSON). É a lista curta para começar o teste de XSS. | B9 | P a M |
| 13 | **CSP fraca e cabeçalho inconsistente** | Aponta CSP com `unsafe-inline`, `unsafe-eval` ou curinga, e cabeçalho de segurança que muda entre respostas do mesmo endpoint. | B11 | P |
| 14 | **Bibliotecas JS vulneráveis** | Cópia da base do retire.js (Apache-2.0) no pacote, com a data visível. Lista biblioteca, versão e CVE, com botão para criar vulnerabilidade. A base envelhece entre versões do plugin. | B8 | M |
| 15 | **Importar Postman, HAR e WSDL** | Novas origens do inventário, ao lado do OpenAPI. Arquivo local, sem rede. | A8, B10 | M |
| 16 | **Evidência de fluxo e busca no histórico** | Marcador "desde aqui" para capturar uma sequência de requisições como uma evidência ordenada. Canário por HTTPQL. Busca de padrão no histórico, por exemplo CPF em resposta, gravada como evidência. | A4, A11, A12 | P a M |
| 17 | **Janela de execução** | Tira do histórico, por dia, a primeira e a última requisição nos hosts do escopo. Comprova que o teste ficou dentro do período autorizado. | C12 | P |

### 3.4 Dependem de decisão sua

| Tema | Ideias | Por que pede decisão |
|---|---|---|
| Autorização entre perfis | Troca de perfil no Replay (estilo Authswap, ou ambiente com segredo e Match & Replace do Caido 0.60.0); importar o CSV do Autorize como evidências; tabela de acesso esperado por perfil | A matriz de autorização saiu do plano. Estas variantes não automatizam o teste, mas tocam no mesmo tema e em credencial de teste |
| Comparação de respostas | Diferença entre duas respostas gravada como evidência; respostas raras por agrupamento | Não há decisão registrada no repositório. O plugin Compare (MIT) já faz a parte exploratória |
| Envio de requisição pelo plugin | Reteste automático, busca de chunks e `.map`, qualquer ideia ativa | A regra registrada em `ARQUITETURA.md` é que o plugin não envia requisição ao alvo |
| Processo da auditoria | Revisão com comentários por campo, recorrência entre trabalhos, opções de organização do relatório, SLA e plano de ação | Dependem de como a auditoria interna trabalha e do modelo de relatório aceito |
| Onde guardar a biblioteca de modelos | Ideia 7 | Os modelos valem para todos os projetos, e a regra é SQLite isolado por projeto. As opções são tabela sem projeto, `sdk.kv` ou arquivo JSON importado |

### 3.5 Recomendar ao lado, sem duplicar

| Necessidade | Plugin do Caido | Observação |
|---|---|---|
| JWT | JWT Analyzer | Só frontend, sem rede |
| Aleatoriedade de token | Sequencer | Envia requisições |
| SAML | SAML Raider | |
| Condição de corrida | Race | |
| GraphQL | GraphQL Analyzer | Seus Findings entram pela ideia 1 |
| CSP e bibliotecas JS | CSP Auditor, RetireJS Scanner | Alternativa às ideias 13 e 14 |
| Diferença exploratória | Compare | |
| Codificação | Convert Tools, Hex | |

Cada plugin ao lado é mais um pacote para homologar no Windows corporativo. Antes de recomendar, abrir o EHT com o plugin instalado e comparar a tela. Plugins com Tailwind global podem alterar o visual do EHT, o mesmo problema que a 0.4.2 corrigiu no nosso lado.

### 3.6 Fora por restrição

- Plugins e recursos de IA: Shift, Vibe Hacking, Burp AI, MCP Server e outros. Os provedores são externos.
- OAST: QuickSSRF, OmniOAST, Collaborator. Também não confirmamos onde roda o servidor de `sdk.oob`.
- Consulta online de CVE, notificação externa, anonimização (Tor, Nomad-ip).
- Licença: SysReptor, Dradis, Faraday, WriteHat, DOMLogger++, Logger++ e extensões sem LICENSE entram só como ideia, nunca como código.

## 4. Ordem sugerida

Critério: ganho para o auditor e para o entregável, dividido pelo esforço, dentro das restrições.

1. **Pacote de integração (ideias 1 a 5).** Tudo P, exceto a caixa de entrada. O auditor sente no primeiro dia e não muda nenhuma regra.
2. **Situação por endpoint e cobertura (6).** É a primeira pergunta de quem revisa um EHT.
3. **Biblioteca de modelos (7).** Maior economia no fechamento. Antes, decidir onde guardar.
4. **Reteste (8).** Rotina da auditoria sem suporte hoje. Reaproveita importação, Replay e relatórios.
5. **Trilha e integridade (9).** Fortalece o pacote de revisão sem depender de serviço externo.
6. **Análise passiva extra (12, 13, 16, 17).** Pequenas, independentes e testáveis com tráfego sintético.
7. **Evidência legível (10) e classificação rica (11).** Melhoram o relatório; maiores e com detalhes de formato a acertar.
8. **Importações (15) e bibliotecas JS (14).** Valem se o banco recebe Postman ou HAR e se a base do retire.js puder ser atualizada a cada versão.

## 5. O que testar antes de planejar

No Caido 0.60.0 do Windows:

- se `updateFinding` e `updateRequestMetadata` funcionam a partir do plugin, com efeito imediato na tela;
- se os filtros salvos são por projeto ou globais;
- se a área de transferência funciona no frontend do plugin;
- se um workflow empacotado no zip do plugin instala por pacote local;
- onde roda o servidor de `sdk.oob`;
- se requisições enviadas por outros plugins (Autorize, Scanner) aparecem no HTTP History, porque isso afeta a importação do Autorize e a cobertura do inventário.

## 6. Metodologias: versões atuais

| Referência | Situação em 21/12/2026 | Efeito no EHT |
|---|---|---|
| OWASP WSTG | Estável 4.2. O `master` da 5.0 tem 134 testes e traz `WSTG-APIT-01` a `10` | Quando a 5.0 sair, os 10 itens próprios de API podem dar lugar aos oficiais |
| OWASP ASVS | 5.0.0, de 30/05/2025, com CSV de níveis L1 a L3 | Base para a ideia 11 |
| OWASP API Security Top 10 | 2023 | Sem mudança |
| OWASP MASVS | 2.1.0 | Para a futura checklist Mobile |
| CVSS | 4.0 publicada; calculadora de referência em BSD-2 | Base para a ideia 11 |

Conteúdo OWASP é CC BY-SA 4.0: o catálogo derivado precisa manter atribuição e a mesma licença.

## 7. Lacunas

- Nenhum plugin ou extensão foi instalado ou executado. Tudo vem de documentação, README e leitura de código (37 dos 91 plugins do Caido tiveram o código lido).
- A loja do Caido não informa a versão mínima. A compatibilidade com o 0.60.0 está confirmada só para os poucos plugins que a declaram.
- A popularidade da BApp Store não tem método publicado e só serve para comparar extensões entre si.
- O processo interno da auditoria (SLA, revisores, modelo de relatório) não foi levantado e muda a ordem de algumas ideias.
- A ordem da seção 4 é julgamento desta pesquisa e precisa da sua validação.

## 8. Decisão de 21/12/2026: o que entrou

O responsável não quer o plugin cheio de funções que o Caido ou outros plugins já têm. Ficou este critério. Uma ideia só entra se:

1. o auditor a usa em todo EHT, e não só de vez em quando;
2. ela serve à evidência ou ao entregável;
3. não cria aba nem tela nova, só uma coluna, um botão ou um comportamento numa tela que existe.

Entraram na 0.4.3:

| Ideia | Onde ficou |
|---|---|
| Evidência de fluxo (ideia 16, parte "desde aqui") | Várias requisições selecionadas viram uma evidência em cadeia, com passos numerados e legenda por passo |
| Situação por endpoint e cobertura (3.2) | Coluna **Teste** na tabela de endpoints e contagem "X de Y testados" |
| Findings nos dois sentidos (3.1), só a ida | O Finding marcado acompanha cada salvamento e fica oculto em falso positivo, rejeitada ou exclusão |
| Cor no HTTP History (3.1) | Requisição usada como evidência fica azul. Pode desligar |
| Copiar evidência sanitizada (3.1) | Botão em cada evidência |

A aba Inteligência saiu pelo mesmo critério. Ela volta quando houver formato para importar ASM e CMDB.

Ficaram fora:

| Ideias | Motivo |
|---|---|
| Caixa de entrada de Findings, filtros `eht-`, paleta de comandos e atalhos | O Caido já tem essas telas |
| Parâmetros refletidos, CSP fraca, bibliotecas JS vulneráveis, busca no histórico | Plugins como CSP Auditor e RetireJS, e a busca do próprio Caido, já fazem isso |
| Reteste, trilha de ações, versões do relatório, ASVS 5.0 e CVSS 4.0 | Só entram se o processo da auditoria pedir |
| Importação de Postman, HAR e WSDL, canário | Uso eventual |

Em aberto: a biblioteca de modelos de vulnerabilidade, que seria um seletor "a partir de modelo" no formulário que já existe. Depende de onde guardar os modelos (seção 3.4).
