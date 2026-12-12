// Importação de backup JSON para o projeto ativo.
//
// IDs de evidência e de vulnerabilidade são chaves globais no banco. Se o backup veio de
// outro projeto e um ID já pertence a esse outro projeto, a importação gera um ID novo e
// atualiza os vínculos. Assim um backup nunca sobrescreve dados de outro projeto.

import type { WorkspaceSnapshot } from "@eht/shared";

// Subconjunto da API do módulo "sqlite" do Caido usado aqui. Facilita testar com outro driver.
// Sintaxe de método de propósito: aceita o Statement do Caido, cujos parâmetros são mais estreitos.
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Stmt {
  run(...params: any[]): Promise<{ changes: number }>;
  get<T extends object = object>(...params: any[]): Promise<T | undefined>;
}
export interface MiniDb {
  prepare(sql: string): Promise<Stmt>;
  exec(sql: string): Promise<void>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export type ImportContext = {
  projectId: string;
  projectName: string | null;
  nowIso: string;
  newId: (prefix: string) => string;
};

export type ImportReport = {
  executions: number;
  findings: number;
  evidences: number;
  remappedIds: number;
};

async function ownerOf(db: MiniDb, table: "evidences" | "findings", id: string): Promise<string | null> {
  const row = await (await db.prepare(`SELECT caido_project_id AS p FROM ${table} WHERE id = ?;`)).get<{ p: string }>(id);
  return row ? String(row.p) : null;
}

// Grava o snapshot. Deve rodar dentro de uma transação aberta pelo chamador.
export async function writeImportedSnapshot(db: MiniDb, snap: WorkspaceSnapshot, ctx: ImportContext): Promise<ImportReport> {
  const { projectId, nowIso } = ctx;
  let remappedIds = 0;

  const evMap = new Map<string, string>();
  for (const ev of snap.evidences) {
    const owner = await ownerOf(db, "evidences", ev.id);
    if (owner !== null && owner !== projectId) {
      evMap.set(ev.id, ctx.newId("ev"));
      remappedIds++;
    } else {
      evMap.set(ev.id, ev.id);
    }
  }
  const fMap = new Map<string, string>();
  const findingsAlreadyHere = new Set<string>();
  for (const f of snap.findings) {
    const owner = await ownerOf(db, "findings", f.id);
    if (owner === projectId) findingsAlreadyHere.add(f.id);
    if (owner !== null && owner !== projectId) {
      fMap.set(f.id, ctx.newId("fnd"));
      remappedIds++;
    } else {
      fMap.set(f.id, f.id);
    }
  }
  const mapEv = (ids: string[]): string[] => ids.map((id) => evMap.get(id) ?? id);

  if (snap.engagement) {
    const eng = snap.engagement;
    const stmt = await db.prepare(`
      INSERT INTO engagements (
        caido_project_id, id, caido_project_name, work_name, system_name,
        start_date, end_date, lead_auditor, reviewer, modality, authorization_ref,
        classification, methodology_version, hosts_json, surfaces_json, profiles_json,
        report_status, checklists_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Rascunho', ?, ?)
      ON CONFLICT(caido_project_id) DO UPDATE SET
        work_name = excluded.work_name, system_name = excluded.system_name,
        start_date = excluded.start_date, end_date = excluded.end_date,
        lead_auditor = excluded.lead_auditor, reviewer = excluded.reviewer,
        modality = excluded.modality, authorization_ref = excluded.authorization_ref,
        classification = excluded.classification, hosts_json = excluded.hosts_json,
        surfaces_json = excluded.surfaces_json, profiles_json = excluded.profiles_json,
        report_status = 'Rascunho', checklists_json = excluded.checklists_json, updated_at = excluded.updated_at;
    `);
    await stmt.run(
      projectId,
      `eng-${projectId}`,
      ctx.projectName ?? eng.caidoProjectName,
      eng.workName,
      eng.systemName,
      eng.startDate,
      eng.endDate,
      eng.leadAuditor,
      eng.reviewer,
      eng.modality,
      eng.authorizationRef,
      eng.classification,
      eng.methodologyVersion,
      JSON.stringify(eng.hosts),
      JSON.stringify(eng.surfaces),
      JSON.stringify(eng.profiles),
      JSON.stringify(eng.checklists && eng.checklists.length > 0 ? eng.checklists : ["web", "api"]),
      nowIso,
    );
  }

  // Evidência que já existe neste projeto fica como está: o registro guarda o original da
  // captura, que o backup não carrega. Só as evidências ausentes são recriadas.
  const evStmt = await db.prepare(`
    INSERT OR IGNORE INTO evidences (
      id, caido_project_id, title, caption, origin_type, caido_request_id,
      profile_name, raw_text, sanitized_text, sanitized_sha256, redactions_count,
      captured_by, captured_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
  `);
  let evidences = 0;
  for (const ev of snap.evidences) {
    // O backup só carrega o texto sanitizado; ele ocupa também o lugar do original.
    const res = await evStmt.run(
      evMap.get(ev.id),
      projectId,
      ev.title,
      ev.caption,
      ev.originType,
      ev.caidoRequestId,
      ev.profileName,
      ev.sanitizedText,
      ev.sanitizedText,
      ev.sanitizedSha256,
      ev.redactionsCount,
      ev.capturedBy,
      ev.capturedAt,
    );
    evidences += res.changes;
  }

  const exStmt = await db.prepare(`
    INSERT INTO checklist_executions (
      caido_project_id, catalog_item_id, applicability, execution_status,
      outcome, justification, limitations, evidence_notes, linked_evidence_ids_json,
      updated_at, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(caido_project_id, catalog_item_id) DO UPDATE SET
      applicability = excluded.applicability, execution_status = excluded.execution_status,
      outcome = excluded.outcome, justification = excluded.justification,
      limitations = excluded.limitations, evidence_notes = excluded.evidence_notes,
      linked_evidence_ids_json = excluded.linked_evidence_ids_json,
      updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  `);
  for (const ex of snap.executions) {
    await exStmt.run(
      projectId,
      ex.catalogItemId,
      ex.applicability,
      ex.executionStatus,
      ex.outcome,
      ex.justification,
      ex.limitations,
      ex.evidenceNotes,
      JSON.stringify(mapEv(ex.linkedEvidenceIds)),
      ex.updatedAt,
      ex.updatedBy,
    );
  }

  // A cláusula WHERE impede, por defesa em profundidade, que um conflito de ID
  // atualize linha de outro projeto mesmo se o remapeamento acima falhar.
  const fStmt = await db.prepare(`
    INSERT INTO findings (
      id, caido_project_id, sequence_no, audit_issue_ref, title,
      owasp_classification, cwe, criticality, cvss_score, cvss_vector,
      status, description, impact, recommendation, affected_assets,
      linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at, updated_by, analyst_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      audit_issue_ref = excluded.audit_issue_ref, title = excluded.title,
      owasp_classification = excluded.owasp_classification, cwe = excluded.cwe,
      criticality = excluded.criticality, cvss_score = excluded.cvss_score,
      cvss_vector = excluded.cvss_vector, status = excluded.status,
      description = excluded.description, impact = excluded.impact,
      recommendation = excluded.recommendation, affected_assets = excluded.affected_assets,
      linked_test_ids_json = excluded.linked_test_ids_json,
      linked_evidence_ids_json = excluded.linked_evidence_ids_json,
      updated_at = excluded.updated_at, updated_by = excluded.updated_by,
      analyst_note = excluded.analyst_note
    WHERE findings.caido_project_id = excluded.caido_project_id;
  `);
  // Vulnerabilidade que ainda não existe neste projeto recebe o próximo número da sequência,
  // para não repetir a numeração de outra já registrada aqui.
  const maxRow = await (
    await db.prepare("SELECT COALESCE(MAX(sequence_no), 0) AS m FROM findings WHERE caido_project_id = ?;")
  ).get<{ m: number }>(projectId);
  let nextSeq = Number(maxRow?.m ?? 0);
  let findings = 0;
  for (const f of snap.findings) {
    const sequenceNo = findingsAlreadyHere.has(f.id) ? f.sequenceNo : ++nextSeq;
    const res = await fStmt.run(
      fMap.get(f.id),
      projectId,
      sequenceNo,
      f.auditIssueRef,
      f.title,
      f.owaspClassification,
      f.cwe,
      f.criticality,
      f.cvssScore,
      f.cvssVector,
      f.status,
      f.description,
      f.impact,
      f.recommendation,
      f.affectedAssets,
      JSON.stringify(f.linkedTestIds),
      JSON.stringify(mapEv(f.linkedEvidenceIds)),
      f.updatedAt,
      f.updatedBy,
      f.analystNote ?? "",
    );
    if (res.changes === 0) {
      throw new Error(`Conflito de identificador ao importar a vulnerabilidade "${f.title}". Nada foi gravado.`);
    }
    findings += res.changes;
  }

  return { executions: snap.executions.length, findings, evidences, remappedIds };
}
