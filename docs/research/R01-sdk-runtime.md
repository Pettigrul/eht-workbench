# R01 — Caido SDK, Runtime, Versionamento e Empacotamento

**Fontes inspecionadas:** `Referencias/caido-sdk` (`0788cf7`), `Referencias/caido-docs` (`cf31695`), `Referencias/caido-create-plugin` (`5f57f94`), `Referencias/caido-plugin-skill` (`31ad67b`), `Referencias/caido-skills` (`9467f73`), `Referencias/caido-store` (`5a6526c`) + busca web sobre `caido/caido#2211` e planos Caido.

---

## 1. Versões de SDK e Requisitos Mínimos (`INSPECIONADO NO CÓDIGO`)

- `@caido/sdk-frontend`: `0.60.0` | `@caido/sdk-backend`: `0.60.0` | `@caido/sdk-shared`: `0.2.2` | `@caido/quickjs-types`: `0.26.0` | `@caido/sdk-client`: `0.5.3` | `@caido/server-auth`: `0.2.3`.
- `@caido/sdk-client@0.5.3` verifica `/health` em `Client.connect()` (`sdk-client/src/client.ts:209-214`) e exige **`Caido >= 0.59.1`** (`UnsupportedVersionError` em versões inferiores).
- Ferramenta oficial de build: **`@caido-community/dev`** (`caido-dev`, v0.1.7 em `caido-create-plugin`) — nota: `@caido/devkit` não existe nos repositórios oficiais.
- Stack oficial do boilerplate (`caido-create-plugin/templates/frontend-vue`): monorepo `pnpm` (`packages/shared`, `packages/backend`, `packages/frontend`), **Vue 3.5**, **PrimeVue 4** (`@caido/primevue` `Classic`, `unstyled: true`), **Tailwind CSS 4** (`@caido/tokens`), **Vite** (frontend) e **`tsup`** (backend QuickJS).

---

## 2. Superfície Exata do Frontend SDK (`@caido/sdk-frontend@0.60.0`) (`INSPECIONADO NO CÓDIGO`)

- **Navegação e Sidebar:** `sdk.navigation.addPage(path, { body, topbar?, onEnter? })`, `goTo(route)`, `onPageChange`; `sdk.sidebar.registerItem(name, path, { icon?, group? })` com `SidebarItem.setCount(n)` (`sdks/navigation.d.ts`, `sdks/sidebar.d.ts`).
- **Menus, Comandos e Atalhos:** `sdk.menu.registerItem({ type: "RequestRow" | "Request" | "Response" | "Settings", ... })`; `sdk.commands.register(id, { name, run, group?, when? })`; `sdk.commandPalette`; `sdk.shortcuts`. **Atenção:** callbacks de `sdk.commands.register` não são `await`ed pelo Caido (rejeições silenciosas) — envolver com `runGuarded` (`vigolium/packages/frontend/src/index.ts:86`).
- **UI Nativa & Editores HTTP:** `sdk.ui.{button, card, well, httpRequestEditor(), httpResponseEditor()}` (0 argumentos; expõem CodeMirror 6 `EditorView`), componente Vue `HTTPQLEditor`, `sdk.window.{showToast, showDialog, getActiveEditor, getContext, onContextChange}`.
- **Abas Customizadas (View Modes) — 100% OFICIAL:** `addRequestViewMode` e `addResponseViewMode` (com filtro condicional `when?`) existem em **7 páginas**: `httpHistory`, `replay`, `sitemap`, `search`, `findings`, `automate`, `intercept` (`sdk-frontend/src/types/sdks/*.d.ts`). **Limitação real:** não existe `unregister` — registrar abas fixas estáticas em `init()` para evitar `window.location.reload()` (`panes/packages/frontend/src/stores/panes.ts:75`).
- **O que NÃO existe na API oficial do HTTP History (`sdks/httpHistory.d.ts:11-96`):**
  - **Não é possível** adicionar colunas customizadas, badges de texto ou checkboxes nas linhas da tabela nativa do HTTP History. `HTTPHistorySlot` só tem `ToolbarPrimary`.
  - **Única marcação visual nativa por linha:** cor de destaque via `sdk.graphql.updateRequestMetadata({ id, input: { color } })` (`graphql-sdk.d.ts:4280-4283`).
  - Indicadores de árvore (`addSessionIndicator`/`addEntryIndicator`) existem apenas em `replay`, `sitemap` e `automate`.
- **Requests & Projetos no Frontend:** Não existe `sdk.requests` no frontend (usar `sdk.graphql.requests/request/requestsByOffset` ou RPC para o backend). `sdk.projects` expõe apenas `onCurrentProjectChange` (ler projeto atual via `sdk.graphql.currentProject()` ou RPC).
- **Storage & Files:** `sdk.storage` (JSON por usuário, inacessível ao backend); `sdk.kv` (compartilhado front/back do plugin); `sdk.files.{getAll, create(File), rename, delete}` (excelente para upload de arquivos grandes sem chunking RPC, validado em `redocs`).
- **Isolamento de CSS (`DOCUMENTADO` em `caido-create-plugin/.../caido-vue-ui/SKILL.md:50-59`):** CSS do plugin é **global** (não auto-prefixado). Prefixar classes customizadas com `eht-`, usar tokens semânticos `@caido/tokens` (`bg-surface-page`, `text-fg-default`, etc.) e nunca estilizar elementos nus ou usar `!important`.

---

## 3. Superfície Exata do Backend SDK (`@caido/sdk-backend@0.60.0`) e Runtime QuickJS (`INSPECIONADO NO CÓDIGO`)

- **RPC e Eventos:** `sdk.api.register(name, handler)` e `sdk.api.send(event, ...args)` (tipagem compartilhada via `DefinePluginPackageSpec` de `@caido/sdk-shared`).
- **5 Eventos Oficiais (`sdk-backend/src/typing.d.ts:182-286`):**
  1. `onInterceptRequest` — assíncrono, **somente leitura** (`void`).
  2. `onInterceptResponse` — assíncrono, **somente leitura** (`void`).
  3. `onProjectChange(sdk, project | null)` — assíncrono; **NÃO dispara no boot** (obrigatório semear com `await sdk.projects.getCurrent()` no `init()`).
  4. `onUpstream` — síncrono, único hook capaz de modificar request (exige habilitação manual por domínio; **não usar no MVP**).
  5. `onFindingCreated` — assíncrono, somente leitura.
  - **`onScopeChange` NÃO existe no backend** (apenas no frontend).
- **SQLite e Persistência (`quickjs-types/src/extra/sqlite.d.ts:1-122`, `typing.d.ts:292-324`):**
  - `sdk.meta.db()` retorna um banco SQLite **GLOBAL por plugin** em `sdk.meta.path()` (`[~]/Caido/data/plugins/[UUID]`), **NÃO isolado por projeto**.
  - `sdk.meta.assetsPath()` fornece diretório **somente leitura** para assets estáticos empacotados no ZIP (ideal para catálogo WSTG v4.2 e templates).
  - API SQLite (`sqlite`): **totalmente assíncrona, baseada em pool de conexões em worker threads** (`maxConnections: 5` default, `wal: true`, `busyTimeout: 5000`). Métodos: `db.exec(sql)`, `db.prepare(sql)` → `stmt.{all, get, run}(...params)`. **Parâmetros nomeados (`:foo`) NÃO são suportados** (apenas `?` posicional).
  - **Risco crítico descoberto na verificação central:** Em pool com `maxConnections: 5`, executar `BEGIN`/`COMMIT` em chamadas separadas pode atingir conexões distintas! Usando `import { open } from "sqlite"` com `{ filename, maxConnections: 1, foreignKeys: true, wal: true, busyTimeout: 5000 }` garante escritor serializado único e `FOREIGN KEY` ativo (validar no Spike S02).
- **Requests & Fontes (`quickjs-types/src/caido/requests.d.ts:553-827`):**
  - `sdk.requests.query().filter(httpql).after(cursor).first(n).ascending("req", "id").execute()`.
  - Enum `Source` no GraphQL (`sdk-client/.../enums.ts:504-514`): `INTERCEPT`, `REPLAY`, `AUTOMATE`, `WORKFLOW`, `PLUGIN`, `IMPORT`, `SAMPLE`. Sitemap é vista derivada.
  - `sdk.requests.matches(httpql, req, resp?)` e `sdk.requests.inScope(req, scopes?)` são síncronos.
- **Findings Nativos (`quickjs-types/src/caido/findings.d.ts:37-60`):**
  - `FindingSpec` aceita **APENAS 5 campos**: `title`, `description?`, `reporter`, `dedupeKey?`, `request` (1 única requisição). **Não existem** `severity`, `cvss`, `cwe`, `status` ou múltiplas evidências nativas — confirmando que o modelo rico de vulnerabilidades e relações N:N **precisa viver no banco do plugin**, usando Finding nativo apenas como âncora visual opcional.
- **QuickJS / LLRT — O que EXISTE vs O que FALTA (`quickjs-types/src/`):**
  - **Disponíveis:** `caido:plugin`, `caido:utils`, `caido:http` (`fetch`, sem streaming em `Response.body`), `sqlite`, `crypto` (subset OpenSSL: `createHash`, `createHmac`, `randomUUID`, `randomBytes`), `fs` / `fs/promises` (subset: **SEM `existsSync`, `unlink`, `copyFile`, `appendFile`, `createReadStream`/`createWriteStream`** — usar `rm`/`stat`/`readFile`/`writeFile`), `path`, `os`, `buffer`, `events`, `stream` básico, `url`, `net`, `dns`, `child_process` (**PROIBIDO pela política do banco**).
  - **AUSENTES no QuickJS:** **`zlib`**, **`util`**, **`vm`**, **`TextEncoder`/`TextDecoder` globais**, DOM/Canvas.
- **Estabilidade QuickJS sob Carga (`DOCUMENTADO` — `caido/caido#2211`):**
  - Issue `#2211` confirmada: *"Backend plugins (Scanner/Crawler) crash caido-cli via QuickJS gc_decref_child assertion under heavy request load"*.
  - **Implicação arquitetural direta:** NÃO executar processamento pesado, parsing de bodies grandes ou criação intensiva de objetos dentro de `onInterceptResponse` para cada requisição! Preferir **ingestão incremental paginada sob demanda / em lotes** via `sdk.requests.query()` com cursor, ou um buffer mínimo de IDs com early-return barato.

---

## 4. Client SDK Externo (`@caido/sdk-client@0.5.3`) e RPC (`INSPECIONADO NO CÓDIGO`)

- `pkg = await client.plugin.pluginPackage<Spec>("manifest-id")` expõe `callFunction({ name, arguments })` via `POST /plugin/backend/${plugin.id}/function` (e Proxy tipado) + `subscribeEvent` via WebSocket GraphQL (`/ws/graphql`).
- **ALERTA OFFLINE / AIR-GAPPED (`server-auth/src/approvers/pat.ts:11,153,186`):** Autenticação por PAT (`caido_...`) **faz chamadas de saída para `https://api.caido.io`**! Em estação bancária offline/restrita, a autenticação local para clientes externos (como SYNAPSE) precisa usar **access token de sessão local (`{ token: { accessToken, refreshToken? } }`)**, nunca PAT dependente de Caido Cloud.

---

## 5. Planos/Entitlements, Empacotamento e Distribuição Offline

- `caido-dev build` gera um **único pacote `dist/plugin_package.zip`** com `manifest.json`, `frontend/script.js`, `frontend/style.css`, `backend/script.js` e `assets/` estáticos (`INSPECIONADO NO CÓDIGO`).
- **Entitlements verificados no schema GraphQL (`sdk-client/.../types.ts`, `INSPECIONADO NO CÓDIGO`):**
  - **NÃO exigem entitlement Pro no schema:** `installPluginPackage`, `createFinding`, `createBackup` (nota: docs web mencionam plano pago para criar backups e limite de 3 plugins no Basic — **confirmar no Caido homologado do banco!**).
  - **EXIGEM entitlement (`PermissionDeniedUserError`):** `restoreBackup`, `createProject`/`persistProject`, e todas as mutações nativas de exportação (`exportFindings`, `startExportRequestsTask`, `exportSitemapEntries`, etc.).
  - **Conclusão prática:** Gerar XLSX/HTML/JSON/ZIP **dentro do próprio plugin** elimina dependência de licença Pro para exports e de `.caidobak` para o pacote de revisão.

---

## 6. Erratas Críticas Encontradas em Referências Comunitárias (`INSPECIONADO NO CÓDIGO`)

- **`caido-plugin-skill` (`31ad67b`) está severamente desatualizado:** documenta `onIntercept*` mutável (falso), `sdk.meta.db()` síncrono com `db.query`/`db.transaction` (falso), import `llrt/fs` com `unlink` (falso), `sdk.ui.addToSlot` (falso) e classes `bg-surface-800` reprovadas pelo ESLint `@caido/tokens`. **Não usar como referência de código.**
- **`caido-docs` (`cf31695`):** `view_modes.md` referencia `request.body`/`setBody()` inexistentes (o prop real tem apenas `raw: string` + CodeMirror `view`); `querying_requests.md:103-104` declara `let cursor = null` dentro do `while (true)` (loop infinito se copiado).
