# Registro de trabalho e handoff — EHT Workbench

Registro curto para retomar o trabalho em outra sessão ou ferramenta. O estado oficial do produto continua em `PROJECT_STATE.md`. Este arquivo deve ser incorporado a ele quando a reconciliação documental for aprovada (P1-10 da revisão).

**Última atualização:** 11/12/2026

## Etapa atual

Fatia de estabilização implementada no ramo `fix/estabilizacao-p0-p1`: P0-1 a P0-3, P1-1 a P1-6 e o ícone B2. O responsável aprovou em 11/12. **Aguarda validação no Caido 0.60.0 do Windows.** Nada foi commitado.

## Concluído

| Data | Entrega | Onde |
|---|---|---|
| 11/12 | Revisão independente de arquitetura, código, metodologia, SYNAPSE e documentação | `docs/review/INDEPENDENT_REVIEW.md` |
| 11/12 | Quatro alternativas de ícone com prévias e iconografia interna (recomendação superada) | `docs/design/icon-proposals/ICON_PROPOSALS.md` |
| 11/12 | Direção Nexus: três variações, versão de 16 px, fallback FA e prévia local | `docs/design/icon-proposals/nexus/NEXUS.md` |
| 11/12 | Direção Bloco, a partir de referência do responsável: duas variações em três níveis de detalhe, fallback `fa-cube` | `docs/design/icon-proposals/bloco/BLOCO.md` |
| 11/12 | Fatia de estabilização P0-1 a P0-3 e P1-1 a P1-6, com ícone B2 aplicado | ramo `fix/estabilizacao-p0-p1`, seção abaixo |

## Fatia de estabilização (11/12)

| Item | O que mudou | Onde |
|---|---|---|
| P0-1 | A importação de outro projeto copia os dados com novos identificadores e não toca no projeto de origem. Tudo grava em uma transação. A tela mostra a origem e as contagens e pede confirmação antes de gravar. | `backend/src/importer.ts`, `backend/src/index.ts`, `TabExport.vue` |
| P0-2 | A sanitização cobre parâmetros `chave=valor`, JSON, XML, cookies, JWT truncado, e-mail, CPF e CNPJ com dígito verificador e cartão com Luhn. É idempotente e marca o corte de capturas longas. Antes de salvar uma evidência, uma janela mostra o texto sanitizado e o que foi ocultado. | `shared/src/sanitize.ts`, `EvidencePreviewDialog.vue` |
| P0-3 | A sincronização continua do último cursor, com opção de ler de novo desde o início. A cobertura da leitura aparece na aba Endpoints, na planilha (aba Hosts e Endpoints) e no `manifest.json` do pacote. | `backend/src/index.ts`, `TabSurfaceQueue.vue`, `renderer/xlsx.ts` |
| P1-1 | As abas Alvo, Checklist e Vulnerabilidades não perdem edições quando os dados recarregam ao fundo. Trocar de item com alterações pendentes pede decisão. As abas ficam vivas ao alternar; trocar de projeto descarta tudo. | `composables/useDirty.ts`, `views/App.vue` |
| P1-2 | Migrações por `PRAGMA user_version`, cada uma em transação. Gravações em lote usam `withTransaction`. O caminho do banco aparece no log. | `backend/src/schema.ts`, `backend/src/db.ts` |
| P1-3 | Nome do auditor declarado por máquina. Evidências, execuções e vulnerabilidades registram autor e data da última alteração. | `TabEngagement.vue`, `backend/src/index.ts` |
| P1-4 | Vulnerabilidades nascem como Rascunho. O relatório tem a situação Rascunho ou Versão final, decidida na aba Exportar. Enquanto for rascunho, Word, HTML e planilha saem com "Rascunho · versão não submetida". | `TabExport.vue`, `renderer/*.ts` |
| P1-5 | Regras de coerência da checklist no backend. Novas conferências: falha sem vulnerabilidade, bloqueio sem limitação, vínculos órfãos, vulnerabilidade confirmada sem evidência, autoria ausente e leitura incompleta. Excluir evidência vinculada é bloqueado. | `shared/src/index.ts`, `backend/src/index.ts` |
| P1-6 | Endpoints novos entram como Pendente, tanto na sincronização quanto no cadastro manual. O escopo do Caido não classifica mais nada como Autorizado. | `backend/src/index.ts`, `TabSurfaceQueue.vue` |
| Ícone | Barra lateral com `fas fa-cube`. B2 compacto no cabeçalho do plugin, na cor Atlantic. Fora dos relatórios. | `frontend/src/index.ts`, `views/App.vue` |

Formato do backup: `1.1`. Backups `1.0` continuam importáveis.

Uma revisão independente do código, feita por subagente, apontou oito problemas. Todos foram tratados antes de gerar o pacote:

- a primeira sincronização depois da atualização recomeça do início, porque o cursor da 0.1.0 não servia para retomar;
- "Ler de novo desde o início" zera as contagens antes de somar;
- no banco padrão do plugin (caso de falha ao abrir o arquivo próprio), as transações explícitas ficam desligadas e o log avisa;
- a sanitização passou a cobrir também fragmento de URL, JSON escapado, JSON codificado em URL, atributos XML e CDATA;
- o texto revisado na prévia não é mais cortado sem aviso, e texto vazio é recusado;
- o aviso de "dados do alvo mudaram" só aparece quando o conteúdo mudou;
- na importação, vulnerabilidades novas no projeto recebem o próximo número da sequência. A tela diz que evidências existentes ficam como estão e que importar o mesmo arquivo de novo cria cópias.

Limitação conhecida: a importação não reconhece um backup já importado. Fica para decisão futura.

### Conferir no Windows (Caido 0.60.0)

1. Importar `plugin/dist/plugin_package.zip` sobre a versão anterior, com um projeto que já tenha dados. O plugin deve abrir sem erro e manter os dados (migração do banco).
2. Barra lateral: o cubo aparece e não se confunde com outro item.
3. Cabeçalho do plugin: o ícone B2 aparece ao lado do título.
4. Capturar evidência pelo menu de contexto de uma requisição: a janela de prévia abre, mostra o que foi ocultado e salva.
5. Sincronizar histórico duas vezes: a segunda rodada continua de onde parou e a contagem de requisições lidas aumenta.
6. Editar um campo na aba Alvo, ir para outra aba e voltar: a edição continua lá.
7. Exportar um backup em um projeto e importar em outro: a tela pede confirmação e o projeto de origem fica igual.

## Testes executados (somente locais, dados sintéticos)

- Estabilização (11/12): `npm run typecheck`, `npm test` (19 testes), `npm run build` e `npm run verify` passaram.
- `npm test` cobre importação entre projetos, transação com falha no meio, migração de banco 0.1.0 (incluindo o cursor antigo), numeração na importação, sanitização, idempotência, regras de coerência e conferências.
- Revisão anterior: `npm run typecheck` e `npm run verify` passaram.
- Varredura do `plugin_package.zip`: sem rede, subprocesso nem `eval`.
- Testes sintéticos que **confirmaram defeitos**:
  - importação entre projetos (D-01);
  - sanitização (E-01);
  - estados contraditórios (M-03);
  - verificação de ZIP (X-03);
  - CSS global (U-03).
- Os scripts ficaram na área temporária da sessão. A seção 13 da revisão descreve como recriá-los.

## Decisões pendentes (do responsável)

1. ~~Itens P0/P1~~: **decidido em 11/12.** P0-1 a P0-3 e P1-1 a P1-6. Implementados; falta a conferência no Windows.
2. Licença das fontes BV no repositório (G-02).
3. ~~Marca autoral~~: **decidida em 11/12.** B2 Superfície destacada, com `fas fa-cube` na barra lateral, em `design/icon-proposals/bloco/BLOCO.md`. A marca fica só no plugin; os relatórios levam a identidade do BV. Aplicada na fatia de estabilização. O responsável confere o ícone no Caido 0.60.0 depois de importar a próxima versão.
4. Reconciliação documental proposta na seção 6.3 da revisão.

## Próximas ações sugeridas (após decisão)

1. Conferência no Windows da fatia de estabilização (lista acima) e commit do ramo.
2. Higiene de entrega: P1-7, P1-9 e P1-10.
3. Roteiro de validação no Windows (seção 11 da revisão).

## Fatos verificados nesta etapa

- O Caido embarca a FontAwesome Free 6.5.1. A fonte foi o cache local do Caido desktop 0.58 no Linux; falta confirmar no 0.60.0 do Windows.
- A interface do Caido já usa `network-wired`, `project-diagram` e `sitemap`.

## Bloqueadores externos

- Autorização formal da Segurança da Informação para o plugin.
- Prazo de retenção das evidências originais.
- Modelo institucional da planilha e régua de criticidade.

## Notas de método

- Subagentes usados nesta etapa:
  - verificação do SYNAPSE;
  - fidelidade do catálogo;
  - avaliação independente dos ícones, em duas rodadas: conceitos iniciais e Nexus;
  - revisão independente do código da fatia de estabilização.
- Arquivos que não estão no Git: `spikes.zip` e `docs.zip` na raiz (G-04).
