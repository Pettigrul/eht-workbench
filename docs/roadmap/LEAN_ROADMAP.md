# Lean Roadmap & Delivery Status — EHT Workbench

**Última atualização:** 11/12/2026  
**Abordagem:** **Lean Spec-Driven Development + Vertical Slicing + Just-in-Time Specification** (sem backlog exaustivo especulativo; detalhar cada bloco na hora de construir).  
**Estado vivo detalhado:** ver [`PROJECT_STATE.md`](../../PROJECT_STATE.md) e [`WORKLOG.md`](../WORKLOG.md).

---

## Entregue

| Fase | Escopo | Evidência |
|---|---|---|
| **R&A** | 12 frentes de pesquisa (`R01`–`R12`), arquitetura enxuta | `docs/research/*`, `docs/architecture/*` |
| **F0** | Spikes no Caido `0.60.0` Windows | [`SPIKE_F0_RESULTS.md`](../validation/SPIKE_F0_RESULTS.md) |
| **MVP v0.1.0** | 5 abas, checklist 97 WSTG + 10 API, relatórios XLSX/DOCX/HTML/ZIP | `npm run verify` |
| **v0.2.0** | Estabilização, vínculo evidência e vulnerabilidade, escopo declarado, fila integrada, OpenAPI, leitura de JavaScript, exportação para o SYNAPSE | Conferida no Windows em 11/12/2026 |

## Plano atual (decidido em 11/12/2026)

Base: [`R13`](../research/R13-features-interatividade.md) (recursos e interatividade) e [`R14`](../research/R14-checklist-assistido.md) (checklist assistida).

| Fase | Escopo | Situação |
|---|---|---|
| **1. Limpeza e simplificação** | Visual opção A (marcador de cor e texto, sem etiquetas), checklist com OK, NOK, N/A e OOS, formulário rápido de vulnerabilidade com criticidade "A definir", checklists Web e API por trabalho, OWASP Top 10 2025, requisição e resposta lado a lado, backup que leva endpoints para outro Caido, exportação para a base de conhecimento, aba Inteligência reservada | Entregue em 11/12; aguarda conferência no Windows |
| **2. Checklist assistida** | Sugestões de aplicabilidade e N/A com pontos de teste, a partir dos sinais do tráfego; coleta leve de nomes de cabeçalhos, cookies e parâmetros | Planejada |
| **3. JavaScript ampliado** | Sinks de DOM e `postMessage`, busca de source maps e chunks no escopo autorizado, rotas de SPA, inventário de parâmetros | Planejada |
| **4. Integração com o Caido e teste ativo** | Envio ao Replay, "Salvar como evidência" no Replay, paleta de comandos, progresso no rodapé, matriz de autorização ativa por perfil | Planejada |
| **5. IA** | Contrato SYNAPSE 1.1 (vulnerabilidades no bundle, sugestão de texto por campo), guia para o SYNAPSE usar o plugin, entrega do contrato | Planejada |
| **Inteligência** | Importação de dados do ASM e do CMDB na aba Inteligência | Em estudo pelo responsável; formato a definir |

## Checklists

| Checklist | Situação |
|---|---|
| Web (OWASP WSTG v4.2, 97 itens) | Disponível |
| API (itens complementares OWASP API Top 10:2023 e itens do WSTG que valem sem navegador) | Disponível |
| Mobile (OWASP MASVS e MASTG) | Planejada; fora da tela até existir |
| Wi-Fi | Planejada; fora da tela até existir |
| Active Directory | Planejada; fora da tela até existir |

---

## Fora do Escopo (Guardrail Anti-Overengineering)
- Qualquer processo auxiliar, servidor externo, Docker, banco em rede SMB, DocFactory, Chromium headless ou CLI externa na estação Windows.
- Scanner que roda sozinho ou aprovação autônoma por IA. Teste ativo entra disparado pelo auditor, só em host do escopo declarado marcado como Autorizado, com limite de taxa e registro do que foi enviado (decisão de 11/12/2026: o responsável testa com autorização explícita).
- Colaboração em tempo real ou designer visual de templates no plugin.
- Cópia de código/regras GPL (`wappalyzer`, `whatweb`, `faraday`, `dradis`, `jxscout`), restritivos (`sysreptor`), non-commercial (`caido-ai-driven`) ou sem licença (`deepbug`, `h1-caido`).
