# R06 — Request Intelligence, Fila de Análise e Investigações

**Fontes:** `Referencias/authify`, `Referencias/notes-plus-plus`, `Referencias/panes`, `Referencias/request-exporter`, `Referencias/vigolium`, `Harness/SYNAPSE/tools/web-runtime/investigation-record.mjs`.

---

## 1. Separação de Conceitos (Evitando Mistura de Estados)

No fluxo manual atual, marcar uma requisição no proxy mistura "quero olhar isso depois", "já testei", "é vulnerável" e "é evidência". No EHT Workbench, três eixos permanecem independentes:
1. **Curadoria / Fila (`RequestItem`):** `queued` | `in_analysis` | `analyzed` | `archived` + tags livres + nota rápida do auditor + perfil de acesso associado (`access_profile_id`).
2. **Investigação (`Investigation` — opcional, leve, sem forçar preenchimento em toda request):** agrupa hipótese, passos/observações, limitações e veredito (`conforme`, `anomalia`, `inconclusivo`, `bloqueado` — compatível com o `InvestigationRecord` do SYNAPSE). Para evitar overengineering no MVP, notas rápidas podem viver direto no `RequestItem` ou na execução do teste WSTG; `Investigation` formal entra quando o auditor quer registrar um raciocínio estruturado ou importar/sincronizar com SYNAPSE.
3. **Vínculos N:N:** uma única requisição pode estar ligada simultaneamente a **múltiplos testes WSTG** (ex.: `ATHZ-04` e `ERRH-01`), **múltiplos findings** e **múltiplas evidências**.

---

## 2. Estratégia de Referência vs Materialização (Sobrevivência à Exclusão do Histórico)

Lições diretas de `authify` (OOM por copiar todo raw) vs `notes-plus-plus` (`SavedItem` resiliente):

| Momento | O que salvar no SQLite do EHT Workbench | Por quê |
|---|---|---|
| **Catalogar na Fila (`RequestItem`)** | **Ponteiro leve:** `(caido_project_id, caido_request_id, replay_session_id?, method, host, path, status_code, roundtrip_ms, created_at)` + resumo/notas. **NÃO copiar body HTTP raw inteiro** automaticamente. | Mantém o banco leve mesmo com milhares de requisições e evita replicar o histórico inteiro do Caido. Ao clicar, reidrata sob demanda via `sdk.requests.get(id)` / GraphQL. |
| **Capturar como Evidência (`Evidence`)** | **Materialização explícita no momento da coleta:** salva cópia imutável (variante `raw` restrita + variante `sanitized`) com hash SHA-256, metadados de origem (`caido_project_id`, `caido_request_id`, timestamp UTC) e limites configuráveis de tamanho de body. | Se o auditor limpar o HTTP History, trocar de estação ou exportar o Evidence Package para o revisor (sem `.caidobak`), a prova continua íntegra e autocontida! |
| **Request deletada do Caido (ponteiro quebrado)** | Se `sdk.requests.get(id)` retornar `undefined` para um `RequestItem` não materializado, a UI exibe estado degradado honesto (`"Requisição não encontrada no histórico atual do Caido"`) mantendo metadados e notas, sem quebrar a tela (padrão `notes-plus-plus/savedItem.ts`). | Evita falhas silenciosas ou links quebrados durante a revisão. |

---

## 3. Comparação de Requisições / Perfis e Links Nativos

- **Comparação lado a lado (ex.: IDOR / Controle de Acesso entre Perfil A vs Perfil B):**
  - Instanciar editores nativos `sdk.ui.httpRequestEditor()` / `sdk.ui.httpResponseEditor()` (padrão `authify`, porém **reutilizando as instâncias** via CodeMirror `view.dispatch` em vez de destruir `innerHTML` a cada seleção).
  - Evidência de comparação (par `baseline_request` + `test_request` com perfis distintos) vinculada como conjunto de evidências em um teste `WSTG-v42-ATHZ-*` ou `Finding`, preservando a diferença de status/headers/body necessária à prova mesmo após sanitização de tokens (R09).
- **Ações de menu contextual e atalhos (100% API oficial):**
  - Seleção única ou em massa em `RequestRow`, `Request` e `Response` via `CommandContext` + fallback `sdk.window.getContext().page` (padrão `vigolium` + `request-exporter`).
  - Ações em massa acima de limiar (ex.: >20 requisições) exibem prévia/confirmação (`sdk.window.showDialog`) para evitar poluição acidental da fila.
  - Link "Abrir no HTTP History" usa `sdk.navigation.goTo` + filtro `req.id.eq:"<id>"` **somente após validar** que `currentProject.id === item.caido_project_id`; se divergir, alerta o auditor em vez de abrir filtro vazio no projeto errado.
