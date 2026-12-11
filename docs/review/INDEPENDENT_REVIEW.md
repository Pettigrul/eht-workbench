# Revisão independente — arquitetura e MVP v0.1.0 do EHT Workbench

**Data:** 11/12/2026
**Base revisada:** commit `19096c2` (branch `main`), pacote `plugin/dist/plugin_package.zip` (SHA-256 `d6097de5…9856`)
**Natureza:** revisão crítica. Nenhum código, arquitetura ou documento existente foi alterado. O SYNAPSE não foi modificado.

---

## 0. Escopo, método e legenda

**Insumos lidos:** `Prompt_Mestre_EHT_v2.md` (o arquivo citado como `Prompt_Mestre_EHT.md` não existe; usei a revisão 2), `Documentos/EHT_Workbench_Estudo_Consolidado_v2.pdf` (seções de metodologia, revisão, quality gates e perguntas em aberto), `PROJECT_STATE.md`, `AGENTS.md`, todo o conteúdo de `docs/`, todo o código de `plugin/packages/*` e `plugin/scripts/verify-plugin.mjs`, o código de sincronização de `spikes/eht-spike`, `Harness/SYNAPSE` (por subagente, com conferência pontual minha) e `Referencias/wstg`, `Referencias/api-security` e `Referencias/caido-sdk` para confronto.

**Verificações executadas (somente locais, dados sintéticos):**

| # | Verificação | Resultado |
|---|---|---|
| V1 | `npm run typecheck` (tsc + vue-tsc) | Passou, sem erros |
| V2 | `npm run verify` (catálogo, XLSX, DOCX, HTML, ZIP, varredura do pacote) | Passou nos 6 blocos |
| V3 | Varredura do `plugin_package.zip` por `new Function`, `eval(`, `fetch(`, `XMLHttpRequest`, `WebSocket`, `child_process`, `caido:http`, `sendBeacon` e URLs | Nenhuma chamada de rede ou subprocesso. Ocorrências de `WebSocket` e URLs são textos do catálogo e namespaces OOXML |
| V4 | `sanitizeHttpText` com 9 entradas sintéticas | Falhas confirmadas (achado E-01) |
| V5 | SQL real de `importWorkspaceJson` executado em `node:sqlite` com dois projetos sintéticos | Mistura de dados confirmada (achado D-01) |
| V6 | `deriveSpreadsheetStatus` e `evaluateQualityGates` com combinações contraditórias | Estados incoerentes aceitos (achado M-03) |
| V7 | `verifyReviewPackageZip` com ZIP de 300 KB que expande para 300 MB, e com arquivo fora do manifesto | Rejeita o primeiro só depois de descomprimir tudo; aceita o segundo (achado X-03) |
| V8 | CSS compilado do frontend | 6 seletores globais fora do escopo do plugin (achado U-03) |
| V9 | Catálogo contra `Referencias/wstg/checklists/WSTG-Checklist_v4.2.xlsx` | 97 IDs, títulos e objetivos idênticos à v4.2 |

Os scripts de teste ficaram fora do repositório, na área temporária da sessão. A seção 13 descreve como reproduzi-los.

**Não foi possível verificar:** o comportamento real no Caido 0.60.0 do Windows (não tenho acesso), o build reproduzível do pacote (não recompilei para não sobrescrever o `dist/` versionado) e o resultado do verificador do Design System (a pasta `design-system/` está fora do Git).

**Legenda do tipo de evidência**, usada em cada achado:

- **Código** — lido diretamente no fonte, com arquivo e linha.
- **Teste** — reproduzido por execução local com dados sintéticos.
- **Documento** — afirmado em documentação do projeto, sem verificação independente.
- **Inferência** — conclusão derivada de código ou teste, mas não executada no ambiente real.
- **Hipótese** — plausível, ainda sem evidência direta. Precisa de validação.

**Prioridades:** P0 bloqueia o piloto; P1 é necessária antes do piloto; P2 é melhoria relevante; P3 é evolução futura.

---

## 1. Veredito executivo

**Arquitetura.** A topologia escolhida está correta e deve ser mantida: um único plugin Caido, backend QuickJS como escritor único em SQLite local, renderização no frontend e nenhuma dependência de rede ou de processo externo. A verificação V3 confirma que o pacote compilado não chama rede nem subprocessos. A pesquisa que levou a essa decisão foi boa, sobretudo nas armadilhas do SDK (banco global por plugin, `onProjectChange` sem disparo no boot, pool de conexões) e na escolha do gerador XLSX próprio em vez do `exceljs`.

**Documentação.** A documentação descreve um sistema bem maior do que o construído: 11 tabelas, trilha de auditoria, proveniência, validação, três variantes de evidência, revisão por snapshot e API de domínio em cinco níveis. Quase nada disso existe no código. Isso não é um defeito do MVP. É um defeito de comunicação: hoje é difícil saber o que é decisão adotada, o que é proposta e o que foi apenas pesquisado.

**MVP.** O MVP cobre o fluxo principal: cadastro do alvo, inventário de endpoints, fila, checklist WSTG v4.2 completa, vulnerabilidades e exportação XLSX, DOCX, HTML e ZIP. O catálogo WSTG está fiel à release v4.2. O modelo de estados da checklist, em três dimensões, é adequado.

Mas o MVP **não está apto a um piloto com dados reais** sem uma rodada curta de estabilização. Três problemas atingem diretamente os princípios do projeto:

1. **Mistura de dados entre projetos.** Importar um backup JSON no projeto B, na mesma estação, sobrescreve vulnerabilidades do projeto A e deixa o projeto B vazio (teste V5).
2. **Sanitização insuficiente com rótulo de "sanitizada".** Senhas em corpo de formulário, `client_secret` em JSON, tokens em query string e e-mails não são ocultados (teste V4). Esse conteúdo segue para o pacote de revisão, o HTML e o Word.
3. **Inventário de superfície silenciosamente incompleto.** A sincronização sempre recomeça do início e para em 2.500 requisições (código). Em projetos maiores, as requisições mais novas nunca entram, e a interface informa que o histórico foi sincronizado.

Há também simplificações perigosas: nenhuma transação SQLite, nenhuma migração de schema, nenhuma autoria registrada, vulnerabilidade nova nascendo "Confirmada", formulários que perdem edição quando qualquer evidência é capturada, e escopo operacional do Caido promovido a "autorizado".

**Recomendação.** Não ampliar escopo agora. Fazer uma fatia de estabilização de 4 a 6 itens P0/P1 (seção 10), validar no Windows e só então seguir para o Bloco 1. Antes de ampliar a documentação, publicar um estado vigente enxuto (seção 6.3).

---

## 2. Estado real das funcionalidades

| Capacidade | Documentação diz | Código mostra | Validação existente |
|---|---|---|---|
| Plugin único, offline, sem subprocesso | Decisão KD-01 | Implementado. Pacote sem rede nem `child_process` (V3) | Teste local; instalação no Windows por relato do usuário (spike F0) |
| SQLite local isolado por projeto | KD-02, 11 tabelas com FKs, `schema_migrations`, `version`, `audit_log` | 7 tabelas, chave `caido_project_id` em todas, nenhuma FK, nenhuma migração, nenhuma transação (`backend/src/db.ts:42-154`) | Spike S02 por relato; o código do MVP não tem teste |
| Engagement e escopo formal versionado | `scope_rules` com 5 classes, `scope_version` | Um engagement por projeto Caido; hosts, superfícies e perfis em JSON; escopo só por endpoint (4 classes) | Nenhuma |
| Sincronização incremental de superfície | KD-05, cursor em `sync_checkpoints` | Varredura sempre desde o início, limite de 10 páginas de 250; cursor gravado e nunca lido (`backend/src/index.ts:137,158,248`) | Spike com 813 endpoints usou outro código (`spikes/.../surface.ts`) |
| Normalização conservadora e GraphQL | R05 | Implementada (`shared/src/normalize.ts`) | Nenhum teste |
| Fila de requisições | R06 | Implementada (ponteiro leve, até 100 por ação) | Nenhuma |
| Evidência `raw` / `sanitized` / `ai_safe` | R09, três variantes e prévia antes do congelamento | `raw` e `sanitized` gravadas; sem `ai_safe`; sem prévia; autor vazio | Teste V4 mostra lacunas |
| Screenshots com remoção de EXIF | R09 | Não implementado (previsto no Bloco 1) | — |
| Checklist WSTG v4.2 | KD-04, 5 dimensões, catálogo congelado por engagement, overlay institucional | 97 + 10 itens; 3 dimensões; sem proveniência, validação, autoria ou unidade; catálogo não congelado; sem overlay | V9: fidelidade confirmada |
| Matriz de cobertura derivada | R07 | Contagem por categoria; não usa endpoints nem perfis | — |
| Vulnerabilidades e instâncias | R08, 8 estados, `finding_instances` | 4 estados; ativos afetados em texto livre; sem instâncias | — |
| Quality gates | R11, oito verificações | Três verificações (identificação, revisor, justificativa N/A/OOS) e uma de ativo afetado | V6 mostra estados contraditórios aceitos |
| XLSX 4 abas | KD-03 | Implementado com gerador OOXML próprio | Abertura no Excel do Windows por relato (spike S04) |
| DOCX | F2/F4 nos documentos | Implementado no MVP com `docx` 9.16.2 | Abertura no Word por relato (spike S06) |
| HTML offline | F2 | Implementado com CSP restritiva | Verificador do Design System por relato |
| Pacote ZIP com manifesto | F2 | Exportação e verificação de integridade; sem importação para revisão | V2, V7 |
| Backup e importação JSON | — | Implementado; mistura projetos (D-01) | V5 |
| Revisão independente por snapshot | R11, F2 | Não implementado | — |
| Integração SYNAPSE | KD-07, F3/F4 | Não implementado | — |
| Tecnologias passivas | F4 | Não implementado | — |

---

## 3. Pontos fortes que devem ser preservados

1. **Conformidade com a restrição corporativa.** O pacote não contém chamadas de rede nem subprocessos (V3). O download usa `Blob`. A gravação alternativa em disco (`saveFileFallback`) valida o nome do arquivo e escreve apenas dentro da pasta do plugin (`backend/src/index.ts:31-36,777-786`). **Tipo:** código e teste.
2. **Gerador XLSX próprio sobre `fflate`.** Elimina `exceljs`, polyfills e cerca de 1 MB de dependência estagnada. Escapa XML e remove caracteres de controle inválidos (`frontend/src/renderer/xlsx.ts:16-24`). **Tipo:** código.
3. **Inicialização correta do projeto ativo.** `sdk.projects.getCurrent()` no boot e `onProjectChange` (`backend/src/index.ts:43-53`), com `caido_project_id` em todas as consultas e escritas. **Tipo:** código.
4. **Catálogo WSTG fiel à release v4.2.** Os 97 IDs, títulos e objetivos coincidem com `WSTG-Checklist_v4.2.xlsx`. A armadilha do checkout em `master` (v5, 134 IDs) foi identificada e evitada. **Tipo:** teste (V9).
5. **Modelo de estados da checklist.** Aplicabilidade, execução e resultado são independentes, com `no_issue_observed` e `inconclusive` explícitos. O Word declara que a ausência de falha vale apenas para as condições testadas (`frontend/src/renderer/docx.ts:490`). **Tipo:** código.
6. **Criticidade institucional separada de CVSS.** São campos distintos no schema (`shared/src/index.ts:213-240`). **Tipo:** código.
7. **Validação de contratos com zod v4 em modo `jitless`** (`shared/src/index.ts:6`). Nenhum `new Function` no pacote (V3). **Tipo:** código e teste.
8. **Evidência materializada na captura.** A evidência sobrevive à limpeza do histórico do Caido, e o snapshot exportado leva apenas a variante sanitizada (`backend/src/db.ts:282-286`). **Tipo:** código.
9. **Escapamento no HTML.** Todo campo textual passa por `escapeHtml`, e a página traz CSP `default-src 'none'` (`frontend/src/renderer/html.ts:105`). **Tipo:** código e teste (V2).
10. **Uso de APIs oficiais.** Comandos, menus de contexto, `addResponseViewMode`, `sdk.scopes`, `sdk.findings.create`. Não há manipulação de DOM do Caido. **Tipo:** código.
11. **Disciplina de pesquisa.** As erratas sobre `caido-plugin-skill`, `caido-docs` e licenças são úteis e evitaram retrabalho. **Tipo:** documento, conferido por amostragem.

---

## 4. Achados técnicos

Cada achado traz evidência, impacto, recomendação, prioridade, confiança e tipo de evidência.

### 4.1 Dados, persistência e isolamento

**D-01 — Importar backup JSON mistura e sobrescreve dados de outro projeto.** P0 · confiança alta · teste e código

- **Evidência:** `importWorkspaceJson` grava vulnerabilidades com `ON CONFLICT(id) DO UPDATE` sem filtrar `caido_project_id` (`backend/src/index.ts:731-755`) e evidências com `INSERT OR IGNORE` por `id` (`:757-770`). No teste V5, com o SQL extraído do próprio código, o projeto A tinha a vulnerabilidade `fnd-1` e a evidência `ev-1`. Importar o mesmo backup no projeto B na mesma estação mudou o título da vulnerabilidade **do projeto A** e deixou o projeto B com zero vulnerabilidades e zero evidências.
- **Impacto:** viola o invariante central de segregação. O cenário é realista: duplicar um trabalho, restaurar um backup ou reimportar após um teste. O mesmo padrão `ON CONFLICT(id)` está em `saveFinding` (`:590`).
- **Recomendação:** tornar a chave das tabelas `(caido_project_id, id)` ou gerar IDs novos na importação, com remapeamento das referências. Executar a importação inteira numa transação. Exigir confirmação quando o backup vier de outro projeto, mostrando o nome de origem.

**D-02 — Nenhuma transação SQLite.** P1 · confiança alta · código

- **Evidência:** não há `BEGIN`, `COMMIT` ou `transaction` no backend (V5). `withSerializedWrite` (`backend/src/db.ts:17-24`) apenas enfileira as escritas em JS.
- **Impacto:**
  - A importação e a sincronização gravam centenas de linhas em autocommit. Uma falha no meio deixa estado parcial.
  - O desempenho da sincronização também piora (um commit por endpoint).
  - O fallback `sdk.meta.db()` usa pool de conexões; o próprio R01 alerta que `BEGIN`/`COMMIT` separados podem cair em conexões diferentes. Hoje isso não ocorre porque não há transação, mas a primeira transação que alguém adicionar terá esse risco se o fallback estiver ativo.
- **Recomendação:** criar uma função `withTransaction` que execute `BEGIN IMMEDIATE … COMMIT/ROLLBACK` dentro da fila serializada. Registrar em log qual caminho de banco foi usado (`open` ou fallback). Se o fallback não for confiável para transações, bloquear escrita em vez de seguir silenciosamente.

**D-03 — Schema sem migração.** P1 · confiança alta · código

- **Evidência:** o schema é criado só com `CREATE TABLE IF NOT EXISTS` (`backend/src/db.ts:42-154`). Não há `schema_migrations` nem `PRAGMA user_version`.
- **Impacto:** a primeira mudança de coluna depois do piloto não chega aos bancos já criados. O plugin passa a falhar em runtime ou a perder campos. Dados do piloto ficam presos à versão 0.1.0.
- **Recomendação:** usar `PRAGMA user_version` com uma lista ordenada de migrações idempotentes, executada no boot. Não precisa de framework.

**D-04 — Vínculos por arrays JSON sem integridade referencial.** P1 · confiança alta · código

- **Evidência:** `linked_evidence_ids_json` e `linked_test_ids_json` (`backend/src/db.ts:122,143-144`). `deleteEvidence` apaga a linha sem limpar os vínculos (`backend/src/index.ts:508-516`). Os renderizadores descartam IDs inexistentes em silêncio (`frontend/src/renderer/html.ts:71-72`, `docx.ts:449-450`).
- **Impacto:** apagar uma evidência remove a prova de uma vulnerabilidade confirmada sem aviso, e o relatório sai sem ela. Também não há registro de quem apagou nem quando.
- **Recomendação:** no MVP não é preciso migrar para tabelas de junção. Basta (a) bloquear a exclusão de evidência vinculada ou exigir confirmação que liste os vínculos, e (b) incluir nos quality gates a verificação de referências órfãs. Tabelas de junção podem vir junto com a primeira migração, se for barato.

**D-05 — Sincronização pode gravar requisições de um projeto em outro.** P2 · confiança média · inferência

- **Evidência:** `syncSurfaceFromHistory` fixa `projectId` no início (`backend/src/index.ts:130`), mas `sdk.requests.query()` consulta o projeto ativo a cada página. O `onProjectChange` não interrompe a sincronização em andamento (`:49-53`).
- **Impacto:** se o auditor trocar de projeto durante uma sincronização longa, endpoints do novo projeto são gravados no anterior.
- **Recomendação:** comparar o projeto ativo antes de cada página e antes da gravação, e abortar se mudou. Fica mais simples depois de D-02 e S-01.

**D-06 — Sequência de vulnerabilidade calculada fora da fila de escrita.** P3 · confiança média · código

- **Evidência:** `MAX(sequence_no)` é lido fora de `withSerializedWrite` (`backend/src/index.ts:564-570`), e não há `UNIQUE` em `(caido_project_id, sequence_no)`.
- **Impacto:** dois salvamentos simultâneos podem gerar o mesmo número. A probabilidade é baixa com um único auditor.
- **Recomendação:** calcular a sequência dentro da transação de escrita.

**D-07 — Dados do plugin ficam fora do backup do projeto Caido.** P2 · confiança média · hipótese

- **Evidência:** o banco fica em `sdk.meta.path()` (pasta do plugin), não na pasta do projeto (`backend/src/db.ts:28`).
- **Impacto:** quem restaurar um `.caidobak` em outra estação recupera o tráfego, mas não a checklist nem as vulnerabilidades. Se a restauração gerar outro ID de projeto, o vínculo também se perde. A única portabilidade real é o backup JSON, que hoje tem o defeito D-01.
- **Recomendação:** validar no Windows e documentar na tela de exportação que o backup JSON é o meio oficial de portabilidade.

### 4.2 Superfície de ataque

**S-01 — Sincronização não é incremental e trunca o inventário.** P0 · confiança alta · código

- **Evidência:**
  - O cursor começa sempre como `undefined` (`backend/src/index.ts:137`).
  - O laço para em `maxPages`; a interface chama com 10 (`TabSurfaceQueue.vue:50`), ou seja, no máximo 2.500 requisições em ordem crescente de ID.
  - `last_cursor` é gravado (`:241-248`) e nunca lido. O teste V5 contou zero leituras.
  - O README do pacote anuncia "sincronização incremental".
- **Impacto:** em um projeto com mais de 2.500 requisições, tudo o que vier depois nunca entra no inventário, em qualquer sincronização. A aba "Hosts e Endpoints" do XLSX oficial fica incompleta sem aviso. Isso contraria a diretriz de não confundir endpoints capturados com o universo de endpoints.
- **Recomendação:**
  - Retomar a partir de `last_cursor` e acumular `hit_count` em vez de substituí-lo.
  - Informar na interface e no XLSX quantas requisições foram lidas, a data da última sincronização e se ainda há páginas pendentes.
  - Oferecer "ressincronizar tudo" como ação explícita.

**S-02 — Escopo operacional do Caido promovido a "autorizado".** P1 · confiança alta · código

- **Evidência:** `scopeClass: inCaidoScope ? "authorized" : "pending"` (`backend/src/index.ts:199`). O endpoint manual também nasce `authorized` por padrão (`:286`).
- **Impacto:** contraria o invariante do R04 ("descoberta não equivale a autorização"; o escopo do Caido é filtro operacional). Um host de terceiro incluído por engano no escopo do Caido aparece como "Autorizado" no XLSX oficial.
- **Recomendação:** nascer sempre `pending`. Usar o escopo do Caido apenas como sugestão visual. Classificar como autorizado só por ação humana ou por regra derivada dos hosts cadastrados na aba "Alvo e escopo".

**S-03 — Sincronização lê o corpo de todas as requisições.** P2 · confiança média · código e inferência

- **Evidência:** `req.getBody().toText()` é chamado para todas as requisições, e o tamanho só é testado depois (`backend/src/index.ts:167-182`).
- **Impacto:** bodies grandes (uploads, respostas binárias) aumentam a pressão de memória no QuickJS, que é o risco do `caido#2211` que a arquitetura quis evitar.
- **Recomendação:** ler o corpo só quando o método e o content-type sugerirem GraphQL ou JSON, e quando o tamanho for pequeno.

**S-04 — Falso GraphQL em JSON comum.** P3 · confiança alta · teste

- **Evidência:** qualquer corpo com a chave `"query"` vira `gql:anonima` (`shared/src/normalize.ts:34`). No teste V4, `{"query":"select * from produtos"}` em `/api/search` gerou `gql:anonima`.
- **Impacto:** cria entradas duplicadas no inventário.
- **Recomendação:** exigir caminho `/graphql` ou content-type `application/graphql`, ou validar que `query` começa com `query`, `mutation`, `subscription` ou `{`.

### 4.3 Evidências e privacidade

**E-01 — A sanitização não cobre credenciais nem dados pessoais comuns.** P0 · confiança alta · teste

- **Evidência:** teste V4 sobre `sanitizeHttpText` (`shared/src/sanitize.ts:3-37`).

  | Entrada sintética | Resultado |
  |---|---|
  | `password=…` em formulário | Não ocultado |
  | `client_secret` e `password` em JSON | Não ocultados |
  | `access_token=` e `code=` na query | Não ocultados |
  | Cabeçalhos `X-Access-Token`, `X-Amz-Security-Token` | Não ocultados |
  | E-mail, cartão `4111…`, CNPJ | Não ocultados |
  | Telefone e número de pedido com 11 dígitos | Ocultados como `CPF` (falso positivo) |
  | JWT truncado no limite de 64 KB (dois segmentos) | Não ocultado; o payload pode conter dados pessoais |
  | `Authorization: Basic`, `Cookie`, `Bearer`, JWT completo | Ocultados corretamente |

- **Impacto:** o pacote de revisão, o HTML e o Word dizem conter "evidências sanitizadas", mas podem conter senhas de massa de teste, segredos de cliente OAuth e dados pessoais de produção ou homologação. Esse material circula em pasta de rede e passa por revisores. É o risco de privacidade mais sério do MVP.
- **Recomendação:**
  - Redação de pares chave=valor em query, formulário e JSON, com lista configurável de chaves sensíveis (o SYNAPSE já faz isso em `evidence.mjs`; o padrão pode ser reescrito, não copiado).
  - Padrões de e-mail, cartão com Luhn, CNPJ e CPF com dígito verificador (reduz o falso positivo).
  - Prévia lado a lado (original e sanitizado) antes de salvar, com possibilidade de ocultar trechos manualmente.
  - Marcar a evidência como truncada quando passar do limite.
  - Teste unitário com um corpus sintético fixo.

**E-02 — Evidência sem autor e sem prévia.** P1 · confiança alta · código

- **Evidência:** `capturedBy: ""` nas duas formas de captura (`backend/src/index.ts:428,478`). A captura pelo menu de contexto grava direto, sem diálogo (`frontend/src/index.ts:66-88`). Checklist e vulnerabilidades também não guardam autor.
- **Impacto:** não há como saber quem capturou, quem marcou "Ok" ou quem confirmou uma vulnerabilidade. Isso enfraquece a rastreabilidade exigida em auditoria. O R04 reconhece que um nome digitado não prova autoria; mesmo assim, registrar o auditor declarado é o mínimo para o piloto.
- **Recomendação:** registrar o auditor da sessão (campo "auditor atual" na aba Alvo, preenchido uma vez) em evidências, execuções e vulnerabilidades, com `updatedBy` e `updatedAt`. Não é preciso trilha de auditoria completa agora.

**E-03 — Pseudônimos reversíveis para valores de baixa entropia.** P2 · confiança média · código e inferência

- **Evidência:** `shortPseudonym` usa FNV-1a de 32 bits truncado para 24 bits (`shared/src/sanitize.ts:9-17`). O sal é o ID do projeto Caido (`backend/src/index.ts:414`), que vai no `snapshot.json` exportado.
- **Impacto:** com o sal público, um CPF pseudonimizado pode ser reduzido a algumas dezenas de candidatos por força bruta offline. O risco cresce se o pacote for para um ambiente de IA.
- **Recomendação:** sal aleatório por engagement, guardado só no banco local e nunca exportado. Usar HMAC-SHA-256 (disponível no backend) truncado para 8 caracteres hexadecimais.

**E-04 — Original bruto guardado sem política de retenção.** P2 · confiança alta · código

- **Evidência:** `raw_text` é gravado em texto claro no SQLite local (`backend/src/db.ts:105`; `backend/src/index.ts:449`). Não há rotina de expurgo.
- **Impacto:** credenciais e dados pessoais ficam no disco da estação por tempo indeterminado. É uma decisão aceitável para custódia, desde que declarada e com prazo.
- **Recomendação:** definir com a gestão o prazo de retenção e oferecer a ação "expurgar originais deste trabalho" após o encerramento. Não implementar criptografia local agora; ela não protege contra o próprio usuário da estação.

**E-05 — Cortes silenciosos de conteúdo.** P2 · confiança alta · código

- **Evidência:** a captura corta a requisição mais a resposta em 64.000 caracteres (`backend/src/index.ts:413`). O Word corta cada evidência em 2.200 caracteres sem marcador (`frontend/src/renderer/docx.ts:469`).
- **Impacto:** a parte que demonstra a falha pode estar no trecho cortado. O revisor não tem como perceber.
- **Recomendação:** marcador explícito de truncamento e indicação de que o texto completo está no pacote ZIP.

### 4.4 Metodologia e checklist

Os achados M-01 a M-08 se apoiam no relatório do subagente de metodologia, conferido por amostragem.

**M-01 — Atribuição CC BY-SA 4.0 ausente.** P1 · confiança alta · código

- **Evidência:** o catálogo reproduz títulos e objetivos da WSTG na íntegra. A única marca é `license: "CC-BY-SA-4.0"` dentro do `catalog.json`. Não há atribuição no README, nos relatórios nem no manifesto. Os títulos INST-API adaptam a API Security Top 10:2023, que tem a mesma licença.
- **Impacto:** descumpre a licença. O plano do Bloco 1 de traduzir os 97 itens cria uma obra adaptada, sujeita a compartilhamento pela mesma licença.
- **Recomendação:**
  - Incluir a seção "Fontes e licenças" no README e um rodapé curto nos relatórios ("OWASP WSTG v4.2, OWASP Foundation, CC BY-SA 4.0, adaptado").
  - Manter o catálogo como arquivo de dados separado do código.
  - Na tradução, manter o título oficial em inglês ao lado do texto em português.
  - A extensão do compartilhamento pela mesma licença aos relatórios é questão jurídica a confirmar.

**M-02 — Proveniência, validação, autoria e unidade não implementadas.** P1 para autoria · P3 para o restante · confiança alta · código

- **Evidência:** `ChecklistExecutionSchema` tem só as três dimensões (`shared/src/index.ts:181-191`). A chave `(caido_project_id, catalog_item_id)` permite um resultado por item e sobrescreve sem histórico (`backend/src/db.ts:113-125`).
- **Impacto:**
  - Sem autor, o resultado não é auditável (ver E-02).
  - Proveniência e validação só fazem diferença quando houver regra automática ou IA. Sem essas fontes, adicioná-las agora é especulativo.
  - Um resultado por item impede registrar CONF-04 por host ou ATHZ-04 por par de perfis. É uma limitação aceitável no piloto se for declarada.
- **Recomendação:** autoria agora (E-02). `provenance` e `validationState` só quando entrar a primeira fonte não humana. Unidade de avaliação só depois do piloto, se os auditores pedirem.

**M-03 — Estados contraditórios aceitos e quality gates rasos.** P1 · confiança alta · teste

- **Evidência (V6):**
  - `to_evaluate` + `completed` + `no_issue_observed` vira "Ok".
  - `applicable` + `not_started` + `issue_found` vira "Falha".
  - `not_applicable` + `issue_found` vira "N/A".
  - Um item `issue_found` sem vulnerabilidade vinculada, um item `blocked` sem limitação e uma vulnerabilidade com evidência inexistente não geram aviso (`shared/src/index.ts:196-322`).
  - O mapeamento junta `blocked`, `in_progress`, `partial` e `inconclusive` em "Parcial".
- **Impacto:** a planilha oficial pode mostrar "Ok" para um teste que ninguém declarou aplicável, e "Parcial" esconde a diferença entre bloqueado e inconclusivo, que pesa na revisão.
- **Recomendação:**
  - Validar coerência no backend: resultado só com aplicabilidade `applicable`; `issue_found` exige execução iniciada.
  - Acrescentar quatro gates: `issue_found` sem vulnerabilidade; `blocked` ou `inconclusive` sem limitação; vulnerabilidade confirmada sem evidência; vínculos órfãos.
  - Mostrar "Bloqueado" separado de "Parcial" no XLSX, se o modelo institucional aceitar. Senão, levar o detalhe para a coluna de observações.

**M-04 — Vulnerabilidade nova nasce "Confirmada".** P1 · confiança alta · código

- **Evidência:** `status: "Confirmada"` no formulário vazio (`TabFindings.vue:51`). O fluxo "criar a partir do teste" usa o mesmo padrão.
- **Impacto:** inverte o ciclo hipótese → confirmação que o projeto defende. Um rascunho esquecido sai como vulnerabilidade confirmada no relatório.
- **Recomendação:** nascer "Rascunho". Os relatórios listam apenas "Confirmada" ou mostram os rascunhos separados e identificados.

**M-05 — Catálogo não congelado por trabalho.** P2 · confiança alta · código

- **Evidência:** `methodologyVersion` é texto livre e nunca é comparado com o catálogo instalado. A interface e os relatórios sempre percorrem o `DEFAULT_CATALOG` embarcado. `saveChecklistExecution` e `importWorkspaceJson` não verificam se o `catalogItemId` existe.
- **Impacto:** quando o catálogo mudar (tradução, overlay institucional, itens descontinuados), trabalhos antigos mudam de aparência e de contagem sem aviso.
- **Recomendação:**
  - Gravar `catalogId` e um hash do catálogo no engagement.
  - Rejeitar IDs desconhecidos.
  - Avisar quando o catálogo do trabalho diferir do instalado.
  - Manter mais de um catálogo embarcado só quando houver segunda versão real.

**M-06 — Três itens sem conteúdo inflam o denominador.** P2 · confiança alta · teste

- **Evidência:** `WSTG-v42-INFO-09`, `INPV-03` e `ERRH-02` têm `objectives: []` e descrição igual ao título. Na v4.2 esses tópicos foram incorporados a outros itens (INFO-08, CONF-06, ERRH-01); o subagente tirou isso da memória dele sobre a v4.2 e confirmou apenas que a planilha oficial deixa os objetivos vazios.
- **Recomendação:** marcar esses itens como incorporados, com aplicabilidade padrão "Não aplicável" e justificativa pronta, ou retirá-los da contagem.

**M-07 — Itens INST-API são taxonomia de risco, não procedimento.** P2 · confiança alta · código e inferência

- **Evidência:**
  - INST-API-01..10 correspondem um a um a API1..API10:2023, com uma frase cada.
  - Não trazem referência explícita (`API1:2023`) nem as referências ASVS prometidas no R07.
  - Sobrepõem-se a itens WSTG (ATHZ-04 com INST-API-01, INPV-19 com INST-API-07, entre outros).
- **Impacto:**
  - Um "sem falha" em "Autenticação quebrada em APIs" não é auditável.
  - O mesmo teste pode ser contado duas vezes.
  - Mistura taxonomia de riscos com procedimento de teste, o que o mandato pede para evitar.
- **Recomendação:**
  - No piloto, manter os 10 itens apenas quando a superfície "API" estiver marcada como aplicável, com referência explícita e vínculo aos itens WSTG relacionados.
  - Detalhar os procedimentos de API dentro da metodologia institucional, que está em redação. Não inventar critérios agora.

**M-08 — Sem URL de referência versionada.** P3 · confiança alta · código

- **Evidência:** os itens não têm `referenceUrl`. O README da WSTG recomenda links `/v42/`. O checkout local em `master` aponta para conteúdo v5.
- **Recomendação:** gerar as URLs `/v42/` a partir dos IDs. É barato e ajuda o revisor.

### 4.5 Renderização e exportação

**X-01 — Apóstrofo visível no XLSX.** P2 · confiança alta · código e teste

- **Evidência:** células `inlineStr` recebem o prefixo `'` quando começam com `= + - @` (`frontend/src/renderer/xlsx.ts:104`; `shared/src/sanitize.ts:41-48`). O próprio `verify` confirma o `&apos;+1+1` (`scripts/verify-plugin.mjs:224`).
- **Impacto:** em XLSX, célula `inlineStr` nunca é avaliada como fórmula; o apóstrofo aparece literalmente na célula. Uma descrição em lista ("- item") sai como `'- item`. A proteção só faz sentido para CSV.
- **Recomendação:** remover o prefixo no XLSX, ou usar o atributo de estilo `quotePrefix`. Manter a função para um futuro CSV.

**X-02 — Relatórios sem marca de rascunho.** P1 · confiança alta · código

- **Evidência:** HTML, Word e XLSX não distinguem rascunho de versão submetida. O R11 pede "Rascunho / não revisado" em toda exportação intermediária.
- **Impacto:** no piloto, qualquer exportação pode circular como versão final.
- **Recomendação:** marca "Rascunho — não revisado" por padrão, retirada apenas quando o auditor declarar a submissão (pode ser uma caixa de confirmação; não exige o fluxo de revisão completo).

**X-03 — Verificação do pacote ZIP aceita arquivos extras e descomprime tudo antes de limitar.** P2 · confiança alta · teste

- **Evidência:** `unzipSync` descomprime o pacote inteiro antes do teste de tamanho (`frontend/src/renderer/package.ts:93-106`). O ZIP de 300 KB foi expandido a 300 MB antes da rejeição (V7). Um arquivo fora do manifesto é aceito com `ok: true`.
- **Impacto:** baixo hoje, porque a função só verifica. Passa a ser relevante quando existir a importação para revisão (F2). O manifesto também não prova autoria, como o R09 já reconhece.
- **Recomendação:** usar o `filter` do `fflate` para limitar pelo tamanho declarado e rejeitar entradas não listadas. Exibir o hash do pacote para registro no sistema formal, o que já existe.

**X-04 — HTML sem as fontes BV.** P3 · confiança alta · código

- **Evidência:** o HTML referencia "BV Leve" sem `@font-face`, e a CSP não tem `font-src`.
- **Impacto:** fora de estações com a fonte instalada, o texto cai para Inter ou Arial.
- **Recomendação:** embutir as fontes em `data:` e liberar `font-src data:`, se a licença da fonte permitir (ver G-02).

### 4.6 Interface e experiência do auditor

**U-01 — Edições não salvas são descartadas quando os dados recarregam.** P1 · confiança alta · código

- **Evidência:**
  - A captura de evidência e a fila disparam `eht:workspace-updated` (`backend/src/index.ts:375,457`).
  - O `App.vue` recarrega todo o workspace (`App.vue:84-89`).
  - Os formulários observam as props e sobrescrevem o estado local: `TabChecklist.vue:86`, `TabFindings.vue:91`, `TabEngagement.vue:20`.
  - Trocar de item na checklist também descarta a edição sem aviso (`TabChecklist.vue:85`).
- **Impacto:** o fluxo natural é escrever a vulnerabilidade, ir ao HTTP History capturar a evidência e voltar. Esse fluxo apaga o texto digitado. Perda de trabalho é o que mais compromete a adoção num piloto.
- **Recomendação:** controlar se o formulário tem alteração pendente; não sobrescrever enquanto houver alteração; pedir confirmação ao trocar de item.

**U-02 — Recarga total a cada evento.** P2 · confiança média · código e inferência

- **Evidência:** `getWorkspace` devolve todos os endpoints, a fila e as evidências com o texto sanitizado completo (até 64 KB cada) em cada atualização.
- **Impacto:** com centenas de evidências e milhares de endpoints, cada captura transfere megabytes pela RPC e reconstrói a interface.
- **Recomendação:** no piloto, medir. Se ficar lento, carregar o texto da evidência sob demanda e atualizar só a coleção alterada.

**U-03 — CSS global fora do escopo do plugin.** P2 · confiança alta · teste

- **Evidência (V8):** o CSS compilado define `.container`, `.flex`, `.table`, `.border`, `.border-collapse` e `.flex-wrap` sem prefixo. `.container` inclui `max-width` por breakpoint. A origem é `@source "../"` (`frontend/src/styles/index.css:6`), que varre o template HTML do relatório (`renderer/html.ts:275`, `class="container"`).
- **Impacto:** viola a regra 5 do `AGENTS.md` e pode alterar o layout do próprio Caido.
- **Recomendação:** excluir `renderer/` do `@source` ou renomear as classes do relatório. Acrescentar ao `verify` uma checagem de seletores sem prefixo.

### 4.7 Segurança, dependências e distribuição

**G-01 — Funções RPC expostas a qualquer cliente do Caido.** P3 · confiança média · inferência

- **Evidência:** o `@caido/sdk-client` expõe `callFunction` via `POST /plugin/backend/{id}/function` (`Referencias/caido-sdk/packages/sdk-client/src/sdks/plugin.ts:231-240`). Todas as funções do plugin ficam registradas sem distinção de chamador.
- **Impacto:** quando existir o modo ao vivo do SYNAPSE, um agente com token do Caido poderá chamar `saveFinding`, `deleteEvidence` e outras funções. A promessa de "nível Approver não exposto" não se sustenta só com funções `eht_*` adicionais.
- **Recomendação:** registrar no plano do Spike S07. Não há ação agora.

**G-02 — Fontes proprietárias versionadas no Git.** P1 (decisão) · confiança alta · código

- **Evidência:** seis arquivos `BVLeve*.woff2` em `plugin/packages/frontend/src/assets/fonts/`, incluídos no commit `02e00cf`. O `AGENTS.md` protege `design-system/`, mas não essas cópias.
- **Impacto:** a fonte é ativo do banco. Não sei se a licença permite guardá-la num repositório privado pessoal ou distribuí-la dentro do plugin.
- **Recomendação:** confirmar com o dono do Design System. Se não for permitido, retirar do histórico e injetar as fontes apenas no build feito em ambiente autorizado.

**G-03 — Cadeia de suprimentos sem evidência formal.** P1 (leve) · confiança alta · código

- **Evidência:**
  - Não há SBOM, regra de lint contra rede nem build reproduzível.
  - O pacote compilado é versionado no Git sem registro do commit de origem.
  - O documento de runtime fala em `pnpm-lock.yaml`, mas o projeto usa `package-lock.json`.
- **Impacto:** a aprovação corporativa do plugin vai pedir isso.
- **Recomendação:**
  - Gerar no `verify` uma lista de dependências de runtime com versão e licença (um `npm ls --omit=dev --json` já serve).
  - Registrar o hash do pacote e o commit em `PROJECT_STATE.md`.
  - Ampliar a varredura do pacote para os padrões de V3.
  - SBOM CycloneDX só se a área de segurança exigir.

**G-04 — Arquivos grandes não ignorados na raiz.** P3 · confiança alta · código

- **Evidência:** `spikes.zip` (58 MB, com `node_modules`) e `docs.zip` estão fora do `.gitignore`.
- **Recomendação:** remover ou ignorar, para evitar commit acidental.

### 4.8 Testes

**T-01 — Os testes não cobrem regra de negócio nem persistência.** P1 · confiança alta · código

- **Evidência:** `verify-plugin.mjs` gera os quatro artefatos e verifica presença de cor, fonte e escapamento. Não há teste de backend, isolamento, importação, sincronização, sanitização, mapeamento de status nem quality gates.
- **Impacto:** os defeitos D-01, S-01, E-01 e M-03 passariam pelo `verify`, e passaram.
- **Recomendação:** um conjunto pequeno de testes `node:test` sobre funções puras (`sanitize`, `normalize`, `deriveSpreadsheetStatus`, `evaluateQualityGates`) e sobre o SQL do backend executado em `node:sqlite`, como no teste V5. Para isso, basta extrair as instruções SQL para um módulo importável; não é preciso criar o pacote `core/`.

---

## 5. Riscos e lacunas

| Risco | Probabilidade | Impacto | Situação |
|---|---|---|---|
| Vazamento de credenciais ou dados pessoais em pacote de revisão | Alta | Alto | Aberto (E-01) |
| Mistura ou perda de dados entre trabalhos | Média | Alto | Aberto (D-01, D-05) |
| Inventário incompleto apresentado como completo | Alta em projetos grandes | Médio | Aberto (S-01) |
| Perda de texto digitado pelo auditor | Alta | Médio, mas mina a adoção | Aberto (U-01) |
| Atualização do plugin inviabilizar dados do piloto | Certa na primeira mudança de schema | Alto | Aberto (D-03) |
| Política corporativa não autorizar plugin customizado | Desconhecida | Bloqueante | Fora do código; depende da Segurança da Informação |
| Licença de fontes BV e atribuição OWASP | Média | Médio | Aberto (G-02, M-01) |
| Comportamento real no Windows diferente do Omarchy | Média | Médio | Validado apenas o spike; o MVP aguarda teste |
| Metodologia institucional ainda em redação | Certa | Médio | Mantém overlay, procedimentos de API e calculadora de risco fora do código |

**Lacunas sem dono:** prazo de retenção dos originais, modelo institucional exato da planilha (mapeamento de status), régua de criticidade e a calculadora de risco, identidade do auditor (AD ou declaração), canal de entrega do pacote e registro do hash.

---

## 6. Inconsistências documentais

### 6.1 Contradições e afirmações desatualizadas

| # | Documento | Afirmação | Realidade | Tipo |
|---|---|---|---|---|
| 1 | `PROJECT_STATE.md` §2.3 | "Sync paginado validado com 813 endpoints" | Validado no código do spike, não no do plugin. O plugin para em 2.500 requisições e não retoma (S-01) | Código |
| 2 | `plugin/README.md` e pacote | "Sincronização incremental do histórico" | Não é incremental | Código |
| 3 | `TARGET_ARCHITECTURE.md` §4.2 | Cinco pacotes (`core`, `renderer`) | Três pacotes; o renderizador fica dentro do frontend. A estrutura atual atende; o documento é que está desatualizado | Código |
| 4 | `TARGET_ARCHITECTURE.md` §5 | ZIP e HTML na F2; DOCX na F4; escopo formal versionado no MVP | ZIP, HTML e DOCX estão no MVP; escopo formal não existe | Código |
| 5 | `DATA_MODEL_AND_CONTRACTS.md` §1 | 11 tabelas, FKs, `version`, `schema_migrations`, `audit_log`, 8 estados de vulnerabilidade | 7 tabelas, nenhum desses invariantes, 4 estados | Código |
| 6 | `KEY_DECISIONS.md` KD-04 | Catálogo em `assetsPath`, overlay separado, `methodology_version` congelada | Catálogo dentro do bundle `shared`, sem overlay, versão não verificada | Código |
| 7 | `KEY_DECISIONS.md` KD-05 | Cursor persistido em `sync_checkpoints` | Gravado e nunca lido | Código |
| 8 | KD-07 e `TARGET_ARCHITECTURE` | SYNAPSE na F3 | Roadmap e `PROJECT_STATE` dizem F4 / Bloco 4 | Documento |
| 9 | R10, `DATA_MODEL` §3, `PROJECT_STATE` | `synapse-proposals.json` / `propostas.json`; propostas na fila `proposals` vs gravadas com `provenance` em execuções | Nomes e destino divergentes | Documento |
| 10 | R10 §3 | Modo A descrito como fluxo pronto | O SYNAPSE não lê bundle nem gera propostas para o EHT; só tem um registro de propostas de workflow em memória (`caido-workflow.mjs:193-202`) | Código |
| 11 | R10 §1.2 item 8 | `bootstrap.bat` usa `setx CAIDO_TOKEN` | O script só imprime a sugestão (`tools/preflight/bootstrap.bat:28-32`) | Código |
| 12 | R10 §1.1 | Windows "não executado" no SYNAPSE | O doc 50 do SYNAPSE registra execução do núcleo CLI em Windows; os fluxos agênticos e Caido não rodaram lá | Documento |
| 13 | `RUNTIME_COMPATIBILITY` | `exceljs` condicional, `pnpm-lock`, SBOM, regra ESLint contra rede, Caido ">= 0.59.1 (confirmar)" | `exceljs` descartado, `package-lock`, sem SBOM, sem ESLint, versão 0.60.0 confirmada | Código e documento |
| 14 | R07 | INST-API com referências ASVS 5.0 | Sem referências | Código |
| 15 | R09 | Variantes `raw`, `sanitized` e `ai_safe`; prévia antes de salvar; EXIF | Só `raw` e `sanitized`; sem prévia; EXIF pendente | Código |
| 16 | `EXECUTIVE_SUMMARY.md` §1 e §6 | "Quatro spikes"; versão WSTG e DOCX como decisões em aberto | Plano com 7 spikes, F0 com 6; WSTG v4.2 e DOCX já adotados no código | Documento |
| 17 | `EXECUTIVE_SUMMARY.md` §4 | Rastreabilidade REQ-01..REQ-12 | Nenhum documento define os REQs | Documento |
| 18 | `SPIKE_F0_RESULTS.md` | "Validado real" | Resultado relatado pelo usuário, sem registro anexado (log, captura, hash da sessão) | Documento |
| 19 | `PROJECT_STATE.md` §2.4 | HTML com "0 erros" no verificador BV | Não reproduzível sem `design-system/` | Documento |
| 20 | `Referencias/SOURCES.md` (fora do Git) | `wstg` na release v4.2 | Checkout em `master` sem tags | Código |

### 6.2 Mistura de categorias

Os documentos usam os mesmos rótulos para coisas diferentes:

- `KEY_DECISIONS.md` diz "nenhuma decisão aprovada", mas o código já adotou KD-01, KD-02, KD-03 e KD-06 na prática.
- `TARGET_ARCHITECTURE.md` mistura arquitetura proposta, roadmap e reconciliação histórica no mesmo arquivo.
- `PROJECT_STATE.md` usa "validado real" para relato verbal e "validado offline" para o `verify`, que não testa regra de negócio.
- O mandato pedia `REQUIREMENTS.md`, `THREAT_MODEL.md`, `docs/adr/` e `POC_PLAN.md`. A consolidação em menos arquivos foi uma boa decisão no espírito Lean, mas não está registrada em lugar nenhum.

### 6.3 Proposta de estado vigente

Não recomendo reescrever a documentação histórica. Sugiro três ações pequenas:

1. **Um cabeçalho curto** em `docs/research/*` e `docs/architecture/*`: "Documento de pesquisa de 10/12/2026. Para o que está implementado, ver `PROJECT_STATE.md`."
2. **Reformar `PROJECT_STATE.md`** em torno de uma única tabela, com níveis de evidência separados:

   | Capacidade | Estado | Evidência | Nível |
   |---|---|---|---|
   | Ex.: XLSX 4 abas | Implementado | `renderer/xlsx.ts`, `verify` | Teste local + relato de abertura no Excel (10/12) |

   Níveis sugeridos: `teste automatizado`, `teste local manual`, `relato do usuário no Windows`, `não validado`.
3. **Uma seção "Decisões adotadas"** em `KEY_DECISIONS.md`, marcando KD-01, KD-02, KD-03 e KD-06 como adotadas (com a data e o artefato que as materializa) e as demais como propostas.

A tabela da seção 2 desta revisão pode servir de ponto de partida.

---

## 7. Overengineering e oportunidades de simplificação

**Complexidade documentada que não deve ser construída agora:**

| Proposta | Por que adiar |
|---|---|
| Variante `ai_safe` e API de domínio em cinco níveis | Só fazem sentido com IA homologada. Hoje não há runtime autorizado nem formato aceito pelo SYNAPSE |
| `audit_log` completo, `version` otimista em toda tabela | Um auditor por estação; basta autoria e `updatedAt` |
| `proposals`, `investigations`, `revisions`, `review_comments` | Dependem de fluxos que não existem. Revisão no piloto pode usar o pacote ZIP e comentários fora do plugin |
| `finding_instances` | "Ativos afetados" em texto, com seleção de endpoints, atende ao piloto. Instâncias valem quando houver reteste estruturado |
| Unidade de avaliação por endpoint ou perfil na checklist | Explode o esforço de preenchimento. Esperar o pedido dos auditores no piloto |
| Pacotes `core/` e `renderer/` separados | Não trazem valor. Basta extrair o SQL para um módulo testável |
| Tradução integral dos 97 itens | Custo alto de manutenção e licença. Preferir resumo institucional em português no overlay, mantendo o texto oficial |
| Catálogos Mobile, Wi-Fi e AD, OpenAPI, gráficos SVG | Fora do ciclo de estabilização |

**Simplificações que foram longe demais:** nenhuma transação, nenhuma migração, nenhum autor, vínculos sem integridade, sanitização mínima, escopo do Caido tratado como autorização. São estas as que a seção 10 prioriza.

**Abstração que pode sair:** a proteção contra fórmula no XLSX (X-01) e o `saveFileFallback`, que talvez seja desnecessário se o download por `Blob` funcionar no Windows (validar antes de remover).

---

## 8. Avaliação da integração com o SYNAPSE

**O que o R10 acertou.** A descrição do SYNAPSE é precisa:

- núcleo Node sem dependências;
- modelo de engagement com vínculo ao projeto Caido;
- Bridge com 10 operações de leitura e 2 ativas;
- `InvestigationRecord` com proteção contra status forjado;
- as limitações de shell genérico.

Dos 9 defeitos relatados, 7 se confirmam integralmente. Dois estão exagerados: `bootstrap.bat` apenas sugere `setx`, e a perda de esquema e porta no Scope Guard é parcial. **Tipo:** código, verificado por subagente e conferido por mim nos itens de `bootstrap.bat` e propostas.

**Impacto de cada defeito na integração:**

| Defeito do SYNAPSE | Afeta a integração? | Onde tratar |
|---|---|---|
| Shell genérico contorna a Bridge | Sim, no modo ao vivo. Um agente com a conta do auditor lê o SQLite do plugin e o token do Caido diretamente | Premissa de governança: tratar o agente como o próprio usuário. Reforça adiar o modo ao vivo |
| Aprovação não é de uso único | Indiretamente. O plugin nunca deve aceitar campo "aprovado" vindo do SYNAPSE | No SYNAPSE |
| `InvestigationRecord` só em memória | Sim. Não existe artefato durável para exportar como proposta | No SYNAPSE, antes de qualquer contrato |
| `validateScope` sem parse de hosts | Sim. O escopo efetivo do SYNAPSE é o Execution Context (`allowHosts`, `allowUrls`, `allowPrivate`); a exportação do plugin teria de gerar essa estrutura | Contrato |
| Guard Whitebox sensível a maiúsculas; sem DNS; TOCTOU; symlink no Windows; contradição do Autopilot | Não diretamente | No SYNAPSE |

**Lacunas que o R10 não registrou:**

1. **O modo offline (A) não existe no SYNAPSE.** Seria trabalho novo dos dois lados. O SYNAPSE não lê ZIP nem JSONL. Ele consome `.engagement.json`, `scope.md` e `ccSurface.md` em Markdown. **Tipo:** código.
2. **Risco na pasta `intake/`.** Ela alimenta a base de conhecimento versionada. Um bundle colocado ali levaria dados do trabalho para a base compartilhada. O bundle precisa ir para a pasta do engagement, que é ignorada pelo Git. **Tipo:** código.
3. **O template `session.md` do SYNAPSE pede credenciais em texto.** A exportação do plugin nunca deve escrever nesse arquivo. **Tipo:** código.
4. **Identificadores não se casam.** IDs de técnica da base (T1–T4) se repetem entre arquivos. O SYNAPSE não tem WSTG. Os status do `InvestigationRecord` (`conforme`, `anomalia`, `inconclusivo`, `bloqueado`, `incompleto`) não mapeiam direto para `outcome`. Só `caido.projectId` coincide. **Tipo:** código.
5. **O contrato de proposta não define integridade nem limites.** A proveniência "SYNAPSE" é autodeclarada. Faltam vínculo com o hash do bundle exportado, limites de tamanho, indicação de que a proposta veio de tráfego ativo (o Autopilot encadeia leituras ativas), tratamento do texto como não confiável na renderização e retenção do bundle no ambiente de IA. **Tipo:** documento e inferência.
6. **A sanitização do plugin é mais fraca que a do SYNAPSE**, que já oculta pares chave=valor (E-01). Qualquer bundle para IA herda o problema. **Tipo:** teste.

**Recomendação.** Congelar a integração até haver IA homologada pelo banco. Quando houver:

1. Especificar primeiro um contrato mínimo de arquivo em diretório, sem ZIP, com:
   - `engagement` e escopo no formato do Execution Context;
   - endpoints;
   - resumo da checklist;
   - evidências já sanitizadas pela versão corrigida.
2. Fazer as propostas voltarem como JSON validado por zod, que entra numa fila de revisão humana.
3. Deixar o modo ao vivo para depois do Spike S07, que precisa testar também a exposição de G-01.

Nada disso é P0 ou P1.

---

## 9. Avaliação da metodologia e da checklist

1. **Baseline WSTG v4.2: correto e fiel.** Manter. **Tipo:** teste (V9).
2. **Separação de dimensões.** Aplicabilidade, execução e resultado estão separados e cobrem teste sem falha, inconclusivo e parcialmente executado. Proveniência e validação não existem (M-02). A revisão não existe. Para o piloto, autoria e coerência entre estados (M-03) são suficientes.
3. **Complementos de API.** São úteis como lembrete de cobertura, mas não como procedimento auditável (M-07). Devem ganhar referência explícita à API Top 10:2023 e vínculo com os itens WSTG equivalentes. Os procedimentos detalhados pertencem à metodologia institucional.
4. **Taxonomia versus procedimento.** Os findings usam Top 10 2021/2025 e API 2023 como classificação, o que está correto. A checklist mistura um pouco ao usar a API Top 10 como lista de testes.
5. **Critérios institucionais versionados.** Não há onde colocá-los hoje. A proposta de overlay do R07 é adequada e enxuta: um arquivo JSON validado por zod, com `overlayVersion` próprio e campos opcionais por item (orientação, evidência mínima, critério de conclusão, aplicabilidade padrão). Implementar só quando houver o primeiro critério aprovado. Até lá, o máximo útil é M-05 (gravar qual catálogo o trabalho usou).
6. **Calculadora de risco institucional.** Hoje a criticidade é escolha livre entre cinco níveis, e o CVSS é texto livre, sem validação de vetor. Sugestão para o futuro, sem inventar fórmula:
   - manter `criticality` como resultado institucional final, sempre editável e justificável;
   - acrescentar um registro opcional `riskAssessment { método, versão do método, entradas, resultado sugerido, data, autor }`, preenchido pela calculadora quando aprovada;
   - quando o resultado sugerido divergir da criticidade escolhida, exigir justificativa;
   - manter CVSS separado; no máximo validar o formato do vetor;
   - nenhuma dessas mudanças é necessária para o piloto.
7. **Matriz de cobertura.** A matriz atual é uma contagem por categoria e não usa endpoints nem perfis. Está honesta para o que é, mas não é a "matriz derivada" descrita no R07. Não ampliar antes do piloto.

---

## 10. Recomendações priorizadas

### P0 — Bloqueadores do piloto

| ID | Recomendação | Achados | Esforço estimado |
|---|---|---|---|
| P0-1 | Corrigir a importação e o salvamento para não colidir IDs entre projetos; importação em transação; confirmação quando a origem for outro projeto | D-01, D-02 (parcial) | Pequeno |
| P0-2 | Ampliar a sanitização (chave=valor em query, formulário e JSON; e-mail, cartão, CNPJ e CPF com dígito; marcador de truncamento) e adicionar prévia antes de salvar | E-01, E-05 | Médio |
| P0-3 | Tornar a sincronização retomável a partir do cursor e mostrar a cobertura de leitura na interface e no XLSX | S-01 | Pequeno |

### P1 — Necessárias antes do piloto

| ID | Recomendação | Achados |
|---|---|---|
| P1-1 | Proteger formulários contra sobrescrita com alteração pendente | U-01 |
| P1-2 | `PRAGMA user_version` com migrações; `withTransaction` para escritas em lote; log do caminho de banco usado | D-02, D-03 |
| P1-3 | Registrar o auditor declarado e `updatedAt` em evidências, execuções e vulnerabilidades | E-02, M-02 |
| P1-4 | Vulnerabilidade nasce "Rascunho"; relatórios com marca de rascunho até a submissão declarada | M-04, X-02 |
| P1-5 | Coerência de estados no backend e quatro novos quality gates (incluindo vínculos órfãos e bloqueio da exclusão de evidência vinculada) | M-03, D-04 |
| P1-6 | Endpoint nasce "Pendente"; nunca "Autorizado" por escopo do Caido | S-02 |
| P1-7 | Atribuição OWASP CC BY-SA no README e nos relatórios; decisão sobre as fontes BV no repositório | M-01, G-02 |
| P1-8 | Testes `node:test` mínimos para os itens acima, executados pelo `verify` | T-01 |
| P1-9 | Hash do pacote, commit de origem e lista de dependências de runtime com licença registrados a cada versão | G-03 |
| P1-10 | Atualizar `PROJECT_STATE.md` conforme a seção 6.3 | Seção 6 |

### P2 — Melhorias relevantes

- E-03: HMAC com sal local não exportado.
- E-04: retenção e expurgo dos originais.
- S-03: leitura seletiva de bodies na sincronização.
- D-05: abortar a sincronização se o projeto mudar.
- D-07: documentar a portabilidade.
- M-05: gravar o catálogo usado e validar IDs.
- M-06: itens incorporados.
- M-07: referências e vínculos dos INST-API.
- X-01: apóstrofo no XLSX.
- X-03: ZIP com limite real e rejeição de extras.
- U-02: desempenho da recarga.
- U-03: CSS global.

### P3 — Evolução futura

- M-08: URLs `/v42/`.
- X-04: fontes no HTML.
- G-01: autorização de chamadores RPC, no Spike S07.
- G-04: limpeza da raiz.
- D-06: sequência dentro da transação.
- S-04: detecção de GraphQL.
- Proveniência e validação quando houver fonte não humana.
- Overlay institucional quando houver critério aprovado.
- Calculadora de risco quando aprovada.
- Integração SYNAPSE quando houver IA homologada.

---

## 11. Proposta enxuta de próximos passos

1. **Fatia de estabilização (uma iteração).** P0-1 a P0-3 e P1-1 a P1-6, com os testes de P1-8. Nenhuma funcionalidade nova. Cada correção acompanhada de teste que falharia antes dela.
2. **Higiene de entrega (em paralelo, curta).** P1-7, P1-9 e P1-10.
3. **Validação no Windows.** Roteiro curto com dados sintéticos:
   - instalar;
   - criar dois projetos;
   - sincronizar um projeto com mais de 2.500 requisições;
   - capturar evidências com segredos sintéticos;
   - exportar os quatro formatos;
   - importar o backup no outro projeto;
   - reiniciar o Caido e conferir persistência;
   - registrar o resultado com hash do pacote e capturas de tela.
4. **Piloto controlado.** Um trabalho real, em homologação, com um auditor e um revisor, durante a vigência da autorização corporativa do plugin.
5. **Bloco 1 revisto pelo resultado do piloto.** Screenshots com EXIF, editores HTTP nativos e resumo em português dos itens WSTG por overlay (sem substituir o texto oficial). Revisão por snapshot, OpenAPI e SYNAPSE só depois.

---

## 12. Critérios objetivos para o piloto controlado

O MVP está apto ao piloto quando todos os critérios abaixo forem verdadeiros e registrados em `PROJECT_STATE.md` com evidência:

**Integridade de dados**
1. Teste automatizado: importar o backup do projeto A no projeto B não altera nenhuma linha de A, e B recebe todos os registros.
2. Teste automatizado: uma falha simulada no meio da importação não deixa registros parciais.
3. Teste no Windows: dois projetos, troca entre eles, reinício do Caido. Nenhum dado aparece no projeto errado e nada se perde.
4. A versão do schema fica registrada no banco, e uma migração de teste é aplicada sem perda.

**Privacidade**
5. Teste automatizado com corpus sintético fixo: nenhuma senha, segredo de cliente, token em query ou cabeçalho, JWT (inclusive truncado), e-mail, cartão, CPF ou CNPJ válido aparece em claro na variante sanitizada, no HTML, no Word nem no ZIP.
6. O auditor vê a prévia sanitizada antes de salvar cada evidência.
7. O prazo de retenção dos originais foi definido por escrito.

**Metodologia e rastreabilidade**
8. Toda evidência, execução e vulnerabilidade registra o auditor e a data.
9. Vulnerabilidade nova nasce como rascunho, e nenhum rascunho aparece como confirmado nos relatórios.
10. Os quality gates acusam: N/A ou OOS sem justificativa; falha sem vulnerabilidade; bloqueio ou inconclusivo sem limitação; vulnerabilidade confirmada sem evidência; vínculo órfão.
11. Nenhum estado contraditório é aceito pelo backend.
12. Relatórios trazem atribuição OWASP e marca de rascunho até a submissão.

**Superfície**
13. Teste no Windows: um projeto com mais de 2.500 requisições tem todas as requisições lidas após sincronizações sucessivas. A interface informa requisições lidas e data.
14. Nenhum endpoint nasce como autorizado sem ação humana.

**Conformidade e distribuição**
15. A varredura do pacote no `verify` passa (sem rede, subprocesso, `eval` ou CSS global).
16. O hash do pacote, o commit e a lista de dependências com licença estão registrados.
17. Existe autorização formal da Segurança da Informação para instalar o plugin na estação do piloto.
18. A licença das fontes BV foi confirmada pelo responsável.

**Experiência**
19. Teste manual: escrever uma vulnerabilidade, capturar evidência pelo menu de contexto e voltar. O texto digitado permanece.

---

## 13. Reprodução das verificações

Todas as verificações usam dados sintéticos e rodam no Omarchy, com Node 22.

- **V1 e V2:** em `plugin/`, executar `npm run typecheck` e `npm run verify`.
- **V3:** descompactar `plugin/dist/plugin_package.zip` numa pasta temporária e procurar, com `grep -F`, os padrões listados na seção 0.
- **V4 e V6:** script ES module que importa `plugin/packages/shared/src/index.ts` (o Node 22 remove os tipos) e chama `sanitizeHttpText`, `deriveSpreadsheetStatus` e `evaluateQualityGates` com as entradas descritas em E-01 e M-03.
- **V5:** script que lê `backend/src/db.ts` e `backend/src/index.ts`, extrai o DDL e as instruções `INSERT` de `importWorkspaceJson`, cria um banco em memória com `node:sqlite` e grava a mesma vulnerabilidade e evidência com `caido_project_id` A e depois B.
- **V7:** script que gera com `fflate` um ZIP de 300 MB de zeros e um ZIP com arquivo fora do manifesto, e chama `verifyReviewPackageZip`.
- **V8:** procurar no `frontend/index.css` compilado seletores que não contenham `eht` nem `plugin--`.

Recomendo transformar V4, V5 e V6 nos primeiros testes permanentes do projeto (P1-8).
