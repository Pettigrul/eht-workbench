# R10 — Inspeção Real do SYNAPSE e Arquitetura de Integração

**Fontes inspecionadas diretamente:** `Harness/SYNAPSE` @ `6daf397` (`README.md`, `AGENTS.md`, `SKILL.md`, `manifest-h0.json`, `tools/workspace/engagement.mjs`, `whitebox-guard.mjs`, `whitebox-guard-hook.mjs`, `tools/web-runtime/{bridge,caido,caido-active,caido-monitor,caido-copilot,caido-workflow,investigation-record,scope,evidence}.mjs`, `tools/modes/mode.mjs`, `tools/activation/activate.mjs`, `tools/preflight/*`, `docs/architecture-review/42..51`) + comparativo `drift`, `caido-mcp`, `pi-caido`, `caido-ai-driven`.

---

## 1. Diagnóstico Real do Código do SYNAPSE (`INSPECIONADO NO CÓDIGO`)

### 1.1 O que o SYNAPSE realmente faz hoje
- **Stack:** Node.js ≥ 22 (ESM puro, **zero dependências npm** no núcleo `workspace`/`preflight`/`modes`/`activation`; única dependência opcional `playwright-core@1.64.1` em `tools/web-runtime` usando browser já instalado).
- **Workspace e Engagement (`tools/workspace/engagement.mjs`):**
  - Isola engagements em `SA_ENGAGEMENT_ROOT` com manifesto `.engagement.json` (`WORKSPACE_SCHEMA = 1`), modalidades `blackbox | graybox | whitebox`, binding Caido (`manifest.caido = { projectId, projectName }`, recusando revínculo silencioso sem `force: true`), 9 buckets (`1-Reports`..`9-Trashcan`), 9 docs operacionais (`scope.md`, `ccSurface.md`, `ccLeads.md`, etc.), estado em `.hackbot/` e evidências confinadas em `evidence/` (`confineWithin`).
- **Integração Caido existente (`tools/web-runtime/{caido,caido-active,bridge}.mjs`):**
  - **Não usa `@caido/sdk-client`** — chama `<baseUrl>/graphql` diretamente via `fetch` nativo com `Authorization: Bearer <token>`.
  - 10 operações read-only (`caido.health`, `projects`, `history`, `request`, `findings.list/get`, `replay.sessions/entry`, `automate.sessions/session`) + 2 ativas (`caido.replay.run`, `caido.findings.create`).
  - **Atenção:** `caido.history` e `caido.request` **não filtram out-of-scope** — apenas anotam `inScope: true|false` (decisão em `doc 42`), enquanto `findings`/`replay.entry`/`automate` filtram via `validateTarget`.
  - **Não existe `selectProject`:** `_caidoAssoc()` (`bridge.mjs:248-256`) apenas consulta `currentProject()` e bloqueia (`caido-project-mismatch`) se divergir.
  - **`InvestigationRecord` (`investigation-record.mjs`):** estrutura madura com `hypothesis`, `kbTechnique`, `historyEvidence`, `approval`, `caidoResult`, `status` e `observeEnvelope()` que impede o agente de forjar sucesso quando uma operação foi bloqueada.
- **Status real de validação dos runtimes (`DOCUMENTADO` + `INSPECIONADO NO CÓDIGO`):**
  - **Pi Agent:** único com adapter stateful da Bridge (`tools/web-runtime/adapters/pi/extension-pi.mjs`). Validado em lab sintético Linux (11–13/14 em passadas completas, instável em prompts compostos); Caido ao vivo, alvo real e Windows = **NÃO EXECUTADO**.
  - **Antigravity (`agy`):** **sem adapter stateful** (apenas CLI stateless limitado a `http.*`). Descoberta de skills validada, mas cenários 3–11 headless **BLOCKED**; Caido/alvo real/Windows = **NÃO EXECUTADO**.
  - **Claude Code:** validado em Linux/Omarchy (bootstrap + Caido read-only ao vivo em lab); sem adapter nativo de Bridge; Windows / alvo real ponta-a-ponta = **NÃO EXECUTADO**.

### 1.2 Lacunas Reais, Bugs e Discrepâncias Doc vs Código Encontradas (`INSPECIONADO NO CÓDIGO`)
1. **Shell genérico contorna toda a Bridge (Confirmado em `AGENTS.md:8`):** Scope Guard, Execution Context, Approval Gate e `env-loader` **NÃO são sandbox**. O agente via `bash`/shell pode ler `.env` (`CAIDO_TOKEN`), editar `SECAUDIT_BRIDGE_CONTEXTS` ou contatar qualquer host diretamente.
2. **Whitebox Guard contornável e case-sensitive no Windows (`whitebox-guard.mjs:29-30`, `whitebox-guard-hook.mjs:4`):** hook não é auto-instalado, checa string simples `"Whitebox/"`, e `first === "Whitebox"` falha em NTFS case-insensitive (`whitebox/`).
3. **`validateScope()` (`engagement.mjs:83-95`) não parseia hosts:** checa apenas regex `/^#\s+Scope\b/` e `/^##\s+In Scope\b/`; o operador precisa copiar hosts manualmente para `SECAUDIT_BRIDGE_CONTEXTS`.
4. **Scope Guard sem DNS (`scope.mjs:3`):** vulnerável a DNS rebinding / host autorizado resolvendo para `127.0.0.1` / RFC1918 / link-local; `bridge.mjs` também descarta esquema/porta/path ao sintetizar `` `https://${host}/` ``.
5. **Approval Gate da Bridge não é single-use (`bridge.mjs:233-235`):** `{ op: "caido.replay.run", url: null }` aprova todas as chamadas (até `maxActiveCaidoOps=20`), contradizendo `policies/authorization-gate.md` Rule 2.
6. **`InvestigationRecord` via Bridge fica apenas em memória (`bridge.mjs:225-231`):** instancia o record sem `statePath`, nunca persistindo em `.hackbot/investigation-record.json` salvo se injetado externamente.
7. **TOCTOU em `_caidoAssoc()` (`bridge.mjs:248-256`):** checa `currentProject()` em uma chamada GraphQL e executa a operação na seguinte.
8. **Compatibilidade Windows quebrada em `activate.mjs:258`:** usa `fs.symlinkSync` sem `"junction"` nem fallback de cópia (`EPERM` em Windows corporativo sem Developer Mode); `bootstrap.bat:32` usa `setx CAIDO_TOKEN` (persiste token em claro no Registro do Windows!); e `CAIDO_TOKEN` é chamado de "PAT" quando GraphQL local espera session `accessToken`.
9. **Contradição de Autopilot:** `README.md:160`, `SKILL.md:61-65` e `.config.example:45-49` contradizem `mode.mjs:27-39` e `policies/authorization-gate.md:129-149` (além de `mode.mjs` nunca ser lido pela `CapabilityBridge` — é apenas instrução de prompt!).

---

## 2. Crosswalk: SYNAPSE ↔ EHT Workbench (Sem Duplicar Workspaces)

| Conceito | SYNAPSE (`Harness/SYNAPSE`) | EHT Workbench (Plugin Caido) | Autoridade (Single Source of Truth) | Direção de Sincronização |
|---|---|---|---|---|
| **Engagement / Escopo Formal** | `.engagement.json` + `scope.md` | `engagements` + `scope_rules` (SQLite) | **EHT Workbench** (durante EHT institucional) | EHT → SYNAPSE (export de snapshot/contexto) |
| **Vínculo Projeto Caido** | `manifest.caido.projectId` | `engagements.caido_project_id` | **EHT Workbench** (validado em ambos os lados) | EHT → SYNAPSE (ID idêntico) |
| **Superfície / Endpoints** | `ccSurface.md` (texto livre) | `endpoints` (SQLite estruturado) | **EHT Workbench** | EHT → SYNAPSE (`endpoints.jsonl` sanitizado) |
| **Checklist OWASP WSTG** | *Inexistente* (apenas `toDoList.md` / KB) | `test_executions` (WSTG v4.2) | **EHT Workbench** | EHT → SYNAPSE (leitura) / SYNAPSE → EHT (**apenas propostas**) |
| **Base de Conhecimento (KB 127 entradas)** | `skills/` + `references/pattern-index.md` | Apenas `synapse_kb_ref` (referência textual) | **SYNAPSE** (**nunca duplicar KB no plugin!**) | Referência por ID |
| **Investigação / Hipótese** | `InvestigationRecord` + `ccLeads.md` | `investigations` / notas em `test_executions` | **SYNAPSE** gera rascunho; **EHT** consolida oficial | Bidirecional controlado via `Proposal` |
| **Evidência Oficial / Sanitização** | `evidence/` + `evidence.mjs` | `evidences` (`raw`/`sanitized`/`ai_safe`) | **EHT Workbench** (custódia institucional) | EHT → SYNAPSE (apenas `ai_safe`) |
| **Findings & Revisão** | `2-Findings/` / `caido.findings.create` | `findings` + `finding_instances` + `reviews` | **EHT Workbench** (veredito 100% humano) | SYNAPSE → EHT (**apenas `Proposal`**, nunca aprova) |

---

## 3. Dois Modos de Integração (Progressivo e 100% Opcional)

O plugin **funciona 100% sem SYNAPSE** e o SYNAPSE **funciona 100% sem o plugin**. Nenhuma dependência do SYNAPSE entra na estação bancária sem aprovação própria.

### Modo A — Interoperabilidade Offline por Snapshot + Propostas (F3-A — Zero Dependência de Runtime Live!)
- **Funciona em qualquer ambiente autorizado**, mesmo se o SYNAPSE rodar em outra sessão/container/runtime homologado ou sem RPC live:
  1. Auditor exporta pelo plugin um **`eht-ai-bundle.zip`** (contendo apenas visão **`ai_safe`**: `engagement.json`, `endpoints.jsonl`, `checklist-summary.jsonl`, `findings-draft.jsonl`, `evidences-ai-safe/` — sem `raw`, sem cookies/tokens).
  2. Em ambiente de IA homologado pelo banco, SYNAPSE consome o bundle offline (sem acesso direto ao proxy Caido!) e gera um arquivo **`synapse-proposals.json`** (validado por schema Zod v4 / JSON Schema).
  3. Auditor importa `synapse-proposals.json` no plugin (`Export / SYNAPSE` → prévia explícita com diff). Cada item entra com `provenance = "synapse_proposal"` e `validation_state = "proposed"`.
  4. **Apenas o humano** aceita, edita ou rejeita cada proposta; idempotência garantida por `proposal_id` (UUID gerado pelo SYNAPSE).

### Modo B — Integração Ao Vivo por Domain API Estreita (F3-B — Opcional, Apenas em Runtime Autorizado)
- Exposta via `sdk.api.register(...)` no backend do plugin e consumida por `@caido/sdk-client` (`pkg.callFunction`) — ou por um adapter MCP fino **externo ao plugin** (nunca embutido/spawnado pelo Caido como faz o `drift`!).
- **Contrato de Domínio Tipado (Operações Semânticas Estreitas — ZERO shell, ZERO tráfego ativo no MVP):**
  - **Nível 0 (`Observer` — leitura minimizada):** `eht_getEngagementContext(engagementId)`, `eht_listEndpoints(engagementId, filter, cursor)`, `eht_getChecklistSummary(engagementId)`, `eht_getEvidenceAiSafe(engagementId, evidenceId)` (registra acesso em audit log!).
  - **Nível 1 (`Analyst` — propostas não vinculantes):** `eht_submitProposal(engagementId, proposalPayload)` — aceita tipos `finding_draft | test_result_suggestion | review_comment_suggestion | investigation_note`. Idempotente por `proposal_id`; **NUNCA** altera `confirmed`/`reviewed`/`approved`.
  - **Nível 2 (`Contributor` — opt-in futuro com autorização granular):** `eht_tagRequestItem(engagementId, requestId, tag, note)` — marcado explicitamente como origem `synapse`.
  - **Nível 4 (`Approver`):** **NÃO EXPOSTO** na API externa! Confirmação de vereditos, aprovação de revisão e encerramento formal são **exclusivos da UI humana local**.
- **Controles de Segurança Obrigatórios no Modo B:**
  - **Desabilitado por padrão** nas configurações do plugin (opt-in explícito por engagement).
  - Rejeita qualquer chamada cujo `engagementId` não corresponda ao `caido_project_id` ativo no Caido (resolvendo inclusive o TOCTOU dentro do próprio backend do Caido!).
  - Validação estrita de payload via **Zod v4 (`jitless: true`)** + marcação explícita de dados HTTP/HTML como dados não confiáveis (prevenção de prompt injection na camada consumidora).
  - **Contenção corporativa realista:** se o banco não autorizar Node.js/runtime agêntico na estação Windows, o sistema opera integralmente no **Modo Manual** + **Modo A (Offline em ambiente autorizado)**.
