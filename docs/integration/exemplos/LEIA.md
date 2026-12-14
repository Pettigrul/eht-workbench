# Exemplos sintéticos do contrato SYNAPSE

Gerados por `npm run synapse:fixtures`, em `plugin/`, com o código real do plugin. Não edite à mão: rode o comando de novo. Os testes em `plugin/tests/synapseProposals.test.ts` conferem tudo o que está aqui.

Todos os dados são inventados. Hosts `*.exemplo.test` e `*.terceiro.test`, projeto do Caido `11111111-2222-4333-8444-555555555555`.

## `engagement-sintetico/`

Pasta de engagement do SYNAPSE como o plugin a encontra e a deixa:

| Caminho | Quem grava | O que mostra |
|---|---|---|
| `.engagement.json` | SYNAPSE | Engagement associado ao projeto do Caido (`caido.projectId`) |
| `4-Analysis/eht/ultimo-bundle.json` | Plugin | Ponteiro para o bundle mais recente (contrato, seção 4.5) |
| `4-Analysis/eht/bundles/eht-20261210-160000-a1b2c3/` | Plugin | Bundle 1.1 completo, com `vulnerabilidades.json` e `sinais.json` |
| `4-Analysis/eht/propostas/syn-20261211-100000-d4e5f6.json` | SYNAPSE | Arquivo de propostas válido com os quatro tipos |

O bundle cobre os casos que mais pedem atenção de quem lê:

- endpoint excluído (`/admin`) em host autorizado, com o aviso correspondente em `escopo.json`;
- host de terceiro (`cdn.terceiro.test`) só como dependência, fora de `allowHosts`;
- endpoint de arquivo estático omitido e contado em `counts.endpointsOmittedStaticNoise`;
- endpoint achado só no JavaScript, ainda `pending`;
- evidências com requisição e resposta separadas por `--- Resposta HTTP ---`, já sanitizadas;
- uma vulnerabilidade `Confirmada` e uma `Rascunho`;
- sinais com cookie sem `HttpOnly`, JWT, CORS aberto, `innerHTML` e ouvinte de `postMessage` sem conferência de origem.

## `propostas-invalidas/`

Uma pasta por regra de recusa. O prefixo da pasta é a etapa da seção 6.9 do contrato em que o plugin para. Dentro dela, o arquivo tem o nome `<runId>.json`, como em `propostas/`, para que a conferência do nome na etapa I4 não esconda a regra do caso.

| Pasta | Por que é recusado |
|---|---|
| `I3-chave-proibida/` | Chave `status` dentro do `payload` (seção 6.7) |
| `I4-campo-desconhecido/` | Chave fora do envelope |
| `I4-trafego-incoerente/` | Proposta com `activeTrafficUsed: true` e envelope com `false` |
| `I5-outro-projeto/` | `caidoProjectId` de outro projeto |
| `I6-bundle-desconhecido/` | `bundleHash` que o plugin não exportou |
| `I8-propostas-recusadas/` | O arquivo passa, mas cinco das seis propostas são recusadas: rascunho sem evidência, anomalia sem `limitations`, classificação de validador desconhecida, N/A com bloco `investigation` e `proposalId` repetido |
