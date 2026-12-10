# Resultados dos Technical Spikes — Fase F0 (`VALIDADO REAL`)

**Data:** 10/12/2026  
**Ambiente validado:** Windows corporativo bancário + **Caido Desktop `0.60.0`** (instalação local de `plugin_package.zip` sem binários externos)  
**Artefato testado:** `spikes/eht-spike/dist/plugin_package.zip` (`SHA-256: 05881d240b150549f09ec1b29c848419a4a218ba755e5017d4ebbe8325ba7bf2`)

---

## Resumo de Validação Real

| Spike | Cenário | Status | Evidência Observada |
|---|---|---|---|
| **S01** | Instalação local offline de `plugin_package.zip` no Caido `0.60.0` Windows + download `Blob` + zero processos auxiliares | **`VALIDADO REAL`** | Pacote importado sem erro no Caido `0.60.0` corporativo; downloads via `Blob` concluídos sem bloqueio. |
| **S02** | SQLite local transacional (`open` / fallback), Foreign Keys, rollback atômico e isolamento entre projetos | **`VALIDADO REAL`** | Suite automatizada S02 retornou **`PASS`** em todos os 6 checks. |
| **S03** | Sync incremental paginado de superfície via `sdk.requests.query()` (sem hot-path pesado em `onInterceptResponse`) | **`VALIDADO REAL`** | Capturou **813 endpoints** em projeto real/local sem crash do QuickJS (`caido#2211` mitigado). |
| **S04** | Geração 100% embarcada no Frontend de **XLSX 4 abas** (OOXML puro via `fflate`, zero `exceljs`/polyfills) + formula-injection guard | **`VALIDADO REAL`** | Arquivo `.xlsx` baixou e abriu normalmente no Microsoft Excel do Windows sem aviso de reparo/corrupção. **Feedback:** layout precisa de polimento visual executivo no MVP. |
| **S05** | Evidence Package ZIP (`fflate`) + SHA-256 + redação pseudônima + anti-ZIP-slip | **`VALIDADO OFFLINE`** | Verificado em `verify-spike.mjs`; integração de importação/revisão entra na Fase F2. |
| **S06** | Geração embarcada de **DOCX editável** via `docx` v9.16.2 (`fflate`, MIT) | **`VALIDADO REAL`** | Arquivo `.docx` baixou e abriu normalmente e editável no Microsoft Word do Windows. **Feedback:** layout precisa de polimento visual executivo no MVP/F2. |

---

## Decisões Técnicas Destravadas para o MVP (Fase F1)

1. **Arquitetura 100% Caido-native confirmada em produção corporativa Windows** — zero necessidade de executáveis extras, Node.js, Python ou servidores.
2. **Gerador OOXML `.xlsx` puro sobre `fflate` confirmado no Excel Windows** — elimina completamente o `exceljs` (~1,2 MB estagnado + polyfills), mantendo supply chain mínima e proteção nativa contra *formula injection*.
3. **`docx` v9.16.2 confirmado no Microsoft Word Windows** — permite entrega narrativa editável offline.
4. **Ingestão paginada `sdk.requests.query()` confirmada em escala real (813 endpoints)** — padrão seguro para o Attack Surface Manager.
5. **Próximo foco obrigatório no MVP:** elevar a **UX do plugin** (5 abas limpas de trabalho, sem jargão técnico) e o **acabamento visual profissional** das saídas Excel (4 abas) e Word (`.docx`).
