# R07 — Methodology Engine, Catálogo OWASP WSTG e Matriz de Cobertura

**Fontes inspecionadas:** `Referencias/wstg` (`49c8f96`), `Referencias/asvs` (`55c2dab`), `Referencias/owasp-top10` (`3a31f35`), `Referencias/api-security` (`33cea37`), `Referencias/cheatsheets` (`1ca2a03`), `Referencias/mastg` (`57813a2`), `Referencias/masvs` (`be0ff49`).

---

## 1. Achado Crítico de Inspeção: WSTG v4.2 vs v5.0-dev (`INSPECIONADO NO CÓDIGO`)

A inspeção direta de `Referencias/wstg` (`49c8f96`) revelou uma armadilha que teria contaminado o catálogo do MVP caso confiássemos apenas em `SOURCES.md` ou `checklists/README.md`:
- O checkout local está em `master` (**WSTG v5.0-dev**, 13 categorias, **134 IDs**, renomeou `WSTG-INPV` → `WSTG-INJT` e adicionou `WSTG-WASM`).
- `checklists/checklist.json` e `checklists/checklist.xlsx` **já foram regenerados para v5.0-dev (134 IDs)**, embora `checklists/README.md` ainda diga que `checklist.xlsx` é v4.2.
- **PORÉM**, o arquivo **`Referencias/wstg/checklists/WSTG-Checklist_v4.2.xlsx`** está presente no checkout e preserva integralmente o **baseline estável WSTG v4.2**: **12 categorias, 97 Test IDs únicos**:

| # | Código v4.2 | Categoria | Qtd. v4.2 | Ref. v5.0-dev (comparativo) |
|---|---|---|---|---|
| 1 | `WSTG-INFO` | Information Gathering | **10** (`01..10`) | 9 |
| 2 | `WSTG-CONF` | Configuration and Deployment Management | **11** (`01..11`) | 14 |
| 3 | `WSTG-IDNT` | Identity Management | **5** (`01..05`) | 5 |
| 4 | `WSTG-ATHN` | Authentication | **10** (`01..10`) | 13 |
| 5 | `WSTG-ATHZ` | Authorization | **4** (`01..04`) | 5 |
| 6 | `WSTG-SESS` | Session Management | **9** (`01..09`) | 11 |
| 7 | `WSTG-INPV` | Input Validation | **19** (`01..19`) | 25 (renomeado `WSTG-INJT`) |
| 8 | `WSTG-ERRH` | Error Handling | **2** (`01..02`) | 1 |
| 9 | `WSTG-CRYP` | Weak Cryptography | **4** (`01..04`) | 4 |
| 10 | `WSTG-BUSL` | Business Logic | **9** (`01..09`) | 11 |
| 11 | `WSTG-CLNT` | Client-side | **13** (`01..13`) | 20 |
| 12 | `WSTG-APIT` | API Testing | **1** (`01`) | 10 |
| — | *(WASM)* | *(WebAssembly — só v5.0)* | *0* | *6* |
| **Total** | | **12 categorias** | **97 IDs** | **134 IDs (13 categorias)** |

**Decisão metodológica recomendada:**
- Usar **WSTG v4.2 (97 IDs)** como catálogo padrão congelado no MVP (extraído de forma reproduzível e validada da release oficial `v4.2` / `WSTG-Checklist_v4.2.xlsx`, nunca de `master` mutável), empacotado como JSON versionado somente-leitura em `sdk.meta.assetsPath()`.
- Como **WSTG v4.2 possui apenas 1 item em `APIT` (`WSTG-APIT-01`)**, perfis de **EHT de API** podem combinar WSTG v4.2 + itens complementares da **metodologia institucional** referenciando **OWASP API Security Top 10:2023** (`API1..API10`) e **ASVS 5.0.0 V4/V8/V9/V10**, identificados com namespace próprio (ex.: `INST-API-01`), **nunca** atribuídos falsamente à OWASP WSTG.

---

## 2. Papel Distinto de Cada Referencial (Sem Misturar Taxonomias) (`INSPECIONADO NO CÓDIGO`)

| Referencial | Versão Verificada | Papel no EHT Workbench | Observação Factual |
|---|---|---|---|
| **OWASP WSTG** | `v4.2` (baseline estável) | **Checklist obrigatória de primeira classe** (programa de testes técnicos) | 12 cats, 97 IDs. Licença CC-BY-SA-4.0 (manter atribuição e aviso). |
| **OWASP ASVS** | `5.0.0` (17 caps, 345 reqs: L1=70, L2=183, L3=92) | Referencial de **requisitos verificáveis** (consulta/rastreabilidade opcional pós-MVP) | **Zero mapeamentos nativos para CWE ou WSTG no JSON 5.0.0** (`has_cwe=0, has_wstg=0`). Não inventar correspondência 1:1! |
| **OWASP Top 10** | `2025` (Final) e `2021` (Superseded) | **Taxonomia de riscos** para classificação de Findings e reporting executivo | Ambas presentes no repo; confirmar qual edição a planilha institucional do banco usa hoje. |
| **OWASP API Top 10** | `2023` (`API1..API10`) | **Taxonomia de riscos API** | Presente em `api-security/editions/2023/en/`. |
| **OWASP CheatSheetSeries** | 144 guias (`IndexASVS.md` já em ASVS 5.0) | Referência de **remediação** por link/citação | CC-BY-SA-4.0 — preferir referência/link a copiar textos extensos. |
| **CWE / CVSS 4.0** | Padrões MITRE/FIRST | Fraqueza técnica (`CWE-xxx`) e severidade técnica (separada da criticidade institucional) | Obrigatório preservar separação entre CVSS e régua de risco do banco. |
| **NIST SP 800-115 / PTES / IIA GIAS** | Documental | Ciclo de vida da auditoria, documentação, supervisão e revisão independente | Orientam workflow e Quality Gates; não são listas de testes equivalentes ao WSTG. |
| **MASVS v2 / MASTG v2** | 24 controles / 93+203 testes | Extensão futura **Mobile (pós-MVP)** | Apenas prever campo `platform: "web" | "api" | "mobile"` no schema de catálogo, sem implementar mobile no MVP. |

---

## 3. Modelo de Estados da Checklist (Evitando Falsas Interpretações)

Substituir a coluna única ambígua (`OK / NOK / N/A / OOS`) por dimensões ortogonais enxutas no núcleo, com **mapeamento explícito e configurável** na exportação para a planilha XLSX institucional:

| Dimensão | Valores Permitidos | Regra de Domínio |
|---|---|---|
| **`applicability`** | `to_evaluate` \| `applicable` \| `not_applicable` \| `out_of_scope` | `not_applicable` e `out_of_scope` **exigem `justification` não-vazia** no Quality Gate de fechamento. |
| **`execution_status`** | `not_started` \| `in_progress` \| `partial` \| `completed` \| `blocked` | `blocked` exige registro do impedimento/limitação (ex.: massa de teste indisponível, WAF bloqueou). |
| **`outcome`** | `none` \| `no_issue_observed` \| `issue_found` \| `inconclusive` | Nomear explicitamente **`no_issue_observed` ("Sem falha nas condições testadas")**, nunca "Seguro/Livre de falhas". `issue_found` exige vínculo a pelo menos 1 Finding ou explicação. |
| **`provenance`** | `human` \| `passive_rule` \| `import` \| `synapse_proposal` | Sugestões automáticas ou do SYNAPSE **nunca** entram como `confirmed` — nascem em `validation_state = "proposed"`. |
| **`validation_state`** | `proposed` \| `confirmed` \| `reviewed` | Apenas humano autorizado promove `proposed → confirmed`; revisor independente registra `reviewed` (ou devolução). |

**Mapeamento de transição para a aba `Checklist Web` do XLSX:**
- Configurável via tabela de mapeamento do template (ex.: `applicable + completed + no_issue_observed` → `OK`; `issue_found` → `Falha/Vulnerável`; `not_applicable` → `N/A`; `out_of_scope` → `OOS`; `partial`/`in_progress`/`inconclusive`/`blocked` → `Parcial/Pendente` + coluna de observação/limitação), mantendo os 5 estados completos intactos no JSON/Snapshot.

---

## 4. Checklist vs Matriz de Cobertura (Papéis Complementares)

- **Checklist OWASP WSTG (obrigatória, entrada primária):** responde *quais cenários metodológicos* foram avaliados, com qual escopo, resultado, limitações e evidências. Cada teste tem sua **unidade natural de avaliação** (`application`, `host`, `endpoint`, `flow`, `role_pair`) — ex.: `WSTG-CONF-04` (backups/arquivos antigos) é por host/app, enquanto `WSTG-ATHZ-04` (IDOR) é por recurso/operação × perfil.
- **Matriz de Cobertura (derivada, somente leitura, zero preenchimento manual duplicado):** agregação visual construída automaticamente a partir dos vínculos `(TestExecution ↔ Endpoint/Asset/Profile)`.
  - Fórmula honesta: `unidades_efetivamente_avaliadas / unidades_aplicaveis_conhecidas`, sempre acompanhada da versão do inventário e aviso de que o universo conhecido não é o universo completo.
  - Evita a explosão combinatória inútil de exigir `97 testes × 200 endpoints = 19.400 células`.

---

## 5. Governança e Atualização de Catálogos (Sem Burocracia Excessiva)

- Catálogo oficial empacotado em JSON validado por **Zod** (`catalog_id`, `standard`, `version`, `source_commit_or_tag`, `license`, `sha256`, `items[]`).
- **Imutabilidade por Engagement:** ao criar um Engagement, a versão do catálogo fica congelada; atualizar o plugin com WSTG v5.0 no futuro **nunca** altera nem migra silenciosamente trabalhos em andamento ou encerrados.
- **Customização institucional:** sobreposição limpa (`institutional_overlay.json` validado por Zod) adiciona orientações internas, evidências mínimas esperadas e testes extras (`INST-*`) sem adulterar o catálogo base OWASP.
- **Importação de catálogo:** opcional pós-MVP (via arquivo JSON validado por schema); no MVP basta embarcar WSTG v4.2 + overlay institucional versionado no próprio pacote do plugin.
