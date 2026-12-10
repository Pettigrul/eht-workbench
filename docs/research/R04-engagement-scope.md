# R04 — Engagement, Escopo Formal, Perfis e Isolamento por Projeto

**Fontes:** `Prompt_Mestre_EHT_v2.md`, `EHT_Workbench_Estudo_Consolidado_v2.pdf`, `Harness/SYNAPSE/tools/workspace/engagement.mjs`, `Referencias/yeswecaido`, `Referencias/h1-caido`, `Referencias/caido-sdk`.

---

## 1. Separação Estrita: Autorização Formal vs Escopo Operacional Caido

Um dos erros mais graves em ferramentas de pentest é confundir o filtro de visualização do proxy (`Caido Scope`) com a autorização institucional do trabalho.

| Dimensão | Escopo Formal (Engagement / Domínio EHT) | Escopo Operacional (Caido `sdk.scopes`) |
|---|---|---|
| **Natureza** | Contrato institucional versionado (`scope_version`) vinculado ao documento/ticket de autorização. | Filtro operacional do proxy (glob allowlist/denylist por host) para reduzir ruído. |
| **Alteração** | Exige registro de nova versão com data, motivo e autoridade aprovadora; nunca reescreve silenciosamente o histórico. | Pode ser ajustado livremente pelo auditor durante a análise (ex.: focar em 1 subdomínio). |
| **Classes de Alvo** | `authorized` \| `explicitly_excluded` \| `observed_dependency` \| `noise` \| `unknown_pending` | Apenas `allowlist` e `denylist` textuais. |
| **Sincronização** | **Unidirecional assistida (EHT → Caido):** o plugin pode gerar/atualizar um Caido Scope prefixado (`eht:<slug>`) a partir das regras `authorized` e `explicitly_excluded`, com prévia explícita. | **Nunca promove automaticamente** um host observado ou adicionado no Caido para `authorized` no Escopo Formal. |

**Invariante:** *Descoberta não equivale a autorização.* Um host de terceiro observado no tráfego (CDN, IdP corporativo, gateway de pagamento, analytics) nasce como `unknown_pending` ou `observed_dependency`, nunca como `authorized`.

---

## 2. Estrutura do Engagement (Alinhada à Aba "Dados do Alvo" + SYNAPSE)

Campos essenciais do `Engagement` (sem inventar colunas corporativas não fornecidas — manter mapa de metadados extensível para quando o template XLSX real do banco for entregue):
- **Identificação:** `id` (UUID/ULID estável), `code` (código interno do trabalho/auditoria), `name`, `system_name`, `environment` (`HML` / `DEV` / `PRD-restrito` / etc.), `modality` (`blackbox` | `graybox` | `whitebox` — alinhado ao `MODALITIES` do SYNAPSE).
- **Autorização e Período:** `authorization_ref` (número de OS/chamado/documento), `start_date`, `end_date`, `objectives`, `limitations`.
- **Versões Congeladas (Reprodutibilidade):** `methodology_catalog_id` + `methodology_version` (ex.: `owasp-wstg:4.2`), `plugin_version`, `schema_version`, `scope_version`.
- **Vínculo Caido:** `caido_project_id` + `caido_project_name` (binding explícito 1:1 no MVP; recusa revínculo silencioso sem confirmação explícita — padrão `SYNAPSE/engagement.mjs:318-333`).
- **Identidades (Autor e Revisor):** `lead_auditor`, `auditors[]`, `assigned_reviewer`. **Nota de segurança (R09/R12):** em plugin local sem IdP corporativo integrado no MVP, o campo de usuário na UI sozinho **não comprova autoria criptográfica** — ver R09/R12 sobre identidade real via ambiente Windows/repositório de entrega/manifesto.
- **Perfis de Acesso (`AccessProfile`):** cadastro de papéis/perfis testados (ex.: `Anônimo`, `Cliente PF`, `Gerente Agência`, `Admin`), descrição de privilégios e **referência ao cofre corporativo (`vault_ref`)** — **PROIBIDO armazenar senhas, tokens ou cookies em texto claro no Engagement**.

---

## 3. Isolamento Forte por Projeto Caido (`INSPECIONADO NO CÓDIGO`)

Como provado em R01 e R02, `sdk.meta.db()` é **global por plugin** (causando vazamento entre projetos em `path-crawler` e `csp-auditor`), e `sdk.events.onProjectChange` **não dispara no boot**.

**Controles obrigatórios no núcleo:**
1. **Boot Determinístico:** No `init()` do backend, chamar `await sdk.projects.getCurrent()` para inicializar o `activeProjectId`.
2. **Escopo de Projeto em Toda Consulta e Escrita:** Toda tabela de domínio contém `engagement_id TEXT NOT NULL` (e `engagements` indexa `caido_project_id`). Toda chamada RPC de domínio valida que o `engagementId` solicitado corresponde ao projeto Caido ativo (ou exige contexto explícito somente-leitura para visualização histórica/revisão).
3. **Troca de Projeto Segura:** Em `sdk.events.onProjectChange(sdk, project)`:
   - Cancelar/pausar qualquer ingestão incremental em andamento do projeto anterior.
   - Atualizar o estado ativo no backend e emitir evento `eht:projectChanged` para o frontend limpar buffers em memória e carregar o engagement vinculado (ou exibir estado vazio "Nenhum engagement vinculado a este projeto").
   - Tratar explicitamente `project === null` (projeto deletado).
4. **Concorrência / Pasta de Rede:** O banco SQLite operacional reside **exclusivamente no disco local da estação** (`sdk.meta.path()`). **Nunca** abrir SQLite ativo em pasta de rede SMB multiusuário; compartilhamento com revisor ocorre exclusivamente via **Snapshot / Evidence Package imutável** (ver R09 e R11).
