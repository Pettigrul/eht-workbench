# R03 — UX, Fluxos Operacionais e Integração Nativa Caido

**Princípio de design:** Documentar **durante** a investigação com o menor atrito possível, usando **100% APIs oficiais do Caido SDK** (zero DOM hacks, zero `MutationObserver`, zero `__vue_app__`), e mantendo a interface enxuta — sem transformar o plugin em um ERP burocrático.

---

## 1. Mapa Real de Pontos de Integração Oficial vs Contingências (`INSPECIONADO NO CÓDIGO`)

| Ponto de UX | API Oficial `@caido/sdk-frontend@0.60.0` | Limitação Real | Decisão / Fallback |
|---|---|---|---|
| **Área principal do plugin** | `sdk.navigation.addPage("/eht-workbench", ...)` + `sdk.sidebar.registerItem("EHT Workbench", ...)` + `.setCount(pendências)` | Nenhuma | **Usar** (registrar rota/sidebar antes de montar Vue — padrão `vigolium`). |
| **Menus contextuais (History/Replay/Sitemap)** | `sdk.menu.registerItem({ type: "RequestRow" \| "Request" \| "Response", commandId })` + `sdk.commands.register` | Callbacks sem `await` automático | **Usar** com `runGuarded` + `sdk.window.getContext().page` para atalhos. |
| **Aba inline em Request/Response** | `sdk.{httpHistory,replay,sitemap}.addResponseViewMode` / `addRequestViewMode` | Sem `unregister` | **Usar (1 aba estática "EHT")** registrada no `init()` mostrando vínculos da request com Checklist/Findings + botão "Vincular/Capturar Evidência". |
| **Marcação visual na tabela nativa HTTP History** | **Apenas cor da linha** via `sdk.graphql.updateRequestMetadata({ id, input: { color } })` | **Sem** colunas customizadas nem badges na tabela nativa | **Fallback principal:** Fila própria paginada/virtualizada na aba **Requests** do plugin + cor opcional configurável (opt-in) para não colidir com cores manuais do auditor. |
| **Visualização HTTP dentro do plugin** | `sdk.ui.httpRequestEditor()` + `sdk.ui.httpResponseEditor()` | Recriar a cada clique gera flicker (`authify`) | **Instanciar 1 par persistente** e atualizar via CodeMirror `view.dispatch(...)`. |
| **Diálogos rápidos (vincular teste / criar finding)** | `sdk.window.showDialog(component, opts)` | Nenhuma | **Usar** (nunca anexar modais manuais em `document.body`). |
| **Links de volta ao HTTP History / Replay** | `sdk.navigation.goTo` + `sdk.httpHistory.setQuery('req.id.eq:"..."')` / `sdk.replay.openTab(sessionId)` | IDs de request pertencem ao projeto Caido atual | **Sempre guardar `(caidoProjectId, requestId)`** e alertar claramente se o projeto ativo mudou. |

---

## 2. Arquitetura de Navegação Enxuta (Evitando Sobrecarga de 10+ Abas no MVP)

O estudo consolidado listou 10 páginas. Para evitar fragmentação e burocracia excessiva no **MVP**, recomendamos **6 visões principais** dentro da página `/eht-workbench` (com sub-abas/drawers quando necessário), evoluindo para 8 nas fases posteriores:

| Aba no Plugin | Fase | Conteúdo e Ações Principais |
|---|---|---|
| **1. Overview & Engagement** | MVP | Contexto do EHT ativo, vínculo ao projeto Caido, autorização, escopo formal vs filtro Caido, perfis de acesso, resumo de progresso WSTG, findings por criticidade e pendências/Quality Gates. |
| **2. Surface & Requests** | MVP | Sub-abas: **(a) Surface** (endpoints normalizados com filtro por host/método/origem/status de cobertura + botão "Sincronizar Histórico") e **(b) Request Queue** (fila curada de requisições marcadas, notas, comparação lado a lado com editores nativos, ações em massa com prévia). |
| **3. OWASP Checklist** | MVP | Catálogo integral **WSTG v4.2 (97 testes / 12 categorias)** filtrável por categoria, aplicabilidade, execução, resultado e busca; drawer lateral com ficha do teste (objetivos, evidências vinculadas, justificativa N/A/OOS, botão "Abrir/Criar Finding"). Sub-aba **Coverage Matrix** (derivada, somente leitura, por ativo/endpoint × categoria). |
| **4. Findings** | MVP | Lista de vulnerabilidades (criticidade institucional + CVSS opcional + CWE/OWASP), editor estruturado, instâncias por endpoint, evidências vinculadas e criação opcional de âncora em `sdk.findings.create`. Sub-aba **Catálogo de Templates** (evolução) e **Retestes** (F4). |
| **5. Evidence & Review** | F2 (básico no MVP) | No MVP: galeria de evidências materializadas + prévia sanitizada. Na F2: submissão de snapshot congelado, fila de revisão por outro auditor, comentários por registro e decisão (aceite/devolução). |
| **6. Export (& SYNAPSE)** | MVP (XLSX/JSON) + F2/F3 | Diagnóstico pré-exportação (Quality Gates), download offline (`Blob`) de **XLSX 4 abas**, **JSON/JSONL/MD**, **HTML offline** e **ZIP**. Na F3: painel de importação de propostas do SYNAPSE (com revisão/aceite humano) e status da integração opcional. |
| *(Evolução)* **Technologies** | F4 | Observações passivas de stack/WAF/headers/CSP com nível de confiança e proveniência (sem poluir o MVP). |

---

## 3. Wireframes Textuais dos Fluxos Críticos

### 3.1 Menu Contextual no HTTP History / Replay (Fluxo Zero-Retrabalho)
```text
[Botão Direito em RequestRow / Request / Response]
  └─ EHT Workbench ▸
       ├─ Salvar na Fila de Análise         (abre toast; 1 clique)
       ├─ Vincular a Teste OWASP WSTG...    (dialog rápido com busca por ID/título)
       ├─ Capturar como Evidência...        (dialog: raw/sanitized + legenda + vínculo)
       └─ Criar Rascunho de Finding...      (dialog mínimo → abre/salva draft)
```

### 3.2 Tela OWASP Checklist + Ficha Lateral (Split View)
```text
+-----------------------------------------------------------------------------------+
| [EHT: Portal PJ 2026-Q4] [Projeto Caido: portal-pj ●] [WSTG v4.2] [Exportar XLSX] |
+-----------------------------------------------------------------------------------+
| Overview | Surface & Requests | [OWASP Checklist] | Findings | Evidence | Export  |
+-----------------------------------------+-----------------------------------------+
| Filtros: [Cat: Todas v] [Exec: Todas v] | WSTG-v42-ATHZ-04 — Testing for IDOR     |
| [Busca: idor / ATHZ...] [Matriz ↗]      | Aplicabilidade: [Aplicável v]           |
|-----------------------------------------| Execução:       [Parcial v]             |
| ▾ 05. Authorization (ATHZ)  [2/4]       | Resultado:      [Falha v]               |
|  ● ATHZ-01 Dir Traversal   Concl. OK    |-----------------------------------------|
|  ● ATHZ-02 Bypass Authz    Em And. —    | Objetivos WSTG (colapsável)             |
|  ▶ ATHZ-04 IDOR            Parcial FALHA| Alvos/Perfis testados: [/contracts, U1] |
|  ○ ATHZ-03 Priv Esc        Não inic.    | Evidências (2): [Req#412 Sanitized] [+] |
|                                         | Findings (1):   [F-003 IDOR Contrato]   |
| ▾ 07. Input Validation (INPV) [0/19]    | Limitações / Notas: [textarea...]       |
|  ...                                    | Proveniência: Humano | Revisão: Pend.   |
+-----------------------------------------+-----------------------------------------+
```

### 3.3 Tela Surface & Requests (Paginação, Filtros e Ações em Massa)
```text
+-----------------------------------------------------------------------------------+
| [Surface (142 endpoints)] [Request Queue (18)]     [↻ Sincronizar History] [+Spec]|
+-----------------------------------------------------------------------------------+
| Filtros: [Host v] [Método v] [Origem: History/OpenAPI/JS] [Escopo: In/Dep/Desc]   |
|-----------------------------------------------------------------------------------|
| [ ] | Método | Path Normalizado       | Origem  | Auth  | Req# | Testes | Achados |
| [x] | GET    | /api/v1/contracts/{id} | History | UserA |   24 |  3/12  |    1    |
| [ ] | POST   | /graphql [op:GetUser]  | History | UserA |   11 |  1/12  |    0    |
| [ ] | DELETE | /api/v1/users/{id}     | OpenAPI |  —    |    0 |  0/12  |    0    |
+-----------------------------------------------------------------------------------+
| 1 selecionado: [Marcar Fora de Escopo] [Vincular Teste] (prévia antes de aplicar) |
+-----------------------------------------------------------------------------------+
```

---

## 4. Requisitos Transversais de Usabilidade e Desempenho

- **Estados vazios claros:** se não houver projeto Caido selecionado ou engagement vinculado, exibir CTA único ("Criar/Vincular Engagement para o projeto `<nome>`") sem telas quebradas.
- **Desempenho em históricos grandes:** paginação server-side no SQLite (`LIMIT/OFFSET` ou keyset) + virtualização no frontend (ex.: PrimeVue DataTable virtualScroll ou `@tanstack/vue-virtual`) — nunca trafegar corpos HTTP raw na listagem.
- **Acessibilidade e temas:** usar exclusivamente `@caido/tokens` (funciona automaticamente nos temas claro/escuro do Caido), navegação por teclado nas tabelas/dialogs e confirmações explícitas para ações em massa (padrão `request-exporter`).
- **Design anti-burocracia:** todos os campos avançados (CVSS, causa raiz, limitações, referências extras) ficam colapsáveis ou opcionais durante a execução, exigidos apenas nos **Quality Gates de encerramento formal** (nunca travam o auditor enquanto caça bugs).
