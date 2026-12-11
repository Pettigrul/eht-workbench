# Ícone do EHT Workbench — alternativas para decisão

**Data:** 11/12/2026 · **Situação:** proposta. Nada foi aplicado ao plugin. A escolha final é sua.

## 1. O que o Caido permite

| Superfície | Formato aceito | Evidência |
|---|---|---|
| Barra lateral (`sdk.sidebar.registerItem`) | Apenas classe FontAwesome, ex.: `"fas fa-rocket"` | `caido-sdk/.../sdks/sidebar.d.ts:26`; tipo `Icon` documentado como "A FontAwesome icon class" (`types/utils.d.ts:33-40`) — código |
| Menu de contexto, botões, slots | Classe FontAwesome (`leadingIcon`, `icon`) | `types/menu.d.ts`, `types/slots.d.ts` — código |
| Página do plugin, cabeçalho | SVG livre, embutido no pacote | Componentes próprios do plugin — código |

**Conclusões:**

- O Caido usa FontAwesome 6. Os plugins de referência usam nomes da v6, como `shield-halved`, `trash-can` e `floppy-disk`. **Tipo:** código.
- O ícone atual `shield-halved` aparece em 4 plugins da amostra. `bullseye` já é o ícone de barra lateral do `h1-caido`. `crosshairs` só aparece dentro de um diálogo do `js-analyzer`, não na barra lateral. **Tipo:** código, amostra de cerca de 50 repositórios.
- Pôr um SVG autoral na barra lateral exigiria uma classe CSS própria sobre um elemento interno do Caido. Isso não é suportado oficialmente e contraria a regra de não depender do DOM do Caido, então não recomendo.

**Estratégia proposta:** um glifo FontAwesome na barra lateral e um SVG autoral, da mesma família visual, no cabeçalho do plugin. Os relatórios levam a identidade do BV, não a do Workbench. Essa correção é do responsável, em 11/12.

## 2. Alternativas

Prévias:

- `preview.png`: 14 a 64 px, temas claro e escuro, simulação do item de barra lateral e glifos FA 6 Free Solid.
- `pixels-16px.png` e `pixels-24px-a-d.png`: pixels reais ampliados.

| | Conceito | SVG autoral | Par FontAwesome (barra lateral) | Leitura em 16 px | Pontos fracos |
|---|---|---|---|---|---|
| **A** | **Retícula aberta** — precisão ofensiva | `a-reticula.svg` | `fas fa-crosshairs` | Boa | Pouco autoral, próxima do glifo padrão. Conotação de mira ou arma, que pode incomodar a liderança de auditoria. A abertura entre arcos e marcas só aparece a partir de cerca de 20 px |
| **D** | **Enquadramento de alvo** — reconhecimento, escopo e captura de evidência | `d-enquadramento.svg` | Sem equivalente; usaria `fas fa-crosshairs` ou `fas fa-binoculars` | Boa | Pode ser lido como "captura de tela" ou "escanear QR". Menos ofensivo |
| **C** | **Superfície mapeada** — nós com um alvo marcado | `c-superficie.svg` | `fas fa-diagram-project` | Fraca; vira uma mancha | Bom conceito, mas parece "compartilhar" ou fluxo e pode se confundir com Sitemap e Workflows do Caido (inferência). Serve como ilustração em relatório, não como ícone |
| **B** | **Lente de investigação** | `b-lente.svg` | `fas fa-magnifying-glass` | Média | É lido como "buscar" ou "ampliar" e colide com a Busca nativa (inferência). **Descartado** |

**Também considerados e descartados para a barra lateral:**

- `fingerprint`: lido como biometria; os traços finos somem em 16 px.
- `satellite-dish`: lido como monitoramento, o enquadramento de SOC que você quer evitar.
- `magnifying-glass-chart`: lido como analytics.
- `location-crosshairs`: lido como GPS ou "minha localização".
- `bullseye`: já usado por outro plugin e lido como "metas".

**Alternativa conservadora:** `fas fa-binoculars`. É distinta em 16 px e comunica reconhecimento. O ponto fraco é uma leve leitura de "vigiar".

## 3. Recomendação

> **Superada em 11/12/2026.** O responsável vetou miras clichê e binóculos e escolheu a variação B2 da direção Bloco, em [`bloco/BLOCO.md`](bloco/BLOCO.md). O texto abaixo fica como histórico.

- **Barra lateral:** `fas fa-crosshairs`.
- **Marca autoral:** conceito **A** (retícula aberta) no cabeçalho do plugin e nos relatórios.

Juntos, dão uma identidade única nas três superfícies. Um avaliador independente chegou à mesma ordem (A > D > C > B) sem conhecer a minha preferência.

Se a conotação de mira for um problema no contexto do banco, use `fas fa-binoculars` na barra lateral com a marca **D**.

**Verificação que só você pode fazer:** olhar a barra lateral do Caido 0.60.0 homologado e confirmar que nenhum item nativo, como Scope, já usa uma retícula parecida.

## 4. Iconografia interna (proposta, para aplicar junto com o ícone)

Regras: um conceito, um ícone; FA 6 Solid em todo o plugin; o ícone nunca carrega sozinho um status, sempre acompanha cor e texto.

| Uso | Hoje | Proposto | Motivo |
|---|---|---|---|
| Barra lateral | `fa-shield-halved` | `fa-crosshairs` | Ver seção 3 |
| Aba "Alvo e escopo" | — | `fa-bullseye` | Alvo |
| Aba "Endpoints e fila" | — | `fa-diagram-project` | Superfície mapeada |
| Aba "Checklist OWASP" | — | `fa-list-check` | Lista de verificação |
| Aba "Vulnerabilidades" | — | `fa-bug` | Convenção de mercado |
| Aba "Exportar" | — | `fa-file-export` | Saída de arquivos |
| Menu "Salvar na fila de análise" | `fa-list-check` | `fa-inbox` | Libera `list-check` para a checklist |
| Menu "Capturar evidência" | `fa-camera` | `fa-paperclip` | A captura é textual; reservar `camera` para screenshots (Bloco 1) |
| Sincronizar histórico | — | `fa-rotate` | — |
| Verificar pacote | — | `fa-circle-check` | — |

Todos os glifos acima foram conferidos numa fonte FA 6 Free Solid local. Glifos acrescentados depois da 6.0, como `file-circle-check`, ficaram de fora para não depender da versão exata do Caido.

## 5. Processo seguido

1. **Pesquisa:** levantamento do SDK e da amostra de plugins.
2. **Quatro conceitos** num grid de 24 px, traço 2, `currentColor`, sem fontes nem arquivos externos.
3. **Renderização local** com a FA 6 Free Solid que já estava instalada na máquina, usada só como fonte, sem executar código de terceiros.
4. **Duas rodadas de autoavaliação e correção:**
   - Na primeira, simplifiquei B e C e reforcei o centro de A.
   - Depois, um avaliador independente fez a revisão e a segunda rodada aplicou as correções dele: ângulo dos arcos de A (a abertura não aparecia em nenhum tamanho) e centro de D.
5. **Loop encerrado** com ganho material confirmado em 24 px. O cinza em 16 px vem do traço de 1,33 px. Uma matriz específica de 16 px só faria sentido se alguma superfície própria usasse esse tamanho.

## 6. Decisões pedidas

1. Ícone da barra lateral: `crosshairs` (recomendado), `binoculars` ou outro.
2. Marca autoral: A (recomendado), D ou nenhuma.
3. Aprovar ou ajustar a iconografia interna da seção 4.
4. Quando aplicar: sugiro junto com a fatia de estabilização, porque a mudança é de baixo risco (três linhas em `frontend/src/index.ts` mais os ícones das abas).
