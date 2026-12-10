# Lean Roadmap & Delivery Approach — EHT Workbench

**Abordagem recomendada:** **Lean Spec-Driven Development + Vertical Slicing + Just-in-Time Specification**.  
Em vez de congelar agora centenas de páginas de especificação e um backlog exaustivo especulativo, cada fase só detalha a especificação justa-a-tempo (*Just-in-Time*) da fatia vertical que vai entregar valor ponta-a-ponta, sempre validada em laboratório antes de avançar.

> **Nota sobre estimativas:** Nenhuma estimativa histórica de estudos anteriores é tratada como compromisso de prazo. Os esforços abaixo são ordens de grandeza relativas (*T-shirt / faixas de incerteza*), a serem calibradas somente após os **Technical Spikes (F0)** e inspeção do **template XLSX real do banco**.

---

## Visão Geral das Fases (F0 → F4)

```mermaid
flowchart LR
    F0["F0: Spikes Go/No-Go\n(S01, S02, S04, S03)"] --> GATE{"Gate Corporativo\n+ Template XLSX Real"}
    GATE -->|Aprovado| F1["F1: MVP Vertical\n(EHT ponta-a-ponta + WSTG + XLSX)"]
    F1 -->|"Uso piloto controlado"| F2["F2: Evidências, Revisão\ne HTML/ZIP Offline"]
    F2 --> F3["F3: Integração SYNAPSE\n(Offline primeiro, Live opt-in)"]
    F3 --> F4["F4: Evolução Natural\n(DOCX, Retestes, Tech Passiva)"]
```

---

## F0 — Technical Spikes & Alinhamento Institucional (Pré-requisito Obrigatório)
- **Objetivo:** Retirar os 4 riscos eliminatórios antes de escrever código de produção.
- **Fatias:**
  1. Obter respostas do banco (versão/plano Caido, política de plugins locais, template XLSX real de 4 abas, régua de criticidade).
  2. Executar **Spikes S01 (Windows offline + download `Blob` + zero processos)**, **S02 (SQLite `maxConnections: 1` + isolamento)**, **S04 (XLSX real: `exceljs` vs `fflate`+XML)** e **S03 (ingestão paginada + carga)**.
- **Saída:** Decisão Go/No-Go e travamento definitivo das 7 `KEY_DECISIONS` (virando ADRs aprovados).
- **Esforço indicativo:** Curto (ordem de **1–2 semanas** de engenharia + tempo de trâmite corporativo para acesso/validação no Windows).

---

## F1 — MVP Funcional (Vertical Slices Ponta-a-Ponta)
**Critério de sucesso do MVP:** Um auditor consegue conduzir um EHT web/API completo no Caido usando o plugin, preencher a **Checklist OWASP WSTG v4.2 (97 itens)** durante a investigação, registrar endpoints, fila de requisições, findings e evidências sanitizadas, e exportar a **planilha XLSX de 4 abas + JSON** pronta para revisão — **100% offline, sem IA e sem processos externos**.

Fatias verticais sugeridas (especificadas Just-in-Time uma a uma):
1. **Slice 1.1 — Fundação & Engagement:** Monorepo (`shared`/`core`/`backend`/`renderer`/`frontend`), SQLite com migrações + `project_id` + `onProjectChange`, cadastro de Engagement, Escopo Formal versionado (sincronização assistida → `sdk.scopes`) e Perfis de Acesso (`vault_ref`).
2. **Slice 1.2 — Surface & Request Queue:** Sync incremental paginado do HTTP History (`sdk.requests.query`), normalização conservadora (incl. GraphQL `operationName`), tela Surface/Requests, menu contextual oficial (`RequestRow`/`Request`/`Response`), 1 ViewMode estático `"EHT"` e captura de evidência materializada com redação básica + SHA-256.
3. **Slice 1.3 — OWASP WSTG v4.2 + Matriz Derivada:** Catálogo WSTG v4.2 (97 IDs) em `sdk.meta.assetsPath()`, tela split-view da checklist com estados ortogonais, justificativas N/A/OOS, vínculos N:N com endpoints/evidências e aba **Coverage Matrix** derivada (somente leitura).
4. **Slice 1.4 — Findings & Export XLSX/JSON:** Cadastro de Findings + Instâncias (criticidade institucional separada de CVSS, âncora opcional `sdk.findings.create`), Quality Gates básicos, exportação offline **XLSX 4 abas** (com proteção contra formula injection) e **JSON/JSONL/MD**.

- **Incerteza principal:** Complexidade do template XLSX real do banco (fórmulas/gráficos/formatação condicional) e volume real de histórico por EHT.
- **Esforço indicativo:** Médio (**4–8 semanas** em fatias verticais testadas, sujeito à calibragem pós-F0).

---

## F2 — Engenharia de Evidências, Revisão por Snapshot e Relatório HTML/ZIP
- **Objetivo:** Substituir o projeto compactado manual na pasta de rede por um **Evidence Package ZIP autocontido** (independente de `.caidobak`) com revisão estruturada por outro auditor.
- **Entregas principais:**
  - Pacote ZIP (`fflate`) com `manifest.json`, `SHA256SUMS.txt`, evidências sanitizadas e importação segura (anti-ZIP-slip/bomb).
  - Relatório técnico **HTML 100% offline** (TS templates + `marked` + `DOMPurify` + gráficos SVG `echarts/core`).
  - Workflow de revisão (`EDIT → REVIEW → RETURNED/APPROVED`), modo Revisão (somente leitura) para importar pacote de outro auditor, comentários ancorados por registro e bloqueio de encerramento formal sem revisão.
  - Importação de specs **OpenAPI (JSON/YAML via `js-yaml`) / Postman** (`redocs` pattern com `sdk.files.create`) e redação de EXIF/áreas em screenshots via `<canvas>`.
- **Esforço indicativo:** Médio (**3–5 semanas**, condicionado ao feedback de uso real do MVP).

---

## F3 — Integração Opcional com SYNAPSE (Offline-First, Live Opt-In)
- **Pré-requisito:** **Spike S07** + aprovação do runtime/modelo de IA pelo banco.
- **F3-A (Offline — prioridade):** Exportação de bundle `ai_safe`, validação de contrato `ProposalEnvelope`, tela de revisão/aceite humano de `synapse-proposals.json` (idempotente por `proposal_id`). Funciona mesmo sem Node/SYNAPSE instalado na estação Windows do auditor!
- **F3-B (Live — opcional):** Exposição da Domain API estreita (`sdk.api.register`, Níveis 0–1, opt-in por engagement, zero shell, zero tráfego ativo, zero aprovação agêntica) para consumo por SYNAPSE em ambiente autorizado (após correção das lacunas Windows do SYNAPSE identificadas em R10).
- **Esforço indicativo:** Curto a médio (**2–4 semanas**).

---

## F4 — Evolução Natural (Sob Demanda Real dos Auditores)
Entregar apenas o que demonstrar valor prático após rodadas reais de EHT:
- **DOCX editável** via `docx` v9.16.2 (`patchDocument` / programático, caso o banco adote entrega Word automatizada).
- **Retestes estruturados** (`RetestRecord` preservando histórico de evidências originais).
- **Catálogo corporativo de templates de finding** (com referência textual `synapse_kb_ref`, sem duplicar a KB).
- **Technology Intelligence passiva** (observações de headers/CSP/cookies + subconjunto passivo BSD-3 do `wafw00f` — zero sondas ativas).
- **PDF client-side (`pdfmake`)** apenas se HTML `@media print` + DOCX não atenderem.
- **Outras modalidades (Mobile MASVS/MASTG, Wi-Fi, Active Directory / AD)** em fases pós-MVP, aproveitando o seam genérico `platform` + `unit_type` já previsto no catálogo metodológico sem reescrever o banco SQLite.

---

## Itens Explicitamente Fora do Roadmap (Anti-Overengineering)
- Processos auxiliares, servidores web, bancos em rede SMB, DocFactory, Docker, Chromium headless ou CLIs externas na estação Windows.
- Tráfego ativo automatizado / scanner ofensivo ou operação agêntica autônoma (Nível 3).
- Colaboração em tempo real estilo Google Docs/SysReptor ou designer visual de templates no plugin.
- Cópia de código/regras GPL (`wappalyzer`, `whatweb`, `faraday`, `dradis`), source-available (`sysreptor`), non-commercial (`caido-ai-driven`) ou sem licença (`deepbug`, `h1-caido`).
