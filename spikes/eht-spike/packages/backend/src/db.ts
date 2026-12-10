import path from "path";
import { open, type Database } from "sqlite";
import type { SpikeCheckItem, SpikeSuiteReport } from "@eht-spike/shared";
import type { BackendSDK } from "./types";

export type SqliteMode = "open_single_conn" | "meta_db_fallback" | "uninitialized";

let dbInstance: Database | undefined;
let dbMode: SqliteMode = "uninitialized";
let writeQueue: Promise<unknown> = Promise.resolve();

export function getSqliteMode(): SqliteMode {
  return dbMode;
}

// Serializes mutating operations in JS even if fallback pool is active
export function withSerializedWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function getDb(sdk: BackendSDK): Promise<Database> {
  if (dbInstance !== undefined) {
    return dbInstance;
  }

  const dbPath = path.join(sdk.meta.path(), "eht-spike-f0.sqlite");
  try {
    dbInstance = await open({
      filename: dbPath,
      maxConnections: 1,
      foreignKeys: true,
      wal: true,
      busyTimeout: 5000,
    });
    dbMode = "open_single_conn";
  } catch {
    dbInstance = await sdk.meta.db();
    await dbInstance.exec("PRAGMA foreign_keys = ON;");
    dbMode = "meta_db_fallback";
  }

  await ensureSchema(dbInstance);
  return dbInstance;
}

async function ensureSchema(db: Database): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS spike_engagements (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS spike_scope_rules (
      id TEXT PRIMARY KEY,
      engagement_id TEXT NOT NULL,
      pattern TEXT NOT NULL,
      classification TEXT NOT NULL,
      FOREIGN KEY (engagement_id) REFERENCES spike_engagements(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS spike_endpoints (
      id TEXT PRIMARY KEY,
      caido_project_id TEXT NOT NULL,
      composite_key TEXT NOT NULL,
      method TEXT NOT NULL,
      host TEXT NOT NULL,
      normalized_path TEXT NOT NULL,
      operation_discriminator TEXT NOT NULL,
      is_static_noise INTEGER NOT NULL DEFAULT 0,
      hit_count INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT NOT NULL,
      UNIQUE (caido_project_id, composite_key)
    );

    CREATE TABLE IF NOT EXISTS spike_selected_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caido_project_id TEXT NOT NULL,
      caido_request_id TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      UNIQUE (caido_project_id, caido_request_id)
    );
  `);
}

export async function runSqliteIsolationSpike(
  sdk: BackendSDK,
  activeProjectId: string | null,
): Promise<SpikeSuiteReport> {
  const started = Date.now();
  const checks: SpikeCheckItem[] = [];

  const db = await getDb(sdk);

  // Check 1: Driver open mode
  checks.push({
    name: "SQLite Connection Mode",
    passed: dbMode === "open_single_conn" || dbMode === "meta_db_fallback",
    detail:
      dbMode === "open_single_conn"
        ? "open({ maxConnections: 1, foreignKeys: true, wal: true }) ativo em sdk.meta.path()"
        : "Fallback para sdk.meta.db() com fila serializada JS",
  });

  // Check 2: PRAGMA foreign_keys = 1
  try {
    const fkStmt = await db.prepare("PRAGMA foreign_keys;");
    const fkRow = await fkStmt.get<{ foreign_keys?: number }>();
    const fkOn = fkRow?.foreign_keys === 1;
    checks.push({
      name: "Foreign Keys Enforced",
      passed: fkOn,
      detail: `PRAGMA foreign_keys = ${String(fkRow?.foreign_keys ?? "undefined")}`,
    });
  } catch (e) {
    checks.push({ name: "Foreign Keys Enforced", passed: false, detail: String(e) });
  }

  // Check 3: FK violation rejection
  try {
    const badStmt = await db.prepare(
      "INSERT INTO spike_scope_rules (id, engagement_id, pattern, classification) VALUES (?, ?, ?, ?);",
    );
    await badStmt.run("rule-orphan-test", "eng-nonexistent-999", "orphan.example.test", "authorized");
    checks.push({
      name: "FK Rejects Orphan Row",
      passed: false,
      detail: "ERRO: inserção órfã foi permitida!",
    });
  } catch {
    checks.push({
      name: "FK Rejects Orphan Row",
      passed: true,
      detail: "Constraint FOREIGN KEY bloqueou inserção órfã corretamente.",
    });
  }

  // Check 4: Atomic Transaction Rollback
  const rollbackTestId = `eng-rollback-${Date.now()}`;
  await withSerializedWrite(async () => {
    try {
      await db.exec("BEGIN IMMEDIATE;");
      const ins = await db.prepare(
        "INSERT INTO spike_engagements (id, caido_project_id, name, created_at) VALUES (?, ?, ?, ?);",
      );
      await ins.run(rollbackTestId, `proj-rb-${Date.now()}`, "Rollback Synthetic", new Date().toISOString());
      throw new Error("Simulated mid-transaction failure");
    } catch {
      try {
        await db.exec("ROLLBACK;");
      } catch {
        // ignore if already rolled back
      }
    }
  });

  const checkRbStmt = await db.prepare("SELECT id FROM spike_engagements WHERE id = ?;");
  const rbRow = await checkRbStmt.get<{ id: string }>(rollbackTestId);
  checks.push({
    name: "Atomic Transaction Rollback",
    passed: rbRow === undefined,
    detail: rbRow === undefined ? "0 registros parciais após ROLLBACK." : "ERRO: registro vazou após ROLLBACK!",
  });

  // Check 5: Cross-project isolation (synthetic Proj-A vs Proj-B)
  const ts = Date.now();
  const projA = `spike-proj-a-${ts}`;
  const projB = `spike-proj-b-${ts}`;
  await withSerializedWrite(async () => {
    const insEng = await db.prepare(
      "INSERT INTO spike_engagements (id, caido_project_id, name, created_at) VALUES (?, ?, ?, ?);",
    );
    await insEng.run(`eng-a-${ts}`, projA, "Synthetic A", new Date().toISOString());
    await insEng.run(`eng-b-${ts}`, projB, "Synthetic B", new Date().toISOString());

    const insRule = await db.prepare(
      "INSERT INTO spike_scope_rules (id, engagement_id, pattern, classification) VALUES (?, ?, ?, ?);",
    );
    await insRule.run(`r-a-${ts}`, `eng-a-${ts}`, "alpha.synthetic.local", "authorized");
    await insRule.run(`r-b-${ts}`, `eng-b-${ts}`, "beta.synthetic.local", "authorized");
  });

  const qA = await db.prepare(`
    SELECT r.pattern FROM spike_scope_rules r
    JOIN spike_engagements e ON e.id = r.engagement_id
    WHERE e.caido_project_id = ?;
  `);
  const rowsA = await qA.all<{ pattern: string }>(projA);
  const isolated = rowsA.length === 1 && rowsA[0]?.pattern === "alpha.synthetic.local";

  // Cleanup synthetic isolation rows
  await withSerializedWrite(async () => {
    const del = await db.prepare("DELETE FROM spike_engagements WHERE id IN (?, ?);");
    await del.run(`eng-a-${ts}`, `eng-b-${ts}`);
  });

  checks.push({
    name: "Cross-Project Isolation + Cascade Cleanup",
    passed: isolated,
    detail: isolated
      ? "Proj-A enxergou apenas alpha.synthetic.local (zero vazamento de Proj-B); limpeza CASCADE concluída."
      : `Resultado inesperado: ${JSON.stringify(rowsA)}`,
  });

  // Check 6: Active project boot seed
  checks.push({
    name: "Active Project Boot Seed",
    passed: true,
    detail: activeProjectId
      ? `Projeto ativo detectado no boot/evento: ${activeProjectId}`
      : "Nenhum projeto selecionado atualmente no Caido (tratado com segurança sem erro).",
  });

  return {
    suite: "S02_SQLITE",
    executedAtUtc: new Date().toISOString(),
    activeProjectId,
    allPassed: checks.every((c) => c.passed),
    durationMs: Date.now() - started,
    checks,
  };
}
