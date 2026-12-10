# R09 — Evidence Engine, Sanitização, Integridade e Custódia

**Fontes:** `Prompt_Mestre_EHT_v2.md`, `EHT_Workbench_Estudo_Consolidado_v2.pdf`, `Harness/SYNAPSE/tools/web-runtime/{evidence,caido}.mjs`, `Referencias/caido-mcp/internal/httputil/redact.go`, `Referencias/deepbug`, `Referencias/caido-sdk` (`crypto.d.ts`, `fs.d.ts`).

---

## 1. Modelo de Três Representações (Por Evidência Materializada)

Uma evidência só é materializada no armazenamento do plugin quando o auditor (ou fluxo explicitamente autorizado) a captura — **nunca** copiamos todo o histórico do proxy.

| Variante | Conteúdo | Uso Permitido | Armazenamento / Exportação |
|---|---|---|---|
| **`raw`** | Cópia fiel da requisição/resposta HTTP ou artefato original capturado (`caido_project_id`, `caido_request_id`, timestamp UTC). | Custódia restrita local / auditoria forense autorizada quando política exigir. | Armazenada apenas localmente sob política de retenção; **EXCLUÍDA por padrão** de exportações ordinárias, relatórios e consumo por IA. |
| **`sanitized`** | Cópia suficiente para revisão técnica por outro auditor, com segredos e PII mascarados de forma consistente e determinística. | Revisão por pares, Evidence Package ZIP, relatórios HTML/DOCX/XLSX. | **Variante padrão** para exportação e revisão. |
| **`ai_safe`** | Visão minimizada adicional (recorte de headers/snippet/estrutura sem PII, sem payload bancário excessivo, com limite adaptativo de bytes — padrão `caido-mcp`). | Consumo opcional pelo SYNAPSE / IA homologada (quando autorizado). | Gerada sob demanda na API de domínio ou no snapshot AI-safe; **toda leitura registrada em audit log**. |

---

## 2. Política Determinística de Mascaramento (Sem Destruir a Prova Técnica)

Lições aprendidas de `SYNAPSE/evidence.mjs`, `SYNAPSE/caido.mjs` e `caido-mcp/internal/httputil/redact.go`:

1. **Headers sensíveis mascarados por padrão (case-insensitive):** `Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`, `X-Api-Key`, `X-Auth-Token`, `Api-Key`, `X-Csrf-Token`, `X-Session-Token` (extensível por engagement).
2. **URLs / Query / Bodies (JSON, form-urlencoded, XML, texto):**
   - Chaves sensíveis (`password`, `passwd`, `secret`, `token`, `access_token`, `refresh_token`, `id_token`, `client_secret`, `cpf`, `cnpj`, `pan`, `cvv`, `card_number`, `conta`, `agencia` — listas configuráveis).
   - Padrões estruturais: JWT (`eyJ...`), Bearer tokens, chaves PEM, CPF/cartão (quando não forem massa sintética explicitamente marcada).
3. **Preservação da prova de vulnerabilidade (Crítico para IDOR / AuthN / Session):**
   - **Problema real:** substituir dois tokens/CPFs diferentes pela mesma string `[REDACTED]` destrói a prova de que *Usuário A* acessou o dado do *Usuário B*!
   - **Solução recomendada (Pseudonimização Determinística por Engagement):** gerar marcadores estáveis com hash truncado salgado por engagement (ex.: `[REDACTED:JWT:a1b2]`, `[REDACTED:CPF:9f3c]`), ou preservar apenas os últimos 2–4 caracteres de tokens se política permitir — mantendo a **distinguibilidade estrutural** sem expor o segredo real!
   - **Revisão humana antes do freeze:** o auditor visualiza o diff `raw` vs `sanitized` na tela de captura e pode marcar trechos adicionais para redação (incluindo redação manual de áreas em screenshots no frontend via `<canvas>` em evolução F2!).
4. **Screenshots e anexos:** no MVP, suportar upload de PNG/JPEG (`<input type="file">`), removendo metadados EXIF no frontend via re-encoding `<canvas>` (100% offline no browser, zero lib extra!) antes de gravar a variante `sanitized`.

---

## 3. Integridade, Proveniência e Limites Honestos de Hash

- Cada variante (`raw`, `sanitized`, `ai_safe`) armazena:
  - `sha256` (calculado via `crypto.createHash("sha256")` no backend QuickJS — confirmado disponível em `quickjs-types/src/caido/crypto.d.ts` `INSPECIONADO NO CÓDIGO` — ou `crypto.subtle.digest("SHA-256")` no frontend).
  - `origin_type` (`caido_http | caido_replay | screenshot | file_upload | note_excerpt`), `caido_project_id?`, `caido_request_id?`, `captured_at_utc`, `captured_by`, `plugin_version`, `redaction_ruleset_version`, `byte_size`.
- **Honestidade sobre custódia (Diretriz R09):**
  - **Um hash SHA-256 sozinho NÃO comprova autoria nem impede adulteração** por alguém que consiga alterar simultaneamente o artefato e o `manifest.json`!
  - O hash prova apenas **integridade detectável** em relação a uma referência confiável (ex.: o hash do pacote ZIP registrado no chamado/ticket institucional, no repositório com controle de acesso da auditoria, ou em pasta de rede com ACL/versionamento/imutabilidade controlada pelo banco).
  - Na submissão para revisão, o pacote gera `manifest.json` + `SHA256SUMS.txt` + hash global do pacote exibido na UI para o auditor colar no registro formal do trabalho.

---

## 4. Estrutura do Evidence Package Imutável (Independente de `.caidobak`)

```text
eht-<engagement-code>-rev<N>-<YYYYMMDD>.zip
├── manifest.json              # Versões (plugin, schema, WSTG, redaction), revisão, autor, hashes
├── SHA256SUMS.txt             # Checksums de todos os arquivos do pacote
├── engagement.json            # Metadados do alvo, escopo formal versionado, perfis (sem senhas!)
├── surface/
│   └── endpoints.jsonl        # Inventário normalizado com origem e classificação de escopo
├── methodology/
│   ├── catalog-ref.json       # Referência/versão congelada WSTG v4.2 (+ overlay institucional)
│   └── executions.jsonl       # Todas as execuções da checklist com estados, justificativas e vínculos
├── findings/
│   └── findings.jsonl         # Findings, instâncias, referências CWE/OWASP e vínculos
├── evidence/
│   ├── index.jsonl            # Metadados, origem, variante (sanitized), hashes
│   └── artifacts/             # Arquivos HTTP (.http/.json) e imagens sanitizadas (NUNCA raw por padrão)
├── review/
│   └── reviews.jsonl          # Submissões, comentários por registro, devoluções, decisões
├── audit-trail.jsonl          # Trilha de mutações críticas e aprovações no engagement
└── reports/
    ├── EHT_<code_revN>.xlsx   # Planilha institucional 4 abas
    └── EHT_<code_revN>.html   # Relatório técnico navegável 100% offline
```

**Regras não negociáveis:**
- Nenhum `.caidobak` é obrigatório para o revisor auditar o trabalho (ele pode ser anexado opcionalmente apenas em área restrita se a equipe possuir licença compatível).
- **Segurança contra ZIP Slip / Path Traversal na importação:** ao importar qualquer pacote ZIP para revisão, normalizar todos os caminhos, rejeitar `..`, caminhos absolutos, symlinks e limites de descompressão (proteção contra ZIP bomb).
- **Retenção e Limpeza:** política explícita para purgar variantes `raw` locais após encerramento/arquivamento formal do EHT.
