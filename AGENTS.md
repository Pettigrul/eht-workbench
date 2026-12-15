# EHT Workbench — Guia para Sessões de Desenvolvimento

Leia [`PROJECT_STATE.md`](./PROJECT_STATE.md) antes de propor ou alterar qualquer coisa.

## Regras Inegociáveis do Projeto

1. **Restrição corporativa Windows (eliminatória):** o plugin roda exclusivamente dentro do **Caido `0.60.0`** homologado no Windows. **Zero** executáveis extras, servidores auxiliares, Docker, Node/Python em runtime, `child_process`, `caido:http` (rede externa) ou CDNs.
2. **Privacidade e Git:** nunca commitar dados reais do banco (nomes, e-mails, domínios internos, GUIDs, evidências reais). Nunca commitar `Referencias/`, `Harness/`, `design-system/` ou `node_modules/` (já protegidos em `.gitignore`). Exemplos e testes devem ser 100% sintéticos.
3. **Escrita humana em português (pt-BR):** toda interface, documentação de entrega, Excel, Word e HTML deve parecer escrita por um auditor humano sênior — frases curtas, acentuação correta, voz ativa, sem termos de IA, sem exclamações, sem marketing.
4. **Design System do banco BV (`3.0.0`):**
   - Cores oficiais: Atlantic `#002BAB`, Smooth `#1953D7`, Francia `#2280EC`, Mist `#8CAEE2`, Mist 20% `#E8EFF9`, neutros (`#F2F2F2`, `#E4E4E4`, `#D0D0D0`, `#5C5C5C`, `#4F4F4F`, `#333333`) e funcionais apenas para status/criticidade (`#00672D/#E3FBE7`, `#7B4700/#F4A800/#FBF3E3`, `#A30015/#C22729/#FBF1EF`).
   - Fontes: **BV Leve Titulos** e **BV Leve Textos** (pesos `400`, `500`, `700`; nunca `600` ou `900`; nunca `Calibri`, `Poppins` ou `Aptos`).
   - Sem caixa alta em palavras inteiras (apenas siglas reais e classificação de rodapé `INTERNO`/`CONFIDENCIAL`).
   - Números tabulares (`tabular-nums`) em tabelas e contadores.
5. **Regras técnicas do Caido SDK (`0.60.0`):**
   - CSS estritamente escopado em `#plugin--eht-workbench` (CSS do plugin é global no Caido).
   - `zod` v4 sempre com `z.config({ jitless: true })` (CSP estrita).
   - SQLite sempre isolado por `caido_project_id`, semeado com `sdk.projects.getCurrent()` no boot e sincronizado via `onProjectChange`.
   - Zero hacks de DOM (`MutationObserver`, `__vue_app__`, seletores `.c-*`) e zero parsing pesado em `onInterceptResponse` (risco `caido#2211`).
6. **Licenciamento:** nunca copiar código/regras de repositórios GPL (`wappalyzer`, `whatweb`, `faraday`, `dradis`), restritivos (`sysreptor`), non-commercial (`caido-ai-driven`) ou sem `LICENSE` (`deepbug`, `h1-caido`).

## Mapa Rápido de Pastas

- `README.md` — visão do produto, instalação e uso rápido. `CHANGELOG.md` — mudanças por versão.
- `PROJECT_STATE.md` — estado vivo, validações concluídas e próximos blocos.
- `docs/README.md` — índice da documentação: o que vale hoje (manual, arquitetura, desenvolvimento, contrato SYNAPSE) e o que é histórico da pesquisa.
- `plugin/` — código-fonte do plugin real (`packages/shared`, `packages/backend`, `packages/frontend`) e pacote compilado `plugin/dist/plugin_package.zip`.
- `spikes/eht-spike/` — prova de conceito histórica da Fase F0 (validada no Windows em 10/12/2026).
- `docs/` — documentação atual (`manual/`, `architecture/ARQUITETURA.md`, `DESENVOLVIMENTO.md`, `integration/`) e estudo R&A histórico (`EXECUTIVE_SUMMARY.md`, `research/`, demais arquivos de `architecture/`, `validation/`, `roadmap/`).
