# Data Model & Contracts — EHT Workbench (Proposta R&A)

> **Documento histórico.** Proposta escrita antes do código, na fase de pesquisa. O plugin como foi construído está em [`ARQUITETURA.md`](ARQUITETURA.md). Índice em [`docs/README.md`](../README.md).

**Princípio:** Modelo relacional enxuto em **SQLite local** (único escritor no backend QuickJS), contratos tipados em **Zod v4 (`z.config({ jitless: true })`)** compartilhados entre backend/frontend/exportação (com geração nativa de JSON Schema via `z.toJSONSchema()`), evitando tabelas especulativas para recursos pós-MVP.

---

## 1. Modelo de Dados Relacional Enxuto (MVP + Seams de Evolução)

```mermaid
erDiagram
    ENGAGEMENTS ||--o{ SCOPE_RULES : defines
    ENGAGEMENTS ||--o{ ACCESS_PROFILES : uses
    ENGAGEMENTS ||--o{ ENDPOINTS : observes
    ENGAGEMENTS ||--o{ REQUEST_ITEMS : queues
    ENGAGEMENTS ||--o{ TEST_EXECUTIONS : tracks
    ENGAGEMENTS ||--o{ FINDINGS : reports
    ENGAGEMENTS ||--o{ EVIDENCES : stores
    ENGAGEMENTS ||--o{ REVISIONS : freezes
    ENGAGEMENTS ||--o{ PROPOSALS : receives

    FINDINGS ||--o{ FINDING_INSTANCES : has
    FINDING_INSTANCES }o--o| ENDPOINTS : affects
    FINDINGS }o--o{ EVIDENCES : linked_via_finding_evidences
    TEST_EXECUTIONS }o--o{ EVIDENCES : linked_via_test_evidences
    TEST_EXECUTIONS }o--o{ ENDPOINTS : linked_via_test_endpoints
    FINDINGS }o--o{ TEST_EXECUTIONS : linked_via_finding_tests
    REVISIONS ||--o{ REVIEW_COMMENTS : reviewed_by
```

### Entidades Essenciais do MVP (11 tabelas nucleares + tabelas de junção N:N)

| Tabela | Campos-Chave | Invariantes Obrigatórias |
|---|---|---|
| **`engagements`** | `id` (PK), `code`, `name`, `system_name`, `environment`, `modality` (`blackbox\|graybox\|whitebox`), `authorization_ref`, `start_date`, `end_date`, `lead_auditor`, `assigned_reviewer`, `caido_project_id` (UNIQUE NOT NULL), `caido_project_name`, `methodology_catalog_id`, `methodology_version` (ex.: `wstg-4.2`), `scope_version`, `lifecycle_status` (`EDIT\|REVIEW\|APPROVED\|CLOSED`), `extra_meta_json` (para colunas adicionais da planilha real), `created_at`, `updated_at` | 1:1 com `caido_project_id` no MVP; `methodology_version` congelada na criação; timestamps UTC ISO-8601. |
| **`scope_rules`** | `id`, `engagement_id` (FK), `scope_version`, `pattern_type` (`host\|url_prefix\|cidr\|app`), `pattern`, `classification` (`authorized\|explicitly_excluded\|observed_dependency\|noise\|unknown_pending`), `rationale`, `approved_by`, `created_at` | Alterações incrementam `scope_version`; descoberta nunca gera `authorized` automaticamente. |
| **`access_profiles`** | `id`, `engagement_id` (FK), `name`, `role_description`, `vault_ref`, `notes` | **Zero senhas/cookies/tokens armazenados**; apenas referência ao cofre (`vault_ref`). |
| **`endpoints`** | `id`, `engagement_id` (FK), `scheme`, `host`, `port`, `method`, `normalized_path`, `operation_discriminator` (GraphQL/RPC), `sample_url`, `origin_source` (`history\|replay\|automate\|openapi\|postman\|js_candidate\|manual`), `scope_class`, `is_static_noise`, `param_names_json`, `status_codes_json`, `auth_profiles_json`, `hit_count`, `example_caido_request_id`, `first_seen_at`, `last_seen_at` | Unique `(engagement_id, scheme, host, port, method, normalized_path, operation_discriminator)`; re-ingestão preserva classificações manuais. |
| **`request_items`** | `id`, `engagement_id` (FK), `caido_project_id`, `caido_request_id`, `replay_session_id?`, `endpoint_id?` (FK), `access_profile_id?` (FK), `method`, `host`, `path`, `status_code`, `queue_status` (`queued\|in_analysis\|analyzed\|archived`), `tags_json`, `notes`, `created_at` | **Ponteiro leve** (sem body raw copiado); se request sumir do Caido, UI degrada graciosamente. |
| **`test_executions`** | `id`, `engagement_id` (FK), `catalog_item_id` (ex.: `WSTG-v42-ATHZ-04`), `category_code`, `unit_type` (`app\|host\|endpoint\|flow\|role_pair`), `unit_label`, `applicability` (`to_evaluate\|applicable\|not_applicable\|out_of_scope`), `execution_status` (`not_started\|in_progress\|partial\|completed\|blocked`), `outcome` (`none\|no_issue_observed\|issue_found\|inconclusive`), `provenance` (`human\|passive_rule\|import\|synapse_proposal`), `validation_state` (`proposed\|confirmed\|reviewed`), `justification`, `limitations`, `notes`, `updated_by`, `updated_at` | `not_applicable`/`out_of_scope` exigem `justification` no Quality Gate; sugestão de IA nunca nasce `confirmed`. |
| **`findings`** | `id`, `engagement_id` (FK), `code` (`EHT-001`), `title`, `cwe_id?`, `owasp_refs_json`, `institutional_criticality`, `cvss_score?`, `cvss_vector?`, `description`, `root_cause?`, `technical_impact?`, `business_impact?`, `preconditions?`, `recommendation`, `audit_issue_ref?`, `lifecycle_status` (`hypothesis\|draft\|confirmed\|submitted\|accepted\|returned\|false_positive\|rejected`), `rejection_reason?`, `provenance`, `author`, `caido_finding_id?`, `updated_at` | Criticidade institucional separada de CVSS; `false_positive`/`rejected` nunca reabertos silenciosamente. |
| **`finding_instances`** | `id`, `engagement_id` (FK), `finding_id` (FK), `endpoint_id?` (FK), `asset_label`, `parameter?`, `access_profile_id?` (FK), `remediation_status` (`open\|fixed\|partial\|risk_accepted`) | Permite 1 Finding consolidado ↔ N ocorrências por ativo/endpoint (padrão Dradis). |
| **`evidences`** | `id`, `engagement_id` (FK), `title`, `origin_type` (`caido_http\|caido_replay\|screenshot\|file\|note`), `caido_project_id?`, `caido_request_id?`, `access_profile_id?`, `caption`, `redaction_ruleset_version`, `captured_by`, `captured_at`, `raw_blob_path?`, `raw_sha256?`, `sanitized_content_or_path`, `sanitized_sha256`, `ai_safe_sha256?`, `byte_size` | Materializada na captura (sobrevive à exclusão do histórico); `raw` nunca incluída em exports ordinários. |
| **`sync_checkpoints`** | `engagement_id` (PK), `last_cursor`, `last_request_id`, `last_synced_at`, `total_ingested` | Garante ingestão incremental idempotente sem reprocessar o histórico inteiro. |
| **`audit_log`** | `id`, `engagement_id`, `actor`, `actor_type` (`human\|synapse\|system`), `action`, `entity_type`, `entity_id`, `summary_json`, `created_at` | Append-only local para rastrear mutações críticas, leituras `ai_safe` e decisões de revisão. |

### Tabelas Adicionadas nas Fases Seguintes (Sem Inflar o MVP)
- **F2 (Revisão & Snapshots):** `revisions` (`revision_no`, `manifest_sha256`, `status`, `submitted_by`, `submitted_at`, `snapshot_json`), `review_comments` (`revision_id`, `entity_type`, `entity_id`, `field_path?`, `author`, `body`, `status: open|resolved`).
- **F3 (SYNAPSE):** `proposals` (`proposal_id` UNIQUE para idempotência, `engagement_id`, `source_runtime`, `proposal_type`, `payload_json`, `status: pending|accepted|rejected`, `decided_by`, `decided_at`), `investigations` (crosswalk opcional de `InvestigationRecord`).
- **F4 (Retestes & Tecnologia):** `retest_records`, `technology_observations`, `finding_templates`.

### Invariantes Globais de Integridade
1. **Isolamento de Engagement:** Toda chave estrangeira e tabela de junção N:N (`test_evidences`, `finding_evidences`, `finding_tests`, `test_endpoints`) exige pertencimento ao mesmo `engagement_id`.
2. **Controle de Concorrência Otimista:** Entidades editáveis carregam `version INTEGER NOT NULL DEFAULT 1` para evitar sobrescrita acidental entre abas/ações concorrentes.
3. **Migrações Versionadas:** Tabela `schema_migrations (version INTEGER PK, applied_at TEXT)` executada de forma idempotente no boot do backend.

---

## 2. Contrato de Catálogo Metodológico (WSTG v4.2 + Overlay)

```ts
// Contrato conceitual (validado em runtime por Zod v4 com jitless: true)
type MethodologyCatalog = {
  catalogId: "owasp-wstg-4.2";
  standard: "OWASP WSTG";
  version: "4.2";
  // Seam genérico para expansão pós-MVP (Mobile, Wi-Fi, Active Directory) sem refactor de banco
  platform: "web" | "api" | "mobile" | "wifi" | "ad" | string;
  sourceRef: string;                  // ex.: tag v4.2 / WSTG-Checklist_v4.2.xlsx
  license: "CC-BY-SA-4.0";
  sha256: string;
  items: Array<{
    id: string;                       // ex.: "WSTG-v42-ATHZ-04"
    owaspId: string;                  // ex.: "WSTG-ATHZ-04"
    categoryCode: string;             // INFO, CONF, IDNT, ATHN, ATHZ, SESS, INPV, ERRH, CRYP, BUSL, CLNT, APIT
    title: string;
    objectives: string[];
    // Unidades agnósticas de domínio (HTTP no MVP; SSID/host/AD object/app binário pós-MVP)
    defaultUnitType: "app" | "host" | "endpoint" | "flow" | "role_pair" | "ssid" | "ad_object" | "binary" | string;
    referenceUrl: string;
  }>;
};
```
*(Enriquecimentos institucionais — evidências mínimas, critérios de veredito, testes internos `INST-*` e mapa de status para o XLSX — vivem em um overlay separado `institutional_overlay.json`, mantendo intacto o catálogo OWASP base.)*

### 2.1 Mapeamento Estrutural Confirmado para a Planilha XLSX de 4 Abas (Sem Dados Bancários)

Confirmado visualmente a partir do layout estrutural de referência (planilha estritamente tabular, estilizada com cabeçalhos azul-marinho, AutoFilter e cores de status/criticidade — **sem gráficos nativos nem tabelas dinâmicas**, o que reduz significativamente o risco no Spike S04):

| Aba XLSX | Título / Blocos | Colunas / Campos Estruturais Confirmados |
|---|---|---|
| **1. `Dados do Alvo`** | `FICHA DE IDENTIFICACAO DO ALVO` | **Identificação do Engajamento:** `Nome do trabalho relacionado`, `Sistema/Aplicação`, `Data de inicio do teste`, `Data de conclusao do teste`, `Responsavel tecnico`, `Revisor`<br>**Dados do Host Alvo:** `Host / Ativo alvo`, `IP / Domínio`, `Ambiente`, `Observacoes`<br>**Tipo do Host / Superfície Coberta:** `Superficie`, `Aplicavel (Sim/Nao)`, `Escopo especifico`, `Observacoes`<br>**Credenciais Utilizadas em Teste:** `Perfil / Papel`, `Usuario`, `Origem da credencial`, `Nivel de privilegio` *(+ rodapé obrigatório: não registrar senhas em texto claro; referenciar cofre)* |
| **2. `Checklist Web`** | `OWASP WSTG // TESTE DE APLICACAO WEB` | **Cabeçalho (AutoFilter):** `ID` \| `Categoria / Teste` \| `Descricao objetiva` \| `Status` (`Ok` verde, `N/A`, `OOS`, etc.) \| `Evidencia / Observacoes` — agrupado por linhas de categoria WSTG v4.2 (`WSTG-INFO-01..10`, `WSTG-CONF-01..`, etc.) |
| **3. `Hosts e Endpoints`** | `INVENTARIO DE HOSTS E ENDPOINTS` | `#` \| `IP / Dominio` \| `Endpoint / URL` (formato `[METHOD] /path...`) |
| **4. `Vulnerabilidades`** | `VULNERABILIDADES IDENTIFICADAS` | `#` \| `Nome da vulnerabilidade` *(suporta prefixo opcional `Ponto NN de auditoria`)* \| `Classificacao OWASP` *(suporta Top 10:2021 e 2025)* \| `CWE` (`CWE-NNN`) \| `Criticidade` *(com preenchimento de cor: Crítica/Alta/Média/Baixa/Informativa)* \| `Descricao` \| `Endpoint / Ativo afetado` |

---

## 3. Contrato de Interoperabilidade SYNAPSE (Offline + Live Opcional)

### 3.1 Contrato de Proposta (`ProposalEnvelope` — Mesma Estrutura em Modo A Offline e Modo B Live)
```ts
type SynapseProposalEnvelope = {
  schemaVersion: "1.0";
  proposalId: string;                 // UUID — chave de idempotência
  engagementId: string;               // Deve coincidir com o engagement ativo
  caidoProjectId: string;             // Validação anti-cross-project
  source: { harness: "SYNAPSE"; runtime: string; kbTechnique?: string };
  kind: "finding_draft" | "test_result_suggestion" | "review_comment_suggestion" | "investigation_note";
  targetRef: { catalogItemId?: string; endpointId?: string; findingId?: string; caidoRequestId?: string };
  payload: Record<string, unknown>;   // Validado por discriminated union Zod por `kind`
  rationale: string;
  limitations?: string;
  createdAtUtc: string;
};
```
**Regras invioláveis do contrato:**
- Toda proposta importada ou submetida via RPC cai **exclusivamente** na fila `proposals` com `status = "pending"`.
- **Nenhuma operação da Domain API externa** aceita `confirmFinding`, `approveReview`, `closeEngagement`, `runShell` ou `sendActiveRequest`.
- Leituras expostas ao SYNAPSE entregam **somente variante `ai_safe`** (nunca `raw`), com truncamento adaptativo, cabeçalhos sensíveis mascarados e registro automático em `audit_log`.
