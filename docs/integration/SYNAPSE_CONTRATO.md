# Contrato de troca entre o EHT Workbench e o SYNAPSE

**Versão do contrato:** 2.0
**Data:** 14/12/2026
**Versão 2.0 (14/12/2026):** operação direta (seção 11). O SYNAPSE chama seis funções do plugin pelo Caido, com o resultado do Spike S07 (seção 7.7). O bundle passa a 1.2: curinga sem o domínio-base sai como `*.x`, sem expandir, e o aviso sobre endpoint excluído em host autorizado deixou de existir (seção 5.5). O arquivo de propostas segue em 1.0 e vira caminho secundário.
**Versão 1.1 (12/12/2026):** dois arquivos opcionais no bundle, `vulnerabilidades.json` (seção 5.11) e `sinais.json` (seção 5.12), e os campos `counts.findings` e `includes` no manifesto. Todos os arquivos de dados passam a gravar `schemaVersion` `"1.1"`. Quem lê 1.0 continua lendo 1.1 pela regra L1. O arquivo de propostas segue em 1.0.
**Revisões antes da entrega (11/12/2026):** `checklist.json` segue as checklists escolhidas e ganhou o campo `checklists`; `sheetStatus` passou de `Ok`/`Falha` para `OK`/`NOK`; `modality` passou a `Blackbox`, `Graybox` e `Whitebox`. A versão continua 1.0 porque o contrato ainda não foi entregue ao SYNAPSE. Depois da entrega, toda mudança sobe a versão (seção 8).
**Situação (14/12/2026, plugin 0.4.0):** a operação direta (seção 11) está implementada. A importação de propostas para a fila (itens 8 a 11 da seção 9) fica parada enquanto a operação direta atender.
**Situação anterior (14/12/2026):** versão de entrega ao SYNAPSE. Os pontos da seção 10 valem com o padrão proposto até o responsável decidir outra coisa. A exportação (seção 5) está implementada no plugin 0.3.0. Do retorno por propostas (seção 6), o validador do arquivo, os esquemas JSON e os exemplos estão prontos (itens 7 e 12 da seção 9). A importação para a fila e a tela de revisão (itens 8 a 11) ainda não estão.
**Esclarecimentos de 14/12/2026, sem mudança de formato:** formato do `ultimo-bundle.json` (seção 4.5), tipo de `surfaces[].applicable` (seção 5.4) e as três listas de `evidenceRefs` sempre presentes (seção 6.4). Os esquemas JSON e os exemplos sintéticos estão publicados (seção 8).
**Base:** plugin `0.3.0` (commit `74f9e8d` e seguintes), SYNAPSE no commit `6daf397`, SDK do Caido em `Referencias/caido-sdk` (commit `0788cf7`, `sdk-backend` e `sdk-frontend` `0.60.0`, `sdk-client` `0.5.3`).
**Escopo deste documento:** o lado do plugin e o formato de troca. O que precisa mudar no SYNAPSE está num documento separado, fora do Git.

---

## 1. O que é este contrato

Neste documento, contrato é o acordo escrito sobre o que um programa entrega ao outro. Ele diz quais arquivos o EHT Workbench grava para o SYNAPSE ler, em que pasta, o que cada campo significa e como conferir que nada mudou no caminho. Diz também o que o SYNAPSE pode devolver: apenas sugestões, num formato fixo, que o auditor aceita, corrige ou descarta. Nenhuma sugestão altera o trabalho sozinha. Se um dos lados mudar o formato sem atualizar este documento, a troca falha de forma visível, em vez de gravar dados errados em silêncio.

---

## 2. Princípios

1. O plugin funciona sem o SYNAPSE, e o SYNAPSE funciona sem o plugin.
2. A troca acontece por arquivos numa pasta do engagement, sem ZIP, sem rede e sem processo auxiliar. Desde a 2.0 o SYNAPSE também chama funções do plugin pelo próprio Caido (seção 11), com as regras daquela seção.
3. O plugin grava apenas em `4-Analysis/eht/bundles/` e em `4-Analysis/eht/ultimo-bundle.json`. Nunca grava em `intake/`, em `session.md`, em `scope.md`, em `ccSurface.md` nem na raiz do engagement.
4. O SYNAPSE grava apenas em `4-Analysis/eht/propostas/`.
5. Só sai do plugin o que já está sanitizado. O texto bruto das evidências nunca sai.
6. Proposta não decide nada. Tudo entra numa fila de revisão do auditor.
7. Todo texto que vem do SYNAPSE é dado não confiável.
8. O SHA-256 detecta alteração acidental e cópia incompleta. Não prova autoria: quem tem acesso à pasta consegue recalcular os hashes.

---

## 3. Visão geral do fluxo

| Passo | Quem | O que acontece |
|---|---|---|
| 1 | Auditor | Informa no plugin, uma vez por projeto do Caido, o caminho da pasta do engagement no SYNAPSE |
| 2 | Plugin | Confere a pasta (seção 4.2) e grava um bundle novo em `4-Analysis/eht/bundles/<bundleId>/` |
| 3 | SYNAPSE | Confere a integridade do bundle, monta o escopo do Execution Context e trabalha |
| 4 | SYNAPSE | Grava um arquivo de propostas em `4-Analysis/eht/propostas/<runId>.json` |
| 5 | Auditor | Escolhe o arquivo no plugin. O plugin valida e coloca as propostas válidas na fila |
| 6 | Auditor | Aceita, edita ou rejeita cada proposta. Só a aceitação cria ou altera registros |

---

## 4. Onde ficam os arquivos

### 4.1 Layout

```
<pasta do engagement no SYNAPSE>/
  .engagement.json                      (do SYNAPSE; o plugin só lê)
  4-Analysis/
    eht/
      ultimo-bundle.json                (plugin; gravado por último)
      bundles/
        eht-20261211-143005-a1b2c3/     (plugin; nunca reescrito)
          manifesto.json
          SHA256SUMS.txt
          engagement.json
          escopo.json
          endpoints.json
          checklist.json
          vulnerabilidades.json         (opcional, 1.1)
          sinais.json                   (opcional, 1.1)
          evidencias/
            indice.json
            ev-0001.txt
      propostas/
        syn-20261211-160210-d4e5f6.json (SYNAPSE; um arquivo por execução)
```

A raiz do engagement no SYNAPSE só admite arquivos operacionais fixos e as nove pastas numeradas. Por isso a troca fica dentro de `4-Analysis/`, que é a pasta prevista para registros que não cabem nos arquivos operacionais.

### 4.2 Conferência da pasta antes de cada gravação

| # | Regra | Se falhar |
|---|---|---|
| P1 | A pasta existe e é diretório | Recusa, com mensagem clara |
| P2 | Existe `.engagement.json` na pasta, e ele é um objeto JSON | Recusa: "a pasta não é um engagement do SYNAPSE" |
| P3 | `caido.projectId` desse arquivo é igual ao projeto ativo no Caido | Recusa. Se o campo estiver vazio, pede que o auditor associe o projeto no SYNAPSE antes |
| P4 | Nenhum segmento do caminho, já normalizado, é `intake` (sem diferenciar maiúsculas) | Recusa |
| P5 | O caminho não é recebido de proposta nem de argumento da função de exportação. Vem só da configuração salva | Regra de construção |
| P6 | A pasta do bundle é criada com `mkdir` sem `recursive`, num nome novo | Recusa se o nome já existir |

Limite conhecido: o `fs` do backend (QuickJS) não tem `realpath` nem `lstat` (seção 7.1, V8). O plugin não consegue detectar link simbólico ou junção que leve para fora da pasta. P6 reduz o risco para o próprio bundle, mas não para `4-Analysis/eht/`. O auditor confirma que a pasta é a do engagement.

### 4.3 Gravação atômica

1. Cria `4-Analysis/eht/bundles/<bundleId>.parcial/`.
2. Grava todos os arquivos de dados, depois `SHA256SUMS.txt`, depois `manifesto.json`.
3. Renomeia `<bundleId>.parcial` para `<bundleId>`.
4. Grava `ultimo-bundle.json` num arquivo temporário e renomeia por cima do anterior.
5. Se qualquer passo falhar, remove a pasta `.parcial` e informa o erro. O ponteiro anterior continua válido.

O leitor ignora pastas terminadas em `.parcial`.

### 4.4 Alternativa quando a gravação externa falhar

Ainda não está comprovado que o backend grava fora de `sdk.meta.path()` no Caido 0.60.0 do Windows (hipótese I4). Se não gravar, o plugin grava o mesmo bundle em `<sdk.meta.path()>/exports/synapse/<bundleId>/` e mostra o caminho. O auditor copia a pasta inteira para `4-Analysis/eht/bundles/`. O formato é o mesmo.

### 4.5 `ultimo-bundle.json`

Ponteiro para o bundle mais recente, com versão própria. Esquema em `schemas/bundle-ultimo-bundle.schema.json`.

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | literal `"1.0"` | Versão do ponteiro, não do bundle |
| `bundleId` | string | Mesmo formato da seção 5.2 |
| `bundleHash` | sha256 | Igual ao `bundleHash` do manifesto. Se divergir, vale o manifesto e o leitor avisa |
| `createdAt` | datetime | |
| `path` | string | `bundles/<bundleId>`, relativo a `4-Analysis/eht/` |

O ponteiro é conveniência. Se faltar ou apontar para pasta inexistente, o leitor escolhe o `bundleId` mais recente em `bundles/`, ignorando `.parcial`.

---

## 5. Exportação: o bundle

### 5.1 Regras gerais

- Texto em UTF-8 sem BOM, fim de linha LF.
- JSON com indentação de 2 espaços, chaves em camelCase, os mesmos nomes do modelo do plugin (`plugin/packages/shared/src/index.ts`).
- Datas em ISO 8601, UTC, com `Z`.
- IDs são textos opacos. O leitor não deduz nada do formato, exceto onde a regra diz.
- Cada exportação gera um bundle novo. Bundle gravado nunca é alterado.
- O plugin não apaga bundles antigos.

### 5.2 `manifesto.json`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `schemaVersion` | literal `"1.1"` | sim | Versão deste contrato |
| `kind` | literal `"eht-bundle"` | sim | |
| `bundleId` | string | sim | `^eht-\d{8}-\d{6}-[0-9a-f]{6}$` (data e hora UTC + 6 hex aleatórios) |
| `createdAt` | datetime | sim | |
| `caidoProjectId` | string não vazia | sim | Igual ao de `engagement.json` |
| `classification` | enum `INTERNO`, `CONFIDENCIAL` | sim | Copiada do cadastro do alvo |
| `generator.name` | literal `"EHT Workbench"` | sim | |
| `generator.pluginVersion` | string semver | sim | |
| `generator.catalogId` | string | sim | Hoje `owasp-wstg-4.2+inst-api` |
| `generator.catalogVersion` | string | sim | Hoje `4.2` |
| `generator.sanitizerVersion` | string | sim | Versão do sanitizador usado na exportação |
| `files` | array de `{ path, bytes, sha256, mediaType }` | sim | Mesmo conjunto de `SHA256SUMS.txt`, mesma ordem |
| `counts.endpoints` | inteiro ≥ 0 | sim | |
| `counts.endpointsOmittedStaticNoise` | inteiro ≥ 0 | sim | Endpoints de arquivo estático deixados de fora |
| `counts.checklistItems` | inteiro ≥ 0 | sim | |
| `counts.evidences` | inteiro ≥ 0 | sim | |
| `counts.findings` | inteiro ≥ 0 | não (1.1) | Itens de `vulnerabilidades.json`; `0` quando o arquivo não foi incluído |
| `includes.findings`, `includes.signals` | boolean | não (1.1) | Dizem se `vulnerabilidades.json` e `sinais.json` estão no bundle |
| `previousBundleHash` | sha256 ou `null` | sim | `bundleHash` da exportação anterior do mesmo projeto |
| `bundleHash` | sha256 | sim | Seção 5.3 |

`sha256` neste documento é sempre 64 caracteres hexadecimais minúsculos.

### 5.3 `SHA256SUMS.txt` e `bundleHash`

1. Liste todos os arquivos do bundle, exceto `manifesto.json` e `SHA256SUMS.txt`.
2. Use caminho relativo à pasta do bundle, com `/` como separador.
3. Ordene pelos bytes UTF-8 do caminho.
4. Para cada arquivo, escreva uma linha `<sha256><dois espaços><caminho>\n`.
5. Grave o resultado como `SHA256SUMS.txt`. O formato é o mesmo de `sha256sum -c`.
6. `bundleHash` é o SHA-256 dos bytes de `SHA256SUMS.txt`.

Quem lê o bundle confere, nesta ordem:

| # | Conferência |
|---|---|
| L1 | `schemaVersion` com major `1`. Minor maior que o conhecido é aceito, e campos desconhecidos são ignorados |
| L2 | Todo arquivo da pasta, fora `manifesto.json` e `SHA256SUMS.txt`, aparece em `SHA256SUMS.txt`. Arquivo a mais invalida o bundle |
| L3 | O hash de cada arquivo confere |
| L4 | O SHA-256 de `SHA256SUMS.txt` é igual a `bundleHash` |
| L5 | `caidoProjectId` do manifesto, de `engagement.json` e de `.engagement.json` coincidem |

### 5.4 `engagement.json`

| Campo | Tipo | Origem no plugin | Regra |
|---|---|---|---|
| `schemaVersion` | literal `"1.1"` | | |
| `caidoProjectId` | string | `Engagement.caidoProjectId` | Chave de ligação entre os dois lados |
| `caidoProjectName` | string | `Engagement.caidoProjectName` | |
| `workName` | string | `Engagement.workName` | |
| `systemName` | string | `Engagement.systemName` | |
| `startDate`, `endDate` | string | idem | Formato do cadastro |
| `modality` | enum `Blackbox`, `Graybox`, `Whitebox` | `Engagement.modality` | |
| `modalityExecutionContext` | enum `blackbox`, `graybox`, `whitebox` | derivado | Tabela abaixo. É informação, não autorização |
| `authorizationRef` | string | `Engagement.authorizationRef` | O campo saiu da tela na 0.4.1. Vem vazio em trabalho novo; a chave continua no bundle |
| `classification` | enum `INTERNO`, `CONFIDENCIAL` | idem | |
| `methodologyVersion` | string | idem | |
| `reportStatus` | enum `Rascunho`, `Final` | idem | |
| `hosts` | array de `{ id, asset, domainOrIp, environment }` | `Engagement.hosts` | Sem o campo `notes` |
| `surfaces` | array de `{ id, surface, applicable, specificScope }` | `Engagement.surfaces` | Sem o campo `notes`. `applicable` é o texto `Sim` ou `Não` |
| `profiles` | array de `{ id, role, privilegeLevel }` | `Engagement.profiles` | Sem `username` e sem `credentialOrigin` |
| `updatedAt` | texto ISO 8601 | idem | |

| Modalidade no plugin | `modalityExecutionContext` |
|---|---|
| Blackbox | `blackbox` |
| Graybox | `graybox` |
| Whitebox | `whitebox` |

Ficam de fora: `leadAuditor`, `reviewer`, `id` interno do engagement e as notas livres. O SYNAPSE não precisa de nomes de pessoas, e nota livre pode conter qualquer coisa.

### 5.5 `escopo.json`

O objetivo é entregar o escopo no formato que o Execution Context do SYNAPSE já usa: `allowHosts`, `allowUrls` e `allowPrivate`. Nesse formato, um item como `app.exemplo.test` cobre só esse host. Um item com ponto inicial, como `.exemplo.test`, cobre o próprio `exemplo.test` e todos os subdomínios. Porta e esquema não restringem nada. Destino interno só passa com `allowPrivate: true` e com o host na lista.

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | `"1.2"` | |
| `executionContextScope.allowHosts` | array de string | Regras de conversão abaixo. Nunca vazio: se não houver host autorizado, a exportação é recusada |
| `executionContextScope.allowUrls` | array de string | Vazio na versão 1.0. O plugin não tem escopo por URL |
| `executionContextScope.allowPrivate` | boolean | Regra própria, abaixo |
| `declaredPatterns` | array de string | Padrões do cadastro, já limpos por `cleanScopeEntry` |
| `sources` | array de `{ entry, from }` | `from` é `declarado` ou `endpoint` (host marcado como Autorizado à mão) |
| `notConverted` | array de `{ pattern, reason }` | Padrão que não coube no formato sem ampliar o escopo. Vazio desde a 1.2, porque o curinga passou a sair como está |
| `internalHosts` | array de string | Itens de `allowHosts` que o Execution Context trata como destino interno |
| `exclusions.endpoints` | array de `{ endpointId, method, host, normalizedPath }` | Endpoints com classe `excluded` |
| `dependencies.hosts` | array de string | Hosts que só aparecem em endpoints de classe `dependency` |
| `warnings` | array de string | Avisos em português, um por linha |

**Conversão dos padrões declarados**

| Padrão no plugin | Saída em `allowHosts` | Motivo |
|---|---|---|
| `app.exemplo.test` | `app.exemplo.test` | Igual nos dois lados |
| `10.20.30.40` | `10.20.30.40` | IP literal |
| `*.exemplo.test`, com `exemplo.test` também declarado | `.exemplo.test` | Os dois juntos equivalem ao ponto inicial |
| `*.exemplo.test`, sem `exemplo.test` declarado | `*.exemplo.test` | Desde a 1.2. O SYNAPSE lê `*.x` como só os subdomínios, igual ao cadastro. Na 1.1 saíam os hosts já vistos |
| Host de endpoint marcado como Autorizado à mão | O host | Decisão do auditor, registrada em `sources` |
| Endpoint `dependency` ou `pending` | Nada | Não é autorização |
| Endpoint `excluded` | Nada. Vai para `exclusions` | O SYNAPSE nega esses caminhos pelo Scope Guard (`denyUrls`) |

**Avisos obrigatórios**, quando o caso ocorrer:

- "Há porta não padrão em host autorizado: o escopo do SYNAPSE não restringe porta."

Os avisos "Endpoint excluído em host autorizado" e "Curinga não convertido" saíram na 1.2.

**Regra de `allowPrivate`.** Vale `true` só quando as duas condições se cumprem:

1. Ao menos um item de `allowHosts` é destino interno pelos critérios do Execution Context: IP privado, de loopback, link-local ou reservado; nome sem ponto; ou nome terminado em `localhost`, `local`, `internal`, `lan`, `intranet`, `corp` ou `home`.
2. O auditor marca, na tela de exportação, "O escopo autorizado inclui destinos internos".

Fora disso vale `false`, e os hosts internos aparecem em `internalHosts` com o aviso de que o SYNAPSE vai bloqueá-los. `allowPrivate` não amplia a lista. Ele só deixa passar destino interno que já está em `allowHosts`.

O plugin nunca grava o restante do Execution Context: capacidades, aprovações, limites, URL e token do Caido. Isso é decisão do operador no SYNAPSE.

### 5.6 `endpoints.json`

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | literal `"1.1"` | |
| `items` | array | Ordenado por `host`, `normalizedPath`, `method` |
| `items[].endpointId` | string | `EndpointRecord.id`. Usado nas propostas |
| `items[].scheme` | string | |
| `items[].host` | string | |
| `items[].port` | inteiro | |
| `items[].method` | string | |
| `items[].normalizedPath` | string | Caminho normalizado do plugin, sem query |
| `items[].operationDiscriminator` | string | Operação GraphQL, quando houver |
| `items[].scopeClass` | enum `authorized`, `dependency`, `excluded`, `pending` | Classe decidida no plugin |
| `items[].originSource` | enum `history`, `manual`, `openapi`, `javascript` | `openapi`: veio de especificação importada. `javascript`: rota achada em arquivo JS do tráfego, ainda sem requisição vista |
| `items[].hitCount` | inteiro ≥ 0 | |
| `items[].lastSeenAt` | texto ISO 8601 | Como veio do histórico do Caido. O leitor não recusa o bundle pelo formato desta data |

Significado de `scopeClass` para quem lê: só `authorized` autoriza teste ativo. `excluded` proíbe. `dependency` é terceiro observado, sem autorização. `pending` ainda não foi classificado e vale como não autorizado.

Ficam de fora: `sampleUrl`, que pode trazer query com segredo, e os endpoints marcados como arquivo estático (contados em `counts.endpointsOmittedStaticNoise`).

### 5.7 `checklist.json`

Traz todos os itens das checklists escolhidas no cadastro do alvo, inclusive os que nunca foram tocados. Assim o SYNAPSE enxerga as lacunas. Com Web e API marcadas, são 107 itens. Só Web, 97. Só API, 66: os 10 complementares e os 56 cenários do WSTG que também valem para API. Itens de checklist desmarcada não entram.

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | literal `"1.1"` | |
| `catalog.catalogId`, `catalog.version`, `catalog.license` | string | Do catálogo embarcado |
| `checklists` | array com `web` e/ou `api` | Checklists escolhidas no cadastro do alvo. Mobile, Wi-Fi e Active Directory estão planejadas |
| `items[].catalogItemId` | string | ID interno, fixo por versão. Ex.: `WSTG-v42-ATHZ-04`, `INST-API-01`. É o ID que as propostas usam |
| `items[].code` | string | ID público. Ex.: `WSTG-ATHZ-04`. Para os complementares, `INST-API-01` |
| `items[].standard` | string | `OWASP WSTG v4.2` ou `Complementar API (OWASP API Top 10:2023)` |
| `items[].platform` | string | `web` ou `api` |
| `items[].categoryCode` | string | Ex.: `ATHZ`, `INST-API` |
| `items[].title` | string | Título do catálogo |
| `items[].applicability` | enum `to_evaluate`, `applicable`, `not_applicable`, `out_of_scope` | `to_evaluate` quando não houver execução |
| `items[].executionStatus` | enum `not_started`, `in_progress`, `partial`, `completed`, `blocked` | |
| `items[].outcome` | enum `none`, `no_issue_observed`, `issue_found`, `inconclusive` | |
| `items[].sheetStatus` | enum `OK`, `NOK`, `N/A`, `OOS`, `Parcial`, `Pendente` | Saída de `deriveSpreadsheetStatus`. O auditor escolhe OK, NOK, N/A ou OOS; `Parcial` só aparece em registro de versão anterior |
| `items[].justification` | string | Passa pelo sanitizador |
| `items[].limitations` | string | Passa pelo sanitizador |
| `items[].linkedEvidenceIds` | array de string | Só IDs de evidências presentes neste bundle |
| `items[].updatedAt` | texto ISO 8601 ou `null` | `null` se o item nunca foi salvo |

Ficam de fora: `evidenceNotes` e `updatedBy`.

### 5.8 `evidencias/`

`evidencias/indice.json`:

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | literal `"1.1"` | |
| `items[].evidenceId` | string | `EvidenceRecord.id` |
| `items[].file` | string | `evidencias/<evidenceId>.txt` |
| `items[].title` | string ≤ 200 | Passa pelo sanitizador |
| `items[].caption` | string ≤ 2.000 | Passa pelo sanitizador |
| `items[].originType` | enum `caido_http`, `manual` | |
| `items[].caidoRequestId` | string ou `null` | |
| `items[].profileName` | string | Nome do perfil de acesso, não o usuário |
| `items[].sha256` | sha256 | Do arquivo `.txt` exportado |
| `items[].storedSanitizedSha256` | sha256 | `EvidenceRecord.sanitizedSha256`, para rastrear a origem |
| `items[].resanitized` | boolean | `true` se a sanitização da exportação ocultou algo a mais |
| `items[].redactionsCount` | inteiro ≥ 0 | Total, somando as novas ocultações |
| `items[].capturedAt` | texto ISO 8601 | |
| `items[].linkedCatalogItemIds` | array de string | Itens de `checklist.json` que citam esta evidência. Itens de checklist desmarcada ficam de fora |

`evidencias/<evidenceId>.txt` contém o `sanitizedText` da evidência, sanitizado de novo na exportação com a versão atual do sanitizador. Fica de fora `capturedBy`.

O auditor escolhe as evidências na tela de exportação. Por padrão, todas vêm marcadas.

### 5.9 Limites do bundle

| Limite | Valor | Se exceder |
|---|---|---|
| Endpoints | 20.000 | Exportação recusada, com a contagem |
| Evidências | 500 | Exportação recusada; o auditor reduz a seleção |
| Texto de cada evidência | 64.000 caracteres (mesmo `EVIDENCE_MAX_CHARS` do backend) | Não ocorre: o plugin já trunca na captura |
| Tamanho total | 64 MiB | Exportação recusada |

Nada é truncado em silêncio na exportação.

### 5.10 O que nunca entra no bundle

- `raw_text` de evidência, em qualquer forma.
- `sampleUrl` de endpoint.
- Nomes de pessoas: `leadAuditor`, `reviewer`, `updatedBy`, `capturedBy`, `auditorName`.
- `username` e `credentialOrigin` de perfil.
- Notas livres de hosts e superfícies, `evidenceNotes` e a fila de requisições.
- Descrição, impacto, recomendação, nota do analista e referência interna das vulnerabilidades. Desde a versão 1.1, só o resumo da seção 5.11 pode sair, e só com a escolha do auditor.
- Valores de parâmetros, cookies, cabeçalhos e tokens. `sinais.json` leva só nomes e formas.
- Token do Caido, caminho do banco SQLite e qualquer parte do Execution Context além do escopo.

### 5.11 `vulnerabilidades.json` (opcional, 1.1)

Resumo das vulnerabilidades registradas, para o SYNAPSE não propor o que já existe. Só entra quando o auditor marca a opção na tela de exportação. Por padrão, fica de fora.

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | literal `"1.1"` | |
| `items[].findingId` | string | `FindingRecord.id` |
| `items[].sequenceNo` | inteiro | |
| `items[].title` | string ≤ 200 | Passa pelo sanitizador |
| `items[].status` | enum `Rascunho`, `Confirmada`, `Falso positivo`, `Rejeitada` | Situação no plugin. Falso positivo e rejeitada também saem, para o SYNAPSE não propor de novo |
| `items[].criticality` | string | |
| `items[].cwe`, `items[].owaspClassification` | string | Passam pelo sanitizador |
| `items[].cvssScore`, `items[].cvssVector` | string | |
| `items[].affectedAssets` | string ≤ 2.000 | Passa pelo sanitizador |
| `items[].linkedCatalogItemIds` | array de string | Só itens de `checklist.json` |
| `items[].linkedEvidenceIds` | array de string | Só IDs de evidências presentes neste bundle |
| `items[].updatedAt` | texto ISO 8601 ou `null` | |

Ficam de fora: `description`, `impact`, `recommendation`, `analystNote`, `auditIssueRef`, `caidoFindingId` e `updatedBy`.

### 5.12 `sinais.json` (opcional, 1.1)

O que a análise passiva do histórico e a leitura de JavaScript encontraram, mais os motivos por item da checklist. Vem marcado por padrão na tela de exportação. Nada aqui foi obtido com requisição ao alvo: tudo sai do histórico do Caido. Só entram hosts cobertos por `allowHosts` e endpoints fora da lista de exclusões, mesmo que a análise tenha rodado antes do escopo atual. Os motivos de `checklistHints` são calculados já sobre esse recorte. Mecanismo de sessão visto só fora do escopo sai inteiro, e `where` perde as entradas que citam host fora do escopo. As contagens (`requestsAnalyzed`, `traffic`, `samples` e `count`) são da análise inteira, antes do recorte: servem para dar ordem de grandeza, não para somar com outros campos.

| Campo | Tipo | Regra |
|---|---|---|
| `schemaVersion` | literal `"1.1"` | |
| `historyAnalysis` | objeto ou `null` | `null` quando a análise do histórico nunca rodou no projeto |
| `historyAnalysis.createdAt`, `requestsAnalyzed`, `truncated` | | Quando e sobre quantas requisições a análise rodou |
| `historyAnalysis.traffic` | objeto | Contagens: `graphql`, `websocket`, `fileUpload`, `xmlBody`, `htmlPages`, `jsonApi`, `plainHttp` |
| `historyAnalysis.params[]` | `{ name, location, count, shapes, tags, endpoints }` | Nome do parâmetro, onde aparece (`query`, `formulário`, `JSON`), forma do valor (número, UUID, e-mail...) e motivos com códigos do WSTG. Nunca o valor |
| `historyAnalysis.hosts[]` | `{ host, samples, issues[] }` | Pontos de atenção por host (`key`, `label`, `wstg`, `detail`, `count`, `examples`). Exemplos passam pelo sanitizador |
| `historyAnalysis.session[]` | `{ kind, label, where, details, tests, examples }` | Mecanismos de sessão (`cookie`, `jwt`, `oauth`, `saml`, `apikey`, `basic`, `bearer`), atributos observados e testes sugeridos com códigos do WSTG. Do JWT, só algoritmo e nomes de claims |
| `javascript` | objeto | Resumo da leitura de JavaScript: arquivos lidos, sinks por tipo, ouvintes de `postMessage` com e sem conferência de origem, chaves sensíveis do armazenamento local (só o nome), rotas, source maps e indícios de segredo (só a contagem) |
| `checklistHints[]` | `{ code, reasons, points, notApplicableDraft }` | Por item das checklists exportadas: motivos para testar, pontos de partida e, quando houver, rascunho de justificativa de N/A. São orientações; a situação do item continua em `checklist.json` |

---

## 6. Retorno: o arquivo de propostas

### 6.1 Local e nome

- Pasta: `4-Analysis/eht/propostas/`.
- Nome: `<runId>.json`, com `runId` no formato `^syn-\d{8}-\d{6}-[0-9a-f]{6}$`.
- Um arquivo por execução do SYNAPSE. O SYNAPSE nunca sobrescreve arquivo existente.
- O auditor escolhe o arquivo no plugin. O plugin também pode listar a pasta, por conveniência, mas o caminho do arquivo nunca vem de dentro de outro arquivo.

### 6.2 Envelope

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `schemaVersion` | literal `"1.0"` | sim | O plugin recusa versão que não conhece |
| `kind` | literal `"eht-synapse-proposals"` | sim | |
| `runId` | string | sim | Formato da seção 6.1. Igual ao nome do arquivo |
| `generatedAt` | datetime | sim | |
| `caidoProjectId` | string | sim | Igual ao projeto ativo no plugin |
| `source.harness` | literal `"SYNAPSE"` | sim | Autodeclarado. Não é prova de origem |
| `source.harnessRevision` | string ≤ 64 | sim | Commit ou versão do SYNAPSE |
| `source.runtime` | enum `claude-code`, `pi`, `antigravity`, `other` | sim | |
| `basis` | objeto | sim | Seção 6.3 |
| `proposals` | array, 1 a 200 itens | sim | Seção 6.4 |

Qualquer chave fora desta tabela invalida o arquivo inteiro.

### 6.3 Proveniência (`basis`)

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `bundleId` | string | sim | Bundle usado como base |
| `bundleHash` | sha256 | sim | Precisa constar no registro de exportações do plugin para este projeto, com o mesmo `bundleId` |
| `activeTrafficUsed` | boolean | sim | `true` se a execução enviou qualquer requisição ao alvo além de ler o histórico do Caido |
| `activeOperations.caidoReplay` | inteiro ≥ 0 | sim | Replays executados |
| `activeOperations.caidoFindingsCreate` | inteiro ≥ 0 | sim | Findings criados no Caido |
| `activeOperations.browserStateChanging` | inteiro ≥ 0 | sim | Cliques e preenchimentos aprovados no navegador |
| `activeOperations.httpStateChanging` | inteiro ≥ 0 | sim | Requisições com método que altera estado |
| `approvalIds` | array de string, ≤ 200 | sim | IDs das aprovações usadas. Vazio enquanto o SYNAPSE não tiver aprovação com ID |
| `investigationRecords` | array de `{ path, sha256 }`, ≤ 200 | sim | Registros de investigação gravados, com caminho relativo à pasta do engagement |

Coerência exigida: se a soma de `activeOperations` for maior que zero, `activeTrafficUsed` tem de ser `true`. Se alguma proposta declarar `activeTrafficUsed: true`, o envelope também. Incoerência invalida o arquivo.

### 6.4 Campos comuns a toda proposta

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `proposalId` | string UUID v4 em minúsculas | sim | Chave de idempotência dentro do projeto |
| `type` | enum `finding_draft`, `checklist_result`, `new_endpoint`, `evidence_text` | sim | |
| `createdAt` | datetime | sim | |
| `activeTrafficUsed` | boolean | sim | Se esta proposta depende de tráfego ativo |
| `kbTechniques` | array de string, ≤ 10 | não | Formato `^[a-z0-9-]+#T\d{1,3}$`, ex.: `web-testing#T5` |
| `rationale` | string ≤ 8.000 | sim | Por que o SYNAPSE sugere isto |
| `limitations` | string ≤ 8.000 | depende | Obrigatório nos casos da tabela 6.6 |
| `evidenceRefs` | objeto | em `finding_draft`; opcional nos outros tipos | `{ bundleEvidenceIds, caidoRequestIds, proposalIds }`. Quando o objeto existe, as três listas estão presentes, mesmo vazias; cada uma com até 50 strings. `proposalIds` aponta para propostas `evidence_text` do mesmo arquivo |
| `payload` | objeto | sim | Conforme o tipo, seção 6.5 |

### 6.5 Tipos de proposta

**`finding_draft` — rascunho de vulnerabilidade**

| Campo do payload | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `title` | string ≤ 200 | sim | |
| `description` | string ≤ 8.000 | sim | |
| `impact` | string ≤ 8.000 | sim | |
| `recommendation` | string ≤ 8.000 | sim | |
| `suggestedCriticality` | enum `Crítica`, `Alta`, `Média`, `Baixa`, `Informativa` | sim | Sugestão. A criticidade final é do auditor |
| `owaspClassification` | string | não | Exatamente um item de `OWASP_CLASSIFICATIONS`, ou vazio |
| `cwe` | string | não | `^CWE-\d{1,5}$` ou vazio |
| `cvssVector` | string ≤ 200 | não | Começa com `CVSS:3.1/` ou `CVSS:4.0/`. O plugin não calcula nota |
| `affectedEndpointIds` | array de string ≤ 50 | não | IDs de `endpoints.json` |
| `affectedAssets` | string ≤ 500 | não | |
| `linkedCatalogItemIds` | array de string ≤ 20 | não | IDs de `checklist.json` |

`evidenceRefs` é obrigatório e precisa ter ao menos uma referência. Sem evidência não há rascunho. Ao aceitar, o plugin cria a vulnerabilidade com status `Rascunho`, sempre.

**`checklist_result` — sugestão de resultado da checklist**

| Campo do payload | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `catalogItemId` | string | sim | ID de `checklist.json` |
| `suggestedApplicability` | enum `applicable`, `not_applicable` | sim | `out_of_scope` não é aceito: escopo é decisão do auditor |
| `investigation.recordStatus` | enum `conforme`, `anomalia`, `inconclusivo`, `bloqueado`, `incompleto` | se `applicable` | Status do registro de investigação, sem tradução. Quando o registro termina com a classificação literal do validador (o `InvestigationRecord` permite isso), use `conforme` para `conforme`, `inconclusivo` para `inconclusivo` e `anomalia` para as demais, e copie a classificação em `validatorClassification`, que vale primeiro |
| `investigation.validator` | enum `authz-matrix`, `race-validator` ou `null` | se `applicable` | Validador que classificou, quando houver |
| `investigation.validatorClassification` | string ≤ 100 ou `null` | se `applicable` | Classificação do validador, copiada sem alteração. Exige `validator` preenchido e precisa ser uma das classificações daquele validador (tabela 6.6). Com `validator` preenchido e classificação `null`, como na matriz cujos casos divergem, vale `recordStatus` |
| `investigation.coversWholeItem` | boolean | se `applicable` | `true` só quando o operador do SYNAPSE declarou que a investigação cobriu todos os objetivos do item. O agente não deduz isso sozinho. Na dúvida, `false` |
| `justification` | string ≤ 8.000 | sim | |

Com `not_applicable`, o bloco `investigation` é proibido e `justification` explica o motivo. A proposta não traz execução nem resultado prontos. O plugin deriva os dois pela tabela 6.6, para que o SYNAPSE não consiga sugerir combinação incoerente.

**`new_endpoint` — endpoint novo**

| Campo do payload | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `scheme` | enum `http`, `https` | sim | |
| `host` | string ≤ 253 | sim | Nome DNS ou IP. Sem esquema, porta ou caminho |
| `port` | inteiro 1 a 65.535 | não | Padrão pelo esquema |
| `method` | string ≤ 16 | sim | Letras maiúsculas |
| `path` | string ≤ 2.000 | sim | Começa com `/`. Sem `?` e sem `#` |
| `operationDiscriminator` | string ≤ 200 | não | |
| `observedVia` | enum `caido_history`, `caido_replay`, `browser`, `javascript`, `documentation`, `other` | sim | |
| `caidoRequestId` | string | não | |

A proposta não traz classe de escopo. Na aceitação vale a regra do escopo declarado do plugin: host coberto pelo cadastro vira `authorized`, o resto fica `pending`. Se o host estiver fora de `allowHosts` do bundle e a proposta usou tráfego ativo, a fila mostra um alerta de possível atividade fora do escopo.

**`evidence_text` — texto de evidência**

| Campo do payload | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `title` | string ≤ 200 | sim | |
| `caption` | string ≤ 2.000 | não | |
| `text` | string ≤ 64.000 | sim | Tratado como texto bruto |
| `profileName` | string ≤ 100 | não | Um `role` de `engagement.json` |
| `source` | enum `caido_request`, `caido_replay`, `browser`, `other` | sim | |
| `caidoRequestId` | string | não | |

Na aceitação, se `caidoRequestId` existir no projeto ativo, o plugin oferece primeiro capturar a evidência direto do Caido (`captureEvidenceFromRequest`) e descarta o texto do SYNAPSE. Sem requisição, o texto passa pelo sanitizador como texto bruto e o auditor revisa a prévia, como numa evidência manual.

### 6.6 Mapeamento de status

O `InvestigationRecord` do SYNAPSE usa cinco status finais. Os validadores do SYNAPSE emitem classificações próprias, copiadas sem alteração:

| `validator` | Classificações aceitas |
|---|---|
| `authz-matrix` | `conforme`, `anomalia-de-autorizacao`, `violacao-confirmada`, `inconclusivo` |
| `race-validator` | `conforme`, `anomalia`, `violacao-observada`, `violacao-reproduzida`, `inconclusivo` |

O plugin converte assim, olhando primeiro a classificação do validador. Sem classificação, vale `recordStatus`:

| Entrada | Execução sugerida | Resultado sugerido | Exigências |
|---|---|---|---|
| `validatorClassification` = `violacao-confirmada` ou `violacao-reproduzida` | `partial` | `issue_found` | `evidenceRefs.caidoRequestIds` com ao menos um item. Na aceitação, o plugin pede o vínculo com uma vulnerabilidade |
| `validatorClassification` = `violacao-observada`, `anomalia` ou `anomalia-de-autorizacao` | `partial` | `inconclusive` | `limitations` obrigatório |
| `validatorClassification` = `conforme`, ou `recordStatus` = `conforme` | `completed` se `coversWholeItem`; senão `partial` | `no_issue_observed` | `justification` descreve o que foi coberto |
| `recordStatus` = `anomalia` | `partial` | `inconclusive` | `limitations` obrigatório. Anomalia não vira falha sem decisão do auditor |
| `validatorClassification` = `inconclusivo`, ou `recordStatus` = `inconclusivo` | `partial` | `inconclusive` | `limitations` obrigatório |
| `recordStatus` = `bloqueado` | `blocked` | `none` | `limitations` com o motivo do bloqueio |
| `recordStatus` = `incompleto` | `in_progress` | `none` | `limitations` com o que faltou |
| `suggestedApplicability` = `not_applicable` | `not_started` | `none` | `justification` obrigatório |

Classificação que não é do validador indicado, ou classificação sem `validator`, invalida a proposta. Depois da conversão, o resultado passa por `normalizeExecution`. Se a combinação for recusada, a proposta é recusada com a mesma mensagem.

### 6.7 Campos proibidos

O arquivo é recusado por inteiro se qualquer objeto, em qualquer nível, tiver uma destas chaves: `approved`, `approval`, `approvedBy`, `approvedAt`, `confirmed`, `reviewed`, `validated`, `validationState`, `decision`, `decidedBy`, `decidedAt`, `final`, `status`, `findingStatus`.

O status da investigação só existe como `investigation.recordStatus`. A recusa por chave proibida vem antes da validação de esquema, com mensagem própria: "o arquivo tenta registrar decisão, e decisão é só do auditor".

### 6.8 Limites

| Limite | Valor | Se exceder |
|---|---|---|
| Tamanho do arquivo | 2 MiB | Recusa antes de ler o JSON |
| Propostas por arquivo | 200 | Recusa o arquivo |
| Propostas pendentes por projeto | 1.000 | Recusa a importação até o auditor reduzir a fila |
| Título | 200 caracteres | Recusa a proposta |
| Campo curto (`affectedAssets`, `caption`) | 500 ou 2.000, conforme a tabela | Recusa a proposta |
| Campo longo (`description`, `impact`, `recommendation`, `rationale`, `justification`, `limitations`) | 8.000 caracteres | Recusa a proposta |
| Texto de evidência | 64.000 caracteres | Recusa a proposta |
| Listas de referência | 50 itens, cada ID com até 200 caracteres | Recusa a proposta |
| Profundidade do JSON | 64 níveis | Recusa o arquivo na etapa I3 |
| `basis.investigationRecords[].path` | 500 caracteres, relativo à pasta do engagement, com `/`, sem `..`, sem `\` e sem caminho absoluto | Recusa o arquivo |
| Texto obrigatório | Não pode ficar vazio depois da limpeza da seção 6.11 | Recusa a proposta |

O plugin não trunca proposta. Truncar mudaria o sentido do texto sem que o auditor visse.

Caractere, neste contrato, é ponto de código Unicode, como no `maxLength` do JSON Schema. Datas das propostas seguem `AAAA-MM-DDTHH:MM:SS` com fração opcional e `Z` no fim. `+00:00` é recusado. Campos opcionais como `cwe`, `owaspClassification` e `cvssVector` aceitam texto vazio.

### 6.9 Ordem de validação na importação

| # | Etapa | Se falhar |
|---|---|---|
| I1 | Tamanho ≤ 2 MiB | Recusa o arquivo |
| I2 | JSON válido | Recusa o arquivo |
| I3 | Profundidade até 64 níveis e nenhuma chave proibida (6.7) | Recusa o arquivo |
| I4 | Envelope no esquema estrito (6.2 e 6.3), nome do arquivo igual a `<runId>.json` e coerência de `activeTrafficUsed` | Recusa o arquivo |
| I5 | `caidoProjectId` igual ao projeto ativo | Recusa o arquivo. Não há confirmação que force, ao contrário do backup |
| I6 | `bundleId` e `bundleHash` constam no registro de exportações do projeto | Recusa o arquivo |
| I7 | `runId` ainda não importado | Informa "já importado" e para |
| I8 | Cada proposta: higiene de texto (6.11), esquema do tipo, limites, referências existentes, `proposalId` inédito e mapeamento 6.6. As `evidence_text` são conferidas primeiro, e só as aceitas servem de referência para as outras | Recusa só a proposta, com motivo. `proposalId` repetido conta como duplicado |
| I9 | Confere se a fila fica com até 1.000 pendentes e grava as propostas válidas como `pendente` numa única transação, com registro de auditoria | Nada é gravado |

Se o bundle de base não for o mais recente, a importação segue e a fila mostra: "baseada no bundle de <data>; houve N exportações depois".

A importação não altera checklist, vulnerabilidades, evidências nem endpoints. Ela só enche a fila.

### 6.10 Fila de revisão humana

| Ação do auditor | Efeito |
|---|---|
| Aceitar | Abre o formulário correspondente já preenchido. O registro só é criado ou alterado quando o auditor salva, pela mesma função do trabalho manual (`saveFinding`, `saveChecklistExecution`, `addManualEndpoint`, `addManualEvidence` ou `captureEvidenceFromRequest`). Valem todas as regras atuais |
| Editar e aceitar | Igual, com o texto alterado pelo auditor |
| Rejeitar | Marca a proposta como `rejeitada`, com motivo opcional |

Regras da fila:

- Estados internos da proposta no plugin: `pendente`, `aceita`, `aceita_com_edicao`, `rejeitada`. Só a interface muda esses estados.
- Vulnerabilidade criada a partir de proposta nasce `Rascunho`. Confirmar continua sendo outro passo.
- Para `checklist_result`, o formulário mostra lado a lado o valor atual e o sugerido. Se o item foi salvo depois da data do bundle, aparece o aviso "o item mudou depois do bundle".
- Cada proposta mostra selos: "Usou tráfego ativo", "Bundle antigo", "Host fora do escopo exportado".
- O registro aceito guarda a origem: `origin: "proposta_synapse"` e `originProposalId`. A proposta guarda `decidedBy`, `decidedAt` e o ID do registro resultante.
- Proposta pendente nunca aparece em relatório, Excel, Word, HTML ou pacote de revisão.

O plugin não consegue provar que foi uma pessoa quem clicou (seção 7). A revisão humana é premissa de governança, apoiada pela interface e pelo registro de auditoria.

### 6.11 Texto não confiável

Todo texto de proposta pode conter instrução escondida, HTML, fórmula de planilha ou caracteres enganosos. O plugin:

1. Normaliza para NFC.
2. Remove caracteres de controle, exceto `\n` e `\t` (por isso `\r` some, e texto com CRLF conta remoções), e os controles bidirecionais e de largura zero (U+200B a U+200F, U+202A a U+202E, U+2066 a U+2069, U+FEFF). A fila mostra quantos removeu.
3. Exibe só por interpolação de texto do Vue. Nunca `v-html`, nunca Markdown, link não clicável.
4. Mostra texto de evidência em bloco monoespaçado, recolhido quando longo.
5. Ao exportar registros aceitos, aplica as proteções que já existem: `escapeHtml` no HTML, `sanitizeSpreadsheetCell` no Excel e texto simples no Word.
6. Nunca dispara ação a partir do conteúdo de uma proposta.

---

## 7. Modo ao vivo

Modo ao vivo é o SYNAPSE conectado ao Caido enquanto o plugin roda na mesma instância.

### 7.1 O que foi verificado no código

| # | Fato | Fonte |
|---|---|---|
| V1 | O cliente oficial chama função do backend de plugin por REST: `POST /plugin/backend/{plugin_id}/function`, corpo `{ name, args }`, com cada argumento serializado em JSON | `Referencias/caido-sdk/packages/sdk-client/src/sdks/plugin.ts:231-253`; `src/rest/__generated__/types.gen.ts:189-200` e `:397-404` |
| V2 | A chamada leva o mesmo token de qualquer cliente: `Authorization: Bearer <accessToken>`. O cliente aceita PAT ou token de acesso direto | `sdk-client/src/rest/client.ts:101`; `src/auth/types.ts:47-57` |
| V3 | O esquema GraphQL embarcado no cliente não tem operação para chamar função de plugin. O caminho é só REST | Busca em `src/transport/latest/__generated__/types.ts` e `documents/plugin.graphql` |
| V4 | A função registrada recebe `(sdk, ...args)`. Nenhum parâmetro identifica quem chamou | `sdk-backend/src/typing.d.ts:30-32` e `:150-162` |
| V5 | Eventos do plugin chegam a qualquer cliente pela assinatura GraphQL `createdPluginEvent` (`pluginId`, `eventName`, `eventArgs`) | `sdk-client/src/transport/latest/documents/plugin.graphql` |
| V6 | O esquema GraphQL tem `togglePlugin`, `installPluginPackage(s)`, `uninstallPluginPackage(s)` e `setPluginData` | `sdk-client/src/transport/latest/__generated__/types.ts:2782-2862` |
| V7 | O cliente suporta Caido a partir de 0.59.1. `sdk-backend` e `sdk-frontend` estão em 0.60.0 | `sdk-client/src/types/versioned.ts:4-6`; `package.json` dos dois pacotes |
| V8 | O `fs` do backend oferece `access`, `chmod`, `mkdir`, `mkdtemp`, `open`, `readdir`, `readFile`, `rename`, `rm`, `rmdir`, `stat`, `symlink` e `writeFile`. Não oferece `realpath` nem `lstat` | `quickjs-types/src/llrt/fs/promises.d.ts` |
| V9 | A API atual do plugin não devolve `raw_text`: `EvidenceRecord` expõe só `sanitizedText` | `plugin/packages/shared/src/index.ts`, `EvidenceRecordSchema` |

### 7.2 O que é inferência

| # | Conclusão | Grau |
|---|---|---|
| I1 | Qualquer processo com token válido da instância chama qualquer função do plugin, inclusive `saveFinding`, `deleteEvidence`, `importWorkspaceJson` e `saveFileFallback` | Inferência forte, de V1, V2 e V4. Não testado no Caido 0.60.0 |
| I2 | O plugin não distingue o próprio frontend de um cliente externo | Inferência, de V4. O caminho interno do frontend não está nos fontes do SDK |
| I3 | Um agente com o token consegue desativar ou desinstalar o plugin e alterar dados de plugin | Inferência, de V6. Não testado |
| I4 | O backend consegue gravar fora de `sdk.meta.path()` no Windows | Hipótese. Precisa de teste |

### 7.3 Consequência

Nenhum controle dentro do plugin separa o SYNAPSE do auditor. Interruptor de "modo ao vivo", níveis de acesso ou uma lista separada de funções `eht_*` não são barreira: o mesmo token chama todas as funções, inclusive a que liga o interruptor. Esses recursos só serviriam contra engano, não contra um agente mal orientado.

A premissa de governança é tratar o SYNAPSE como o próprio auditor, com a mesma conta e as mesmas permissões. O próprio SYNAPSE já declara que seus controles não cobrem comandos de shell.

### 7.4 O que é seguro na versão 1.0

- O SYNAPSE ler o histórico do Caido pelo próprio caminho enquanto o plugin roda.
- O SYNAPSE gravar propostas em `4-Analysis/eht/propostas/`.
- O plugin exportar bundles e importar propostas pelos arquivos, com os dois rodando.

### 7.5 O que o plugin precisa garantir

1. Na 1.x, nenhuma função para o SYNAPSE. Na 2.0, só as seis funções `agent_*` da seção 11, com as regras de lá.
2. Toda função de escrita valida a entrada com zod e confere o projeto ativo dentro da própria chamada. Isso fecha, do lado do plugin, a janela entre a conferência e a escrita.
3. Nenhuma função devolve texto bruto de evidência. Manter V9 e cobrir com teste.
4. A exportação não recebe caminho como argumento. Usa a pasta salva e repete a conferência da seção 4.2 a cada gravação.
5. A importação de propostas tem um único validador. Se um dia existir função RPC para isso, ela chama o mesmo código.
6. Registro de auditoria só de inclusão para exportação, importação e decisão sobre proposta. Ele registra o que aconteceu, não quem estava no teclado.
7. A sincronização mantém a proteção atual contra troca de projeto durante a leitura. Se a fonte da requisição for identificável, marcar endpoints vistos só em tráfego de Replay ou Automate (verificar no Spike S07).
8. O SQLite do plugin é só do plugin. O plugin não consegue impedir que um processo com a conta do auditor leia o arquivo. Por isso o pedido de não ler fica do lado do SYNAPSE.

### 7.6 O que fica para depois do Spike S07

O Spike S07 passa a testar, em laboratório com dados sintéticos:

- chamada externa a uma função inofensiva do plugin no Caido 0.60.0, com token de sessão local;
- se o frontend do plugin usa o mesmo caminho;
- gravação do backend fora de `sdk.meta.path()` no Windows;
- se o tráfego de Replay aparece na leitura paginada do histórico e com qual fonte.

Só depois disso faz sentido avaliar uma função `submitProposals`, como conveniência equivalente à importação de arquivo, nunca como controle de segurança.

### 7.7 Resultado do Spike S07 (14/12/2026)

O SYNAPSE executou o teste num projeto sintético do Caido 0.60.0 em Linux, com o plugin 0.3.1. Relatório completo em `EHT_INTEGRACAO/relatorios/RELATORIO-S07.md`, no repositório do SYNAPSE.

| # | Fato observado |
|---|---|
| S1 | `POST /plugin/backend/<pluginId>/function` com `Authorization: Bearer <access token>` chamou `getSynapseExportState` de fora do Caido. HTTP 200 e `{"kind":"success","returns":"<JSON em texto>"}`. Isso confirma I1 |
| S2 | Função inexistente também volta com HTTP 200: `{"kind":"error","error":{"kind":"invalid_procedure","name":...}}`, sem `message`. Quem chama olha o `kind` do corpo, não o status |
| S3 | O `returns` traz o `Result` do plugin com `kind` `"Ok"` ou `"Error"`, com inicial maiúscula |
| S4 | `pluginId` é o `id` do item `PluginBackend` do pacote `eht-workbench` em `pluginPackages`. O `manifestId` desse item é `"backend"`. O `id` muda quando o plugin é reinstalado. Por isso o SYNAPSE consulta `pluginPackages` a cada sessão |
| S5 | O token que funcionou é o access token da sessão. PAT direto é recusado como Bearer com `INVALID_TOKEN`; o SYNAPSE troca o PAT por access token e renova sozinho (commit `a115e14` do SYNAPSE) |
| S6 | Nada na requisição identifica quem chamou. Isso confirma I2 e a seção 7.3 |
| S7 | Ao atualizar o Caido, o projeto de teste ganhou outro `id`. O engagement precisou ser reassociado. O plugin isola dados por `caidoProjectId`, então dados gravados com o `id` antigo não aparecem no novo |

Ficaram sem teste a gravação fora de `sdk.meta.path()` no Windows e a fonte do tráfego de Replay na leitura paginada do histórico.

---

## 8. Versões do contrato

- `schemaVersion` usa `MAJOR.MINOR`.
- Minor novo só acrescenta campo opcional.
- O SYNAPSE, ao ler o bundle, aceita minor maior que o conhecido e ignora campos novos. Recusa major diferente.
- O plugin, ao ler propostas, recusa qualquer versão que não conhece. O sentido de entrada é o não confiável, por isso a regra é mais dura.
- O plugin publica os esquemas JSON gerados dos esquemas zod em `docs/integration/schemas/`, para o SYNAPSE validar sem depender do código do plugin. Os esquemas do bundle são abertos (aceitam campo novo, regra L1). O de propostas é estrito.
- Os esquemas zod ficam em `plugin/packages/shared/src/synapseSchemas.ts` (bundle) e `synapseProposals.ts` (propostas). O comando `npm run synapse:fixtures`, em `plugin/`, regenera os esquemas JSON e os exemplos.
- Os argumentos das funções da operação direta têm esquema próprio, `docs/integration/schemas/agente-<função>.schema.json`, estrito como o de propostas. Os esquemas zod ficam em `plugin/packages/shared/src/agent.ts`.
- `docs/integration/exemplos/` traz um engagement sintético com bundle 1.2 completo gerado pelo construtor real do plugin, um arquivo de propostas válido com os quatro tipos e arquivos inválidos, um por etapa de recusa. Os testes do plugin conferem todos.
- Regras que o esquema JSON não expressa. Quem gera propostas precisa conferir cada uma no próprio código:
  - chaves proibidas em qualquer nível e profundidade até 64 níveis (6.7 e 6.8);
  - `runId` igual ao nome do arquivo (6.1);
  - coerência de `activeTrafficUsed` entre propostas, envelope e contadores (6.3);
  - `finding_draft` com ao menos uma referência somando as três listas de `evidenceRefs` (6.5);
  - `evidenceRefs.proposalIds` só aponta para `evidence_text` válida do mesmo arquivo (6.4);
  - `bundleEvidenceIds`, `affectedEndpointIds`, `linkedCatalogItemIds` e `catalogItemId` existem no bundle de base;
  - `profileName` é um `role` de `engagement.json` (6.5);
  - `proposalId` não se repete no arquivo nem em importações anteriores;
  - `validatorClassification` exige `validator` e pertence a ele, e `limitations` é obrigatório nos casos da tabela 6.6;
  - texto obrigatório não fica vazio depois da limpeza da seção 6.11.
- Toda mudança neste documento sobe a versão e registra a data no topo.

---

## 9. O que o plugin precisa implementar, em ordem

| # | Entrega | Onde | Pronto quando |
|---|---|---|---|
| 1 | Spike curto de gravação fora de `sdk.meta.path()` no Windows, com o pacote atual e dados sintéticos | `spikes/` | Resultado registrado em `docs/validation/`. Define se vale a seção 4.4 |
| 2 | Constante `SANITIZER_VERSION` e função de sanitização de texto livre reaproveitando `sanitizeHttpText` | `shared/src/sanitize.ts` | Testes com entradas sintéticas |
| 3 | Construtor puro do bundle: snapshot → mapa de arquivos, conversão de escopo (5.5), `SHA256SUMS.txt` e `bundleHash` | `shared/src/synapse.ts` | Testes cobrindo curinga com e sem domínio raiz, host interno, endpoint excluído em host autorizado, limites e determinismo do hash |
| 4 | Configuração "Pasta do engagement no SYNAPSE", com a conferência P1 a P4 | backend + tela Exportar | Recusa pasta sem `.engagement.json`, com outro projeto ou com `intake` no caminho |
| 5 | Função `exportSynapseBundle({ evidenceIds, internalScopeConfirmed })`, gravação atômica (4.3) e tabela `synapse_bundles` (`bundleId`, `bundleHash`, `caidoProjectId`, `createdAt`, `counts`) | backend + migração | Bundle conferido por um verificador de teste que segue L1 a L5 |
| 6 | Tela de exportação: contagens, avisos de escopo, seleção de evidências, caixa de destinos internos | frontend | Texto revisado em pt-BR. Nenhum aviso omitido |
| 7 | Esquemas zod estritos do arquivo de propostas, chaves proibidas, limites, higiene de texto e mapeamento 6.6 | `shared/src/synapseProposals.ts` | Testes: chave proibida em nível profundo, arquivo grande, caractere bidirecional, `bundleHash` desconhecido, outro projeto, `runId` repetido, combinação recusada por `normalizeExecution` |
| 8 | Tabela `synapse_proposals` e funções `inspectProposalsJson`, `importProposals`, `listProposals`, `decideProposal` | backend + migração | Importação em transação única. Nenhuma tabela de trabalho alterada na importação |
| 9 | Campos de origem `origin` e `originProposalId` em `FindingRecord` e `ChecklistExecution`, com `SNAPSHOT_SCHEMA_VERSION` 1.2 e importador atualizado | shared + backend | Backup antigo ainda importa |
| 10 | Fila de revisão: selos, comparação lado a lado, aceitar pelo formulário existente, rejeitar com motivo | frontend | Nenhum `v-html`. Proposta pendente fora de todos os relatórios |
| 11 | Registro de auditoria só de inclusão para exportação, importação e decisão | backend + migração | Sem função de alteração ou exclusão do registro |
| 12 | Publicação dos esquemas JSON em `docs/integration/schemas/` no build | scripts | Gerados de forma determinística |
| 13 | Spike S07 com o escopo da seção 7.6 | `spikes/` | Resultados em `docs/validation/`, com atualização da seção 7 |

Os itens 1 a 6 entregam a exportação sozinha, útil mesmo antes de o SYNAPSE gravar propostas.

**Situação em 11/12/2026 (versão 0.2.0 do plugin).** Itens 2 a 6 implementados, com os padrões propostos na seção 10: troca em `4-Analysis/eht/`, `allowPrivate` confirmado a cada exportação, curinga sem domínio raiz expandido para os hosts já vistos, vulnerabilidades fora do bundle e todas as evidências marcadas. O item 1 não virou spike separado: a primeira exportação real no Windows faz esse papel. Se a gravação na pasta do engagement falhar, o plugin grava em `<sdk.meta.path()>/exports/synapse/` e mostra o caminho para cópia manual. Itens 7 a 13 ficam para depois de o SYNAPSE gravar propostas.

**Situação em 14/12/2026 (versão 0.4.0 do plugin).** Item 13 feito pelo SYNAPSE (seção 7.7). A operação direta (seção 11) substitui, por ora, os itens 8 a 11: o SYNAPSE grava no trabalho, marcado como não revisado, e o auditor revisa na própria checklist e nas vulnerabilidades. O validador de propostas continua no plugin e volta a ser usado se a operação direta não servir.

**Situação em 14/12/2026 (versão 0.3.0 do plugin).** Item 7 pronto como função pura `validateProposalsFile`, ainda sem tela. Item 12 pronto como comando `npm run synapse:fixtures`, fora do build. Itens 8 a 11 e 13 pendentes.

---

## 10. Pontos em aberto para decisão do responsável

1. **Local da troca.** Proposta: `4-Analysis/eht/`, para respeitar a regra de raiz limpa do SYNAPSE. A alternativa seria uma pasta `eht/` na raiz, o que exige mudança na regra do SYNAPSE.
2. **`allowPrivate`.** Proposta: derivado dos hosts e confirmado pelo auditor a cada exportação. A alternativa é um campo fixo no cadastro do alvo.
3. **Curinga sem domínio raiz.** Proposta: expandir para os hosts já vistos. Isso deixa de fora subdomínios ainda não observados até o SYNAPSE aceitar curinga só de subdomínios.
4. **Vulnerabilidades no bundle.** Decidido na 1.1: resumo opcional (seção 5.11), desmarcado por padrão. Na 1.0 ficavam fora. O resumo ajuda o SYNAPSE a não propor duplicadas; deixá-lo desmarcado evita levar mais dado para o ambiente de IA sem decisão do auditor.
5. **Seleção de evidências.** Proposta: todas marcadas por padrão. A alternativa conservadora é nenhuma marcada.
6. **`violacao-observada`.** Proposta: tratar como `inconclusive`, porque não houve reprodução. Pode ser tratada como `issue_found` se a metodologia do banco aceitar observação única.
7. **Proposta baseada em bundle desconhecido.** Proposta: recusar. Se o banco local do plugin for perdido, propostas antigas deixam de importar.
8. **Retenção.** O plugin não apaga bundles. Quanto tempo bundles e propostas ficam na pasta do engagement é decisão de política do banco.
9. **Nome dos arquivos.** Proposta: nomes de arquivo em português sem acento e chaves JSON em inglês, iguais ao modelo do plugin.

---

## 11. Operação direta (2.0)

Na operação direta, o SYNAPSE grava no trabalho do plugin durante a investigação, em vez de deixar propostas num arquivo. O auditor continua dono do resultado. Tudo o que o SYNAPSE grava fica marcado como dele e como não revisado. O auditor revisa na própria checklist e nas vulnerabilidades, e pode desfazer cada alteração na aba SYNAPSE do plugin.

As regras abaixo vêm da conversa com o responsável em 14/12/2026:

| Regra | Como o plugin aplica |
|---|---|
| O SYNAPSE não apaga nada | Nenhuma função `agent_*` apaga registro. Desfazer é ação do auditor na tela |
| O SYNAPSE não confirma vulnerabilidade | Vulnerabilidade nasce `Rascunho`. Nenhuma função muda `status`, `auditIssueRef` nem a nota do analista. Vulnerabilidade fora de `Rascunho` não muda pelo SYNAPSE, nem com autorização |
| O SYNAPSE não amplia o próprio escopo sozinho | Marcar endpoint como `authorized` sempre exige `overwriteConsent`, porque o host entra no `allowHosts` do próximo bundle |
| O que o auditor preencheu não muda sem ele | Registro do auditor, ou do SYNAPSE já revisado, só muda com `overwriteConsent`. Sem ele, a resposta é `needs_consent` |
| Item do SYNAPSE fica marcado e pendente | `agentOrigin: "synapse"` e `reviewState: "pending"`. Salvar pela tela ou marcar como revisado vira `reviewed` |
| Tudo fica registrado | Cada pedido, atendido ou recusado, vira uma linha só de inclusão na tabela `agent_changes`, com o valor de antes e o de depois |
| O auditor liga por projeto | "Permitir que o SYNAPSE altere este projeto", na aba SYNAPSE. Desligado por padrão. Desligado, toda escrita volta `refused` |

A chave por projeto e a marca de origem não são controle de acesso. Quem tem o token do Caido chama qualquer função do plugin (seções 7.3 e 7.7). Elas evitam engano: gravar no projeto errado, confundir trabalho do SYNAPSE com trabalho do auditor, entregar relatório com item que ninguém conferiu.

### 11.1 Como chamar

1. A cada sessão, consulte o GraphQL `pluginPackages { id manifestId plugins { __typename id manifestId enabled } }`. Use o `id` do item `PluginBackend` cujo pacote tem `manifestId` `eht-workbench`. Recuse seguir se `enabled` for `false`.
2. `POST <base>/plugin/backend/<pluginId>/function`, cabeçalho `Authorization: Bearer <access token>`, corpo `{"name":"<função>","args":["<argumento em JSON, como texto>"]}`. Toda função `agent_*` recebe um único argumento, um objeto.
3. Leia o corpo, não o status HTTP (seção 7.7, S2):
   - `{"kind":"error",...}`: falha do Caido, como função inexistente;
   - `{"kind":"success","returns":"<texto>"}`: decodifique `returns`. Ele traz `{"kind":"Ok","value":...}` ou `{"kind":"Error","error":"<mensagem>"}`.
   - Esse envelope é do Caido, não do plugin. O formato acima foi verificado no Caido 0.60.0 (S07 e S08). O tipo oficial do cliente do Caido é `returns?: string | null`: o campo pode faltar ou vir nulo. No Caido 0.58.3 homologado no banco, a Bridge recusou o envelope de sucesso em 23/12/2026, e o formato real ainda não foi lido. Desde então, a Bridge aceita as variações mais prováveis e, para qualquer outra, informa só a forma do corpo.
4. `Error` significa pedido mal formado, projeto errado ou falha de gravação. Nada foi gravado. Não repita sem corrigir.

### 11.2 Envelope comum das funções de escrita

| Campo | Tipo | Regra |
|---|---|---|
| `contractVersion` | literal `"2.0"` | |
| `caidoProjectId` | string | Tem de ser o projeto ativo do Caido, na chegada e de novo dentro da fila de gravação. Se o projeto mudar no meio, `Error` e nada é gravado |
| `runId` | string | Formato `syn-AAAAMMDD-HHMMSS-xxxxxx`, como nas propostas |
| `investigationId` | string ≤ 200 | Letras, números e `._:/-`. Liga a alteração ao registro de investigação do SYNAPSE |
| `idempotencyKey` | UUID v4 em minúsculas | Uma por pedido. Repetir a mesma chave com o mesmo pedido devolve o resultado guardado, sem gravar de novo. A mesma chave com outra função ou outro conteúdo volta `Error` |
| `activeTrafficUsed` | boolean | Se o pedido depende de tráfego ativo |
| `rationale` | string, 1 a 8.000 | Por que o SYNAPSE grava isto. Aparece para o auditor no histórico |
| `overwriteConsent` | objeto, opcional | `{ consentId, grantedAt, operatorWords }`. Só quando o operador autorizou substituir algo do auditor (seção 11.5) |

Valem as defesas do arquivo de propostas: objeto estrito (campo desconhecido recusa o pedido), chaves proibidas da seção 6.7 em qualquer nível, profundidade até 64 e a limpeza de texto da seção 6.11 antes do esquema. Os esquemas JSON estão em `docs/integration/schemas/agente-*.schema.json`.

### 11.3 Funções

| Função | Argumento além do envelope | O que faz |
|---|---|---|
| `agent_getState` | só `contractVersion` e `caidoProjectId` | Devolve o estado do trabalho para o SYNAPSE decidir o próximo passo. Não grava |
| `agent_setChecklistResult` | `item`, `limitations?`, `evidenceNotes?`, `evidenceIds?`, `caidoRequestIds?` | Grava o resultado de um item da checklist |
| `agent_saveFindingDraft` | `findingId?`, `finding` | Cria um rascunho de vulnerabilidade ou atualiza um existente |
| `agent_addEvidence` | `evidence` | Inclui uma evidência, capturada do histórico do Caido ou a partir de texto |
| `agent_addEndpoint` | `endpoint` | Inclui um endpoint no inventário |
| `agent_setEndpointScope` | `endpointId`, `scopeClass` | Muda a classificação de escopo de um endpoint |

**`agent_getState`.** Devolve `contractVersion`, `pluginVersion`, `caidoProjectId`, `caidoProjectName`, `agentEnabled`, `engagement` (sistema, modalidade, checklists, perfis e escopo declarado), `checklist` (um item por cenário das checklists escolhidas, com situação, campos de execução, `owner` e evidências ligadas), `findings` (sem descrição, impacto, recomendação, nota do analista nem referência do apontamento), `evidences` (sem texto), `endpoints` (até 5.000, com `endpointsTruncated`). `owner` vale `none`, `agent` (do SYNAPSE, ainda não revisado) ou `auditor`.

**`agent_setChecklistResult`.** `item` tem o mesmo formato do `payload` de `checklist_result` (seção 6.5): `catalogItemId`, `suggestedApplicability`, `investigation` e `justification`. O plugin deriva execução e resultado pela tabela 6.6, com as mesmas exigências. `caidoRequestIds` precisa existir no histórico do projeto e é obrigatório nas classificações de violação confirmada. `evidenceIds` são evidências do plugin, que viram o vínculo do item. `evidenceNotes` vai para a coluna "Evidência / Observações" da planilha. O item precisa estar nas checklists do cadastro.

**`agent_saveFindingDraft`.** `finding` tem `title` (até 200), `description`, `impact`, `recommendation` (até 8.000 cada), `suggestedCriticality` (`Crítica`, `Alta`, `Média`, `Baixa` ou `Informativa`), `owaspClassification?` (um item da lista do plugin), `cwe?` (`CWE-n`), `cvssVector?` (só `CVSS:3.1/`; o plugin calcula a nota), `affectedAssets?` (até 2.000), `linkedCatalogItemIds?` e `evidenceIds` (ao menos uma evidência do projeto). Sem `findingId`, cria a vulnerabilidade com o próximo número, `Rascunho` e criticidade sugerida. Com `findingId`, atualiza: campo opcional omitido mantém o valor atual, e `""` apaga. Status, referência do apontamento e nota do analista nunca mudam por aqui. A criticidade continua sendo decisão do auditor; a tela avisa quando ela não bate com a nota CVSS.

**`agent_addEvidence`.** `evidence` tem duas formas:
- `{ source: "caido_request", caidoRequestId, title?, caption?, profileName? }`: o plugin lê a requisição e a resposta no histórico do Caido e sanitiza como numa captura do auditor. O SYNAPSE não envia o texto;
- `{ source: "text", textOrigin, title, text, caption?, profileName? }`: `textOrigin` é `caido_replay`, `browser` ou `other`. O texto (até 64.000) passa pelo sanitizador como texto bruto.

`profileName`, quando houver, é um perfil do cadastro. A evidência fica marcada como do SYNAPSE. A resposta traz o ID em `targetId`.

**`agent_addEndpoint`.** `endpoint` tem `scheme`, `host`, `port?`, `method`, `path`, `observedVia` e `caidoRequestId?`, com as regras de `new_endpoint` (seção 6.5). Endpoint já cadastrado volta `unchanged`. Endpoint novo segue o escopo declarado: host coberto vira `authorized`, o resto fica `pending`. Visto só em documentação ou JavaScript entra com zero ocorrências.

**`agent_setEndpointScope`.** `scopeClass` é `authorized`, `dependency`, `excluded` ou `pending`. Endpoint `pending` vai direto para `dependency` ou `excluded`, que só estreitam. Para `authorized`, sempre com `overwriteConsent`. Classificação já feita, à mão ou pelo escopo declarado, só muda com `overwriteConsent`.

### 11.4 Resposta das funções de escrita

`{"kind":"Ok","value":{ status, changeId, targetId, message, current? }}`:

| `status` | Significado |
|---|---|
| `applied` | Gravado, marcado como do SYNAPSE e não revisado |
| `unchanged` | Nada a mudar, como endpoint já cadastrado. Registrado |
| `replayed` | A `idempotencyKey` já foi usada. Nada foi gravado de novo. `changeId` é o do pedido original |
| `refused` | Recusado por regra: SYNAPSE desligado no projeto, item fora das checklists, evidência inexistente, combinação recusada pela tabela 6.6. `message` diz o motivo. Registrado |
| `needs_consent` | O registro é do auditor, ou a mudança amplia o escopo. `current` traz o valor atual, sem nota do analista nem referência do apontamento. Registrado. Nada mudou |

Recusa por regra volta como `Ok` com `status`, para o SYNAPSE decidir pelo campo e não pelo texto. Repetir a mesma `idempotencyKey` com o mesmo pedido devolve `refused` ou `needs_consent` de novo, com o mesmo `current`. Depois de corrigir ou de obter a autorização, use uma chave nova.

### 11.5 Autorização para substituir trabalho do auditor

1. A função volta `needs_consent` com `current`.
2. O SYNAPSE mostra ao operador o que o auditor preencheu e o que pretende gravar, lado a lado, e pergunta.
3. Se o operador concordar, o SYNAPSE repete o pedido com uma `idempotencyKey` nova e `overwriteConsent`: `consentId` (ID da aprovação no SYNAPSE), `grantedAt` (data e hora em UTC) e `operatorWords` (as palavras do operador, até 500 caracteres).
4. O plugin grava. O registro guarda a autorização junto do valor de antes. O item volta a não revisado.

O plugin não confere a conversa. A autorização vale como registro do que o operador disse, não como prova.

### 11.6 Revisão e desfazer, do lado do auditor

- A checklist e as vulnerabilidades mostram a marca SYNAPSE e "Não revisado". O filtro "Quem preencheu" separa os itens.
- Salvar pela tela conta como revisão. Há também "Marcar como revisado" no formulário e "Marcar todos como revisados" na aba SYNAPSE, com confirmação. As duas marcam só a versão que estava na tela; se o SYNAPSE gravou depois, o item continua não revisado.
- Se o SYNAPSE gravar um item que o auditor está editando, o formulário avisa antes de a versão do auditor substituir a gravada.
- A conferência pré-entrega, na aba Exportar, avisa quantos itens e vulnerabilidades do SYNAPSE seguem sem revisão.
- A aba SYNAPSE lista o registro com data, alvo, o que mudou, motivo, investigação, autorização e situação. Desfazer volta o valor anterior e grava uma linha nova. Só funciona se o registro ainda está como o SYNAPSE deixou, e não desfaz vulnerabilidade marcada nos Findings do Caido depois da alteração. Rascunho criado pelo SYNAPSE, ao ser desfeito, é removido. Evidência só é removida sem vínculo.
- O backup JSON leva as marcas de origem e revisão. O registro de alterações fica só no banco do plugin.

### 11.7 O que o SYNAPSE precisa garantir

1. Chamar só as seis funções desta seção, por operações fixas na Bridge, uma por função, nunca uma chamada genérica a `/plugin/backend/*`.
2. Conferir `caidoProjectId` com o projeto do engagement antes de cada chamada.
3. Gerar uma `idempotencyKey` nova por pedido e guardar a resposta na investigação.
4. Nunca enviar `overwriteConsent` sem a resposta do operador na conversa.
5. Tratar `refused` e `needs_consent` como fim daquele pedido, sem insistir com variações.
6. Registrar na investigação o `changeId` de cada gravação, para o auditor cruzar o histórico dos dois lados.
