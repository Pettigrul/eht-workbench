# Ícone do EHT Workbench — direção Bloco

**Data:** 11/12/2026
**Situação:** **B2 escolhida pelo responsável em 11/12/2026**, com `fas fa-cube` na barra lateral. Ainda não aplicada ao plugin. A aplicação vai junto com a próxima versão, e o responsável confere no Caido 0.60.0 depois de importar.

Em 11/12 o responsável mandou uma imagem de referência: um cubo isométrico com um nó no centro e traços curtos nas arestas ocultas. Os desenhos desta pasta são próprios, construídos a partir dessa ideia. Não são cópia da imagem. A origem da referência não é conhecida. Como a B2 escolhida se afasta da referência pela face preenchida, e como a marca fica só dentro do plugin, o risco é baixo.

A direção Nexus (`../nexus/NEXUS.md`) continua documentada como alternativa.

## Como ver

- **Página local:** `xdg-open docs/design/icon-proposals/bloco/bloco-preview.html`. A página não carrega nada de fora.
- **Página privada no Claude:** é a prancha "Direção Bloco", no mesmo canvas da direção Nexus.

## Onde a marca aparece

- **Barra lateral do Caido:** glifo `fas fa-cube`.
- **Cabeçalho da página do plugin:** SVG B2 compacto, em 24 px.
- **Documentação do projeto:** README e documentos internos.
- **Fora dos relatórios:** HTML, Word, Excel e ZIP de entrega levam a identidade do BV, conforme o design system. A marca do Workbench não aparece neles.

## Ideia

O bloco é a bancada: o objeto sob análise. O nó no encontro das arestas é o núcleo técnico. Nas versões grandes, as arestas ocultas aparecem só no começo, como a parte escondida que a análise revela. Na B2, a face superior preenchida representa a superfície de ataque em evidência.

## Arquivos

Todos usam `currentColor` e traço 2 em grade de 24 px, ou traço 1,5 em grade de 16 px.

| Variação | Detalhada (32 px ou mais) | Compacta (24 px) | Simplificada (16 e 20 px) |
|---|---|---|---|
| **B1 Bloco revelado** | `b1-bloco-revelado.svg` | `b1-bloco-revelado-24.svg` | `b1-bloco-revelado-16.svg` |
| **B2 Superfície destacada** | `b2-superficie-destacada.svg` | `b2-superficie-destacada-24.svg` | `b2-superficie-destacada-16.svg` |

- As arestas ocultas só aparecem na versão detalhada. Em 24 px elas congestionavam o miolo do cubo.
- A **B1** é a mais fiel à referência.
- A **B2** é a mais legível em 16 px e combina com o glifo da barra lateral.

Variações descartadas:

- **Núcleo solto:** o Y para antes do nó, que fica isolado. O ponto sobre o traço vertical forma um buraco de fechadura, clichê de cadeado.
- **Núcleo vazado:** o nó vira um anel. Lê como volante ou como a estrela de uma montadora conhecida, com risco de marca.

## Barra lateral

- **Glifo recomendado:** `fas fa-cube`. Existe na FontAwesome 6.5.1 embarcada no Caido e é nítido em 16 px.
- **Colisão:** a interface do Caido não usa esse glifo. Um plugin de terceiros instalado nesta máquina usa.
- **Leitura:** o cubo pode lembrar "pacote" ou "módulo". O rótulo "EHT Workbench" ao lado resolve.

## Processo

1. **Ciclo 1:** três variações geradas por script e conferidas em pixels reais de 16, 24 e 64 px.
   - O núcleo solto foi descartado.
   - As arestas ocultas ficaram só a partir de 32 px.
2. **Ciclo 2:** a versão de 16 px ganhou um nó maior e a terceira variação passou a ter núcleo vazado.
   - O núcleo vazado foi descartado.
   - B1 e B2 ficaram limpas em todos os tamanhos.
3. **Sem revisor independente nesta rodada:** a referência veio do próprio responsável, e a escolha visual é dele.

## Decisões

1. **Marca:** B2, Superfície destacada. Decidida em 11/12.
2. **Barra lateral:** `fas fa-cube`, que acompanha a B2.
3. **Relatórios:** sem a marca do Workbench; levam a identidade do BV.
4. **Pendente:** validação no Windows. Depois da importação da próxima versão, conferir o ícone no Caido 0.60.0.
