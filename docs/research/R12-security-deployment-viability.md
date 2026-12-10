# R12 — Segurança, Threat Model, Deployment Windows Offline e Viabilidade

**Fontes:** `Prompt_Mestre_EHT_v2.md`, `EHT_Workbench_Estudo_Consolidado_v2.pdf`, `Referencias/caido-sdk`, `Referencias/caido-docs`, `Harness/SYNAPSE`, auditoria de licenças e dependências (R01, R02, R10, R11).

---

## 1. Modelo de Ameaças do Plugin Privilegiado (Resumo Prioritário)

Um plugin Caido backend **NÃO roda em sandbox restrito**: ele possui acesso direto ao filesystem do usuário (`fs`), SQLite, todo o tráfego HTTP do projeto (`sdk.requests`) e (se invocado) `child_process.spawn`. Portanto, **o próprio plugin é um ativo privilegiado** na estação bancária.

| ID | Ameaça | Vetor Real Observado | Mitigação Arquitetural no EHT Workbench |
|---|---|---|---|
| **T1** | **Exfiltração de dados bancários / segredos** | Vazamento por egress de rede (como `npmVerifier.ts` no `js-analyzer` ou Google Fonts no `evenbetter`), logs, relatórios não sanitizados ou envio a modelos de IA não homologados. | **Zero chamadas de rede externas** no código do plugin (auditável estaticamente via lint/CI proibindo `caido:http`/`fetch`/`net`/`dns` em runtime); variante `raw` excluída de exports ordinários; redação determinística com revisão humana; proibição total de envio a Omarchy pessoal ou LLMs não aprovados. |
| **T2** | **Execução de código/processo não homologado (Contorno de EDR/AppLocker)** | Uso de `child_process.spawn` (`drift`, `panes`), `eval`/`new Function` (`ajv`, `handlebars.compile`, `new AsyncFunction`), ou binários externos (`burp2caido`, `caido-mcp`). | **Proibição absoluta de `child_process`**, `eval`, `new Function` (`z.config({ jitless: true })`) e binários externos no pacote; prova em PoC no Windows (Process Monitor / lista de processos) de zero subprocessos gerados pelo plugin. |
| **T3** | **Prompt Injection via tráfego HTTP / HTML / arquivos** | Resposta HTTP maliciosa contendo instruções embutidas consumida pelo SYNAPSE ou renderizada no relatório. | Visão `ai_safe` trata todo conteúdo HTTP como dados brutos; API de domínio do plugin **não expõe** aprovação, escrita de veredito oficial, shell ou tráfego ativo; `DOMPurify` + CSP estrito na renderização HTML/Markdown. |
| **T4** | **Contaminação cruzada entre projetos / clientes** | `sdk.meta.db()` global sem `project_id` (`path-crawler`), cache RAM sem `onProjectChange` (`csp-auditor`), TOCTOU no projeto ativo (`SYNAPSE/bridge.mjs`). | `engagement_id` + `caido_project_id` obrigatórios em todas as tabelas e RPCs; validação no backend dentro do Caido; cancelamento de tarefas e limpeza de estado em `onProjectChange`; seed via `sdk.projects.getCurrent()` no boot. |
| **T5** | **Supply Chain e Licenciamento Tóxico** | Dependências transitivas vulneráveis, pacotes copyleft (GPL) ou non-commercial (CC BY-NC) ou sem licença. | Lista enxuta de dependências de runtime pinadas com lockfile + `pnpm audit` + SBOM CycloneDX gerado no build Omarchy + verificação de licenças (apenas MIT / Apache-2.0 / BSD / CC-BY-SA-4.0 com atribuição para catálogos OWASP; zero GPL/NC/sem-licença). |
| **T6** | **Adulteração de Evidência / Falsa Auto-Aprovação** | Manipulação local do SQLite ou do arquivo de revisão pelo próprio autor; hash isolado sem âncora externa. | Snapshots congelados com `SHA256SUMS.txt` + hash global registrado no sistema formal de auditoria do banco; regra de segregação `reviewer !== lead_auditor`; reconhecimento honesto de que custódia final e identidade real dependem dos controles corporativos (AD/ACL/sistema de auditoria). |
| **T7** | **Corrupção de SQLite / Perda de Trabalho** | SQLite aberto em pasta de rede SMB multiusuário, pool com transações intercaladas (`maxConnections: 5`), crash sob carga (`caido#2211`). | SQLite estritamente em disco local (`sdk.meta.path()`), `WAL` + `maxConnections: 1` (a validar no Spike S02), exportação periódica de snapshot ZIP local pelo auditor, sem hot-path pesado em `onInterceptResponse`. |

---

## 2. Deployment Omarchy (Dev) → Windows Corporativo (Operação Offline)

| Etapa | Ambiente | Artefatos / Requisitos |
|---|---|---|
| **Desenvolvimento & Build** | Omarchy (Arch Linux) | Node.js 24, `pnpm` 10, TypeScript, Vite, `@caido-community/dev`, Vitest, Playwright (apenas testes visuais/E2E em lab). |
| **Empacotamento Reproduzível** | Omarchy CI/Build | Gera `eht-workbench-vX.Y.Z.zip` (100% autocontido, zero CDN, zero downloads em runtime) + `SHA256SUMS` + `SBOM.cdx.json` + relatório de licenças + diff auditável. |
| **Homologação Corporativa** | Segurança / TI do Banco | Revisão de código-fonte e dependências, aprovação explícita de instalação de plugin customizado local no Caido homologado, definição de canal de distribuição interno (repositório/pasta interna aprovada) e procedimento de rollback (desinstalar pacote + preservar backup do SQLite local). |
| **Operação na Estação** | Windows Corporativo (Offline) | **Apenas Caido Desktop homologado** + `eht-workbench-vX.Y.Z.zip` instalado localmente ("Install from file"). **Zero** Node.js, Python, Docker, Chromium extra, LibreOffice, Pandoc ou servidores auxiliares. |

---

## 3. Bloqueadores Potenciais e Critérios Go / No-Go (Antes de Escrever Código de Produção)

Se qualquer um dos itens abaixo falhar na validação institucional ou nos Technical Spikes, **interromper a implantação e reportar bloqueio — nunca contornar controles**:

1. **Política de Plugins Customizados (Bloqueador #1 — Organizacional):** A homologação do Caido **não** implica aprovação de plugins customizados locais. É obrigatório confirmar com Segurança/TI do banco se "Install from file" é permitido e qual o rito de aprovação interna.
2. **Versão e Plano do Caido Homologado (Bloqueador #2 — Técnico/Licença):** Confirmar versão exata instalada no banco (ideal `>= 0.59.1` para `@caido/sdk-client` e SDKs atuais) e se o plano (Basic vs Individual/Team/Enterprise) impõe limite de 3 plugins ou restrições de projetos persistentes.
3. **Instalação Offline + Download no Windows Corporativo (Spike S01):** Provar que `plugin_package.zip` instala sem acesso à internet no Windows do banco, que o download via `Blob` + `<a download>` funciona no WebView2/Electron do Caido Windows sem ser bloqueado por GPO/CSP, e que **zero processos auxiliares** são criados.
4. **Persistência & Isolamento SQLite (Spike S02):** Provar transações atômicas (`open({ maxConnections: 1, foreignKeys: true })` vs `sdk.meta.db()`), migrações, sobrevivência a reinício e isolamento estrito entre 2 projetos Caido.
5. **Fidelidade do Template XLSX Real (Spike S04):** Com o template real de 4 abas do banco, provar se `exceljs` preserva 100% dos estilos/fórmulas/elementos (sem gráficos/pivots perdidos) ou se o patcher cirúrgico `fflate`+XML é necessário.
