# Research Index — EHT Workbench (Research & Architecture)

**Última atualização:** 2026-12-10  
**Estado da Fase:** `R&A CONCLUÍDA · F0 VALIDADA NO WINDOWS · F1 MVP v0.1.0 CONSTRUÍDA` (ver [`PROJECT_STATE.md`](../../PROJECT_STATE.md) e [`SPIKE_F0_RESULTS.md`](../validation/SPIKE_F0_RESULTS.md))  
**Mandato vigente:** [`Prompt_Mestre_EHT_v2.md`](../../Prompt_Mestre_EHT_v2.md) (Revisão 2 — Caido-native, autossuficiente, Windows corporativo)  
**Estudo consolidado:** [`EHT_Workbench_Estudo_Consolidado_v2.pdf`](../../Documentos/EHT_Workbench_Estudo_Consolidado_v2.pdf) (25 páginas, lido integralmente)

---

## 1. Inventário de Insumos Locais e Lacunas Factuais Registradas

| Insumo | Caminho / Estado | Observação factual |
|---|---|---|
| Mandato vigente | `Prompt_Mestre_EHT_v2.md` | Presente e lido integralmente (89 linhas). |
| Estudo consolidado v2 | `Documentos/EHT_Workbench_Estudo_Consolidado_v2.pdf` | Presente (25 páginas), lido integralmente. |
| PDF original da análise do Claude | **AUSENTE** em `Documentos/` e na raiz | Não existe no workspace atual; propostas históricas reconciliadas a partir do Estudo Consolidado v2 e Prompt Mestre v2. |
| Manifesto de clonagem | `Referencias/clone-manifest.csv` | 56 entradas: 54 clonadas em `Referencias/`, 1 `FAILED` (`H4ckL33/Caido-MCP-Fork` — confirmado indisponível no GitHub, apenas listado no catálogo Glama), 1 `EXISTS_NOT_MODIFIED` (`Harness/SYNAPSE`). |
| Harness SYNAPSE | `Harness/SYNAPSE/` (`6daf397`) | Inspecionado integralmente em modo somente-leitura, **não modificado**. |
| 6 bibliotecas browser extras (PDF v2 p. 23) | Não clonadas em `Referencias/` | `fflate`, `jszip`, `pdfmake`, `jsPDF`, `marked`, `DOMPurify` — verificadas via documentação/web e `package.json` de `docx`/`exceljs`. |
| Lacunas de catálogo (PDF v2 p. 25) | **VERIFICADAS** em `caido-store` | `Data Grep` (`caido-community/data-grep`, MIT) e `RetireJS Scanner` (`bensh/caido-retirejs`, MIT) confirmados em `Referencias/caido-store/plugin_packages.json`. |
| Planilha XLSX real / normas internas do banco | **NÃO FORNECIDOS** | Pendência registrada para a Fase F0 (Spike S04); nenhuma coluna ou norma interna foi inventada. |

---

## 2. Painel Final das 12 Frentes de Pesquisa

| Frente | Tema | Status | Evidência Principal | Arquivo |
|---|---|---|---|---|
| R01 | SDK, runtime e versão Caido | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + `DOCUMENTADO` | [`R01-sdk-runtime.md`](./R01-sdk-runtime.md) |
| R02 | Engenharia arquitetural das referências | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` (54 repos) | [`R02-references-architecture.md`](./R02-references-architecture.md) |
| R03 | UX e integração nativa | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + proposta | [`R03-ux-native-integration.md`](./R03-ux-native-integration.md) |
| R04 | Engagement e escopo | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + proposta | [`R04-engagement-scope.md`](./R04-engagement-scope.md) |
| R05 | Surface e normalização | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + `caido#2211` | [`R05-surface-normalization.md`](./R05-surface-normalization.md) |
| R06 | Requests e investigações | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + proposta | [`R06-requests-investigations.md`](./R06-requests-investigations.md) |
| R07 | Methodology Engine (WSTG/ASVS) | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` (v4.2 vs v5.0) | [`R07-methodology-engine.md`](./R07-methodology-engine.md) |
| R08 | Findings e tecnologias | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + licenças | [`R08-findings-technology.md`](./R08-findings-technology.md) |
| R09 | Evidence Engine e custódia | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` + proposta | [`R09-evidence-engine.md`](./R09-evidence-engine.md) |
| R10 | Integração SYNAPSE | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` (`6daf397`) | [`R10-synapse-integration.md`](./R10-synapse-integration.md) |
| R11 | Renderizador embarcado e revisão | `CONCLUÍDO` | `INSPECIONADO NO CÓDIGO` (9 libs + plugins) | [`R11-embedded-renderer-review.md`](./R11-embedded-renderer-review.md) |
| R12 | Segurança, deployment e viabilidade | `CONCLUÍDO` | Consolidação transversal + gates | [`R12-security-deployment-viability.md`](./R12-security-deployment-viability.md) |

---

## 3. Índice de Todos os Entregáveis Produzidos

- **Pesquisa e Triagem:** [`REFERENCE_MATRIX.md`](./REFERENCE_MATRIX.md), [`R01`](./R01-sdk-runtime.md)–[`R12`](./R12-security-deployment-viability.md)
- **Pesquisas posteriores:** [`R13`](./R13-features-interatividade.md) (funcionalidades, 11/12), [`R14`](./R14-checklist-assistido.md) (checklist assistido), [`R15`](./R15-plugins-caido-burp.md) (plugins do Caido, extensões do Burp e plataformas de pentest, 21/12, com anexos em `R15-anexos/`)
- **Arquitetura Enxuta:** [`TARGET_ARCHITECTURE.md`](../architecture/TARGET_ARCHITECTURE.md), [`DATA_MODEL_AND_CONTRACTS.md`](../architecture/DATA_MODEL_AND_CONTRACTS.md), [`RUNTIME_COMPATIBILITY_AND_SECURITY.md`](../architecture/RUNTIME_COMPATIBILITY_AND_SECURITY.md), [`KEY_DECISIONS.md`](../architecture/KEY_DECISIONS.md)
- **Validação & Roadmap:** [`SPIKES_AND_POC_PLAN.md`](../validation/SPIKES_AND_POC_PLAN.md), [`LEAN_ROADMAP.md`](../roadmap/LEAN_ROADMAP.md)
- **Síntese Executiva:** [`EXECUTIVE_SUMMARY.md`](../EXECUTIVE_SUMMARY.md)

---

## 4. Verificação do Gate Final de Qualidade (Checklist)

- [x] Nenhum código de terceiros executado; `Referencias/` e `Harness/SYNAPSE/` intocados.
- [x] Nenhum plugin implementado ou instalado; nenhum teste contra alvos reais.
- [x] Todas as 56 entradas do manifesto + 6 libs browser + `Data Grep`/`RetireJS` inventariadas e triadas.
- [x] Nenhuma afirmação marcada como `VALIDADO OFFLINE` ou `VALIDADO REAL` sem execução (todas corretamente classificadas como `INSPECIONADO NO CÓDIGO`, `DOCUMENTADO` ou `HIPÓTESE`/proposta).
- [x] Zero processos externos, servidores ou executáveis obrigatórios em qualquer decisão, diagrama ou critério de aceitação.
- [x] Checklist OWASP WSTG v4.2 (97 IDs) garantida como primeira classe no MVP; Matriz de Cobertura derivada/complementar.
- [x] Propostas históricas (Claude & ChatGPT) reconciliadas explicitamente; ausência do PDF original do Claude registrada com transparência.
- [x] Fronteira clara entre **MVP**, **Evolução Natural** e **Overengineering**, sem backlog exaustivo prematuro nem dezenas de ADRs.
