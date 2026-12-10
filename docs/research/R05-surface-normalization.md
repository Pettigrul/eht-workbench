# R05 — Attack Surface Manager, Normalização e Ingestão Incremental

**Fontes:** `Referencias/caido-sdk` (`requests.d.ts`, `enums.ts`), `Referencias/path-crawler`, `Referencias/openapi-plugin`, `Referencias/redocs`, `Referencias/js-analyzer`, `Referencias/crawler`, `Harness/SYNAPSE/tools/web-runtime/caido-monitor.mjs`, `caido/caido#2211`.

---

## 1. Estratégia de Ingestão Segura (Evitando Crash QuickJS `#2211` e OOM)

Inspeção de código e do issue `caido/caido#2211` (`QuickJS gc_decref_child assertion under heavy request load`) mostram dois perigos reais:
1. Fazer parsing pesado dentro de `onInterceptResponse` para cada requisição pode derrubar o processo backend do Caido sob carga.
2. Guardar arrays de tráfego com raw completo em RAM (`authify`) causa OOM e trava a UI.

**Pipeline Recomendado (Paginado + Cursor + Baixo Overhead):**
- **Ingestão primária (Backfill & Sync Incremental):** Acionada sob demanda ("Sincronizar Superfície") ou por polling leve configurável (ex.: a cada N segundos quando a aba está aberta), usando `sdk.requests.query().ascending("req", "id").after(cursor).first(250).execute()` (paginação em lotes pequenos, persistindo `last_cursor` e `last_request_id` na tabela `sync_checkpoints` por `engagement_id`).
- **Sinalização leve opcional (não pesada):** `onInterceptResponse` pode opcionalmente apenas incrementar um contador em memória (`pendingNewRequests++`) com early-return se `!sdk.requests.inScope(request)`, sem ler `body` nem escrever em SQLite no hot-path.
- **Reconciliação:** Como respostas tardias ou exclusões podem ocorrer (padrão visto em `SYNAPSE/caido-monitor.mjs`), a sincronização suporta re-scan explícito de janela ou backfill completo idempotente (`ON CONFLICT DO UPDATE` preservando classificações manuais).

---

## 2. Cobertura Real das Fontes de Tráfego do Caido (`INSPECIONADO NO CÓDIGO`)

No enum `Source` do Caido (`sdk-client/.../enums.ts:504-514`), existem: `INTERCEPT` (HTTP History), `REPLAY`, `AUTOMATE`, `WORKFLOW`, `PLUGIN`, `IMPORT`, `SAMPLE`.
- **Diferença crítica a validar no Spike S03:** Confirmar no Caido homologado se `sdk.requests.query()` sem filtro de `source` retorna apenas `INTERCEPT` ou também `REPLAY`/`AUTOMATE`/`IMPORT`, e qual o comportamento de `source:"replay"` / `source:"automate"` no HTTPQL.
- **Regra de honestidade métrica:** Registrar explicitamente `origin_source` (`history`, `replay`, `automate`, `openapi_import`, `postman_import`, `har_import`, `js_candidate`, `manual`). **Nunca** contar tráfego não capturado pelo proxy ou rotas extraídas de JS como endpoints observados/cobertos.

---

## 3. Normalização Conservadora de Endpoints (Sem Colapsar Operações de Negócio)

A chave lógica de um `Endpoint` combina:
`(scheme, host, port, method, normalized_path, operation_discriminator)`

**Regras conservadoras (evitando over-collapsing):**
1. **Substituir apenas segmentos claramente variáveis:**
   - UUIDs (`[0-9a-f]{8}-...`) → `{uuid}`
   - Inteiros longos ou puramente numéricos (`^\d+$`, exceto prefixos de versão `/v1/`, `/v2/`!) → `{id}`
   - Hashes hexadecimais/base64url longos (`>= 16 chars` com entropia) → `{token}`
2. **NUNCA colapsar:**
   - Versões de API (`/api/v1/` vs `/api/v2/`).
   - Ações de negócio e verbos REST (`/contracts/{id}/approve` vs `/contracts/{id}/cancel`).
   - **GraphQL:** quando path termina em `/graphql` (ou `Content-Type: application/json` com campo `operationName` / query root), extrair `operation_discriminator = "gql:" + operationType + ":" + operationName` (ou hash da query anônima). Sem isso, toda a API GraphQL vira 1 único endpoint `POST /graphql`!
   - **RPC/SOAP/JSON-RPC/Action params:** se um endpoint despacha por `SOAPAction`, header ou parâmetro `action`/`method`, permitir discriminador configurável (evolução pós-MVP se necessário).
3. **Preservação integral:** Guardar `sample_url`, conjunto de `query_param_names` / `body_param_names` (nomes, não valores sensíveis!), `content_types`, `status_codes_seen`, `auth_contexts_seen` (perfis observados), `first_seen_at`, `last_seen_at`, `hit_count` e `example_request_id`.
4. **Estágios distintos de existência (nunca misturar):**
   - `observed`: visto em tráfego HTTP real (`History` / `Replay`).
   - `declared`: importado de especificação (`OpenAPI 2.0/3.x` com `js-yaml` validado em QuickJS ou `Postman v2.1` via parser modular inspirado no `redocs` + upload `sdk.files.create`).
   - `discovered_candidate`: extraído passivamente de JS/HTML (com cap `MAX_BODY_CHARS = 2MB`, padrão `path-crawler`) — exibido como **candidato não confirmado**, não entra no denominador de "endpoints observados".
5. **Ruído estático:** Classificar ativos estáticos comuns (`.png`, `.woff2`, `.css`, `.svg`, mapas de fonte) como `noise_static` por padrão (filtráveis, não descartados silenciosamente, e excluídos do denominador padrão de cobertura funcional).

---

## 4. Métricas de Superfície e Suas Limitações Explícitas

- **Métricas úteis:**
  - `endpoints_observed_in_scope` (excluindo `noise_static`)
  - `endpoints_declared_not_observed` (quando houver OpenAPI/Postman importado — excelente indicador de lacuna de exploração!)
  - `endpoints_with_test_execution / endpoints_applicable_known`
  - Distribuição por host, método, perfil de autenticação e status de classificação de escopo (`authorized`, `observed_dependency`, `unknown_pending`).
- **Limitações que a UI e os relatórios DEVEM declarar explicitamente:**
  - O universo conhecido reflete apenas o que passou pelo proxy ou foi declarado em especificação — **não representa 100% da aplicação**.
  - Rotas administrativas, fluxos condicionais, APIs internas ou chamadas fora do proxy podem existir fora do inventário.
  - Um endpoint "observado" não significa "testado"; um endpoint "testado para ATHZ" não significa "testado para INPV".
