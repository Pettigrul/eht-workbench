# R14 — Checklist assistido: sinais do tráfego, delegação à IA e formulário rápido

**Data:** 11/12/2026
**Situação:** estudo para decisão do responsável. Nada deste documento está implementado.
**Base:** plugin `0.2.0`, branch `fix/estabilizacao-p0-p1` (commit `2bd759f` com alterações locais), catálogo `owasp-wstg-4.2+inst-api` (107 itens), contrato `docs/integration/SYNAPSE_CONTRATO.md` versão 1.0, SDK `0.60.0` em `Referencias/caido-sdk`.
**Exemplos:** todos sintéticos. Hosts `app.exemplo.test` e `api.exemplo.test`.

---

## 1. Resumo

1. Dos 107 itens, 100 ganham ao menos uma regra determinística. Sete ficam sem regra.
2. Por confiança principal: 50 regras de confiança alta, 30 média e 20 baixa.
3. Oito itens também podem receber sugestão de "candidato a N/A", sempre com justificativa pronta para o auditor editar.
4. Com os dados que o plugin já guarda hoje, 56 regras funcionam. As outras precisam de uma coleta leve de cabeçalhos e nomes de parâmetro durante a sincronização paginada, ou de uma extensão pequena da leitura de JavaScript.
5. A regra nunca marca item como testado, "Ok" ou "Falha". Ela só sugere aplicabilidade e anexa pontos de teste. Quem aceita é o auditor.
6. Na vulnerabilidade, o auditor fica com o que só ele sabe: título, evidência, nota curta do que fez e, na confirmação, a criticidade. CWE, classificação OWASP, descrição, impacto, recomendação e vetor CVSS passam a ter o caminho "IA vai sugerir", pelo contrato de propostas.

---

## 2. Princípios das regras

1. **Determinística.** A mesma entrada gera a mesma saída, na mesma ordem. Sem pontuação estatística, sem modelo.
2. **Explicável.** Cada sugestão carrega uma frase pronta que diz o sinal e a contagem. Exemplo: "4 endpoints de login".
3. **Só aplicabilidade.** A regra pode propor `applicable` ou "candidato a N/A". Nunca altera `executionStatus` nem `outcome`.
4. **Não observado não é ausente.** "Candidato a N/A" só aparece com a leitura do histórico completa (`historyComplete`). Quando a regra depende de JavaScript, só aparece também depois da leitura dos arquivos JS. A justificativa pronta diz isso.
5. **Escopo primeiro.** Pontos de teste vêm de endpoints `authorized`. Endpoints `pending` aparecem com selo "escopo pendente". `excluded` nunca vira ponto. `dependency` só aparece como informação no INST-API-10.
6. **Nada pesado no gancho.** A coleta nova roda só no laço paginado de `syncSurfaceFromHistory`, que já lê requisição e resposta. Nada novo em `onInterceptResponse` (risco `caido#2211`).
7. **Só nomes, nunca valores.** Guarda nome de cookie, nome de parâmetro, presença de atributo e esquema de autenticação. Nunca guarda valor de cookie, token ou parâmetro.
8. **Regras versionadas.** Uma constante `RULESET_VERSION` acompanha cada decisão do auditor, para a revisão saber qual regra gerou a sugestão.

---

## 3. Sinais disponíveis

### 3.1 Fonte dos sinais

| Código | Fonte | O que traz | Situação |
|---|---|---|---|
| **H** | Dados que o plugin já guarda | Método, `normalizedPath`, marcadores `{id}`, `{uuid}`, `{token}`, operação GraphQL (`gql:`), `originSource` (`history`, `manual`, `openapi`, `javascript`), `scopeClass`, `isStaticNoise`, `hitCount`, query da primeira amostra (`sampleUrl`), leitura de JS (rotas, URLs externas, tipos de segredo, source map), status e perfil na fila de requisições, perfis e modalidade do cadastro | Disponível |
| **E** | Cadastro do alvo | Perfis declarados (`role`, `privilegeLevel`), modalidade (`Caixa preta`, `Caixa cinza`, `Caixa branca`), superfícies (texto livre) | Disponível |
| **C** | Coleta leve na sincronização | Ver 3.2 | Proposta |
| **J** | Extensão de `jsextract.ts` | Contagem de fontes e sumidouros DOM (`location.hash`, `location.search`, `innerHTML`, `document.write`, `eval`), `postMessage`, `addEventListener("message")`, `localStorage`, `sessionStorage`, `indexedDB`, URLs `ws://` e `wss://` | Proposta |

O SDK `0.60.0` oferece `getHeaders()` em requisição e resposta (`quickjs-types/src/caido/requests.d.ts:123` e `:310`). O plugin já usa `getHeader("content-type")` e `getQuery()` no mesmo laço.

### 3.2 Coleta leve proposta (C)

Por endpoint, unindo as amostras lidas e parando depois de 20 amostras por endpoint:

| Sinal | Origem | O que fica guardado |
|---|---|---|
| Nomes de parâmetro | Query e corpo da requisição (JSON de primeiro nível, formulário, campos de multipart), corpo até 8 KB, como já acontece com GraphQL | Até 50 nomes. Valor nunca |
| Valor com cara de URL | Mesmo corpo e query | Booleano por nome de parâmetro: valor começa com `http://` ou `https://` |
| Valor com cara de cifra | Mesmo corpo e query | Booleano: base64 ou hex com 24 caracteres ou mais e tamanho múltiplo de 16 bytes |
| Tipo do corpo | `Content-Type` da requisição | `json`, `form`, `multipart`, `xml`, `soap`, outro |
| Autenticação | `Authorization`, `Cookie`, `X-API-Key` | Esquema (`Bearer`, `Basic`, outro), "parece JWT", `alg` do cabeçalho do JWT, nomes de cookie |
| Status | Resposta | Classes vistas (2xx, 3xx, 401, 403, 5xx) |
| Cookies emitidos | `Set-Cookie` | Nome, `Secure`, `HttpOnly`, `SameSite` |
| CORS | `Access-Control-Allow-Origin`, `-Credentials` | Curinga, reflexo da origem, valor fixo, credentials |
| Cache | `Cache-Control`, `Pragma` em resposta autenticada | Presença de `no-store` |
| Redirecionamento | `Location` | Host igual, host diferente, relativo |
| Tipo da resposta | `Content-Type` da resposta | `html`, `json`, `javascript`, outro |
| Upgrade | `Upgrade: websocket` | Booleano |
| Pilha de erro | Só em resposta 5xx, primeiros 4 KB | Booleano: `Exception`, `Traceback`, `at java.`, `at System.`, `stack trace` |

Por origem (esquema, host, porta): `Server`, `X-Powered-By`, `X-AspNet-Version` (até 80 caracteres, passados pelo sanitizador), `Strict-Transport-Security`, `X-Frame-Options`, CSP com `frame-ancestors`, `Allow`, `Via`, `X-Cache`, `CF-Ray`, `X-Amz-Cf-Id`, `X-Azure-Ref`, cookies de balanceador.

### 3.3 Listas de palavras

As listas valem para segmentos do caminho (com `-` e `_` como separadores) e para nomes de parâmetro, sem diferença de maiúsculas. Ficam num arquivo TypeScript do pacote `shared`, com expressões lineares, no mesmo padrão de `jsextract.ts`.

| Lista | Conteúdo |
|---|---|
| K-LOGIN | `login`, `logon`, `signin`, `sign-in`, `entrar`, `autenticar`, `authenticate`, `sso`, `saml`, `oauth/token`, `connect/token`, `token` com POST |
| K-SAIR | `logout`, `logoff`, `signout`, `sign-out`, `sair`, `encerrar-sessao`, `revoke` |
| K-REG | `register`, `registration`, `signup`, `sign-up`, `cadastro`, `cadastrar`, `registrar`, `criar-conta`, `onboarding`, `enroll` |
| K-SENHA | `password`, `senha`, `reset`, `forgot`, `esqueci`, `recuperar`, `recover`, `change-password`, `alterar-senha`, `nova-senha` |
| K-MFA | `mfa`, `otp`, `2fa`, `totp`, `verify`, `verificar-codigo`, `challenge` |
| K-ADMIN | `admin`, `administrador`, `administracao`, `backoffice`, `manage`, `management`, `gestao`, `console`, `manager`, `actuator`, `internal`, `interno` |
| K-UPLOAD | `upload`, `anexo`, `anexos`, `arquivo`, `arquivos`, `attachment`, `import`, `importar`, `file`, `files`, `documento`, `documentos`, `media`, `imagem`, `avatar` |
| K-REDIR | `redirect`, `redirect_uri`, `redirectUrl`, `returnUrl`, `return`, `returnTo`, `next`, `continue`, `goto`, `dest`, `destination`, `target`, `callback`, `url` |
| K-URL | `url`, `uri`, `link`, `href`, `src`, `source`, `feed`, `webhook`, `callback`, `endpoint`, `imageUrl`, `image_url`, `proxy`, `fetch`, `site` |
| K-ARQ | `file`, `filename`, `path`, `filepath`, `dir`, `folder`, `doc`, `document`, `template`, `page`, `include`, `download`, `arquivo`, `caminho`, `nome_arquivo` |
| K-ID | `id`, nomes terminados em `Id` ou `_id`, `uuid`, `cpf`, `cnpj`, `conta`, `account`, `contrato`, `cliente`, `customer`, `usuario` |
| K-CMD | `cmd`, `command`, `exec`, `run`, `ping`, `ip`, `host`, `hostname`, `domain` |
| K-MAIL | `email`, `mail`, `contato`, `contact`, `fale-conosco`, `newsletter`; parâmetros `to`, `cc`, `bcc`, `subject`, `assunto` |
| K-NEG | `transfer`, `transferencia`, `pix`, `ted`, `pagamento`, `payment`, `boleto`, `resgate`, `emprestimo`, `saque`, `checkout`, `pedido`, `order`, `aprovar`, `approve`, `limite`, `cupom`, `coupon`, `voucher`, `bonus`, `promo`, `convite` |
| K-PAG | `limit`, `size`, `pageSize`, `page_size`, `per_page`, `perPage`, `take`, `top`, `offset`, `page` |
| K-META | `robots.txt`, `sitemap.xml`, `security.txt`, `humans.txt`, `.well-known/` |
| K-PLAT | `actuator`, `server-status`, `server-info`, `phpinfo`, `elmah.axd`, `trace.axd`, `h2-console`, `swagger-ui`, `api-docs`, `openapi.json`, `graphiql`, `debug`, `metrics`, `env` |
| K-BACKUP | sufixos `.bak`, `.old`, `.orig`, `.tmp`, `.swp`, `.save`, `.zip`, `.tar`, `.gz`, `.7z`, `.rar`, `.sql`, `~`; segmentos `backup`, `copy`, `copia` |
| K-VER | segmentos `v1`, `v2` e seguintes; `hml`, `homolog`, `dev`, `test`, `teste`, `qa`, `staging`, `stg`, `legacy`, `old`, `beta`, `deprecated` |

"Endpoint de API" quer dizer: resposta JSON vista, ou caminho com `/api/`, `/rest/` ou `/vN/`, ou origem `openapi`.

---

## 4. Mapeamento: itens da checklist e sinais

Legenda de **Tipo**: **A** sugere aplicável e anexa pontos de teste. **N** sugere candidato a N/A. **A/N** faz os dois, conforme o sinal. **C** sem regra determinística.
Legenda de **Fonte**: ver seção 3.1. A primeira letra é a fonte principal.
A coluna **Confiança** traz primeiro a confiança principal. Quando há duas, a segunda vale para o sinal mais fraco ou para o candidato a N/A.

### 4.1 Coleta de informações (INFO)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-INFO-01 | — | Busca em motores externos. O plugin não enxerga | C | — | — |
| WSTG-v42-INFO-02 | `Server`, `X-Powered-By`, `X-AspNet-Version` | Origem autorizada com resposta vista: aplicável. Pontos: origens. A observação lista os banners vistos | A | alta | C |
| WSTG-v42-INFO-03 | K-META | Caminho K-META visto: aplicável com esses pontos | A | alta | H |
| WSTG-v42-INFO-04 | Portas e primeiro segmento por host | Host com mais de uma porta ou mais de 3 prefixos distintos: aplicável. Pontos: origens e prefixos | A | média | H |
| WSTG-v42-INFO-05 | Leitura de JS | Arquivo JS com indício de segredo ou source map: aplicável. Pontos: arquivos JS | A | alta | H |
| WSTG-v42-INFO-06 | Inventário | Endpoint autorizado, não estático, com parâmetro: aplicável. Pontos: esses endpoints | A | alta | H |
| WSTG-v42-INFO-07 | — | Mapear fluxos exige navegação guiada. O inventário apoia, mas não decide | C | — | — |
| WSTG-v42-INFO-08 | Extensões `.aspx`, `.jsp`, `.php`, `.do`; prefixos `/_next/`, `/wp-`, `/actuator`; `X-Powered-By`; cookies `JSESSIONID`, `ASP.NET_SessionId`, `PHPSESSID`, `laravel_session`, `csrftoken` | Qualquer sinal: aplicável. Pontos: origens. A observação diz qual tecnologia | A | alta | H |
| WSTG-v42-INFO-09 | Mesmos sinais do INFO-08 | Sugerido junto com o INFO-08 | A | média | H |
| WSTG-v42-INFO-10 | `Via`, `X-Cache`, `CF-Ray`, `X-Amz-Cf-Id`, `X-Azure-Ref`, cookies de balanceador, hosts externos no JS | Qualquer sinal: aplicável. Pontos: origens | A | média | C |

### 4.2 Configuração e implantação (CONF)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-CONF-01 | — | Infraestrutura de rede fora do alcance do histórico HTTP | C | — | — |
| WSTG-v42-CONF-02 | K-PLAT | Caminho visto: aplicável com esses pontos | A | alta | H |
| WSTG-v42-CONF-03 | Extensões `.inc`, `.config`, `.xml`, `.txt`, `.log`; endpoints K-UPLOAD | Qualquer sinal: aplicável | A | média | H |
| WSTG-v42-CONF-04 | K-BACKUP; endpoint só visto no JS ou só na especificação (`hitCount` 0) | K-BACKUP: aplicável. Só JS ou especificação: aplicável, como arquivo não referenciado | A | alta / média | H |
| WSTG-v42-CONF-05 | K-ADMIN; perfil declarado com privilégio administrativo | Qualquer sinal: aplicável | A | alta | H |
| WSTG-v42-CONF-06 | Métodos PUT, DELETE, PATCH, TRACE, OPTIONS; cabeçalho `Allow` | Método visto: aplicável. Pontos: endpoints com esses métodos | A | alta | H |
| WSTG-v42-CONF-07 | Origem HTTPS; `Strict-Transport-Security` | Origem HTTPS: aplicável. A observação diz "HSTS não visto em N respostas" quando for o caso | A | alta | C |
| WSTG-v42-CONF-08 | `/crossdomain.xml`, `/clientaccesspolicy.xml`, `.swf`, `.xap` | Visto: aplicável. Histórico completo sem nenhum: candidato a N/A | A/N | alta / média | H |
| WSTG-v42-CONF-09 | Modalidade | Modalidade "Caixa preta": candidato a N/A, sem acesso ao servidor | N | média | E |
| WSTG-v42-CONF-10 | Hosts com sufixo de provedor: `azurewebsites.net`, `cloudapp.net`, `herokuapp.com`, `github.io`, `cloudfront.net`, `s3.amazonaws.com` | Host visto no histórico ou no JS: aplicável. Pontos: hosts | A | baixa | H |
| WSTG-v42-CONF-11 | URLs `s3.amazonaws.com`, `blob.core.windows.net`, `storage.googleapis.com` | Vista no histórico ou no JS: aplicável | A | alta | H |

### 4.3 Gestão de identidades (IDNT)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-IDNT-01 | Dois ou mais perfis declarados; caminhos `role`, `perfil`, `permission`, `grupo` | Qualquer sinal: aplicável. Pontos: endpoints K-ADMIN e de perfil | A | média | E |
| WSTG-v42-IDNT-02 | K-REG com POST | Aplicável | A | alta | H |
| WSTG-v42-IDNT-03 | POST em `/users` ou `/usuarios`; caminhos `invite`, `convite`, `provision` | Aplicável | A | média | H |
| WSTG-v42-IDNT-04 | K-LOGIN, K-SENHA, K-REG; caminhos `exists`, `check-email`, `validar-cpf`, `disponivel` | Aplicável | A | média | H |
| WSTG-v42-IDNT-05 | K-REG ou criação de usuário | Aplicável | A | baixa | H |

### 4.4 Autenticação (ATHN)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-ATHN-01 | K-LOGIN; campo `password` ou `senha`; `Authorization: Basic` | Aplicável. Se algum ponto estiver em `http`, a observação destaca | A | alta | H |
| WSTG-v42-ATHN-02 | K-ADMIN; consoles de produto (`/manager/html`, `/console`) | Aplicável | A | média | H |
| WSTG-v42-ATHN-03 | K-LOGIN, K-MFA | Aplicável | A | alta | H |
| WSTG-v42-ATHN-04 | Respostas 401, 403 ou redirecionamento para login; endpoints com `Authorization` ou cookie de sessão | Aplicável | A | média | C |
| WSTG-v42-ATHN-05 | Parâmetro ou cookie `remember`, `rememberMe`, `lembrar`, `manter-conectado` | Visto: aplicável, alta. Só K-LOGIN: aplicável, baixa | A | alta / baixa | C |
| WSTG-v42-ATHN-06 | Resposta autenticada sem `Cache-Control: no-store` | Aplicável. Pontos: esses endpoints | A | alta | C |
| WSTG-v42-ATHN-07 | K-REG, K-SENHA | Aplicável | A | média | H |
| WSTG-v42-ATHN-08 | Caminho ou parâmetro `pergunta`, `pergunta-secreta`, `security-question`, `secret-answer` | Visto: aplicável. Histórico completo, K-SENHA visto e nenhuma pergunta: candidato a N/A | A/N | alta / baixa | H |
| WSTG-v42-ATHN-09 | K-SENHA | Aplicável | A | alta | H |
| WSTG-v42-ATHN-10 | K-LOGIN em dois ou mais hosts ou prefixos (`mobile`, `app`, `v1`, `legado`) | Aplicável. A observação diz se K-MFA aparece só em parte deles | A | média | H |

### 4.5 Autorização (ATHZ)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-ATHZ-01 | Parâmetros K-ARQ; caminhos `download`, `arquivo`, `export` | Aplicável | A | média | C |
| WSTG-v42-ATHZ-02 | Dois ou mais perfis declarados; mesmo endpoint na fila com perfis diferentes | Aplicável. Pontos: primeiro os endpoints vistos com mais de um perfil | A | alta | E |
| WSTG-v42-ATHZ-03 | Parâmetros `role`, `perfil`, `isAdmin`, `admin`, `permission`, `group`; K-ADMIN com dois ou mais perfis | Parâmetro visto: alta. Só K-ADMIN: média | A | alta / média | C |
| WSTG-v42-ATHZ-04 | `{id}` ou `{uuid}` no caminho; parâmetros K-ID | Marcador no caminho: alta. Só parâmetro: média | A | alta / média | H |

### 4.6 Gestão de sessão (SESS)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-SESS-01 | `Set-Cookie` com nome de sessão; `Authorization: Bearer` | Aplicável | A | alta | C |
| WSTG-v42-SESS-02 | Qualquer `Set-Cookie` | Aplicável. A observação lista, por cookie, os atributos ausentes (só nome e atributo) | A | alta | C |
| WSTG-v42-SESS-03 | K-LOGIN e cookie de sessão | Aplicável | A | média | C |
| WSTG-v42-SESS-04 | Parâmetros `sessionid`, `sid`, `token`, `access_token`, `jsessionid` na query; `;jsessionid=` no caminho | Aplicável | A | alta | H |
| WSTG-v42-SESS-05 | Método de escrita com cookie de sessão | Aplicável. Se toda escrita autentica só por `Authorization: Bearer`, sem cookie: candidato a N/A | A/N | alta / baixa | C |
| WSTG-v42-SESS-06 | K-SAIR | Aplicável. Sessão vista sem K-SAIR: aplicável, com a observação "saída não observada" | A | alta | H |
| WSTG-v42-SESS-07 | Sessão vista; caminhos `refresh`, `token/refresh`, `keepalive` | Aplicável | A | média | C |
| WSTG-v42-SESS-08 | — | Depende de fluxos que compartilham variável de sessão | C | — | — |
| WSTG-v42-SESS-09 | Cookie de sessão sem `Secure`; endpoint `http` no mesmo host | Sem `Secure`: alta. Só sessão vista: média | A | alta / média | C |

### 4.7 Validação de entrada (INPV)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-INPV-01 | GET com parâmetro e resposta HTML | Aplicável | A | baixa | C |
| WSTG-v42-INPV-02 | POST ou PUT com campo de texto livre (`comentario`, `mensagem`, `descricao`, `nome`, `observacao`) | Aplicável | A | baixa | C |
| WSTG-v42-INPV-03 | Mesmo caminho com mais de um método; `X-HTTP-Method-Override`; `Allow` | Aplicável | A | média | H |
| WSTG-v42-INPV-04 | Endpoint com parâmetro | Aplicável | A | baixa | H |
| WSTG-v42-INPV-05 | Endpoint com parâmetro; `q`, `search`, `busca`, `filter`, `sort`, `order` | Aplicável. Parâmetro de busca ou ordenação sobe para média | A | baixa | H |
| WSTG-v42-INPV-06 | Parâmetros `uid`, `cn`, `dn`, `ou`, `ldap`; caminho `ldap` | Aplicável | A | baixa | C |
| WSTG-v42-INPV-07 | Corpo XML ou SOAP; caminhos `.wsdl`, `?wsdl`, `.asmx`, `/soap` | Aplicável | A | alta | C |
| WSTG-v42-INPV-08 | Caminhos `.shtml`, `.shtm`, `.stm` | Aplicável | A | alta | H |
| WSTG-v42-INPV-09 | Mesmos sinais do INPV-07 | Aplicável | A | baixa | C |
| WSTG-v42-INPV-10 | K-MAIL | Aplicável | A | média | H |
| WSTG-v42-INPV-11 | Parâmetros `eval`, `expression`, `expr`, `code`, `script`, `formula` | Aplicável | A | baixa | C |
| WSTG-v42-INPV-12 | Parâmetros K-CMD | Aplicável | A | baixa | C |
| WSTG-v42-INPV-13 | — | Sem sinal confiável no tráfego | C | — | — |
| WSTG-v42-INPV-14 | Escrita de dados que outro perfil lê depois; K-UPLOAD | Aplicável | A | baixa | H |
| WSTG-v42-INPV-15 | `Via`, `X-Cache`, CDN ou balanceador (sinais do INFO-10) | Aplicável por origem | A | baixa | C |
| WSTG-v42-INPV-16 | — | Exige observar requisições que saem do servidor | C | — | — |
| WSTG-v42-INPV-17 | K-SENHA (links de redefinição); `Location` absoluto com o próprio host | Aplicável | A | média | H |
| WSTG-v42-INPV-18 | Parâmetros `template`, `tpl`, `layout`, `view`, `theme` | Aplicável | A | baixa | C |
| WSTG-v42-INPV-19 | Parâmetros K-URL; valor iniciado por `http(s)://` | Valor com URL: alta. Só nome: média | A | alta / média | C |

### 4.8 Tratamento de erros (ERRH)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-ERRH-01 | Resposta 5xx | Aplicável. Pontos: endpoints com 5xx | A | alta | C |
| WSTG-v42-ERRH-02 | Resposta 5xx com marcador de pilha | Aplicável | A | alta | C |

### 4.9 Criptografia fraca (CRYP)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-CRYP-01 | Origem HTTPS | Aplicável. Pontos: origens HTTPS | A | alta | H |
| WSTG-v42-CRYP-02 | Segmento `{token}` no caminho; valor com cara de cifra | Aplicável | A | baixa | H |
| WSTG-v42-CRYP-03 | Endpoint autorizado em `http`; credencial ou token em `http` | Aplicável | A | alta | H |
| WSTG-v42-CRYP-04 | JWT com `alg` `HS*` ou `none`; "Chave privada" na leitura de JS | Aplicável | A | média | C |

### 4.10 Lógica de negócio (BUSL)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-BUSL-01 | Escrita com campos `valor`, `amount`, `quantidade`, `preco`, `price`, `desconto` | Aplicável | A | média | C |
| WSTG-v42-BUSL-02 | Parâmetros `debug`, `test`, `admin`, `isAdmin`, `discount`, `price` no corpo | Aplicável | A | média | C |
| WSTG-v42-BUSL-03 | Parâmetros `hash`, `signature`, `assinatura`, `checksum`, `hmac`, `nonce` | Aplicável | A | média | C |
| WSTG-v42-BUSL-04 | K-LOGIN, K-MFA, K-NEG | Aplicável | A | baixa | H |
| WSTG-v42-BUSL-05 | K-NEG (cupom, voucher, resgate, bônus, convite) | Aplicável | A | média | H |
| WSTG-v42-BUSL-06 | Caminhos `step`, `etapa`, `passo`, `confirm`, `confirmar`, `checkout`, `finalizar`, `concluir` | Aplicável | A | média | H |
| WSTG-v42-BUSL-07 | — | Vale para toda aplicação. Nenhum sinal muda a decisão | C | — | — |
| WSTG-v42-BUSL-08 | Corpo `multipart/form-data` com arquivo; K-UPLOAD com POST ou PUT | Multipart: alta. Só caminho: média | A | alta / média | C |
| WSTG-v42-BUSL-09 | Mesmos sinais do BUSL-08 | Multipart: alta. Só caminho: média | A | alta / média | C |

### 4.11 Lado do cliente (CLNT)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-CLNT-01 | Arquivos JS lidos; fontes e sumidouros DOM | Só JS lido: baixa. Com fonte e sumidouro no mesmo arquivo: média | A | baixa / média | H |
| WSTG-v42-CLNT-02 | Mesmos sinais do CLNT-01 | Aplicável | A | baixa | H |
| WSTG-v42-CLNT-03 | Sinais do INPV-01 | Aplicável | A | baixa | C |
| WSTG-v42-CLNT-04 | Parâmetros K-REDIR; `Location` com host diferente | Aplicável | A | alta | H |
| WSTG-v42-CLNT-05 | Parâmetros `style`, `color`, `cor`, `theme`, `css` | Aplicável | A | baixa | C |
| WSTG-v42-CLNT-06 | `location.hash` ou `location.search` no JS; parâmetros K-REDIR ou K-URL | Aplicável | A | baixa | J |
| WSTG-v42-CLNT-07 | `Access-Control-Allow-Origin`; OPTIONS com `Origin` | Aplicável. A observação diz se é curinga, reflexo da origem ou com credentials | A | alta | C |
| WSTG-v42-CLNT-08 | `.swf` | Visto: aplicável. Histórico completo sem `.swf`: candidato a N/A | A/N | alta / média | H |
| WSTG-v42-CLNT-09 | Resposta HTML; `X-Frame-Options` e `frame-ancestors` ausentes | Aplicável. Origem que só devolve JSON: candidato a N/A | A/N | alta / baixa | C |
| WSTG-v42-CLNT-10 | `Upgrade: websocket`; caminhos `/ws`, `/socket.io`, `/signalr`, `/hub`; `ws://` ou `wss://` no JS | Aplicável. Histórico completo e JS lido sem nenhum: candidato a N/A | A/N | alta / baixa | C |
| WSTG-v42-CLNT-11 | `postMessage` ou `addEventListener("message")` no JS | Aplicável | A | média | J |
| WSTG-v42-CLNT-12 | `localStorage`, `sessionStorage`, `indexedDB` no JS; JWT em `Authorization` sem cookie | Aplicável | A | média | J |
| WSTG-v42-CLNT-13 | Parâmetros `callback`, `jsonp`; GET autenticado por cookie com resposta JSON ou JS dinâmico | JSONP: alta. Só GET com cookie: baixa | A | alta / baixa | C |

### 4.12 API (APIT e INST-API)

| ID | Sinal | Regra determinística | Tipo | Confiança | Fonte |
|---|---|---|---|---|---|
| WSTG-v42-APIT-01 | Operação `gql:`; caminho `/graphql` ou `/graphiql` | Aplicável. Pontos: operações. Histórico completo e JS lido sem GraphQL: candidato a N/A | A/N | alta / média | H |
| INST-API-01 | Endpoint de API com `{id}` ou `{uuid}` | Aplicável | A | alta | H |
| INST-API-02 | `Authorization: Bearer`, JWT, `X-API-Key`; caminhos `/oauth/token`, `/token` | Aplicável | A | alta | C |
| INST-API-03 | PUT, PATCH ou POST com corpo JSON em API | Aplicável | A | média | C |
| INST-API-04 | Parâmetros K-PAG; GraphQL | Aplicável | A | alta | H |
| INST-API-05 | K-ADMIN em API; DELETE ou PUT; dois ou mais perfis | Aplicável | A | média | H |
| INST-API-06 | K-NEG em API | Aplicável | A | média | H |
| INST-API-07 | Sinais do INPV-19 em API | Valor com URL: alta. Só nome: média | A | alta / média | C |
| INST-API-08 | Caminhos `swagger`, `api-docs`, `openapi.json`, `graphiql`; `__schema` no corpo; CORS; 5xx | Aplicável | A | alta | H |
| INST-API-09 | `/v1` e `/v2` no mesmo prefixo; segmentos K-VER de ambiente; endpoint só no JS ou só na especificação | Aplicável | A | alta | H |
| INST-API-10 | Endpoints `dependency`; URLs externas no JS; caminhos `webhook`, `callback`, `integracao` | Aplicável | A | média | H |

### 4.13 Contagem

| Medida | Valor |
|---|---|
| Itens com regra (A, N ou A/N) | 100 de 107 |
| Itens sem regra (C) | 7: INFO-01, INFO-07, CONF-01, SESS-08, INPV-13, INPV-16, BUSL-07 |
| Confiança principal alta | 50 |
| Confiança principal média | 30 |
| Confiança principal baixa | 20 |
| Itens com candidato a N/A | 8: CONF-08, CONF-09, ATHN-08, SESS-05, CLNT-08, CLNT-09, CLNT-10, APIT-01 |
| Regras que funcionam só com dados de hoje (fonte principal H ou E) | 56 |

Sinais com maior alcance, por número de itens que alimentam:

1. **Nomes de parâmetro** (coleta C): ATHZ-01, ATHZ-03, INPV-01 a INPV-19 em parte, BUSL-01 a BUSL-03, CLNT-04, CLNT-05, CLNT-13, INST-API-04, INST-API-07. Cerca de 25 itens.
2. **Palavras no caminho** (K-LOGIN, K-SENHA, K-REG, K-ADMIN, K-NEG): IDNT, ATHN, CONF-05, BUSL-04 a BUSL-06, INST-API-05 e 06. Cerca de 20 itens, todos com dados de hoje.
3. **Cookies e autenticação** (`Set-Cookie`, `Authorization`, JWT): SESS-01 a SESS-09, ATHN-06, CRYP-04, INST-API-02, CLNT-12.
4. **Marcadores de ID** (`{id}`, `{uuid}`): ATHZ-04 e INST-API-01, os dois de maior risco em banco. Já disponíveis.
5. **Cabeçalhos de resposta por origem** (HSTS, CORS, X-Frame-Options, banners): INFO-02, INFO-08, INFO-10, CONF-07, CLNT-07, CLNT-09.
6. **GraphQL e origem OpenAPI ou JS**: APIT-01, CONF-04, INST-API-08 e 09. Já disponíveis.

### 4.14 Regras de baixa confiança

As 20 regras de confiança baixa cobrem quase todo endpoint com parâmetro (injeções, XSS, HPP). Mostrar todas inunda a tela. A proposta é exibi-las recolhidas, como "pontos candidatos", sem o selo de "sugerido". O auditor abre se quiser. Ver decisão D1.

---

## 5. O que delegar à IA

### 5.1 Três origens de sugestão

| Origem | Onde roda | O que sugere | Como entra no trabalho |
|---|---|---|---|
| Regra passiva | Plugin, função pura em `shared` | Aplicabilidade, pontos de teste, justificativa pronta de N/A | Botão de aceite no item. O auditor salva |
| Tabela local por item | Plugin, tabela estática escrita no projeto | CWE e classificação OWASP prováveis para vulnerabilidade aberta a partir de um item | Campo pré-preenchido com selo "sugerido pela tabela". O auditor confirma |
| SYNAPSE | Fora do plugin, por arquivo de propostas | Textos de relatório, CWE, OWASP, vetor CVSS, criticidade sugerida, justificativa de N/A | Fila de revisão (contrato, seção 6.10). Fica `pendente` até o auditor aceitar |

A tabela local de CWE e OWASP precisa ser escrita no projeto. O catálogo WSTG v4.2 não traz CWE, e o ASVS 5.0.0 também não (R07, seção 2). Exemplo sintético de linha: `WSTG-v42-ATHZ-04` → `CWE-639`, `A01:2021 - Broken Access Control`, `API1:2023 - Broken Object Level Authorization`.

### 5.2 Delegação por campo

**Vulnerabilidade (`FindingRecord`)**

| Campo | Quem preenche hoje | Proposta | Obrigatório para o humano? |
|---|---|---|---|
| `title` | Auditor | Auditor escreve. A IA pode sugerir redação final | Sim, para salvar |
| Nota do auditor (novo, `quickNote`) | — | Auditor, de uma a cinco linhas: o que fez, com qual perfil, o que viu. Alimenta a IA e a descrição | Sim, no formulário rápido |
| `linkedEvidenceIds` | Auditor | Auditor escolhe ou captura da requisição. O plugin sugere evidências do mesmo endpoint | Sim, ao menos uma para pedir texto à IA e para confirmar |
| `linkedTestIds` | Auditor, ou automático quando aberta do item | Automático pelo item de origem. A IA pode sugerir outros por `linkedCatalogItemIds` | Sim, ao menos um (recomendado) |
| `affectedAssets` | Auditor, com "Inserir do inventário" | Pré-preenchido com os pontos de teste do item e o endpoint da evidência. A IA pode sugerir por `affectedEndpointIds` | Sim, para confirmar (aviso já existe) |
| `criticality` | Auditor (padrão "Média") | Auditor dá uma criticidade preliminar ou deixa "A definir". A IA sugere `suggestedCriticality`. A decisão final é humana | Sim, para confirmar |
| `owaspClassification` | Auditor (padrão: primeiro item da lista) | Tabela local sugere. A IA refina | Sim, para confirmar. Aceitar a sugestão conta como decisão |
| `cwe` | Auditor | Tabela local sugere. A IA refina | Não. Fica vazio se não couber |
| `cvssVector` | Auditor, opcional | IA sugere o vetor. O plugin não calcula nota | Não |
| `cvssScore` | Auditor, opcional | Fica com o auditor. A IA não envia nota | Não |
| `description` | Auditor | IA redige a partir da nota, das evidências sanitizadas e do item | Sim, para confirmar (texto aceito ou escrito) |
| `impact` | Auditor | IA redige | Sim, para confirmar |
| `recommendation` | Auditor | IA redige. Mais tarde, modelo corporativo (R08, seção 2) | Sim, para confirmar |
| `auditIssueRef` | Auditor | Continua com o auditor | Não |
| `status` | Auditor | Sempre humano. Chave proibida no contrato (6.7) | Sim |

**Execução da checklist (`ChecklistExecution`)**

| Campo | Quem preenche hoje | Proposta | Obrigatório para o humano? |
|---|---|---|---|
| `applicability` | Auditor | Regra passiva sugere aplicável ou candidato a N/A. A IA sugere por `checklist_result`. `out_of_scope` só o auditor | Sim. A sugestão só vale depois do aceite |
| `executionStatus`, `outcome` | Auditor | Sempre humano. A regra nunca mexe. A IA só por `checklist_result`, convertida pela tabela 6.6 e aceita no formulário | Sim |
| `justification` (N/A, OOS) | Auditor | Candidato a N/A traz texto pronto da regra. A IA pode sugerir por `checklist_result` com `not_applicable`. OOS continua só humano | Sim. O auditor revisa e salva |
| `limitations` | Auditor | A IA pode sugerir junto com `checklist_result` | Só em parcial ou bloqueado (aviso já existe) |
| `evidenceNotes` | Auditor | Continua com o auditor. Hoje fica fora do bundle (contrato, 5.7) | Recomendado em Ok e Falha |
| `linkedEvidenceIds` | Auditor | Sem mudança | Não |
| Pontos de teste (novo, `linkedEndpointIds`) | — | Regra passiva sugere. O auditor aceita ou ajusta | Não |

### 5.3 Formulário rápido e formulário completo

**Formulário rápido (padrão ao abrir do item, da fila ou da evidência):**

1. **Título.** Obrigatório.
2. **Evidência.** Obrigatória. Lista das evidências do trabalho, com "Capturar da requisição selecionada" no topo.
3. **Nota do auditor.** Obrigatória, curta. Exemplo sintético: "Com o perfil Cliente A, troquei o `{id}` de `GET /api/v1/contas/{id}/extrato` para a conta do Cliente B e recebi 200 com o extrato."
4. **Item da checklist.** Pré-preenchido pelo item de origem. Editável.
5. **Endpoint afetado.** Pré-preenchido pelo endpoint da evidência e pelos pontos de teste do item. Editável.
6. **Criticidade preliminar.** Opcional. Valor inicial "A definir".
7. Caixa **"Pedir texto à IA no próximo bundle"**, marcada por padrão quando a pasta do SYNAPSE estiver configurada.

Salvar cria a vulnerabilidade em `Rascunho`. CWE e OWASP chegam pré-preenchidos pela tabela local, com selo.

**Formulário completo:** o atual, reorganizado em três blocos.

1. "O que o auditor decide": título, situação, criticidade, evidências, item, endpoints.
2. "Texto do relatório": descrição, impacto, recomendação. Cada campo mostra a origem do texto: "escrito pelo auditor", "sugerido pela IA e aceito" ou "sugerido pela IA e editado".
3. "Classificação": OWASP, CWE, vetor e nota CVSS.

**Regra de confirmação.** Hoje a passagem de `Rascunho` para `Confirmada` só gera aviso. A proposta é recusar no backend, em `saveFinding`, a confirmação sem criticidade definida, classificação OWASP, descrição, impacto, recomendação, ao menos uma evidência e ativo afetado. O rascunho continua livre.

### 5.4 Ajustes no contrato com o SYNAPSE

O contrato 1.0 não basta para a IA completar uma vulnerabilidade que o auditor já criou, porque as vulnerabilidades ficam fora do bundle (ponto em aberto 4 do contrato). A proposta é uma versão 1.1:

1. **Bundle.** Arquivo opcional `vulnerabilidades.json` só com rascunhos marcados "Pedir texto à IA": `findingId`, `title`, `quickNote` (sanitizada), criticidade preliminar, `linkedCatalogItemIds`, `linkedEvidenceIds`, `affectedEndpointIds`. Nada de confirmada.
2. **`checklist.json`.** Campo opcional `linkedEndpointIds` por item, para a IA saber onde o auditor pretende testar.
3. **Novo tipo de proposta `finding_enrichment`.** Aponta para um `findingId` existente e traz qualquer subconjunto de `description`, `impact`, `recommendation`, `owaspClassification`, `cwe`, `cvssVector`, `suggestedCriticality`. Valem as regras de `finding_draft`: limites, higiene de texto, chaves proibidas, `evidenceRefs` obrigatório.
4. **Aceite por campo.** A fila mostra o valor atual e o sugerido lado a lado, com uma caixa por campo. Só os campos marcados vão para o formulário. O registro só muda quando o auditor salva.
5. **Ordem de entrega.** O plugin recusa versão que não conhece (contrato, seção 8). O plugin precisa aceitar 1.1 antes de o SYNAPSE gravar 1.1.

Sugestão de regra passiva não é proposta do SYNAPSE. Ela não passa pela fila de propostas e não sai no bundle. Só o resultado aceito (aplicabilidade e pontos) sai.

---

## 6. Interface

### 6.1 Lista de itens

- Ao lado do selo de status da planilha, um marcador discreto "Sugerido" com a contagem de pontos, em Smooth `#1953D7` sobre Mist 20% `#E8EFF9`. Números em `tabular-nums`.
- Candidato a N/A usa o neutro `#5C5C5C`, com o texto "Candidato a N/A".
- Novo filtro "Sugestões": "Com sugestão pendente", "Candidatos a N/A", "Aceitas", "Descartadas".
- Item já decidido pelo auditor (aplicável, N/A ou OOS) não mostra marcador. Se um sinal novo contradiz a decisão, aparece "Sinal novo" só no painel do item.

### 6.2 Painel do item

Um bloco "Sinais do tráfego" logo abaixo da descrição, antes da marcação rápida. Exemplo sintético:

> **Sugerido por:** 4 endpoints de login (regra ATHN-03, confiança alta)
> `POST https://app.exemplo.test/api/v1/auth/login` · 37 requisições
> `POST https://app.exemplo.test/api/v1/auth/mfa/verificar` · 12 requisições
> `POST https://api.exemplo.test/mobile/login` · 5 requisições · escopo pendente
> `POST https://app.exemplo.test/sso/saml` · 2 requisições
> [Aceitar como aplicável e anexar pontos] [Anexar só os pontos] [Descartar]

Comportamento dos botões:

- **Aceitar como aplicável e anexar pontos.** Muda `applicability` de `to_evaluate` para `applicable` e grava os pontos. `executionStatus` continua `not_started` e `outcome` continua `none`. O status da planilha continua "Pendente".
- **Anexar só os pontos.** Grava os pontos sem mexer na aplicabilidade.
- **Descartar.** Pede motivo opcional. A sugestão some até aparecer sinal novo (hash do sinal diferente).
- Cada ponto anexado tem "Abrir no histórico" e "Enviar para a fila", que já existem.

Para candidato a N/A:

> **Candidato a N/A** (regra APIT-01, confiança média)
> Nenhuma operação GraphQL apareceu nas 1.240 requisições lidas do histórico nem nos 18 arquivos JavaScript analisados.
> [Usar como N/A] [Descartar]

"Usar como N/A" preenche o formulário com aplicabilidade N/A e a justificativa acima, que o auditor edita. Nada é gravado até "Salvar".

Observações factuais da regra, como "HSTS não visto em 212 respostas de https://app.exemplo.test", aparecem no mesmo bloco, em texto neutro. Não viram resultado. O auditor pode copiá-las para "Evidência / Observações" com um botão.

### 6.3 Revisão em lote

Na sub-aba "Cobertura por categoria", um botão "Revisar sugestões" abre uma tabela: item, regra, frase do sinal, confiança, quantidade de pontos. Caixa de seleção por linha. Só sugestões de confiança alta vêm marcadas. "Aceitar selecionadas" faz o mesmo que o aceite individual, item a item, numa transação. Candidatos a N/A nunca entram no lote, porque exigem justificativa revisada.

### 6.4 O que nunca aparece fora do plugin

Sugestão pendente ou descartada não sai em Excel, Word, HTML, pacote de revisão nem bundle. Pontos de teste aceitos são "pontos a testar", não "pontos testados". Se forem para o Excel, a coluna precisa dizer isso (decisão D8).

---

## 7. Mudanças no modelo de dados

### 7.1 Tipos em `shared`

Os esquemas novos ficam em `plugin/packages/shared/src/index.ts`, onde `z.config({ jitless: true })` já roda antes de qualquer esquema. Todo campo novo tem `.default()`, para backups antigos continuarem a importar.

```ts
export const SuggestionOriginSchema = z.enum(["manual", "regra_passiva", "proposta_synapse"]);

export const ChecklistExecutionSchema = z.object({
  // campos atuais…
  linkedEndpointIds: z.array(z.string()).default([]),
  origin: SuggestionOriginSchema.default("manual"),
  originRef: z.string().default(""), // ID da regra ou proposalId
});

export const ChecklistSuggestionSchema = z.object({
  catalogItemId: z.string(),
  ruleId: z.string(),                      // ex.: "ATHN-03-a"
  kind: z.enum(["aplicavel", "candidato_na"]),
  confidence: z.enum(["alta", "media", "baixa"]),
  reason: z.string(),                      // "4 endpoints de login"
  observations: z.array(z.string()),       // fatos neutros, sem veredito
  endpointIds: z.array(z.string()),
  origins: z.array(z.string()),            // para itens por host
  draftJustification: z.string(),          // só em candidato_na
  signalHash: z.string(),
  rulesetVersion: z.string(),
});
```

Na vulnerabilidade: `quickNote: z.string().default("")`, `aiRequested: z.boolean().default(false)`, `fieldOrigins: z.record(z.string(), z.enum(["manual", "tabela_local", "proposta_synapse", "proposta_synapse_editada"])).default({})`, `origin` e `originRef` iguais aos da execução. O contrato já previa `origin` e `originProposalId` (seção 9, item 9). A proposta é usar um só par de nomes nos dois lugares.

Criticidade "A definir": ver decisão D6. Se aprovada, entra em `CriticalitySchema` e `saveFinding` recusa `Confirmada` com esse valor.

`SNAPSHOT_SCHEMA_VERSION` sobe para `1.2`, junto com o que o contrato já planejava.

### 7.2 Função de sugestão

- `shared/src/suggest.ts`: função pura `suggestChecklist(input)`. Entrada: endpoints com sinais, sinais por origem, leitura de JS, fila, cadastro, `syncStatus`. Saída: lista ordenada de `ChecklistSuggestion`.
- Regras como dados em TypeScript, uma por linha da seção 4, com `ruleId`, listas de palavras e expressões lineares. Nada de regra vinda de arquivo externo.
- Limite de 50 pontos por sugestão, com a contagem total na frase.
- Testes em `plugin/tests/` com inventário sintético: cada regra dispara com o sinal e não dispara sem ele; a saída é igual em duas execuções; nenhuma regra produz `executionStatus` ou `outcome`.

### 7.3 Backend e SQLite

Migração 5, no padrão de `backend/src/schema.ts`:

```sql
ALTER TABLE endpoints ADD COLUMN signals_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS origin_signals (
  caido_project_id TEXT NOT NULL,
  origin TEXT NOT NULL,                 -- esquema://host:porta
  signals_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (caido_project_id, origin)
);

ALTER TABLE checklist_executions ADD COLUMN linked_endpoint_ids_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE checklist_executions ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE checklist_executions ADD COLUMN origin_ref TEXT NOT NULL DEFAULT '';

-- Só a decisão do auditor fica gravada. A sugestão é recalculada.
CREATE TABLE IF NOT EXISTS suggestion_decisions (
  caido_project_id TEXT NOT NULL,
  catalog_item_id TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  signal_hash TEXT NOT NULL,
  decision TEXT NOT NULL,               -- aceita, pontos_anexados, descartada
  reason TEXT NOT NULL DEFAULT '',
  ruleset_version TEXT NOT NULL,
  decided_by TEXT NOT NULL,
  decided_at TEXT NOT NULL,
  PRIMARY KEY (caido_project_id, catalog_item_id, rule_id)
);

ALTER TABLE findings ADD COLUMN quick_note TEXT NOT NULL DEFAULT '';
ALTER TABLE findings ADD COLUMN ai_requested INTEGER NOT NULL DEFAULT 0;
ALTER TABLE findings ADD COLUMN field_origins_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE findings ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE findings ADD COLUMN origin_ref TEXT NOT NULL DEFAULT '';
```

Todas as tabelas novas levam `caido_project_id`, e toda consulta filtra pelo projeto ativo, como hoje.

Funções novas da API do plugin:

| Função | Faz | Regra |
|---|---|---|
| `getChecklistSuggestions()` | Recalcula e devolve as sugestões do projeto ativo, já cruzadas com as decisões | Só leitura |
| `acceptSuggestion({ catalogItemId, ruleId, signalHash, mode })` | `mode`: `aplicavel` ou `so_pontos`. Recalcula, confere o `signalHash`, grava execução e decisão numa transação, pelo mesmo caminho de `saveChecklistExecution` e `normalizeExecution` | Recusa se o hash mudou ("o sinal mudou, revise de novo") ou se o item já tem decisão do auditor diferente de `to_evaluate` |
| `acceptSuggestions(lista)` | Lote, só `aplicavel`, só confiança alta | Uma transação. Recusa candidato a N/A |
| `dismissSuggestion({ catalogItemId, ruleId, signalHash, reason })` | Grava descarte | — |

Todas validam a entrada com zod e conferem o projeto ativo dentro da chamada (contrato, 7.5, item 2). Candidato a N/A não tem função própria de aceite: passa pelo formulário e por `saveChecklistExecution`.

### 7.4 Coleta na sincronização

- A coleta entra no laço que já existe em `syncSurfaceFromHistory`, ao lado de `buildEndpointKey`. Nada muda em `onInterceptResponse`.
- Os sinais se somam por endpoint no mapa `aggregated` e são gravados no mesmo `upsert`, unindo com o que já existe.
- Projetos já sincronizados só ganham sinais das requisições novas, porque a leitura retoma do cursor. Para cobrir o histórico antigo, o auditor usa "Recomeçar leitura" uma vez. A tela de endpoints avisa isso depois da atualização.
- Antes de liberar, medir no Windows o tempo por página de 250 requisições com e sem a coleta, num projeto sintético grande. Se o custo passar do aceitável, a coleta vira opção ligada pelo auditor.

### 7.5 Backup e bundle

- Backup JSON (snapshot 1.2): leva `linkedEndpointIds`, `origin`, `originRef`, campos novos da vulnerabilidade e as decisões de sugestão. Não leva `signals_json`. Os sinais voltam na próxima sincronização.
- Bundle do SYNAPSE: ver 5.4. Os sinais por endpoint também ficam fora na versão 1.1. Nomes de parâmetro e banners podem entrar numa versão posterior, se o responsável quiser (decisão D9).

---

## 8. Decisões em aberto para o responsável

| # | Decisão | Proposta deste estudo |
|---|---|---|
| D1 | Mostrar regras de confiança baixa | Recolhidas, como "pontos candidatos", sem selo de sugerido |
| D2 | Permitir candidato a N/A | Sim, só com histórico completo, justificativa pronta editável e salvamento pelo formulário. Nunca em lote |
| D3 | Aceite em lote | Sim, só para confiança alta e só aplicabilidade |
| D4 | Coleta leve de cabeçalhos, cookies e nomes de parâmetro na sincronização | Aprovar, guardando só nomes e atributos, depois da medição no Windows |
| D5 | Extensão da leitura de JS (fontes e sumidouros DOM, `postMessage`, armazenamento, `ws://`) | Aprovar. Afeta CLNT-01, 02, 06, 10, 11 e 12 |
| D6 | Criticidade "A definir" no rascunho | Aprovar, com recusa da confirmação enquanto não houver criticidade |
| D7 | Tabela local de CWE e OWASP por item, e qual edição do OWASP Top 10 usar (2021 ou 2025) | Escrever a tabela no projeto. A edição depende da planilha institucional (bloqueador externo já registrado) |
| D8 | Pontos de teste no Excel | Coluna "Pontos a testar" separada de "Evidência / Observações", ou fora do Excel |
| D9 | Contrato 1.1 com `vulnerabilidades.json` e `finding_enrichment` | Aprovar. Responde também ao ponto em aberto 4 do contrato |
| D10 | Vocabulário fixo para "Superfícies" do cadastro (Web, API REST, GraphQL, WebSocket, Mobile) | Aprovar. Permitiria candidato a N/A por escopo declarado, que hoje é texto livre |
| D11 | Marcar, por ponto, que foi coberto | Fica para depois. Seria a base da matriz de cobertura do R07, seção 4 |
| D12 | `evidenceNotes` no bundle | Manter fora, como no contrato 1.0. A IA trabalha com a nota da vulnerabilidade e as evidências sanitizadas |
| D13 | Regra de confirmação no backend (seção 5.3) | Aprovar. Hoje a falta de texto só gera aviso |

---

## 9. Ordem sugerida de entrega

1. `suggest.ts` com as 56 regras que usam só dados de hoje, testes sintéticos e o bloco "Sinais do tráfego" no painel do item. Migração só com `linked_endpoint_ids_json`, `origin`, `origin_ref` e `suggestion_decisions`.
2. Formulário rápido de vulnerabilidade, nota do auditor, tabela local de CWE e OWASP, regra de confirmação.
3. Coleta leve na sincronização, depois da medição no Windows. Liga as regras de fonte C.
4. Extensão da leitura de JS. Liga as regras de fonte J.
5. Contrato 1.1 e fila de `finding_enrichment`, junto com os itens 7 a 11 da seção 9 do contrato.
