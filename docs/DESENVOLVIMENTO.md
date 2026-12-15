# Desenvolvimento e publicação de versões

Guia para quem mantém o código. As regras inegociáveis estão em [`AGENTS.md`](../AGENTS.md); este texto resume o dia a dia.

## Ambiente

- Node 22.6 ou superior, só na máquina de desenvolvimento, por causa de `--experimental-strip-types` e `node:sqlite` nos testes. O plugin não usa Node em execução.
- Desenvolvimento no Linux (Omarchy). Conferência final no Caido 0.60.0 do Windows corporativo.
- O Caido de laboratório para testes locais pode ser o AppImage 0.60.0.

```bash
cd plugin
npm install
```

## Comandos

| Comando | O que faz |
|---|---|
| `npm run typecheck` | `tsc` no backend e `vue-tsc` no frontend |
| `npm test` | Testes em `plugin/tests/` com `node --test`. Dados 100% sintéticos |
| `npm run build` | Gera `plugin/dist/plugin_package.zip` com `@caido-community/dev` |
| `npm run verify` | Confere o catálogo (107 itens), gera Excel, Word, HTML e ZIP de exemplo em `plugin/out/` e audita o zip do plugin |
| `npm run synapse:fixtures` | Regenera esquemas e exemplos em `docs/integration/schemas/` e `docs/integration/exemplos/` |

Rode `npm run synapse:fixtures` sempre que mudar esquema ou construtor do bundle, do arquivo de propostas ou das funções `agent_*`, e commite os arquivos gerados junto.

## Testes

| Arquivo | Cobre |
|---|---|
| `shared.test.ts` | Sanitização, escopo, OpenAPI, leitura de JavaScript, situação da checklist, coerência e conferência pré-entrega |
| `importer.test.ts` | Importação do trabalho entre projetos, migrações e transação, com SQLite em memória (`node:sqlite`) |
| `passive.test.ts`, `jsclient.test.ts`, `assist.test.ts` | Análise do histórico, leitura do JavaScript e sinais por item da checklist |
| `cvss.test.ts` | Cálculo da nota CVSS 3.1 |
| `synapse.test.ts`, `synapseFs.test.ts` | Bundle do SYNAPSE, base de conhecimento e gravação em disco |
| `synapseProposals.test.ts` | Esquemas e exemplos publicados do bundle e validador do arquivo de propostas |
| `agent.test.ts` | Operação direta do SYNAPSE, com SQLite em memória (`node:sqlite`) |

Teste novo entra no script `test` de `plugin/package.json`, que lista os arquivos um a um.

## Regras que mais pesam no código

- Nada de executável, servidor, `child_process`, rede externa ou CDN. Tudo roda dentro do Caido.
- CSS sempre sob `#plugin--eht-workbench`, porque o CSS do plugin vale para o Caido inteiro.
- `zod` com `z.config({ jitless: true })`, por causa da CSP do Caido.
- Toda consulta ao SQLite filtra por `caido_project_id`.
- Nenhum processamento pesado dentro de `onInterceptResponse` (risco `caido#2211`). O gancho só anota IDs.
- Sem truques de DOM do Caido (`MutationObserver`, `__vue_app__`, seletores `.c-*`).
- Textos em português, com voz de auditor sênior. Visual pelo BV DS 3.0.0, fontes BV Leve nos pesos 400, 500 e 700.
- Não copiar código de projetos GPL, restritivos, não comerciais ou sem licença. A lista está no `AGENTS.md`.

## Dados e Git

- Nunca commitar dados reais: nomes, e-mails, domínios internos, GUIDs, evidências.
- Nunca commitar `Referencias/`, `Harness/`, `design-system/`, `node_modules/` nem documentação institucional interna.
- `plugin/dist/plugin_package.zip` é versionado, porque é o que o auditor baixa. O resto de `plugin/dist/` e `plugin/out/` fica fora.
- A descrição e o autor em `plugin/caido.config.ts` podem ter valores locais. Ao subir versão, só a linha `version` entra no commit.
- O build copia descrição e autor de `caido.config.ts` para o `manifest.json` do zip. O zip commitado leva, portanto, os valores locais. Se não puderem sair, gere o zip com os valores do repositório.

## Como publicar uma versão

1. Troque a versão em `plugin/caido.config.ts`, nos quatro `package.json` (`plugin/` e `plugin/packages/*`) e em `PLUGIN_VERSION` (`plugin/packages/shared/src/index.ts`). O `package-lock.json` ainda registra 0.1.0; um `npm install` alinha, se quiser.
2. Escreva a entrada nova no [`CHANGELOG.md`](../CHANGELOG.md) e registre a entrega no [`WORKLOG.md`](WORKLOG.md).
3. Rode `typecheck`, `test`, `build` e `verify`. Confira que o `manifest.json` dentro do zip traz a versão nova.
4. Faça o commit no ramo de trabalho (`fix/estabilizacao-p0-p1`) com o zip recompilado.
5. Envie o ramo e leve a `main` por avanço direto (`git push origin fix/estabilizacao-p0-p1:main`).
6. No Caido, exporte o trabalho de cada projeto (**Exportar > Exportar trabalho (.json)**), remova a versão anterior e instale o zip da `main`.

O Caido 0.60.0 não mostra README nem changelog de plugin instalado por arquivo. A tela de Plugins busca esses textos na loja, pela internet, e o `README.md` que vai no zip é descartado na instalação. Por isso o histórico fica no `CHANGELOG.md` do repositório.

## Onde mexer

| Para mudar | Arquivo |
|---|---|
| Campo de cadastro ou regra de dados | `plugin/packages/shared/src/index.ts` (esquemas), `plugin/packages/backend/src/schema.ts` (migração nova, nunca editar uma antiga), leitura e gravação em `backend/src/db.ts` e `backend/src/index.ts`, `backend/src/importer.ts` e `SNAPSHOT_SCHEMA_VERSION`. Decida se o campo vai ao bundle e à base de conhecimento (`shared/src/synapse.ts`, `knowledge.ts`) e rode `npm run synapse:fixtures` |
| Tela | `plugin/packages/frontend/src/components/Tab*.vue` e `styles/index.css` |
| Relatório | `plugin/packages/frontend/src/renderer/` (`xlsx.ts`, `docx.ts`, `html.ts`, `package.ts`) |
| Itens da checklist | `plugin/packages/shared/src/catalog.json` e `catalog-ptbr.json` |
| Ocultação de segredos | `plugin/packages/shared/src/sanitize.ts` |
| Integração SYNAPSE | `shared/src/synapse*.ts`, `shared/src/agent.ts`, `backend/src/agent*.ts` e o [contrato](integration/SYNAPSE_CONTRATO.md) |

Detalhes de cada parte: [ARQUITETURA.md](architecture/ARQUITETURA.md).
