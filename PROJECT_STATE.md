# Estado do Projeto — EHT Workbench

**Última atualização:** 10/12/2026  
**Repositório privado:** `Pettigrul/eht-workbench` (branch `main`)  
**Versão atual do plugin:** `0.1.0` (`plugin/dist/plugin_package.zip`)  
**Ambiente alvo validado:** Windows corporativo + **Caido Desktop `0.60.0`** (instalação local `.zip`, zero executáveis auxiliares)

---

## 1. Onde Estamos Agora (Status Real)

| Etapa | Status | Nível de Evidência | Artefato Principal |
|---|---|---|---|
| **Pesquisa & Arquitetura (12 frentes R01–R12)** | Concluída | `INSPECIONADO NO CÓDIGO` / `DOCUMENTADO` | `docs/research/R01..R12`, `REFERENCE_MATRIX.md`, `docs/architecture/*` |
| **Fase F0 — Technical Spikes (S01–S06)** | Concluída | **`VALIDADO REAL` no Windows corporativo** | `spikes/eht-spike/`, `docs/validation/SPIKE_F0_RESULTS.md` |
| **Fase F1 — MVP v0.1.0 (Plugin Real + BV DS 3.0.0)** | Construída | **`VALIDADO OFFLINE` no Omarchy** (aguardando avaliação visual no Windows) | `plugin/`, `plugin/dist/plugin_package.zip` |
| **Refino do MVP (Bloco 1)** | Pendente | — | Tradução dos 97 itens WSTG, prints/screenshots, comparação HTTP |
| **Revisão & OpenAPI (Bloco 2 / F2)** | Pendente | — | Modo revisão por snapshot ZIP, import OpenAPI/Postman, gráficos BV |
| **Expansão Metodológica (Bloco 3 / F3)** | Pendente | — | Catálogos Mobile (MASVS/MASTG), Wi-Fi, Active Directory, templates de finding, retestes |
| **SYNAPSE & Tech Passiva (Bloco 4 / F4)** | Pendente | — | Interoperabilidade offline `ai-safe` + propostas JSON, detecção passiva |

---

## 2. Decisões Técnicas Já Confirmadas na Prática

1. **Caido `0.60.0` + plugin local `.zip`:** validado em Windows corporativo sem processos auxiliares, sem Node/Python/Docker/Chromium externo e sem chamadas de rede/CDN.
2. **Persistência SQLite local isolada por projeto:** `open({ filename: "<meta.path>/eht-workbench.sqlite", maxConnections: 1, foreignKeys: true, wal: true })` com fallback para `sdk.meta.db()` + fila serializada JS; seed obrigatório `sdk.projects.getCurrent()` no boot + `onProjectChange`.
3. **Sync de superfície paginado:** `sdk.requests.query().ascending("req", "id").first(250)` validado com **813 endpoints reais** sem instabilidade QuickJS (`caido#2211`).
4. **Renderizador 100% embarcado no Frontend sobre `fflate`:**
   - **Excel (.xlsx) 4 abas:** gerador OOXML puro em TypeScript (`plugin/packages/frontend/src/renderer/xlsx.ts`), eliminando `exceljs` (~1,2 MB estagnado + polyfills). Validado abrindo limpo no Microsoft Excel do Windows.
   - **Word (.docx):** `docx` v9.16.2 (MIT, `fflate`) — editável no Microsoft Word do Windows.
   - **HTML & Pacote ZIP:** relatório HTML offline aprovado com **0 erros** no verificador do Design System BV + pacote ZIP com `manifest.json`, `SHA256SUMS.txt` e proteção anti-ZIP-slip.
5. **Contratos & CSP:** `zod` v4.6.7 com `z.config({ jitless: true })` (zero `new Function` / zero violação CSP).
6. **Identidade visual e texto:** Design System do banco BV `3.0.0` (Atlantic `#002BAB`, Smooth `#1953D7`, Mist 20% `#E8EFF9`, neutros e funcionais BV, tipografia **BV Leve** embarcada em `.woff2`), redação natural em português brasileiro (pt-BR), sem jargão de IA e sem caixa alta indevida.

---

## 3. Como Compilar e Verificar Localmente (Omarchy)

```bash
cd plugin
npm run typecheck   # tsc (backend) + vue-tsc (frontend)
npm run build       # gera plugin/dist/plugin_package.zip via @caido-community/dev
npm run verify      # valida catálogo (107 itens), XLSX, DOCX, HTML, ZIP, anti-ZIP-slip e auditoria estática do ZIP
```

Verificação de conformidade visual do relatório HTML contra o Design System BV (quando `design-system/` estiver presente localmente):
```bash
python3 design-system/regras/verificar.py --sem-navegador plugin/out/Amostra_Relatorio_EHT.html
```

---

## 4. Próximos Passos Prioritários

1. **Validação no Windows (usuário):** testar `plugin/dist/plugin_package.zip` no Caido `0.60.0` e revisar layout da UI, Excel 4 abas e Word.
2. **Bloco 1 (Refino imediato do MVP):**
   - Traduzir/adaptar os 97 títulos e descrições objetivas da OWASP WSTG v4.2 para português natural (hoje apenas categorias e os 10 `INST-API` estão em pt-BR).
   - Suporte a upload de screenshots (PNG/JPEG) com remoção de EXIF no browser, tarja opcional e embutimento automático no Word/HTML/ZIP.
   - Visualizador HTTP nativo (`sdk.ui.httpRequestEditor`/`httpResponseEditor`), comparação lado a lado de evidências e atalho para abrir no HTTP History.
   - Ajustes visuais pedidos após o teste no Windows (e eventual inclusão do logo SVG oficial BV nos relatórios).
3. **Bloco 2 (F2):** Modo revisão por snapshot ZIP dentro do Caido (comentários por registro, aceite/devolução), importação de OpenAPI (JSON/YAML via `js-yaml`) e Postman, gráficos SVG BV.
4. **Bloco 3 (F3):** Novos catálogos (**Mobile MASVS/MASTG**, **Wi-Fi**, **Active Directory**), templates reutilizáveis de vulnerabilidade e controle de retestes.
5. **Bloco 4 (F4):** Integração opcional com **SYNAPSE** (offline primeiro via bundle `ai-safe` + `propostas.json`) e detecção passiva de tecnologias/WAF (`wafw00f` subconjunto passivo BSD-3).
