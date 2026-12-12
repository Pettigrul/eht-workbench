# Lean Roadmap & Delivery Status — EHT Workbench

**Última atualização:** 12/12/2026  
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

## Plano atual (decidido em 11 e 12/12/2026)

Base: [`R13`](../research/R13-features-interatividade.md) (recursos e interatividade) e [`R14`](../research/R14-checklist-assistido.md) (checklist assistida).

| Fase | Escopo | Situação |
|---|---|---|
| **1. Limpeza e simplificação** | Visual opção A (marcador de cor e texto, sem etiquetas), checklist com OK, NOK, N/A e OOS, formulário rápido de vulnerabilidade com criticidade "A definir", checklists Web e API por trabalho, OWASP Top 10 2025, requisição e resposta lado a lado, backup que leva endpoints para outro Caido, exportação para a base de conhecimento, aba Inteligência reservada | Entregue em 11/12; aguarda conferência no Windows |
| **2. Caido e Replay** | Enviar ao Replay a partir da fila e da vulnerabilidade; "Salvar como evidência" e "Salvar na fila" dentro do Replay, com requisição e resposta | Entregue em 12/12. A matriz de autorização por perfil saiu do plano desta etapa; o teste com outro perfil segue manual, pelo Replay |
| **3. Análise passiva do histórico** | Inventário de parâmetros com os suspeitos (`id`, `url`, `redirect`, `file`, `callback`) ligados ao WSTG; conferência por host de cabeçalhos de segurança, flags de cookie, CORS, mensagens de erro e versões expostas; análise de sessão (abaixo). Sub-aba "Análise do histórico" em Endpoints e fila | Entregue em 12/12; aguarda conferência no Windows |
| **4. JavaScript ampliado** | Sinks de DOM, ouvintes de `postMessage` sem conferência de origem, `postMessage` com destino `*`, chaves do armazenamento local, rotas do roteador, fontes do source map quando ele vem embutido ou já está no histórico (nada é buscado no alvo), botão Reanalisar | Entregue em 12/12; aguarda conferência no Windows |
| **5. Checklist assistida** | "Sinais do tráfego" em cada item: motivos e pontos de partida; sugestão de N/A por ausência de tráfego (GraphQL, WebSocket, upload, `postMessage`) e para Flash, com rascunho de justificativa que só grava quando o auditor salva. Nunca marca OK ou NOK | Entregue em 12/12; aguarda conferência no Windows |
| **6. IA** | Contrato SYNAPSE 1.1: `sinais.json` e `vulnerabilidades.json` opcionais no bundle; guia em `docs/integration/GUIA_IA.md`. Pendentes: sugestão de texto por campo, importação de propostas (itens 7 a 13 da seção 9 do contrato) e entrega do contrato ao SYNAPSE | Parte do plugin entregue em 12/12 |
| **Inteligência** | Importação de dados do ASM e do CMDB na aba Inteligência | Em estudo pelo responsável; formato a definir |

### Análise de sessão (fase 3)

Pedido do responsável em 12/12. Identifica no histórico como a aplicação mantém a sessão e monta a lista do que testar em cada caso. Não envia nada sozinha.

| Mecanismo | Como reconhece | O que sugere testar |
|---|---|---|
| Cookie de sessão (`JSESSIONID`, `ASP.NET_SessionId`, `PHPSESSID` e nomes parecidos) | Nome do cookie e `Set-Cookie` no login | Flags `Secure`, `HttpOnly` e `SameSite`; fixação de sessão; troca do identificador no login; logout que invalida no servidor; tempo de expiração |
| JWT | Três partes base64url em `Authorization`, cookie ou corpo | Algoritmo e `alg: none`; troca de RS para HS; `exp` ausente ou longo; `kid` e `jku`; assinatura não conferida; dados sensíveis no payload |
| OAuth 2.0 e OpenID Connect | Rotas `authorize` e `token`, parâmetros `state`, `code`, `redirect_uri`, `code_challenge` | `state` ausente ou fixo; `redirect_uri` aceito sem conferência; PKCE ausente; token na URL; escopo maior que o pedido |
| SAML | `SAMLRequest` e `SAMLResponse` | Assinatura conferida; reuso da asserção; validade |
| Chave de API | Cabeçalhos como `X-API-Key` | Chave em URL ou JS; mesma chave para perfis diferentes |

Cada sugestão aponta o item do WSTG (SESS, ATHN, ATHZ) e não marca nada sozinha. O payload de JWT aparece decodificado, com assinatura e valores sensíveis ocultados como nas evidências.

Fora do plano: comparar duas respostas lado a lado. O responsável quer só guardar requisição e resposta na evidência e na fila, o que já existe desde 11/12.

## Checklists

| Checklist | Situação |
|---|---|
| Web (OWASP WSTG v4.2, 97 itens) | Disponível |
| API (itens complementares OWASP API Top 10:2023 e itens do WSTG que valem sem navegador) | Disponível |
| Mobile (OWASP MASVS e MASTG) | Em construção; aparece desabilitada no cadastro do alvo |
| Wi-Fi | Planejada; fora da tela até existir |
| Active Directory | Planejada; fora da tela até existir |

---

## Fora do Escopo (Guardrail Anti-Overengineering)
- Qualquer processo auxiliar, servidor externo, Docker, banco em rede SMB, DocFactory, Chromium headless ou CLI externa na estação Windows.
- Scanner que roda sozinho ou aprovação autônoma por IA. Teste ativo entra disparado pelo auditor, só em host do escopo declarado marcado como Autorizado, com limite de taxa e registro do que foi enviado (decisão de 11/12/2026: o responsável testa com autorização explícita).
- Colaboração em tempo real ou designer visual de templates no plugin.
- Cópia de código/regras GPL (`wappalyzer`, `whatweb`, `faraday`, `dradis`, `jxscout`), restritivos (`sysreptor`), non-commercial (`caido-ai-driven`) ou sem licença (`deepbug`, `h1-caido`).
