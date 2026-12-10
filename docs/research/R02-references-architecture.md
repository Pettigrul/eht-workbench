# R02 — Engenharia Arquitetural das Referências

**Escopo:** Síntese crítica dos 54 repositórios clonados (+ 1 falha + SYNAPSE + 6 bibliotecas browser), com foco em **o que reaproveitar como padrão**, **o que rejeitar** e **armadilhas reais comprovadas em código**. O inventário completo linha-a-linha com commit, licença e Compliance Gate está em [`REFERENCE_MATRIX.md`](./REFERENCE_MATRIX.md).

---

## 1. Padrões Reutilizáveis Comprovados em Plugins Caido (`INSPECIONADO NO CÓDIGO`)

| Padrão | Referência Canônica (Arquivo/Símbolo) | Por que adotar no EHT Workbench |
|---|---|---|
| **Contrato RPC single-source-of-truth** | `vigolium/packages/backend/src/index.ts` (`HANDLERS` + `DefineAPI`) + `caido-create-plugin` (`DefinePluginPackageSpec` + `Result<T>`) | Tipagem ponta-a-ponta Frontend ↔ Backend ↔ Client SDK sem drift e sem exceções não tratadas cruzando RPC. |
| **Seed de projeto + isolamento SQLite** | `vigolium/packages/backend/src/index.ts:411` (`getCurrent()` no `init()`) + `crawler/packages/backend/src/stores/projectStore.ts` | Evita o bug crítico visto em `path-crawler` e `csp-auditor`, onde `sdk.meta.db()` global ou `Map` em RAM mistura dados entre projetos/clientes. |
| **Download universal offline (R11)** | `csp-auditor/.../useExportDownload.ts:3`, `vigolium/.../lib/markdown.ts:82`, `js-analyzer/.../useScanResults.ts:191` | `Blob` + `URL.createObjectURL` + `<a download>` + `URL.revokeObjectURL` funciona em 7 plugins (Desktop WebView e Browser) para binários XLSX/ZIP/HTML/DOCX sem backend `fs` nem subprocessos. |
| **Upload de arquivos grandes sem chunking RPC** | `redocs/.../useFileUpload.ts:56` (`sdk.files.create` → `fs/promises.readFile` → `finally { sdk.files.delete }`) | Muito mais limpo e resiliente que o chunking manual de 500 KB do `openapi-plugin` para importar OpenAPI/Postman/templates XLSX/snapshots ZIP. |
| **Abas oficiais em HTTP History & Replay** | `panes/.../services/viewModes.ts`, `js-analyzer/packages/frontend/src/index.ts:83-86` | `addRequestViewMode`/`addResponseViewMode` 100% oficiais; registrar estaticamente no `init()` evita `window.location.reload()`. |
| **Seleção em menus e atalhos sem DOM hacks** | `vigolium/.../lib/dispatch-target.ts`, `request-exporter/plugin/src/index.ts:114` | Usa exclusivamente `CommandContext` e `sdk.window.getContext().page` (HTTP History, Sitemap, Replay). |
| **Referência resiliente a Request/Replay** | `notes-plus-plus/packages/backend/src/api/savedItem.ts` (`SavedItem`) | Guarda `refId`/`replaySessionId` + snapshot opcional e degrada graciosamente (`found: false`) se a requisição for apagada do histórico. |
| **Sincronização de Escopo e Header de Auditoria** | `yeswecaido/.../useCaidoConfig.ts` (`sdk.scopes`, `sdk.matchReplace`) | Sincroniza escopo operacional do Caido e cabeçalho identificador de auditoria sem APIs privadas. |
| **Normalização de Surface + eTLD+1** | `path-crawler/packages/backend/src/{extract,domain,cdn}.ts` | `normalizePath` com teto `MAX_BODY_CHARS=2MB`, suporte `.com.br`/IPv4/IPv6/porta e atribuição de CDN por `Referer`. |
| **Parsers modulares + YAML em QuickJS** | `redocs/packages/backend/src/parsers/*` + `openapi-plugin` (`js-yaml`) | Prova `js-yaml` no QuickJS e organiza importadores OpenAPI/Postman testáveis em Vitest. |
| **UX de contexto HTTP + ApprovalDialog in-memory** | `drift/packages/frontend/src/chat-context.ts`, `docs/SECURITY.md` | Anexa contexto sem persistir raw sensível, fila de ações e aprovação nunca persistida em disco. |

---

## 2. Anti-Padrões e Armadilhas Reais a REJEITAR (`INSPECIONADO NO CÓDIGO`)

1. **Topologia de processo/servidor externo (`INCOMPATÍVEL`):** `vigolium` (servidor + TCP listener `net.createServer`), `drift` (`child_process.spawn` de `cmd.exe` + CLIs de IA + `node` + `taskkill`), `caido-mcp` (binário Go), `burp2caido` (CLI Go escrevendo direto em `database.caido`), `deepbug` (Python/Streamlit), `sysreptor`/`pwndoc`/`dradis`/`faraday`/`reptor` (servidores externos).
2. **Hacks de DOM / Runtime Interno do Caido:** `notes-plus-plus` (`#app.__vue_app__._context.provides["pinia"]`), `evenbetter` / `evenbetter-api` (`MutationObserver` no `document`, `history.pushState` monkey-patch, seletores `.c-*`/`.p-*`). Quebram em atualizações do Caido e degradam tabelas virtuais.
3. **Vazamento de Rede / Telemetria / CDN:** `evenbetter` carrega Google Fonts (`fonts.googleapis.com`), `js-analyzer` consulta `registry.npmjs.org` (`npmVerifier.ts`), `yeswecaido`/`h1-caido` falam com SaaS externos. **Zero chamadas de rede externas no EHT Workbench.**
4. **Riscos de Memória, Concorrência e QuickJS:**
   - `authify`: array unbounded `capturedTraffic` com raw completo em RAM + full-array broadcast por evento (OOM garantido em histórico real).
   - `js-analyzer`: `readFileSync`/`writeFileSync` bloqueando o event loop QuickJS + fila unbounded.
   - `path-crawler` e `csp-auditor`: falta de `project_id` / `onProjectChange` misturando projetos distintos.
   - `path-crawler` e `crawler`: disparo de requisições ativas automáticas (`registerJsAndMaybeFetch` / `autoCrawl`) sem opt-in explícito.
   - `pi-caido`: `process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"` e proxy aberto `caido_call_mcp` sem guardrails.
5. **Restrições de Licença / Propriedade Intelectual (Bloqueios Legais):**
   - **Proibição total de cópia de código/regras:** `caido-ai-driven` (**CC BY-NC 4.0** — proibido uso comercial/bancário), `sysreptor` (**SysReptorL 1.1** — proíbe obras derivadas), `wappalyzer` (**GPL-3.0**), `whatweb` (**GPL-2.0**), `faraday` (**GPL-3.0**), `dradis` (**GPL-2.0**), e repositórios **sem `LICENSE`** (`deepbug`, `h1-caido`, `caido-store`).

---

## 3. Padrões de Domínio Reaproveitados das Plataformas de Reporting (Conceito Clean-Room)

Sem adotar a topologia de servidor nem copiar código, 4 conceitos maduros simplificam drasticamente nosso modelo de dados:
- **Dradis (`Issue 1 ↔ N Evidence ↔ Target`):** evita duplicar descrição/remediação quando a mesma vulnerabilidade ocorre em 15 endpoints.
- **Faraday (deduplicação + preservação de `false_positive`):** re-ingestão ou re-análise nunca sobrescreve uma decisão humana de falso positivo.
- **SysReptor (`ReviewStatus` granular por item + comentários ancorados em `(entity_id, field_path)`):** revisão objetiva por finding/execução em vez de comentários soltos em e-mail/planilha.
- **PwnDoc (máquina de estados `EDIT → REVIEW → APPROVED` + watermark em rascunho):** impede encerramento formal sem revisão independente, mantendo exportação intermediária livre para trabalho em andamento.
