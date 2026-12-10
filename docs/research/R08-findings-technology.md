# R08 — Findings, Catálogo de Vulnerabilidades, Retestes e Tecnologia Passiva

**Fontes:** `Referencias/caido-sdk` (`findings.d.ts`), `Referencias/sysreptor`, `Referencias/reptor`, `Referencias/pwndoc`, `Referencias/dradis`, `Referencias/faraday`, `Referencias/wappalyzer`, `Referencias/whatweb`, `Referencias/wafw00f`, `Referencias/csp-auditor`, `Referencias/js-analyzer`.

---

## 1. Modelo de Findings (Superando a Limitação do Finding Nativo Caido)

Como verificado em `caido-sdk/packages/quickjs-types/src/caido/findings.d.ts:37-60` (`INSPECIONADO NO CÓDIGO`), o Finding nativo do Caido aceita apenas `{ title, description?, reporter, dedupeKey?, request }` (1 única requisição, sem criticidade, CWE, OWASP, status ou reteste).

**Solução enxuta (combinando os melhores padrões de Dradis, SysReptor, PwnDoc e Faraday):**
1. **`Finding` (fraqueza lógica consolidada no Engagement):**
   - Identificação & Classificação: `id`, `code` (ex.: `EHT-001`), `title`, `cwe_id?` (opcional — nunca inventar se não aplicável), `owasp_refs[]` (Top 10 / API Top 10 / WSTG IDs), `institutional_criticality` (`Crítica | Alta | Média | Baixa | Informativa` — ajustável à régua oficial do banco), `cvss_score?` + `cvss_vector?` (opcional e **estritamente separado** da criticidade institucional).
   - Narrativa técnica e de auditoria: `description`, `root_cause?`, `technical_impact?`, `business_impact?`, `preconditions?`, `recommendation`, `remediation_complexity?`.
   - Governança: `lifecycle_status` (`hypothesis | draft | confirmed | submitted | accepted | returned | false_positive | rejected`), `provenance` (`human | synapse_proposal | passive_rule`), `author`, `caido_finding_id?` (âncora visual opcional via `sdk.findings.create` com `dedupeKey`).
   - **Nota sobre `AuditIssue` (Ponto de Auditoria):** no MVP, basta um campo opcional `audit_issue_ref` / `audit_issue_group` para vincular múltiplos Findings a um ponto consolidado de auditoria — criar uma entidade/tela separada completa de `AuditIssue` no MVP seria **overengineering** até validarmos o formato final do relatório institucional.
2. **`FindingInstance` (ocorrência concreta por ativo/endpoint — padrão Dradis `Issue ↔ Evidence ↔ Node`):**
   - Evita repetir a mesma descrição de "Cabeçalho X ausente" ou "IDOR em módulo Y" para 12 endpoints.
   - Campos: `id`, `finding_id`, `endpoint_id?`, `asset_label`, `parameter?`, `access_profile_id?`, `status` (`open | fixed | partial | risk_accepted`).
   - Relacionamentos N:N: `finding_evidences (finding_id, instance_id?, evidence_id)` e `finding_test_executions (finding_id, test_execution_id)`.
   - **Preservação de triagem (padrão Faraday):** marcar como `false_positive` ou `rejected` registra `rejection_reason`, exclui do relatório final de vulnerabilidades confirmadas e impede reabertura silenciosa por regras passivas ou propostas de IA.

---

## 2. Catálogo Corporativo de Templates de Vulnerabilidade (Evolução F2/F4, Leve no MVP)

- **Estrutura de template versionado (`FindingTemplate`):** `template_id`, `version`, `title`, `cwe_id`, `owasp_refs[]`, `default_description`, `default_recommendation`, `minimum_evidence_guide`, `confirmation_criteria`, `retest_criteria`, `synapse_kb_ref?` (apenas referência por ID/título à KB do SYNAPSE — **nunca duplicar os 127 arquivos da KB dentro do plugin**!).
- **Regra anti-viés:** severidade/criticidade sugerida pelo template é apenas ponto de partida; a classificação final é sempre contextual e humana.
- **Escopo pragmático:** no MVP, suportar importação/leitura de um arquivo JSON enxuto de templates corporativos (ou criação de finding em branco sem bloquear o auditor se o catálogo ainda estiver sendo construído).

---

## 3. Fluxo de Reteste (Fase F4 — Seam Já Previsto no Modelo)

- Cada reteste cria um novo registro `RetestRecord` ligado a `finding_instance_id`:
  - `id`, `finding_instance_id`, `retest_date`, `environment`, `fix_version_or_ticket`, `result` (`resolved | partially_resolved | not_resolved | inconclusive | blocked`), `notes`, `tester`, `reviewer?`, `evidence_ids[]`.
- **Invariante:** reteste **nunca sobrescreve** a evidência original do achado nem apaga o histórico de severidade; fecha ou atualiza o status de correção da instância preservando rastreabilidade temporal completa.

---

## 4. Technology Intelligence (Fingerprinting Passivo — Fase F4, Higiene Estrita de Licenças)

**Achados decisivos de licença e segurança em `Referencias/` (`INSPECIONADO NO CÓDIGO`):**
- **`HTTPArchive/wappalyzer` (`GPL-3.0`) e `urbanadventurer/WhatWeb` (`GPL-2.0`):** copyleft forte — **PROIBIDO copiar regras JSON, scripts ou código Ruby** para um plugin corporativo não-GPL. Servem apenas como referência arquitetural clean-room (modelo de vetor passivo + confiança `0..100` + `implies`/`excludes`).
- **`EnableSecurity/wafw00f` (`BSD-3-Clause`):** licença permissiva! Dos 172 plugins inspecionados, **55 são puramente passivos** e **56 têm subconjunto passivo** (headers/cookies sem `attack=True`), enquanto **61 são puramente ativos**. As sondas ativas (`xssAttack`/`sqliAttack`/`lfiAttack`/etc.) são **estritamente excluídas**; o subconjunto passivo de headers/cookies pode inspirar/derivar assinaturas passivas de WAF com aviso BSD-3.
- **`csp-auditor` (MIT) e `js-analyzer` (MIT):** excelentes referências de análise 100% passiva local (removendo completamente `npmVerifier.ts` que consulta `registry.npmjs.org`).

**Modelo de `TechnologyObservation` (100% passivo no plugin):**
- Campos: `id`, `engagement_id`, `host`, `category` (`waf | cdn | web_server | framework | auth_idp | security_header | js_lib`), `name`, `detected_version?`, `confidence` (`low | medium | high` ou `0..100`), `signal_source` (`header:server`, `cookie`, `csp_header`, `html_meta`, `manual`), `evidence_request_id`, `first_seen_at`, `last_seen_at`.
- **Regras de honestidade técnica:**
  - *Não observado ≠ ausente* (ex.: ausência de header `X-Powered-By` não prova ausência de framework; ausência de assinatura de WAF não prova ausência de WAF).
  - *Header ≠ versão real* (banners podem ser mascarados ou backported).
  - **Zero fingerprinting ativo no MVP** (sem requisições extras, sem probes de WAF, sem consultas a bancos de CVE na internet).
- **Classificação pragmática:** Fingerprinting automático é **Evolução Natural (F4)**, não requisito bloqueante do MVP. No MVP, o auditor pode registrar observações relevantes de tecnologia/WAF manualmente nos metadados do Alvo/Engagement se precisar, mantendo o escopo enxuto.
