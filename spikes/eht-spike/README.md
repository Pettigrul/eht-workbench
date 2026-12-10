# EHT Workbench — Technical Spikes (Fase F0)

Plugin mínimo 100% offline para validar as incertezas técnicas **S01–S05** no **Caido `0.60.0`** (Omarchy e Windows corporativo), utilizando exclusivamente **dados 100% sintéticos** e **zero processos ou servidores externos**.

## O que este pacote valida
- **S01 (UI, Offline & CSP):** instalação local via `plugin_package.zip`, página `/eht-spike`, item na sidebar, menu contextual (`RequestRow`/`Request`/`Response`), aba oficial ViewMode `"EHT"` em HTTP History/Replay, `zod` v4 com `jitless: true`, zero subprocessos e zero rede externa.
- **S02 (SQLite & Isolamento):** `open({ maxConnections: 1, foreignKeys: true, wal: true })` (com fallback monitorado para `sdk.meta.db()`), `PRAGMA foreign_keys = 1`, rollback atômico, bloqueio de linha órfã e isolamento entre projetos sintéticos + `onProjectChange` com seed inicial.
- **S03 (Surface Paginada):** sincronização incremental paginada via `sdk.requests.query().first(250)` sem hot-path pesado em `onInterceptResponse`.
- **S04 / S05 / S06 (Renderizador Embarcado):** geração 100% em JavaScript no Frontend de:
  - **XLSX 4 abas** (`Dados do Alvo`, `Checklist Web` com 97 cenários WSTG v4.2, `Hosts e Endpoints`, `Vulnerabilidades`) via OOXML puro + `fflate` (com neutralização de formula injection);
  - **DOCX editável no Word** via `docx` v9.16.2 (`fflate`, MIT);
  - **Evidence Package ZIP** (`fflate`) com `manifest.json`, `SHA256SUMS.txt`, evidências sanitizadas por pseudonimização determinística, relatório HTML offline e validação anti-ZIP-slip na importação.

## Como testar no Caido 0.60.0
1. No Caido: **Plugins → Install Package / Install from file** → selecione `dist/plugin_package.zip`.
2. Abra **EHT Spike (F0)** na barra lateral esquerda.
3. Clique em **Executar Suite S02** e verifique `PASS` em todos os 6 checks.
4. Clique em **Baixar XLSX 4 Abas**, **Baixar DOCX Editável** e **Baixar Evidence Package ZIP**; abra os arquivos no Excel/Word/Navegador e teste reimportar o ZIP no botão **Verificar ZIP Importado**.
5. No Gerenciador de Tarefas do Windows, confirme que **nenhum processo filho/auxiliar** é criado pelo `Caido.exe`.
