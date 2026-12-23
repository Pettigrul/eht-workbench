# Estado do projeto — EHT Workbench

**Última atualização:** 23/12/2026
**Repositório privado:** `Pettigrul/eht-workbench`. Trabalho no ramo `fix/estabilizacao-p0-p1`, levado à `main` a cada versão.
**Versão do plugin:** 0.4.5 (`plugin/dist/plugin_package.zip`)
**Ambiente alvo:** Caido 0.58.3 no Windows corporativo, versão homologada no banco (o plugin também funciona no 0.60.0), instalação local do zip, sem executáveis auxiliares.

Visão geral do produto no [`README.md`](README.md). Mudanças por versão no [`CHANGELOG.md`](CHANGELOG.md). Registro detalhado de cada entrega no [`docs/WORKLOG.md`](docs/WORKLOG.md).

## 1. Onde estamos

| Etapa | Situação | Evidência |
|---|---|---|
| Pesquisa e arquitetura (R01 a R15) | Concluída. Da R15, entraram cinco ideias na 0.4.3 (seção 8 da R15) | `docs/research/`, `docs/architecture/` (propostas históricas) |
| F0, testes técnicos no Caido 0.60.0 | Validada no Windows em 10/12 | `docs/validation/SPIKE_F0_RESULTS.md` |
| 0.1.0 e 0.2.0 | Conferidas no Windows em 11/12 | `docs/roadmap/LEAN_ROADMAP.md` |
| Fases 1 a 6 do roteiro (0.3.0) | Entregues em 11 e 12/12. Aguardam uma conferência única no Windows | `docs/WORKLOG.md`, seção "Fases 3 a 6" |
| CVSS calculado e pacote de entrega ao SYNAPSE (0.3.1) | Entregues em 14/12 | `docs/WORKLOG.md` |
| Operação direta pelo SYNAPSE (0.4.0, contrato 2.0) | Entregue em 14/12. Aguarda o teste S08 do lado do SYNAPSE | `docs/integration/SYNAPSE_CONTRATO.md`, seção 11 |
| Ajustes do cadastro do alvo (0.4.1) | Entregues em 15/12 | `CHANGELOG.md` |
| Acabamento visual (0.4.2) | Feito em 21/12, revisado no Caido pelo navegador de teste | `CHANGELOG.md` |
| Evidência em cadeia, situação do teste por endpoint, Finding e cor no Caido, copiar evidência; aba Inteligência retirada (0.4.3) | Feito em 21/12. Finding, cor e cópia aguardam teste no Windows | `CHANGELOG.md` |
| Banco reparado no Windows e compatibilidade com o Caido 0.58.3 (0.4.4) | Feito em 23/12. Aguarda teste com o SYNAPSE no Windows | `CHANGELOG.md` |
| Limites conhecidos corrigidos: confirmação ao remover, nova sanitização e versão do backup, trava da sincronização, conferência de valores, aba da planilha, ambiente em branco (0.4.5) | Feito em 23/12 | `CHANGELOG.md` |
| Documentação do produto como construído | Entregue em 15/12 | `README.md`, `docs/README.md` |

Testes locais: 122 passam (`npm test`). `typecheck`, `build` e `verify` sem erro.

## 2. Decisões confirmadas na prática

1. **Caido 0.60.0 e zip local.** Funciona no Windows corporativo sem processo auxiliar, sem rede e sem CDN.
2. **SQLite local por projeto.** Arquivo `eht-workbench.sqlite` na pasta do plugin (`sdk.meta.path()`), uma conexão, WAL, com `sdk.meta.db()` como alternativa. Toda consulta filtra por `caido_project_id`. O projeto ativo vem de `sdk.projects.getCurrent()` no início e de `onProjectChange`. Oito migrações até a 0.4.3. Desde a 0.4.4, cada comando de migração roda numa chamada própria e o esquema é conferido a cada início, com reparo do que faltar.
3. **Histórico lido em páginas.** `sdk.requests.query()` em ordem crescente, por páginas, retomando de onde parou. Validado com 813 endpoints reais sem travar o Caido.
4. **Relatórios gerados no frontend.** Excel em OOXML próprio, Word com `docx` (MIT), HTML offline e ZIP com `manifest.json` e `SHA256SUMS.txt`. Excel e Word abrem limpos no Windows.
5. **zod v4 com `jitless`.** Sem `new Function`, compatível com a CSP do Caido.
6. **Gancho de resposta leve.** `onInterceptResponse` só anota o ID de arquivos JavaScript. A leitura acontece fora do gancho.
7. **SYNAPSE chama o plugin de fora do Caido.** Teste S07 aprovado em 14/12: `POST /plugin/backend/<id>/function` com token de acesso trocado a partir do PAT.
8. **README e changelog não aparecem no Caido.** O 0.60.0 só mostra esses textos para plugins da loja. O histórico fica no repositório.
9. **Plugin enxuto (21/12).** Função nova entra só se o auditor a usa em todo EHT, se serve à evidência ou ao entregável e se cabe numa tela que já existe. O que o Caido ou um plugin bom já faz fica de fora, usado ao lado. Critério e lista na seção 8 da R15.

## 3. Pendências

| Item | Com quem |
|---|---|
| Conferência no Windows das fases 1 a 6 e da 0.4.x | Responsável |
| Teste no Windows da 0.4.5 com o SYNAPSE: `agent_getState` sem erro de tabela; no registro do Caido, a linha "banco em ..." diz se o plugin usou o próprio arquivo ou o banco padrão | Responsável, com o SYNAPSE |
| Teste no Windows da 0.4.3: Finding atualizado e oculto, cor no HTTP History, botão de copiar, evidência em cadeia | Responsável |
| PS-12 e teste S08 da operação direta (relatório `RELATORIO-S08.md`) | SYNAPSE, com o responsável |
| Importação de dados do ASM e do CMDB (a aba Inteligência volta com ela) | Formato em estudo pelo responsável |
| Biblioteca de modelos de vulnerabilidade | Decidir onde guardar os modelos (R15, seção 3.4) |
| Lista de requisições da evidência em cadeia no bundle (`caidoRequestIds` no índice de evidências) | Combinar com o SYNAPSE junto com o PS-12 |
| Sugestão de texto por campo e tela de importação de propostas (itens 8 a 11 da seção 9 do contrato) | Em espera; a operação direta cobre o uso por enquanto |

Fora do plano desta etapa: matriz de autorização por perfil (o teste com outro perfil segue manual, pelo Replay) e checklist Mobile (marcada "em construção" na tela).

## 4. Como compilar e conferir

Comandos, testes e passos para publicar uma versão em [`docs/DESENVOLVIMENTO.md`](docs/DESENVOLVIMENTO.md).
