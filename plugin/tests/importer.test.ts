// Regressão de P0-1 (importação entre projetos) e P1-2 (migrações e transação).
// Usa o SQLite embutido do Node com o mesmo SQL do plugin. Dados 100% sintéticos.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { WorkspaceSnapshot } from "../packages/shared/src/index.ts";
import { writeImportedSnapshot, type MiniDb } from "../packages/backend/src/importer.ts";
import {
  ensureSchema,
  expectedSchema,
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  missingSchema,
  runMigrations,
  splitSqlStatements,
  withTransaction,
} from "../packages/backend/src/schema.ts";

function adapt(db: DatabaseSync): MiniDb {
  return {
    async prepare(sql: string) {
      const st = db.prepare(sql);
      return {
        async run(...p: unknown[]) {
          const r = st.run(...(p as never[]));
          return { changes: Number(r.changes) };
        },
        async get<T extends object = object>(...p: unknown[]) {
          return st.get(...(p as never[])) as T | undefined;
        },
      };
    },
    async exec(sql: string) {
      db.exec(sql);
    },
  };
}

async function freshDb(): Promise<{ raw: DatabaseSync; db: MiniDb }> {
  const raw = new DatabaseSync(":memory:");
  const db = adapt(raw);
  await runMigrations(db);
  return { raw, db };
}

function insertFinding(raw: DatabaseSync, id: string, project: string, title: string): void {
  raw
    .prepare(
      `INSERT INTO findings (id, caido_project_id, sequence_no, audit_issue_ref, title, owasp_classification, cwe,
        criticality, cvss_score, cvss_vector, status, description, impact, recommendation, affected_assets,
        linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at)
       VALUES (?, ?, 1, '', ?, 'A01', '', 'Alta', '', '', 'Confirmada', '', '', '', '', '[]', '[]', NULL, 'x');`,
    )
    .run(id, project, title);
}

function insertEvidence(raw: DatabaseSync, id: string, project: string, title: string): void {
  raw
    .prepare(
      `INSERT INTO evidences (id, caido_project_id, title, caption, origin_type, caido_request_id, profile_name,
        raw_text, sanitized_text, sanitized_sha256, redactions_count, captured_by, captured_at)
       VALUES (?, ?, ?, '', 'manual', NULL, '', 'bruto', 'sanitizado', 'h', 0, '', 'x');`,
    )
    .run(id, project, title);
}

function snapshotFrom(project: string): WorkspaceSnapshot {
  return {
    schemaVersion: "1.1",
    activeProjectId: project,
    activeProjectName: `Projeto ${project}`,
    auditorName: "",
    syncStatus: null,
    engagement: null,
    endpoints: [],
    queue: [],
    evidences: [
      {
        id: "ev-1",
        caidoProjectId: project,
        title: "Evidência do backup",
        caption: "",
        originType: "manual",
        caidoRequestId: null,
        profileName: "",
        sanitizedText: "texto",
        sanitizedSha256: "h",
        redactionsCount: 0,
        capturedBy: "Auditor Sintético",
        capturedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    executions: [
      {
        catalogItemId: "WSTG-ATHZ-04",
        applicability: "applicable",
        executionStatus: "completed",
        outcome: "issue_found",
        justification: "",
        limitations: "",
        evidenceNotes: "",
        linkedEvidenceIds: ["ev-1"],
        updatedAt: "2026-12-01T00:00:00.000Z",
        updatedBy: "",
      },
    ],
    findings: [
      {
        id: "fnd-1",
        caidoProjectId: project,
        sequenceNo: 1,
        auditIssueRef: "",
        title: "Título vindo do backup",
        owaspClassification: "A01:2021 - Broken Access Control",
        cwe: "CWE-639",
        criticality: "Alta",
        cvssScore: "",
        cvssVector: "",
        status: "Rascunho",
        description: "",
        impact: "",
        recommendation: "",
        affectedAssets: "",
        linkedTestIds: ["WSTG-ATHZ-04"],
        linkedEvidenceIds: ["ev-1"],
        caidoFindingId: null,
        updatedAt: "2026-12-01T00:00:00.000Z",
        updatedBy: "",
      },
    ],
  };
}

let seq = 0;
const ctx = (projectId: string) => ({
  projectId,
  projectName: `Projeto ${projectId}`,
  nowIso: "2026-12-11T00:00:00.000Z",
  newId: (prefix: string) => `${prefix}-novo-${++seq}`,
});

test("importar backup do projeto A no projeto B não altera os dados de A", async () => {
  const { raw, db } = await freshDb();
  insertFinding(raw, "fnd-1", "A", "Título original de A");
  insertEvidence(raw, "ev-1", "A", "Evidência original de A");

  const report = await withTransaction(db, () => writeImportedSnapshot(db, snapshotFrom("A"), ctx("B")));
  assert.equal(report.remappedIds, 2);

  const a = raw.prepare("SELECT title FROM findings WHERE caido_project_id = 'A';").all() as Array<{ title: string }>;
  assert.deepEqual(a.map((r) => r.title), ["Título original de A"]);
  const aEv = raw.prepare("SELECT title FROM evidences WHERE caido_project_id = 'A';").all() as Array<{ title: string }>;
  assert.deepEqual(aEv.map((r) => r.title), ["Evidência original de A"]);

  const b = raw.prepare("SELECT id, title, linked_evidence_ids_json AS l FROM findings WHERE caido_project_id = 'B';").all() as Array<{
    id: string;
    title: string;
    l: string;
  }>;
  assert.equal(b.length, 1);
  assert.notEqual(b[0]!.id, "fnd-1");
  assert.equal(b[0]!.title, "Título vindo do backup");

  const bEv = raw.prepare("SELECT id FROM evidences WHERE caido_project_id = 'B';").all() as Array<{ id: string }>;
  assert.equal(bEv.length, 1);
  assert.deepEqual(JSON.parse(b[0]!.l), [bEv[0]!.id], "vínculo da vulnerabilidade aponta para a evidência copiada");

  const ex = raw.prepare("SELECT linked_evidence_ids_json AS l FROM checklist_executions WHERE caido_project_id = 'B';").get() as { l: string };
  assert.deepEqual(JSON.parse(ex.l), [bEv[0]!.id], "vínculo da checklist aponta para a evidência copiada");
});

test("restaurar backup no mesmo projeto atualiza os registros existentes", async () => {
  const { raw, db } = await freshDb();
  insertFinding(raw, "fnd-1", "A", "Título antigo");
  const report = await withTransaction(db, () => writeImportedSnapshot(db, snapshotFrom("A"), ctx("A")));
  assert.equal(report.remappedIds, 0);
  const rows = raw.prepare("SELECT title FROM findings WHERE caido_project_id = 'A';").all() as Array<{ title: string }>;
  assert.deepEqual(rows.map((r) => r.title), ["Título vindo do backup"]);
});

test("falha no meio da importação desfaz tudo", async () => {
  const { raw, db } = await freshDb();
  const broken = snapshotFrom("A");
  // Título nulo viola NOT NULL só na gravação da vulnerabilidade, depois que evidência e checklist já foram gravadas.
  (broken.findings[0] as unknown as { title: null }).title = null;
  await assert.rejects(() => withTransaction(db, () => writeImportedSnapshot(db, broken, ctx("B"))));
  const count = (sql: string) => Number((raw.prepare(sql).get() as { c: number }).c);
  assert.equal(count("SELECT COUNT(*) AS c FROM evidences WHERE caido_project_id = 'B';"), 0);
  assert.equal(count("SELECT COUNT(*) AS c FROM checklist_executions WHERE caido_project_id = 'B';"), 0);
  assert.equal(count("SELECT COUNT(*) AS c FROM findings WHERE caido_project_id = 'B';"), 0);
});

test("sem transação, a mesma falha deixaria registros pela metade", async () => {
  const { raw, db } = await freshDb();
  const broken = snapshotFrom("A");
  (broken.findings[0] as unknown as { title: null }).title = null;
  await assert.rejects(() => writeImportedSnapshot(db, broken, ctx("B")));
  const c = Number((raw.prepare("SELECT COUNT(*) AS c FROM evidences WHERE caido_project_id = 'B';").get() as { c: number }).c);
  assert.equal(c, 1, "controle: prova que o teste anterior exercita o rollback de verdade");
});

test("banco da versão 0.1.0 migra para o esquema atual sem perder dados", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = adapt(raw);
  raw.exec(MIGRATIONS[0]!.sql); // tabelas da 0.1.0, user_version 0
  insertFinding(raw, "fnd-antigo", "A", "Registro da 0.1.0");

  await runMigrations(db);
  await runMigrations(db); // idempotente

  const v = raw.prepare("PRAGMA user_version;").get() as { user_version: number };
  assert.equal(v.user_version, LATEST_SCHEMA_VERSION);
  const row = raw.prepare("SELECT title, updated_by FROM findings WHERE id = 'fnd-antigo';").get() as { title: string; updated_by: string };
  assert.equal(row.title, "Registro da 0.1.0");
  assert.equal(row.updated_by, "");
  const eng = raw.prepare("SELECT name FROM pragma_table_info('engagements') WHERE name = 'report_status';").get();
  assert.ok(eng, "coluna report_status criada");
  // Migração 5: checklists do trabalho e nota do analista, com padrão para dados antigos.
  const note = raw.prepare("SELECT analyst_note FROM findings WHERE id = 'fnd-antigo';").get() as { analyst_note: string };
  assert.equal(note.analyst_note, "");
  const cl = raw.prepare("SELECT dflt_value FROM pragma_table_info('engagements') WHERE name = 'checklists_json';").get() as {
    dflt_value: string;
  };
  assert.equal(cl.dflt_value, `'["web","api"]'`);
});

test("vulnerabilidade copiada de outro projeto recebe o próximo número da sequência", async () => {
  const { raw, db } = await freshDb();
  insertFinding(raw, "fnd-ja-em-b", "B", "Já registrada em B"); // sequência 1 em B
  await withTransaction(db, () => writeImportedSnapshot(db, snapshotFrom("A"), ctx("B")));
  const rows = raw
    .prepare("SELECT title, sequence_no AS n FROM findings WHERE caido_project_id = 'B' ORDER BY n;")
    .all() as Array<{ title: string; n: number }>;
  assert.deepEqual(
    rows.map((r) => r.n),
    [1, 2],
  );
  assert.equal(rows[1]!.title, "Título vindo do backup");
});

test("restaurar no mesmo projeto mantém a evidência existente e recria só a que falta", async () => {
  const { raw, db } = await freshDb();
  insertEvidence(raw, "ev-1", "A", "Evidência com original preservado");
  const report = await withTransaction(db, () => writeImportedSnapshot(db, snapshotFrom("A"), ctx("A")));
  assert.equal(report.evidences, 0);
  const ev = raw.prepare("SELECT title FROM evidences WHERE id = 'ev-1';").get() as { title: string };
  assert.equal(ev.title, "Evidência com original preservado");
});

test("migração descarta o cursor da 0.1.0 para a primeira leitura recomeçar do início", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = adapt(raw);
  raw.exec(MIGRATIONS[0]!.sql);
  raw.prepare("INSERT INTO sync_checkpoints (caido_project_id, last_cursor, last_synced_at) VALUES ('A', 'cursor-antigo', 'x');").run();
  await runMigrations(db);
  const cp = raw.prepare("SELECT last_cursor, requests_scanned_total AS t FROM sync_checkpoints WHERE caido_project_id = 'A';").get() as {
    last_cursor: string | null;
    t: number;
  };
  assert.equal(cp.last_cursor, null);
  assert.equal(cp.t, 0);
});

test("backup leva endpoints para outro projeto sem perder decisão de escopo; fila só no mesmo projeto", async () => {
  const { raw, db } = await freshDb();
  // O projeto de destino já tem o mesmo endpoint vindo da sincronização, ainda Pendente.
  raw
    .prepare(
      `INSERT INTO endpoints (id, caido_project_id, composite_key, scheme, host, port, method, normalized_path,
        operation_discriminator, sample_url, origin_source, scope_class, is_static_noise, hit_count, last_seen_at)
       VALUES ('ep-x', 'B', 'https://app.exemplo.test:443|GET|/v1/contratos/{id}|', 'https', 'app.exemplo.test', 443, 'GET',
        '/v1/contratos/{id}', '', '', 'history', 'pending', 0, 2, 'x');`,
    )
    .run();
  const snap = snapshotFrom("A");
  const ep = (path: string, scopeClass: "authorized" | "pending", origin: "history" | "openapi") => ({
    id: `ep-${path}`,
    caidoProjectId: "A",
    scheme: "https",
    host: "app.exemplo.test",
    port: 443,
    method: "GET",
    normalizedPath: path,
    operationDiscriminator: "",
    sampleUrl: "",
    originSource: origin,
    scopeClass,
    isStaticNoise: false,
    hitCount: 5,
    lastSeenAt: "2026-12-01T00:00:00.000Z",
  });
  snap.endpoints = [ep("/v1/contratos/{id}", "authorized", "history"), ep("/v1/boletos", "pending", "openapi")];
  snap.queue = [
    {
      id: "rq-1",
      caidoProjectId: "A",
      caidoRequestId: "42",
      method: "GET",
      host: "app.exemplo.test",
      path: "/v1/contratos/7",
      statusCode: 200,
      profileName: "Cliente",
      queueStatus: "in_analysis",
      notes: "Testar troca de id",
      createdAt: "2026-12-01T00:00:00.000Z",
    },
  ];
  const report = await withTransaction(db, () => writeImportedSnapshot(db, snap, ctx("B")));
  assert.equal(report.endpoints, 2);
  assert.equal(report.queue, 0, "em outro projeto o id de requisição aponta para outra requisição");
  const rows = raw
    .prepare("SELECT normalized_path AS p, scope_class AS s, hit_count AS h, origin_source AS o FROM endpoints WHERE caido_project_id = 'B' ORDER BY p;")
    .all() as Array<{ p: string; s: string; h: number; o: string }>;
  assert.deepEqual(
    rows.map((r) => [r.p, r.s, Number(r.h), r.o]),
    [
      ["/v1/boletos", "pending", 5, "openapi"],
      ["/v1/contratos/{id}", "authorized", 5, "history"],
    ],
  );
  // Restauração no próprio projeto A traz a fila com as anotações.
  const back = await withTransaction(db, () => writeImportedSnapshot(db, snap, ctx("A")));
  assert.equal(back.queue, 1);
  const q = raw.prepare("SELECT queue_status AS s, notes AS n FROM request_queue WHERE caido_project_id = 'A';").get() as {
    s: string;
    n: string;
  };
  assert.deepEqual([q.s, q.n], ["in_analysis", "Testar troca de id"]);

});

test("migração 6: modalidade passa a Blackbox, Graybox ou Whitebox", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = adapt(raw);
  for (const m of MIGRATIONS.filter((x) => x.version <= 5)) raw.exec(m.sql);
  raw.exec("PRAGMA user_version = 5;");
  raw
    .prepare(
      `INSERT INTO engagements (caido_project_id, id, caido_project_name, work_name, system_name, start_date, end_date,
        lead_auditor, reviewer, modality, authorization_ref, classification, methodology_version, hosts_json, surfaces_json,
        profiles_json, updated_at) VALUES ('P', 'e', 'p', '', '', '', '', '', '', 'Caixa preta', '', 'INTERNO', '', '[]', '[]', '[]', 'x');`,
    )
    .run();
  await runMigrations(db);
  assert.equal((raw.prepare("SELECT modality AS m FROM engagements;").get() as { m: string }).m, "Blackbox");
  assert.equal((raw.prepare("SELECT COUNT(*) AS c FROM passive_reports;").get() as { c: number }).c, 0);
});

// Banco que só executa um comando por chamada, como o banco padrão do plugin em algumas
// versões do Caido no Windows: um bloco com vários comandos passa sem erro e sem efeito.
function adaptSingleStatement(db: DatabaseSync): MiniDb {
  const base = adapt(db);
  return {
    prepare: base.prepare,
    async exec(sql: string) {
      if (splitSqlStatements(sql).length > 1) return;
      db.exec(sql);
    },
  };
}

function tableCount(raw: DatabaseSync): number {
  return Number((raw.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'table';").get() as { c: number }).c);
}

test("separação de comandos respeita aspas e comentários com ponto e vírgula", () => {
  const parts = splitSqlStatements(`
    -- comentário; com ponto e vírgula
    CREATE TABLE a (x TEXT DEFAULT 'um;dois');
    UPDATE a SET x = 'it''s; ok';
    ;
  `);
  assert.equal(parts.length, 2);
  assert.match(parts[0]!, /^CREATE TABLE a/);
  assert.match(parts[0]!, /'um;dois'/);
  assert.equal(parts[1], "UPDATE a SET x = 'it''s; ok'");
});

test("migração cria todas as tabelas num banco que executa um comando por vez", async () => {
  const raw = new DatabaseSync(":memory:");
  const db = adaptSingleStatement(raw);
  const r = await ensureSchema(db);
  assert.deepEqual(r.repaired, []);
  assert.deepEqual(await missingSchema(db), []);
  assert.ok(raw.prepare("SELECT 1 FROM sqlite_master WHERE name = 'engagements';").get());
  const v = raw.prepare("PRAGMA user_version;").get() as { user_version: number };
  assert.equal(v.user_version, LATEST_SCHEMA_VERSION);
});

test("banco marcado com a versão atual mas sem tabelas é reparado", async () => {
  const raw = new DatabaseSync(":memory:");
  raw.exec(`PRAGMA user_version = ${LATEST_SCHEMA_VERSION};`);
  const db = adapt(raw);
  assert.equal(tableCount(raw), 0);
  const r = await ensureSchema(db);
  assert.ok(r.repaired.includes("engagements"));
  assert.equal(r.versionBefore, LATEST_SCHEMA_VERSION);
  assert.deepEqual(await missingSchema(db), []);
  // O caminho do SYNAPSE lê engagements logo na primeira chamada.
  assert.deepEqual(raw.prepare("SELECT * FROM engagements;").all(), []);
});

test("banco com tabelas antigas e versão adiantada recebe as colunas que faltam sem perder dados", async () => {
  const raw = new DatabaseSync(":memory:");
  raw.exec(MIGRATIONS[0]!.sql);
  raw.exec(`PRAGMA user_version = ${LATEST_SCHEMA_VERSION};`);
  insertFinding(raw, "fnd-antigo", "A", "Registro antigo");
  const db = adapt(raw);
  const r = await ensureSchema(db);
  assert.ok(r.repaired.includes("endpoints.test_status"));
  assert.deepEqual(await missingSchema(db), []);
  const row = raw.prepare("SELECT title, review_state FROM findings WHERE id = 'fnd-antigo';").get() as {
    title: string;
    review_state: string;
  };
  assert.equal(row.title, "Registro antigo");
  assert.equal(row.review_state, "reviewed");
  // Segunda passada não tem o que reparar.
  assert.deepEqual((await ensureSchema(db)).repaired, []);
});

test("conferência do esquema cobre as tabelas e as colunas das migrações", () => {
  const e = expectedSchema();
  for (const t of ["engagements", "endpoints", "evidences", "findings", "agent_changes", "settings"]) assert.ok(e.tables.includes(t), t);
  assert.ok(e.columns.some((c) => c.table === "evidences" && c.column === "caido_request_ids_json"));
});

test("backup editado à mão tem o texto da evidência sanitizado de novo na importação", async () => {
  const { sanitizeHttpText } = await import("../packages/shared/src/index.ts");
  const { raw, db } = await freshDb();
  const snap = snapshotFrom("A");
  const ev = snap.evidences[0]!;
  ev.sanitizedText = "GET /perfil HTTP/1.1\r\nHost: app.exemplo.test\r\nCookie: session=abcdef1234567890abcdef\r\n\r\n";
  ev.title = "Perfil de ana@exemplo.test";
  const report = await withTransaction(db, () =>
    writeImportedSnapshot(db, snap, {
      ...ctx("B"),
      sanitize: (t: string) => {
        const r = sanitizeHttpText(t, "B");
        return { text: r.sanitized, added: r.redactionsCount };
      },
    }),
  );
  assert.equal(report.resanitized, 1);
  const row = raw
    .prepare("SELECT title, sanitized_text, raw_text, sanitized_sha256, redactions_count FROM evidences WHERE caido_project_id = 'B';")
    .get() as { title: string; sanitized_text: string; raw_text: string; sanitized_sha256: string; redactions_count: number };
  assert.doesNotMatch(row.sanitized_text, /abcdef1234567890abcdef/);
  assert.doesNotMatch(row.raw_text, /abcdef1234567890abcdef/);
  assert.doesNotMatch(row.title, /ana@exemplo\.test/);
  assert.ok(row.redactions_count >= 2);
  assert.notEqual(row.sanitized_sha256, "h");
});

test("backup já sanitizado entra sem mudança na importação", async () => {
  const { sanitizeHttpText } = await import("../packages/shared/src/index.ts");
  const { raw, db } = await freshDb();
  const report = await withTransaction(db, () =>
    writeImportedSnapshot(db, snapshotFrom("A"), {
      ...ctx("B"),
      sanitize: (t: string) => {
        const r = sanitizeHttpText(t, "B");
        return { text: r.sanitized, added: r.redactionsCount };
      },
    }),
  );
  assert.equal(report.resanitized, 0);
  const row = raw.prepare("SELECT sanitized_text, sanitized_sha256 FROM evidences WHERE caido_project_id = 'B';").get() as {
    sanitized_text: string;
    sanitized_sha256: string;
  };
  assert.equal(row.sanitized_text, "texto");
  assert.equal(row.sanitized_sha256, "h");
});
