# Documentação do EHT Workbench

Os documentos estão em dois grupos: o que descreve o plugin como ele é hoje e o que ficou da fase de pesquisa, antes do código. Em caso de conflito, vale o primeiro grupo.

## Como o plugin é hoje (0.4.3)

| Documento | Para quem | Conteúdo |
|---|---|---|
| [`../README.md`](../README.md) | Todos | Objetivo, recursos, instalação e uso rápido |
| [`manual/MANUAL_DE_USO.md`](manual/MANUAL_DE_USO.md) | Auditor | Uso de cada aba, comandos do Caido, evidências e problemas comuns |
| [`architecture/ARQUITETURA.md`](architecture/ARQUITETURA.md) | Quem mantém o código | Pacotes, banco, funções do backend, processos de fundo, exportação e SYNAPSE |
| [`DESENVOLVIMENTO.md`](DESENVOLVIMENTO.md) | Quem mantém o código | Ambiente, comandos, testes, regras e como publicar uma versão |
| [`integration/SYNAPSE_CONTRATO.md`](integration/SYNAPSE_CONTRATO.md) | Integração | Contrato de troca com o SYNAPSE: bundle 1.2 e operação direta 2.0 |
| [`integration/schemas/`](integration/schemas/) e [`integration/exemplos/`](integration/exemplos/) | Integração | Esquemas JSON e exemplos sintéticos gerados pelo código |
| [`integration/GUIA_IA.md`](integration/GUIA_IA.md) | Integração | Como uma IA lê o que o plugin exporta |
| [`integration/BASE_CONHECIMENTO.md`](integration/BASE_CONHECIMENTO.md) | Integração | Formato da exportação para a base de conhecimento |
| [`../CHANGELOG.md`](../CHANGELOG.md) | Todos | Mudanças de cada versão |
| [`../PROJECT_STATE.md`](../PROJECT_STATE.md) | Equipe | Estado atual, pendências e próximos passos |
| [`WORKLOG.md`](WORKLOG.md) | Equipe | Registro detalhado de cada entrega, com o que foi conferido |

## Histórico da pesquisa e das decisões

Esses documentos registram a pesquisa e as propostas de 10 e 11/12/2026, anteriores à construção. Servem para entender por que algumas decisões foram tomadas. Não descrevem o código atual.

| Documento | Conteúdo |
|---|---|
| [`EXECUTIVE_SUMMARY.md`](EXECUTIVE_SUMMARY.md) | Resumo da fase de pesquisa e arquitetura |
| [`research/`](research/RESEARCH_INDEX.md) | Frentes de pesquisa R01 a R15 e matriz de referências. A R15 (21/12) compara plugins do Caido, extensões do Burp e plataformas de pentest |
| [`architecture/TARGET_ARCHITECTURE.md`](architecture/TARGET_ARCHITECTURE.md), [`DATA_MODEL_AND_CONTRACTS.md`](architecture/DATA_MODEL_AND_CONTRACTS.md), [`KEY_DECISIONS.md`](architecture/KEY_DECISIONS.md), [`RUNTIME_COMPATIBILITY_AND_SECURITY.md`](architecture/RUNTIME_COMPATIBILITY_AND_SECURITY.md) | Arquitetura proposta antes do código |
| [`validation/`](validation/SPIKE_F0_RESULTS.md) | Plano e resultado dos testes técnicos da fase F0 no Windows |
| [`review/INDEPENDENT_REVIEW.md`](review/INDEPENDENT_REVIEW.md) | Revisão independente de 11/12 que originou a estabilização P0/P1 |
| [`roadmap/LEAN_ROADMAP.md`](roadmap/LEAN_ROADMAP.md) | Roteiro por fases e situação de cada bloco |
| [`design/`](design/) | Propostas de ícone |
