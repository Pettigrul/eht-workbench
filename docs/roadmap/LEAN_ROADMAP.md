# Lean Roadmap & Delivery Status — EHT Workbench

**Última atualização:** 10/12/2026  
**Abordagem:** **Lean Spec-Driven Development + Vertical Slicing + Just-in-Time Specification** (sem backlog exaustivo especulativo; detalhar cada bloco na hora de construir).  
**Estado vivo detalhado:** ver [`PROJECT_STATE.md`](../../PROJECT_STATE.md).

---

## Painel de Fases

| Fase | Escopo | Status Atual | Evidência |
|---|---|---|---|
| **R&A** | 12 frentes de pesquisa (`R01`–`R12`), triagem de 56+ referências, inspeção do SYNAPSE, arquitetura enxuta | **Concluída** | `docs/research/*`, `docs/architecture/*` |
| **F0** | Technical Spikes Go/No-Go (`S01`–`S06`): Caido `0.60.0` Windows, SQLite, Sync 813 endpoints, XLSX OOXML/`fflate`, DOCX | **Concluída** | **`VALIDADO REAL`** ([`SPIKE_F0_RESULTS.md`](../validation/SPIKE_F0_RESULTS.md)) |
| **F1 (MVP v0.1.0)** | Plugin real em `plugin/` com Design System BV 3.0.0: 5 abas (`Alvo e escopo`, `Endpoints e fila`, `Checklist OWASP` 97 WSTG + 10 API, `Vulnerabilidades`, `Exportar` XLSX/DOCX/HTML/ZIP) + menu contextual + ViewMode `EHT` | **Construída** (aguardando avaliação visual no Windows) | **`VALIDADO OFFLINE`** (`npm run verify` + verificador BV `0 erros`) |
| **F1.5 (Bloco 1)** | Refino imediato do MVP: 97 itens WSTG traduzidos para pt-BR, screenshots/prints com remoção de EXIF e tarja opcional embutidos no Word/HTML/ZIP, editores HTTP nativos + comparação lado a lado + ajustes visuais pós-teste | **Próximo** | — |
| **F2 (Bloco 2)** | Modo revisão por snapshot ZIP dentro do Caido (comentários ancorados, aceite/devolução sem `.caidobak`), importação OpenAPI (JSON/YAML via `js-yaml`) e Postman, gráficos SVG BV nos relatórios | **Planejado** | — |
| **F3 (Bloco 3)** | Catálogos pós-MVP (**Mobile MASVS/MASTG**, **Wi-Fi**, **Active Directory**), biblioteca de modelos de vulnerabilidade e controle de retestes preservando evidências originais | **Planejado** | — |
| **F4 (Bloco 4)** | Integração opcional com **SYNAPSE** (offline primeiro via bundle `ai-safe` + importação de `propostas.json`, live opt-in se autorizado) e detecção passiva de tecnologias/WAF (`wafw00f` passivo BSD-3) | **Planejado** | — |

---

## Fora do Escopo (Guardrail Anti-Overengineering)
- Qualquer processo auxiliar, servidor externo, Docker, banco em rede SMB, DocFactory, Chromium headless ou CLI externa na estação Windows.
- Tráfego ativo automatizado / scanner ofensivo ou aprovação autônoma por IA.
- Colaboração em tempo real ou designer visual de templates no plugin.
- Cópia de código/regras GPL (`wappalyzer`, `whatweb`, `faraday`, `dradis`), restritivos (`sysreptor`), non-commercial (`caido-ai-driven`) ou sem licença (`deepbug`, `h1-caido`).
