# Target Architecture — EHT Workbench (Proposta R&A, Não Aprovada)

> **Documento histórico.** Proposta escrita antes do código, na fase de pesquisa. O plugin como foi construído está em [`ARQUITETURA.md`](ARQUITETURA.md). Índice em [`docs/README.md`](../README.md).

**Status:** Proposta fundamentada em pesquisa estática (Fase R&A) — **decisão definitiva condicionada aos Technical Spikes ([`SPIKES_AND_POC_PLAN.md`](../validation/SPIKES_AND_POC_PLAN.md)) e aprovações corporativas.**  
**Restrição eliminatória:** Desenvolvimento em Omarchy (Arch Linux); operação em Windows corporativo bancário apenas sobre o Caido homologado, com **zero executáveis, serviços, servidores, sidecars ou downloads externos em runtime**.

---

## 1. Estado Atual vs Estado Alvo

- **Estado atual:** Fluxo manual retrospectivo (`Proxy → Planilha Excel de 4 abas preenchida ao final → Projeto compactado em pasta de rede → Revisão manual por outro auditor`). Alta transcrição, relações implícitas entre teste/endpoint/evidência/achado e estados ambíguos (`OK/N/A/OOS`).
- **Estado alvo:** Um **único pacote de plugin Caido full-stack autossuficiente (`plugin_package.zip`)**, 100% offline, dividido **logicamente** em 4 módulos internos (sem processos separados), preservando liberdade investigativa enquanto captura evidências e progresso da checklist OWASP WSTG v4.2 durante o teste.

---

## 2. Reconciliação Explícita com Propostas Históricas (Claude & ChatGPT)

*(Nota factual: o PDF original de 17 pp. do Claude não estava presente em `Documentos/`; suas propostas foram reconciliadas a partir do Estudo Consolidado v2 e do Prompt Mestre v2.)*

| Proposta Histórica | Origem | Veredito na Revisão 2 | Motivo Técnico / Compliance |
|---|---|---|---|
| **Renderer externo / processo auxiliar via `child_process.spawn` / DocFactory** | Claude (10/12) & ChatGPT v1 | **REJEITADO (`INCOMPATÍVEL`)** | Viola diretamente a restrição bancária (proibido executáveis/servidores/Node/Python/Chromium/LibreOffice/Pandoc na estação Windows). |
| **Armazenamento file-first (JSON/MD como fonte da verdade + SQLite como cache)** | Claude (p. 6) | **SUBSTITUÍDO** | Dois mecanismos concorrentes aumentam risco de inconsistência; **SQLite local transacional** como fonte única da verdade + **snapshots JSON/JSONL/MD determinísticos** para portabilidade/IA entrega o melhor dos dois mundos com 1 escritor único. |
| **7 PoCs do Claude (incluindo teste de `spawn`)** | Claude (p. 16) | **ADAPTADO** | Substituído por 7 Technical Spikes focados em renderização embarcada sem processos, isolamento SQLite (`maxConnections: 1`), fidelidade XLSX com template real, download offline Windows e API opcional SYNAPSE. |
| **Substituir Checklist WSTG por Matriz de Cobertura** | Discussão inicial | **REJEITADO** | A **Checklist OWASP WSTG v4.2 (97 IDs)** é obrigatória e primeira classe no MVP; a **Matriz de Cobertura** é uma vista derivada, somente leitura e complementar. |
| **Instalar plataforma externa (SysReptor, PwnDoc, Dradis, Faraday) ou MCP binário (`caido-mcp`, `drift`)** | Referências | **REJEITADO (`INCOMPATÍVEL`)** | Topologia operacional externa incompatível; reaproveitamos apenas padrões conceituais (clean-room onde houver restrição de licença). |

---

## 3. Comparação de Alternativas Internas (Todas Caido-Native)

### 3.1 Persistência Operacional

| Opção Interna | Prós | Contras / Riscos | Veredito |
|---|---|---|---|
| **A. SQLite local único escritor (`open({ maxConnections: 1, foreignKeys: true, wal: true })` em `sdk.meta.path()`) + Snapshots JSON/JSONL/MD** | ACID real, FKs nativas, consultas paginadas rápidas, zero arquivo concorrente, snapshots portáveis para revisão e IA. | Requer validação no Spike S02 se `open()` aceita `maxConnections: 1` e `foreignKeys: true` na versão Caido do banco; exige `project_id` rigoroso. | **RECOMENDADA** |
| **B. `sdk.meta.db()` default (`maxConnections: 5`)** | Zero configuração de caminho. | Pool async de 5 conexões pode intercalar `BEGIN`/`COMMIT` entre conexões; `foreignKeys` não garantido por padrão; continua global por plugin. | **CONTINGÊNCIA** (com serialização de fila em JS + `PRAGMA foreign_keys = ON`) |
| **C. Arquivos JSON em `sdk.meta.path()` (`fs/promises`, estilo `panes`/`crawler`)** | Simples de inspecionar. | Sem transações multi-entidade, sem consultas/filtros paginados eficientes em históricos grandes, risco de corrupção parcial em crash. | **REJEITADA** para domínio principal |

### 3.2 Distribuição Backend QuickJS vs Frontend Browser

| Responsabilidade | Backend (QuickJS) | Frontend (Chromium/Electron WebView) | Motivo (`INSPECIONADO NO CÓDIGO`) |
|---|---|---|---|
| Estado, SQLite, regras de negócio, isolamento de projeto, cálculo SHA-256, acesso a `sdk.requests` / `sdk.findings` / `sdk.meta.assetsPath()` | **SIM (Único Escritor)** | Não (consome via RPC tipado) | Garante invariantes e único escritor autorizado; expõe a mesma Domain API para UI e (opcionalmente) Client SDK. |
| Validação de contratos (`zod` v4 com `jitless: true`) | **SIM** | **SIM** (mesmo pacote `shared`) | Contrato único compartilhado, zero deps, zero `eval`. |
| Renderização documental (XLSX, HTML offline, ZIP, ECharts SVG, futuro DOCX) + download `Blob` | **NÃO** | **SIM (Módulo puro desacoplado da UI Vue)** | QuickJS **não tem `zlib`, `util`, `TextEncoder`/`TextDecoder` globais nem DOM/Canvas**; evita crash QuickJS `#2211`; download `Blob` validado em 7 plugins Caido. |

---

## 4. Diagramas da Arquitetura Alvo

### 4.1 Contexto e Fronteiras de Confiança (100% Offline na Estação Windows)

```mermaid
flowchart LR
    subgraph WS["Estação Windows Corporativa (Offline / Sem Executáveis Extras)"]
        AUD["Auditor EHT"] --> CAIDO["Caido Desktop Homologado"]
        subgraph PLUGIN["Plugin EHT Workbench (1 pacote ZIP local)"]
            FE["Frontend Vue 3 + PrimeVue 4\n(UI Operacional + ViewMode)"]
            REND["EHT Renderer (TS puro no Frontend)\nXLSX • HTML • JSON/MD • ZIP"]
            BE["EHT Core (Backend QuickJS)\nDomínio • Metodologia • Evidências • Zod"]
            DB[("SQLite Local\nsdk.meta.path()")]
            ASSETS[("Assets Somente-Leitura\nWSTG v4.2 + Templates")]
            FE <-->|"RPC Tipado (Result<T>)"| BE
            FE -->|"Snapshot Validado"| REND
            BE <--> DB
            BE --> ASSETS
        end
        CAIDO --- PLUGIN
        REND -->|"Blob Download"| PKG["Evidence Package ZIP\n+ Planilha XLSX 4 Abas"]
    end

    subgraph REV_ENV["Fluxo Institucional de Revisão (Pasta / Sistema do Banco)"]
        PKG -->|"Entrega Oficial"| REV["Revisor Independente\n(Outra Estação com Caido)"]
        REV -->|"review-decision.json"| AUD
    end

    subgraph AI_ENV["Ambiente IA Homologado (OPCIONAL — Fora do MVP)"]
        SYN["SYNAPSE Harness\n(Opcional, não obrigatório)"]
        PKG -.->|"Modo A: Bundle AI-safe Offline"| SYN
        SYN -.->|"Propostas JSON (Nunca Aprova)"| AUD
        SYN -.->|"Modo B (Opt-in): Client SDK / Domain API"| BE
    end
```

### 4.2 Estrutura Modular Lógica (Monorepo pnpm no Omarchy → 1 ZIP)

```text
packages/
├── shared/        # Contratos Zod v4 (jitless), tipos de domínio, DefinePluginPackageSpec, Result<T>
├── core/          # Lógica pura testável em Node/Vitest (normalização, redação, regras WSTG, quality gates)
├── backend/       # Adaptador fino Caido QuickJS (SQLite repo, sdk.requests/events/findings, RPC handlers)
├── renderer/      # Módulo TS puro sem Vue (XLSX, HTML offline, JSON/JSONL/MD, ZIP fflate, sanitização)
└── frontend/      # UI Vue 3.5 + PrimeVue 4 (@caido/primevue) + Tailwind v4 (@caido/tokens) + integração SDK
```
*(Separar `core/` e `renderer/` como módulos lógicos puros dentro do monorepo permite **testar 90% da lógica de negócio e renderização com Vitest/Playwright no Omarchy sem depender do QuickJS**, enquanto tudo compila em um único `plugin_package.zip`!)*

### 4.3 Sequência: Captura de Evidência → Exportação / Revisão

```mermaid
sequenceDiagram
    participant A as Auditor (HTTP History)
    participant FE as Frontend Plugin
    participant BE as Backend QuickJS (EHT Core)
    participant DB as SQLite Local
    participant RN as Embedded Renderer (Frontend)

    A->>FE: Menu Contextual "Capturar Evidência"
    FE->>BE: rpc.captureEvidence(projectId, requestId, testId)
    BE->>BE: Valida projectId ativo + busca sdk.requests.get(id)
    BE->>BE: Gera variante sanitized + hashes SHA-256
    BE->>DB: Transação única: salva Evidence (raw + sanitized) + vínculo N:N
    BE-->>FE: Result.ok(evidencePreview)
    A->>FE: Clica "Exportar XLSX / Evidence Package"
    FE->>BE: rpc.buildExportSnapshot(engagementId, mode="sanitized")
    BE->>DB: Lê estado + executa Quality Gates (exclui raw!)
    BE-->>FE: Snapshot JSON validado por Zod
    FE->>RN: renderXlsx / renderZip(snapshot)
    RN-->>A: Download via Blob (zero subprocessos)
```

---

## 5. Fronteira Pragmática: MVP vs Evolução Natural vs Overengineering

Esta tabela é um **guardrail deliberado** para manter o projeto útil, simples e entregável sem burocracia excessiva:

| Classificação | O que entra | Justificativa |
|---|---|---|
| **ESSENCIAL NO MVP (F1)** | • Cadastro de Engagement + Escopo formal versionado (separado do Caido Scope) + Perfis (ref. cofre)<br>• Isolamento rigoroso por `caido_project_id` em SQLite local<br>• Attack Surface incremental paginada (HTTP History + normalização conservadora + GraphQL `operationName`)<br>• Request Queue + Menu contextual + 1 ViewMode oficial "EHT" + captura de evidência materializada com redação básica e SHA-256<br>• **Checklist OWASP WSTG v4.2 integral (97 IDs)** com estados ortogonais + **Matriz de Cobertura derivada** (somente leitura)<br>• Findings estruturados (criticidade institucional separada de CVSS, instâncias, vínculos N:N, âncora opcional `sdk.findings.create`)<br>• Exportação offline determinística: **XLSX 4 abas** + **JSON/JSONL/MD** | Entrega valor imediato desde o 1º EHT no Caido, substitui o preenchimento manual retrospectivo da planilha e já preserva rastreabilidade real. |
| **EVOLUÇÃO NATURAL (F2–F4)** | • **F2:** Evidence Package ZIP (`fflate`), Relatório HTML offline (`marked` + `DOMPurify` + `echarts/core` SVG), fluxo formal de **Revisão por Snapshot** (`EDIT → REVIEW → RETURNED/APPROVED`), redação visual de screenshots via `<canvas>`, importação OpenAPI/Postman (`redocs` + `js-yaml`)<br>• **F3:** Integração **SYNAPSE** (primeiro **Modo A Offline** via bundle `ai_safe` + importação de propostas; depois **Modo B Live** via Domain API estreita se runtime autorizado)<br>• **F4:** DOCX editável (`docx` v9.16.2), Retestes estruturados, Catálogo corporativo de templates de finding, Fingerprinting passivo de tecnologias/WAF (`wafw00f` subconjunto passivo BSD-3 + regras próprias) | Agrega maturidade sobre um núcleo já validado em EHTs reais, sem atrasar a primeira entrega em meses. |
| **OVERENGINEERING (EVITAR / REJEITAR)** | • Entidade/módulo completo de `AuditIssue` separado no MVP (basta campo `audit_issue_ref` até existir modelo formal)<br>• Motor de plugins/workflows customizáveis estilo `panes`/`SysReptor ProjectType` designer dinâmico<br>• Colaboração em tempo real / CRDT / servidor centralizado / SQLite em rede<br>• Exportação PDF client-side (`pdfmake`/`jsPDF`) antes de validar se HTML `@media print` + DOCX já atendem<br>• Duplicar a KB de 127 técnicas do SYNAPSE dentro do plugin<br>• Suporte antecipado a Mobile (MASVS/MASTG), Cloud ou Infra no MVP (basta campo `platform` no schema)<br>• Tráfego ativo/scanning automatizado ou operação agêntica autônoma no MVP | Alta complexidade especulativa, custo de manutenção desproporcional ou violação de simplicidade e governança. |
