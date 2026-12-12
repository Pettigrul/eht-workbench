# Exportação para a base de conhecimento

**Formato:** `eht-base-conhecimento` versão `1.0`
**Onde:** aba Exportar, seção "Base de conhecimento"
**Código:** `plugin/packages/shared/src/knowledge.ts`

## Para que serve

Cada trabalho gera um arquivo JSON, sempre com a mesma estrutura. Os arquivos ficam numa pasta. Depois, um script ou a IA lê a pasta inteira e responde perguntas como:

- quantos trabalhos foram feitos, por sistema e por período;
- quais hosts foram testados;
- quantas vulnerabilidades por criticidade;
- quais CWE e quais classificações OWASP se repetem;
- quais vulnerabilidades voltam no mesmo sistema;
- textos de descrição, impacto e recomendação para montar a base de conhecimento.

O arquivo é diferente do backup. O backup serve para restaurar um trabalho no Caido e muda junto com o banco do plugin. Este arquivo serve para consulta e só muda com nova versão do formato.

## Cuidados

- Textos livres passam de novo pela sanitização antes de sair: título, descrição, impacto, recomendação, ativos afetados, nota do analista e evidências. A sanitização oculta tokens, segredos e dados pessoais com formato conhecido (e-mail, CPF, CNPJ, cartão). Nome de usuário em texto comum passa.
- Não saem: nomes do auditor e do revisor, cadastro de perfis de acesso e usuários de teste, perfil usado na evidência, notas dos hosts, URL de amostra dos endpoints e anotações da fila.
- A nota do analista sai, porque explica como a falha foi achada. Ela é texto livre e pode citar perfil ou usuário de teste.
- Evidências vêm desmarcadas. Quando marcadas, saem só as vinculadas a vulnerabilidades. O texto delas pode ter usuário de teste e dado de cliente na resposta. Revise antes de guardar.
- O arquivo tem dados reais do banco. Guarde na rede interna, nunca no Git.

## Estrutura

| Campo | Conteúdo |
|---|---|
| `schema`, `schemaVersion` | `eht-base-conhecimento` e `1.0` |
| `generatedAt`, `pluginVersion` | Data da exportação e versão do plugin |
| `engagement` | `id`, `workName`, `systemName`, `startDate`, `endDate`, `modality`, `classification`, `reportStatus`, `authorizationRef`, `checklists`, `methodologyVersion` |
| `hosts[]` | Hosts declarados no cadastro do alvo: `host`, `asset`, `environment` |
| `surface.endpointsTotal`, `surface.endpointsAuthorized` | Contagem de endpoints; os autorizados não contam arquivos estáticos |
| `surface.observedHosts[]` | Cada host visto: `host`, `endpoints`, `scopeClass` (`authorized` se algum endpoint dele foi autorizado) |
| `surface.authorizedEndpoints[]` | `method`, `host`, `path` normalizado e `origin` (`history`, `manual`, `openapi`, `javascript`) |
| `checklist.totals` | Quantidade por situação: `OK`, `NOK`, `N/A`, `OOS`, `Parcial`, `Pendente` |
| `checklist.items[]` | `catalogItemId`, `code`, `category`, `title`, `status` para cada item das checklists escolhidas |
| `findings[]` | `id`, `ref`, `title`, `status`, `criticality`, `owasp`, `cwe`, `cvssScore`, `cvssVector`, `description`, `impact`, `recommendation`, `affectedAssets`, `analystNote`, `checklistCodes`, `evidenceIds` |
| `evidences[]` | `id`, `title`, `caption`, `text` (requisição e resposta sanitizadas), `sha256` |

`findings[].status` traz todas as situações, inclusive Rascunho, Falso positivo e Rejeitada. Quem consulta decide o filtro. Para estatística de vulnerabilidade, o normal é contar só `Confirmada`.

## Exemplo de consulta

Recorrência de CWE em vulnerabilidades confirmadas, com Python e os arquivos numa pasta:

```python
import json, pathlib, collections

cwe = collections.Counter()
for p in pathlib.Path("base").glob("*_Base_Conhecimento_EHT.json"):
    rec = json.loads(p.read_text(encoding="utf-8"))
    for f in rec["findings"]:
        if f["status"] == "Confirmada" and f["cwe"]:
            cwe[f["cwe"]] += 1
print(cwe.most_common(10))
```

## Mudanças de formato

Campo novo entra sem mudar a versão principal. Mudança de nome ou de significado sobe a versão e fica registrada aqui.
