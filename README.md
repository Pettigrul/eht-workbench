# EHT Workbench

Plugin do Caido para executar e documentar Ethical Hacking Tests (EHT) da Auditoria Interna. O auditor cadastra o alvo, testa, registra evidências, preenche a checklist OWASP, consolida as vulnerabilidades e gera os entregáveis. Tudo isso acontece dentro do Caido, sem sair da ferramenta de teste.

**Versão atual:** 0.4.5 · **Caido homologado:** 0.58.3 no Windows, compatível com o 0.60.0 · **Pacote:** [`plugin/dist/plugin_package.zip`](plugin/dist/plugin_package.zip)

## Objetivo

Substituir o fluxo antigo, em que a planilha de quatro abas era preenchida no fim do teste a partir de anotações soltas. No EHT Workbench, cada evidência, item da checklist e vulnerabilidade é registrado no momento do teste. A ligação entre endpoint, evidência, item e vulnerabilidade fica explícita, e o relatório sai pronto para revisão.

## Recursos

| Área | O que faz |
|---|---|
| Alvo e escopo | Identificação do trabalho, hosts, superfícies e perfis de acesso. Sincroniza o escopo declarado com o Caido |
| Endpoints e fila | Lê o histórico do Caido e monta o inventário. Endpoints dos hosts declarados entram como Autorizado e os demais como Pendente. Importa OpenAPI/Swagger, marca a situação do teste em cada endpoint ("X de Y testados") e mantém a fila de requisições para análise |
| Evidências | Captura requisição e resposta com segredos ocultados (tokens, cookies, senhas, documentos pessoais). Várias requisições selecionadas viram uma evidência em cadeia, em passos. A requisição usada fica azul no HTTP History |
| JavaScript e histórico | Aponta sinks de DOM, `postMessage`, armazenamento local, rotas, parâmetros que merecem teste e mecanismos de sessão. Não guarda valores |
| Checklist OWASP | 97 itens do WSTG v4.2 em português e 10 itens complementares de API. Situação OK, NOK, N/A ou OOS, com sinais do tráfego por item |
| Vulnerabilidades | Classificação OWASP Top 10:2025 e API Top 10:2023, CWE, criticidade, CVSS 3.1 calculado pelo vetor e evidências vinculadas. O Finding marcado no Caido acompanha cada salvamento |
| Exportação | Planilha Excel de quatro abas, relatório Word editável, relatório HTML e pacote ZIP com checksums. Tudo gerado dentro do Caido |
| Replay | Abre requisições no Replay e, na barra da sessão, salva na fila ou captura evidência |
| Transporte | Exporta e importa o trabalho inteiro em um arquivo `.json`, para outro Caido ou como backup |
| SYNAPSE | Exporta um bundle para o assistente SYNAPSE e, se o auditor permitir, deixa o SYNAPSE gravar no projeto com marcação e histórico |

## Restrições do ambiente

- Roda só dentro do Caido. Não há servidor, executável, Docker, Node ou Python em uso.
- Não acessa a internet nem carrega nada de CDN.
- Os dados ficam em SQLite local, separados por projeto do Caido.
- O visual segue o Design System do banco (BV DS 3.0.0).

## Instalação

1. Baixe [`plugin/dist/plugin_package.zip`](plugin/dist/plugin_package.zip) da branch `main`.
2. Ao atualizar, use antes **Exportar > Exportar trabalho (.json)** em cada projeto e remova a versão anterior.
3. No Caido, abra **Plugins**, use **Install Package** e escolha o zip.
4. Abra **EHT Workbench** na barra lateral.

O Caido 0.60.0 não mostra README nem changelog de plugin instalado por arquivo. As mudanças de cada versão estão em [`CHANGELOG.md`](CHANGELOG.md).

## Uso rápido

1. Abra ou crie um projeto no Caido. Cada projeto guarda um trabalho.
2. **Alvo e escopo:** registre seu nome, preencha a identificação, os hosts e os perfis. Salve e use **Sincronizar escopo no Caido**.
3. **Endpoints e fila:** use **Sincronizar histórico** e, se houver documentação da API, **Importar OpenAPI**.
4. Durante o teste, clique com o botão direito numa requisição: **EHT: Salvar na fila de análise** ou **EHT: Capturar evidência sanitizada**.
5. **Checklist OWASP:** marque a situação de cada item. NOK exige justificativa.
6. **Vulnerabilidades:** registre cada achado com o vetor CVSS e as evidências.
7. **Exportar:** leia a conferência pré-entrega e gere os entregáveis.

O passo a passo completo está no [manual de uso](docs/manual/MANUAL_DE_USO.md).

## Estrutura do repositório

| Caminho | Conteúdo |
|---|---|
| `plugin/packages/shared` | Esquemas, catálogo da checklist, sanitização, escopo, leitura de JavaScript, CVSS e contratos do SYNAPSE |
| `plugin/packages/backend` | Banco SQLite, migrações, funções chamadas pela tela, leitura do histórico e integração com o SYNAPSE |
| `plugin/packages/frontend` | Telas em Vue, comandos do Caido e geradores de Excel, Word, HTML e ZIP |
| `plugin/tests`, `plugin/scripts` | Testes com dados sintéticos, verificação do pacote e gerador de exemplos do contrato |
| `docs/` | Documentação. Comece pelo [índice](docs/README.md) |
| `spikes/` | Prova de conceito da fase F0, mantida como histórico |

## Desenvolvimento

```bash
cd plugin
npm install
npm run typecheck
npm test
npm run build    # gera plugin/dist/plugin_package.zip
npm run verify   # confere catálogo, entregáveis de exemplo e o zip
```

Regras do projeto, fluxo de versão e entrega: [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md) e [AGENTS.md](AGENTS.md).

## Documentação

- [Índice da documentação](docs/README.md)
- [Manual de uso](docs/manual/MANUAL_DE_USO.md)
- [Arquitetura](docs/architecture/ARQUITETURA.md)
- [Contrato com o SYNAPSE](docs/integration/SYNAPSE_CONTRATO.md)
- [Histórico de versões](CHANGELOG.md)
- [Estado do projeto](PROJECT_STATE.md)
