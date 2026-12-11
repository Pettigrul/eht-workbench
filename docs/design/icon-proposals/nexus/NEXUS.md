# Ícone do EHT Workbench — direção Nexus

**Data:** 11/12/2026
**Situação:** alternativa não escolhida. Em 11/12 o responsável ficou com a direção Bloco, variação B2 (`../bloco/BLOCO.md`).

Este documento substitui a recomendação da seção 3 de `../ICON_PROPOSALS.md`. Em 11/12 o responsável escolheu a direção Nexus e vetou miras clichê e binóculos genéricos. Por isso `fa-crosshairs`, `fa-binoculars` e as marcas A e D saem da lista.

## Como ver

- **Página local:** abra `nexus-preview.html` (nesta pasta) no navegador. No terminal: `xdg-open docs/design/icon-proposals/nexus/nexus-preview.html`.
  - A página não carrega nada de fora.
  - Mostra as três variações em 16, 20, 24, 32 e 64 px, nos temas claro e escuro.
  - Inclui a simulação da barra lateral, o cabeçalho do plugin e os glifos de fallback.
- **Pixels reais:** `pixels-16-24.png` mostra os pixels reais, ampliados oito vezes sem suavização.
  - Linhas 1 e 2: versão de 16 px, nos temas escuro e claro.
  - Linhas 3 e 4: versão de 24 px, nos temas escuro e claro.
  - Ordem das colunas: N1, N2, N3.
- **Página privada no Claude:** a mesma prévia, em formato de canvas. Só o dono vê, até decidir compartilhar.

## O que o Caido permite

- **Barra lateral:** só aceita classe FontAwesome. O SVG autoral não entra ali.
- **Versão da FontAwesome:** o Caido embarca a Free 6.5.1, conforme o cache local do Caido desktop. Glifos da 6.7 em diante, como `hexagon-nodes`, não existem.
- **Ícones já usados pelo Caido:** a própria interface do Caido usa `network-wired`, `project-diagram` e `sitemap`. Esses ficam fora.
- **Onde entra o SVG autoral:**
  - cabeçalho da página do plugin, como componente Vue com SVG inline;
  - documentação.
- **Confirmação pendente:** a versão da FontAwesome e a ausência de colisão foram observadas no Caido 0.58 para Linux. Falta confirmar no 0.60.0 homologado no Windows, depois de importar a próxima versão do plugin.

## Variações

Todas usam `currentColor`. A versão principal usa grade de 24 px e traço 2, para 24, 32 e 64 px. A versão simplificada usa grade de 16 px e traço 1,5, para 16 e 20 px. A centralização é pelo centro de massa da tinta, com margem de 1 px em 24 e 0,5 px em 16.

| Variação | Arquivos | Leitura | Riscos |
|---|---|---|---|
| **N1 Ramificação investigada** (recomendada) | `n1-ramificacao.svg`, `n1-ramificacao-16.svg` | Nó central, dois ramos e um nó vazado sob análise. Investigação e mapeamento. | Em 16 px pode lembrar um boneco de palitos. Leve parentesco com o ícone de compartilhar. |
| **N2 Núcleo sextavado** | `n2-nucleo-sextavado.svg`, `n2-nucleo-sextavado-16.svg` | Porca de bancada com três conexões. É o Nexus mais literal. | De 32 px em diante pode lembrar benzeno. Diz mais "hub de integração" do que investigação. |
| **N3 Núcleo modular** | `n3-nucleo-modular.svg`, `n3-nucleo-modular-16.svg` | Módulo com três conectores. Núcleo técnico sem leitura de química. | É a mais neutra das três e, por isso, a menos memorável. |

Variantes descartadas durante o processo:

- **Cruzamento:** quatro nós em torno de um losango. Em 24 px lê como drone visto de cima.
- **Malha com rota:** grade de pontos com caminho. Lê como o padrão de desbloqueio do Android, um clichê de autenticação.
- **Anel com ponto central na N1:** vira alvo, a mira vetada, e borra em 24 px.

## Fallback na barra lateral (FontAwesome 6.5.1 Free Solid)

| Ordem | Classe | Avaliação |
|---|---|---|
| 1 | `fas fa-draw-polygon` | Nítido em 16 px. Polígono com nós nos vértices: superfície mapeada. Risco: lembrar ferramenta de desenho vetorial. |
| 2 | `fas fa-circle-nodes` | Mais próximo da ideia Nexus. Em 16 px pode ler como seta para a esquerda ou avião de papel. |
| 3 | `fas fa-magnifying-glass-chart` | Lê como investigação e análise. Risco: confusão com a busca do Caido. |

Avaliados e rejeitados:

- **Leitura errada:** `atom` (React, ciência), `cubes` (pacotes, borra em 16 px), `bezier-curve` (app de design), `vector-square` (recorte), `share-nodes` (compartilhar), `code-fork` (git), `toolbox` (maleta) e `screwdriver-wrench` (configurações).
- **Já usados pelo Caido:** `network-wired`, `diagram-project` e `sitemap`.

**Ajuste na iconografia interna:** a seção 4 de `../ICON_PROPOSALS.md` previa `fa-diagram-project` na aba "Endpoints e fila". Como o Caido já usa esse glifo, a sugestão passa a ser `fa-route`, que existe na 6.5.1. O restante da tabela continua válido.

## Processo

1. **Versão da FontAwesome:** verificada no cache local do Caido desktop, só por leitura. Nada foi executado.
2. **Quatro rascunhos** gerados por script, com a geometria calculada.
3. **Ciclo 1, autoavaliação em pixels reais:**
   - Cruzamento descartado (drone).
   - Sextavado ampliado: lia como anel.
   - Malha sem pontos soltos em 16 px.
4. **Ciclo 2:** nova conferência e confirmação da melhora.
5. **Revisão independente, sem a minha conclusão:**
   - Malha descartada (padrão de desbloqueio).
   - Ponto central da Ramificação removido (lia como mira).
   - Centralização refeita.
   - Ramificação indicada como marca principal.
   - `draw-polygon` indicado como fallback, à frente de `circle-nodes`.
6. **Ciclo 3, aplicação crítica da revisão:**
   - A correção proposta aproximava demais o anel do nó central, e a figura passava a ler como lupa. O afastamento foi restabelecido.
   - O núcleo modular tinha ramos horizontais e parecia mesa. Os ramos foram para as diagonais.
   - Entrou um encaixe automático na margem de segurança.
   - Loop encerrado com ganho material confirmado nos pixels.

## Decisões pedidas

1. **Marca autoral:** N1 (recomendada), N2 ou N3.
2. **Glifo da barra lateral:** `draw-polygon` (recomendado), `circle-nodes` ou `magnifying-glass-chart`.
3. **Quando aplicar:** junto com a fatia de estabilização. A mudança é pequena: a classe do ícone em `frontend/src/index.ts`, o SVG no cabeçalho e os ícones das abas.
4. **Validação no Windows:** depois da importação, conferir no Caido 0.60.0 se o glifo aparece e se não colide com os itens nativos.
