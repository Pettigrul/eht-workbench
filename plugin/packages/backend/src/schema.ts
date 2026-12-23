// Esquema do banco e migrações. Sem dependência do SDK do Caido, para poder ser testado.
import type { MiniDb } from "./importer.ts";

// Executa várias escritas como uma unidade: ou todas valem, ou nenhuma.
// Deve ser chamada dentro de withSerializedWrite, que garante uma escrita por vez.
// Transação explícita só é segura com uma única conexão. No banco padrão do plugin
// (sdk.meta.db) o tamanho do pool é desconhecido, então as transações ficam desligadas.
let transactionsEnabled = true;
export function setTransactionsEnabled(enabled: boolean): void {
  transactionsEnabled = enabled;
}

export async function withTransaction<T>(db: MiniDb, fn: () => Promise<T>): Promise<T> {
  if (!transactionsEnabled) return fn();
  await db.exec("BEGIN IMMEDIATE;");
  try {
    const result = await fn();
    await db.exec("COMMIT;");
    return result;
  } catch (e) {
    try {
      await db.exec("ROLLBACK;");
    } catch {
      // A transação pode já ter sido desfeita pelo próprio SQLite.
    }
    throw e;
  }
}

// Migrações numeradas. PRAGMA user_version guarda a última aplicada.
// Bancos criados pela versão 0.1.0 estão na versão 0 com as tabelas da migração 1 já criadas,
// por isso a migração 1 usa CREATE TABLE IF NOT EXISTS.
export const MIGRATIONS: Array<{ version: number; sql: string }> = [
  { version: 1, sql: baselineSql() },
  {
    version: 2,
    sql: `
      ALTER TABLE engagements ADD COLUMN report_status TEXT NOT NULL DEFAULT 'Rascunho';
      ALTER TABLE checklist_executions ADD COLUMN updated_by TEXT NOT NULL DEFAULT '';
      ALTER TABLE findings ADD COLUMN updated_by TEXT NOT NULL DEFAULT '';
      ALTER TABLE sync_checkpoints ADD COLUMN requests_scanned_total INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE sync_checkpoints ADD COLUMN history_complete INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      -- A versão 0.1.0 guardava o cursor anterior à última página lida e não contava requisições.
      -- A primeira sincronização depois da atualização recomeça do início para a cobertura ficar correta.
      UPDATE sync_checkpoints SET last_cursor = NULL;
    `,
  },
  {
    version: 3,
    sql: `
      -- Arquivos JavaScript lidos do tráfego. Guarda só o resultado da leitura:
      -- rotas, URLs externas, indícios de segredo mascarados e referência a source map.
      CREATE TABLE IF NOT EXISTS js_assets (
        id TEXT PRIMARY KEY,
        caido_project_id TEXT NOT NULL,
        caido_request_id TEXT NOT NULL,
        url TEXT NOT NULL,
        host TEXT NOT NULL,
        content_sha256 TEXT NOT NULL,
        bytes INTEGER NOT NULL,
        truncated INTEGER NOT NULL DEFAULT 0,
        endpoints_json TEXT NOT NULL DEFAULT '[]',
        external_urls_json TEXT NOT NULL DEFAULT '[]',
        secrets_json TEXT NOT NULL DEFAULT '[]',
        source_map_url TEXT NOT NULL DEFAULT '',
        analyzed_at TEXT NOT NULL,
        UNIQUE (caido_project_id, content_sha256)
      );
      CREATE INDEX IF NOT EXISTS idx_js_assets_project ON js_assets (caido_project_id);
      CREATE INDEX IF NOT EXISTS idx_js_assets_request ON js_assets (caido_project_id, caido_request_id);
    `,
  },
  {
    version: 4,
    sql: `
      -- Registro das exportações para o SYNAPSE. Só inclusão; usado para encadear o previousBundleHash.
      CREATE TABLE IF NOT EXISTS synapse_bundles (
        bundle_id TEXT PRIMARY KEY,
        caido_project_id TEXT NOT NULL,
        bundle_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        location TEXT NOT NULL,
        fallback INTEGER NOT NULL DEFAULT 0,
        counts_json TEXT NOT NULL DEFAULT '{}'
      );
      CREATE INDEX IF NOT EXISTS idx_synapse_bundles_project ON synapse_bundles (caido_project_id, created_at);
    `,
  },
  {
    version: 5,
    sql: `
      -- Checklists aplicáveis ao trabalho (Web, API). Trabalhos existentes ficam com as duas.
      ALTER TABLE engagements ADD COLUMN checklists_json TEXT NOT NULL DEFAULT '["web","api"]';
      -- Nota curta do analista no formulário rápido de vulnerabilidade.
      ALTER TABLE findings ADD COLUMN analyst_note TEXT NOT NULL DEFAULT '';
    `,
  },
  {
    version: 6,
    sql: `
      -- Modalidade com o nome usado pelo time: Blackbox, Graybox e Whitebox.
      UPDATE engagements SET modality = CASE modality
        WHEN 'Caixa preta' THEN 'Blackbox'
        WHEN 'Caixa branca' THEN 'Whitebox'
        WHEN 'Caixa cinza' THEN 'Graybox'
        ELSE modality END;
      -- Achados extras da leitura de JavaScript (sinks de DOM, mensagens, rotas, source map).
      ALTER TABLE js_assets ADD COLUMN extras_json TEXT NOT NULL DEFAULT '{}';
      -- Resultado da análise passiva do histórico, um por projeto.
      CREATE TABLE IF NOT EXISTS passive_reports (
        caido_project_id TEXT PRIMARY KEY,
        report_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 7,
    sql: `
      -- Operação direta do SYNAPSE (contrato 2.0): origem e revisão de cada registro.
      ALTER TABLE checklist_executions ADD COLUMN agent_origin TEXT NOT NULL DEFAULT '';
      ALTER TABLE checklist_executions ADD COLUMN review_state TEXT NOT NULL DEFAULT 'reviewed';
      ALTER TABLE findings ADD COLUMN agent_origin TEXT NOT NULL DEFAULT '';
      ALTER TABLE findings ADD COLUMN review_state TEXT NOT NULL DEFAULT 'reviewed';
      ALTER TABLE evidences ADD COLUMN agent_origin TEXT NOT NULL DEFAULT '';
      -- Registro das alterações do SYNAPSE. Só inclusão: desfazer grava uma linha nova.
      CREATE TABLE IF NOT EXISTS agent_changes (
        id TEXT PRIMARY KEY,
        caido_project_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        run_id TEXT NOT NULL,
        investigation_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        request_hash TEXT NOT NULL DEFAULT '',
        function_name TEXT NOT NULL,
        target_kind TEXT NOT NULL DEFAULT '',
        target_id TEXT NOT NULL DEFAULT '',
        target_label TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        message TEXT NOT NULL DEFAULT '',
        rationale TEXT NOT NULL DEFAULT '',
        active_traffic_used INTEGER NOT NULL DEFAULT 0,
        consent_json TEXT NOT NULL DEFAULT 'null',
        before_json TEXT NOT NULL DEFAULT 'null',
        after_json TEXT NOT NULL DEFAULT 'null',
        undo_of TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_changes_key ON agent_changes (caido_project_id, idempotency_key);
      CREATE INDEX IF NOT EXISTS idx_agent_changes_project ON agent_changes (caido_project_id, created_at);
    `,
  },
  {
    version: 8,
    sql: `
      -- Evidência em cadeia: todas as requisições da evidência, na ordem dos passos.
      ALTER TABLE evidences ADD COLUMN caido_request_ids_json TEXT NOT NULL DEFAULT '[]';
      -- Situação do teste em cada endpoint, marcada pelo auditor.
      ALTER TABLE endpoints ADD COLUMN test_status TEXT NOT NULL DEFAULT 'not_tested';
    `,
  },
];
export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version;

// Separa um bloco de SQL em comandos. Tira comentários de linha e respeita texto entre aspas.
// Cada comando vai ao banco numa chamada própria: o banco padrão do plugin em algumas versões
// do Caido não executa todos os comandos de um bloco, e a migração ficava marcada como feita
// sem as tabelas existirem.
export function splitSqlStatements(sql: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!;
    if (quote !== null) {
      cur += ch;
      if (ch === quote) {
        if (sql[i + 1] === quote) {
          cur += sql[++i];
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
      cur += "\n";
      continue;
    }
    if (ch === ";") {
      if (cur.trim() !== "") out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim() !== "") out.push(cur.trim());
  return out;
}

async function readUserVersion(db: MiniDb): Promise<number> {
  const row = await (await db.prepare("PRAGMA user_version;")).get<{ user_version: number }>();
  return Number(row?.user_version ?? 0);
}

async function setUserVersion(db: MiniDb, version: number): Promise<void> {
  await db.exec(`PRAGMA user_version = ${Number(version)}`);
}

export async function runMigrations(db: MiniDb): Promise<void> {
  let current = await readUserVersion(db);
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await withTransaction(db, async () => {
      for (const statement of splitSqlStatements(m.sql)) await db.exec(statement);
      await setUserVersion(db, m.version);
    });
    current = m.version;
  }
}

// Tabelas e colunas que as migrações criam, lidas do próprio SQL das migrações.
// As colunas da criação de cada tabela vêm junto com ela; aqui entram as acrescentadas depois.
export function expectedSchema(): { tables: string[]; columns: Array<{ table: string; column: string }> } {
  const tables = new Set<string>();
  const columns: Array<{ table: string; column: string }> = [];
  for (const m of MIGRATIONS) {
    for (const statement of splitSqlStatements(m.sql)) {
      const created = /^CREATE TABLE IF NOT EXISTS (\w+)/i.exec(statement);
      if (created) tables.add(created[1]!);
      const added = /^ALTER TABLE (\w+) ADD COLUMN (\w+)/i.exec(statement);
      if (added) columns.push({ table: added[1]!, column: added[2]! });
    }
  }
  return { tables: [...tables], columns };
}

export async function missingSchema(db: MiniDb): Promise<string[]> {
  const expected = expectedSchema();
  const missing: string[] = [];
  const tableStmt = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?;");
  const absentTables = new Set<string>();
  for (const table of expected.tables) {
    if (!(await tableStmt.get(table))) {
      absentTables.add(table);
      missing.push(table);
    }
  }
  const columnStmt = await db.prepare("SELECT name FROM pragma_table_info(?) WHERE name = ?;");
  for (const { table, column } of expected.columns) {
    if (absentTables.has(table)) continue;
    if (!(await columnStmt.get(table, column))) missing.push(`${table}.${column}`);
  }
  return missing;
}

function isDuplicateColumn(e: unknown): boolean {
  return /duplicate column/i.test(String(e instanceof Error ? e.message : e));
}

// Aplica as migrações e confere o resultado. Se faltar tabela ou coluna, mesmo com a versão
// do esquema em dia, refaz todas as migrações. Elas são seguras para repetir: tabelas e índices
// usam IF NOT EXISTS, coluna já existente é ignorada e as atualizações de dados não mudam
// o que já foi convertido. Retorna o que foi reparado, para o registro do Caido.
export async function ensureSchema(db: MiniDb): Promise<{ repaired: string[]; versionBefore: number }> {
  const versionBefore = await readUserVersion(db);
  await runMigrations(db);
  const missing = await missingSchema(db);
  if (missing.length === 0) return { repaired: [], versionBefore };
  await withTransaction(db, async () => {
    for (const m of MIGRATIONS) {
      for (const statement of splitSqlStatements(m.sql)) {
        try {
          await db.exec(statement);
        } catch (e) {
          if (!isDuplicateColumn(e)) throw e;
        }
      }
    }
    await setUserVersion(db, LATEST_SCHEMA_VERSION);
  });
  const still = await missingSchema(db);
  if (still.length > 0) {
    throw new Error(
      `o banco do plugin continua sem ${still.slice(0, 8).join(", ")}${still.length > 8 ? " e outros" : ""} depois da migração`,
    );
  }
  return { repaired: missing, versionBefore };
}

function baselineSql(): string {
  return `
    CREATE TABLE IF NOT EXISTS engagements (
      caido_project_id TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      caido_project_name TEXT NOT NULL,
      work_name TEXT NOT NULL,
      system_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      lead_auditor TEXT NOT NULL,
      reviewer TEXT NOT NULL,
      modality TEXT NOT NULL,
      authorization_ref TEXT NOT NULL,
      classification TEXT NOT NULL,
      methodology_version TEXT NOT NULL,
      hosts_json TEXT NOT NULL,
      surfaces_json TEXT NOT NULL,
      profiles_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS endpoints (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      composite_key TEXT NOT NULL,
      scheme TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      method TEXT NOT NULL,
      normalized_path TEXT NOT NULL,
      operation_discriminator TEXT NOT NULL,
      sample_url TEXT NOT NULL,
      origin_source TEXT NOT NULL,
      scope_class TEXT NOT NULL,
      is_static_noise INTEGER NOT NULL DEFAULT 0,
      hit_count INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT NOT NULL,
      UNIQUE (caido_project_id, composite_key)
    );

    CREATE TABLE IF NOT EXISTS request_queue (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      caido_request_id TEXT NOT NULL,
      method TEXT NOT NULL,
      host TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER,
      profile_name TEXT NOT NULL,
      queue_status TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (caido_project_id, caido_request_id)
    );

    CREATE TABLE IF NOT EXISTS evidences (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      origin_type TEXT NOT NULL,
      caido_request_id TEXT,
      profile_name TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      sanitized_text TEXT NOT NULL,
      sanitized_sha256 TEXT NOT NULL,
      redactions_count INTEGER NOT NULL DEFAULT 0,
      captured_by TEXT NOT NULL,
      captured_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checklist_executions (
      caido_project_id TEXT NOT NULL,
      catalog_item_id TEXT NOT NULL,
      applicability TEXT NOT NULL,
      execution_status TEXT NOT NULL,
      outcome TEXT NOT NULL,
      justification TEXT NOT NULL,
      limitations TEXT NOT NULL,
      evidence_notes TEXT NOT NULL,
      linked_evidence_ids_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (caido_project_id, catalog_item_id)
    );

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      sequence_no INTEGER NOT NULL,
      audit_issue_ref TEXT NOT NULL,
      title TEXT NOT NULL,
      owasp_classification TEXT NOT NULL,
      cwe TEXT NOT NULL,
      criticality TEXT NOT NULL,
      cvss_score TEXT NOT NULL,
      cvss_vector TEXT NOT NULL,
      status TEXT NOT NULL,
      description TEXT NOT NULL,
      impact TEXT NOT NULL,
      recommendation TEXT NOT NULL,
      affected_assets TEXT NOT NULL,
      linked_test_ids_json TEXT NOT NULL,
      linked_evidence_ids_json TEXT NOT NULL,
      caido_finding_id TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_checkpoints (
      caido_project_id TEXT PRIMARY KEY,
      last_cursor TEXT,
      last_synced_at TEXT NOT NULL
    );
  `;
}

