import { Buffer } from "buffer";
import crypto from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import {
  ChecklistExecutionSchema,
  EngagementSchema,
  FindingRecordSchema,
  WorkspaceSnapshotSchema,
  buildEndpointKey,
  err,
  ok,
  sanitizeHttpText,
  type ChecklistExecution,
  type EndpointRecord,
  type Engagement,
  type EvidenceRecord,
  type FindingRecord,
  type QueueStatus,
  type Result,
  type ScopeClass,
  type SyncSurfaceResult,
  type WorkspaceSnapshot,
} from "@eht/shared";
import { getDb, loadWorkspaceSnapshot, withSerializedWrite } from "./db.ts";
import type { BackendSDK } from "./types.ts";

let activeProjectId: string | null = null;
let activeProjectName: string | null = null;

function sanitizeFileName(raw: string): string | null {
  if (!raw || raw.length > 140) return null;
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..") || raw.includes("\0")) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(raw)) return null;
  return raw;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
}

export async function init(sdk: BackendSDK): Promise<void> {
  const initialProject = await sdk.projects.getCurrent();
  activeProjectId = initialProject ? initialProject.getId() : null;
  activeProjectName = initialProject ? initialProject.getName() : null;

  await getDb(sdk);

  sdk.events.onProjectChange((_sdk, project) => {
    activeProjectId = project ? project.getId() : null;
    activeProjectName = project ? project.getName() : null;
    sdk.api.send("eht:project-changed", activeProjectId, activeProjectName);
  });

  sdk.api.register("getWorkspace", async (): Promise<Result<WorkspaceSnapshot>> => {
    try {
      const current = await sdk.projects.getCurrent();
      activeProjectId = current ? current.getId() : null;
      activeProjectName = current ? current.getName() : null;
      const snapshot = await loadWorkspaceSnapshot(sdk, activeProjectId, activeProjectName);
      return ok(snapshot);
    } catch (e) {
      return err(`Não foi possível carregar o trabalho atual: ${String(e)}`);
    }
  });

  sdk.api.register("saveEngagement", async (_sdk, rawInput: Engagement): Promise<Result<Engagement>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido antes de salvar.");
    const parsed = EngagementSchema.safeParse({
      ...rawInput,
      caidoProjectId: activeProjectId,
      caidoProjectName: activeProjectName ?? rawInput.caidoProjectName,
      updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) {
      return err(`Dados inválidos no cadastro do alvo: ${parsed.error.message}`);
    }
    const eng = parsed.data;
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO engagements (
          caido_project_id, id, caido_project_name, work_name, system_name,
          start_date, end_date, lead_auditor, reviewer, modality, authorization_ref,
          classification, methodology_version, hosts_json, surfaces_json, profiles_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(caido_project_id) DO UPDATE SET
          caido_project_name = excluded.caido_project_name,
          work_name = excluded.work_name,
          system_name = excluded.system_name,
          start_date = excluded.start_date,
          end_date = excluded.end_date,
          lead_auditor = excluded.lead_auditor,
          reviewer = excluded.reviewer,
          modality = excluded.modality,
          authorization_ref = excluded.authorization_ref,
          classification = excluded.classification,
          hosts_json = excluded.hosts_json,
          surfaces_json = excluded.surfaces_json,
          profiles_json = excluded.profiles_json,
          updated_at = excluded.updated_at;
      `);
      await stmt.run(
        eng.caidoProjectId,
        eng.id,
        eng.caidoProjectName,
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
        eng.updatedAt,
      );
    });
    return ok(eng);
  });

  sdk.api.register("syncSurfaceFromHistory", async (_sdk, maxPages = 10): Promise<Result<SyncSurfaceResult>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido antes de sincronizar o histórico.");
    const started = Date.now();
    const db = await getDb(sdk);
    const projectId = activeProjectId;

    const beforeRow = await (
      await db.prepare("SELECT COUNT(*) as c FROM endpoints WHERE caido_project_id = ?;")
    ).get<{ c: number }>(projectId);
    const beforeCount = Number(beforeRow?.c ?? 0);

    let cursor: string | undefined;
    let pagesFetched = 0;
    let requestsScanned = 0;
    const boundedMaxPages = Math.max(1, Math.min(maxPages, 30));

    const aggregated = new Map<
      string,
      {
        scheme: string;
        host: string;
        port: number;
        method: string;
        normalizedPath: string;
        operationDiscriminator: string;
        sampleUrl: string;
        isStaticNoise: boolean;
        scopeClass: ScopeClass;
        hits: number;
      }
    >();

    while (pagesFetched < boundedMaxPages) {
      let query = sdk.requests.query().ascending("req", "id").first(250);
      if (cursor !== undefined) query = query.after(cursor);
      const page = await query.execute();
      pagesFetched++;

      for (const item of page.items) {
        requestsScanned++;
        const req = item.request;
        const bodyObj = req.getBody();
        const bodyText = bodyObj ? bodyObj.toText() : undefined;
        const scheme = req.getTls() ? "https" : "http";
        const host = req.getHost();
        const port = req.getPort();
        const rawPath = req.getPath();
        const rawQuery = req.getQuery();
        const sampleUrl = `${scheme}://${host}${port === 80 || port === 443 ? "" : `:${port}`}${rawPath}${rawQuery ? `?${rawQuery}` : ""}`;

        const normalized = buildEndpointKey({
          scheme,
          host,
          port,
          method: req.getMethod(),
          path: rawPath,
          requestBody: bodyText && bodyText.length <= 8192 ? bodyText : undefined,
        });

        const inCaidoScope = sdk.requests.inScope(req);
        const existing = aggregated.get(normalized.compositeKey);
        if (existing) {
          existing.hits++;
        } else {
          aggregated.set(normalized.compositeKey, {
            scheme: normalized.scheme,
            host: normalized.host,
            port: normalized.port,
            method: normalized.method,
            normalizedPath: normalized.normalizedPath,
            operationDiscriminator: normalized.operationDiscriminator,
            sampleUrl,
            isStaticNoise: normalized.isStaticNoise,
            scopeClass: inCaidoScope ? "authorized" : "pending",
            hits: 1,
          });
        }
      }

      if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor) break;
      cursor = page.pageInfo.endCursor;
    }

    const nowIso = new Date().toISOString();
    await withSerializedWrite(async () => {
      const upsert = await db.prepare(`
        INSERT INTO endpoints (
          id, caido_project_id, composite_key, scheme, host, port, method,
          normalized_path, operation_discriminator, sample_url, origin_source,
          scope_class, is_static_noise, hit_count, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'history', ?, ?, ?, ?)
        ON CONFLICT(caido_project_id, composite_key) DO UPDATE SET
          hit_count = excluded.hit_count,
          last_seen_at = excluded.last_seen_at;
      `);
      for (const [compositeKey, ep] of aggregated.entries()) {
        const id = `ep-${crypto.createHash("sha256").update(`${projectId}:${compositeKey}`).digest("hex").slice(0, 16)}`;
        await upsert.run(
          id,
          projectId,
          compositeKey,
          ep.scheme,
          ep.host,
          ep.port,
          ep.method,
          ep.normalizedPath,
          ep.operationDiscriminator,
          ep.sampleUrl,
          ep.scopeClass,
          ep.isStaticNoise ? 1 : 0,
          ep.hits,
          nowIso,
        );
      }

      const cpStmt = await db.prepare(`
        INSERT INTO sync_checkpoints (caido_project_id, last_cursor, last_synced_at)
        VALUES (?, ?, ?)
        ON CONFLICT(caido_project_id) DO UPDATE SET
          last_cursor = excluded.last_cursor,
          last_synced_at = excluded.last_synced_at;
      `);
      await cpStmt.run(projectId, cursor ?? null, nowIso);
    });

    const afterRow = await (
      await db.prepare("SELECT COUNT(*) as c FROM endpoints WHERE caido_project_id = ?;")
    ).get<{ c: number }>(projectId);
    const afterCount = Number(afterRow?.c ?? 0);

    return ok({
      pagesFetched,
      requestsScanned,
      endpointsTotal: afterCount,
      newEndpoints: Math.max(0, afterCount - beforeCount),
      durationMs: Date.now() - started,
    });
  });

  sdk.api.register("addManualEndpoint", async (_sdk, input): Promise<Result<EndpointRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const hostClean = input.host.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (!hostClean) return err("Informe o domínio ou IP do endpoint.");
    const scheme = (input.scheme ?? "https").toLowerCase();
    const port = scheme === "http" ? 80 : 443;
    const rawPath = input.path.trim().startsWith("/") ? input.path.trim() : `/${input.path.trim()}`;
    const key = buildEndpointKey({ scheme, host: hostClean, port, method: input.method || "GET", path: rawPath });
    const nowIso = new Date().toISOString();
    const id = `ep-${crypto.createHash("sha256").update(`${activeProjectId}:${key.compositeKey}`).digest("hex").slice(0, 16)}`;
    const record: EndpointRecord = {
      id,
      caidoProjectId: activeProjectId,
      scheme: key.scheme,
      host: key.host,
      port: key.port,
      method: key.method,
      normalizedPath: key.normalizedPath,
      operationDiscriminator: key.operationDiscriminator,
      sampleUrl: `${key.scheme}://${key.host}${rawPath}`,
      originSource: "manual",
      scopeClass: input.scopeClass ?? "authorized",
      isStaticNoise: key.isStaticNoise,
      hitCount: 1,
      lastSeenAt: nowIso,
    };
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO endpoints (
          id, caido_project_id, composite_key, scheme, host, port, method,
          normalized_path, operation_discriminator, sample_url, origin_source,
          scope_class, is_static_noise, hit_count, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, 1, ?)
        ON CONFLICT(caido_project_id, composite_key) DO UPDATE SET
          scope_class = excluded.scope_class,
          last_seen_at = excluded.last_seen_at;
      `);
      await stmt.run(
        record.id,
        record.caidoProjectId,
        key.compositeKey,
        record.scheme,
        record.host,
        record.port,
        record.method,
        record.normalizedPath,
        record.operationDiscriminator,
        record.sampleUrl,
        record.scopeClass,
        record.isStaticNoise ? 1 : 0,
        record.lastSeenAt,
      );
    });
    return ok(record);
  });

  sdk.api.register("updateEndpointScope", async (_sdk, endpointId: string, scopeClass: ScopeClass): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("UPDATE endpoints SET scope_class = ? WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(scopeClass, endpointId, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("deleteEndpoint", async (_sdk, endpointId: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM endpoints WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(endpointId, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("addRequestsToQueue", async (_sdk, requestIds: string[]): Promise<Result<{ added: number }>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const unique = Array.from(new Set(requestIds.filter((id) => typeof id === "string" && id.length > 0))).slice(0, 100);
    const db = await getDb(sdk);
    const projectId = activeProjectId;
    const nowIso = new Date().toISOString();
    let added = 0;

    for (const reqId of unique) {
      const pair = await sdk.requests.get(reqId);
      if (!pair) continue;
      const req = pair.request;
      const resp = pair.response;
      await withSerializedWrite(async () => {
        const stmt = await db.prepare(`
          INSERT OR IGNORE INTO request_queue (
            id, caido_project_id, caido_request_id, method, host, path,
            status_code, profile_name, queue_status, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'queued', '', ?);
        `);
        const res = await stmt.run(
          makeId("rq"),
          projectId,
          reqId,
          req.getMethod(),
          req.getHost(),
          req.getPath(),
          resp ? resp.getCode() : null,
          nowIso,
        );
        if (res.changes > 0) added++;
      });
    }
    sdk.api.send("eht:workspace-updated", "queue");
    return ok({ added });
  });

  sdk.api.register(
    "updateQueueItem",
    async (_sdk, input: { id: string; queueStatus: QueueStatus; profileName: string; notes: string }): Promise<Result<boolean>> => {
      if (!activeProjectId) return err("Nenhum projeto ativo.");
      const db = await getDb(sdk);
      await withSerializedWrite(async () => {
        const stmt = await db.prepare(
          "UPDATE request_queue SET queue_status = ?, profile_name = ?, notes = ? WHERE id = ? AND caido_project_id = ?;",
        );
        await stmt.run(input.queueStatus, input.profileName, input.notes, input.id, activeProjectId!);
      });
      return ok(true);
    },
  );

  sdk.api.register("deleteQueueItem", async (_sdk, id: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM request_queue WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(id, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("captureEvidenceFromRequest", async (_sdk, input): Promise<Result<EvidenceRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const pair = await sdk.requests.get(input.requestId);
    if (!pair) return err("Requisição não encontrada no histórico atual do Caido.");

    const req = pair.request;
    const resp = pair.response;
    const reqRaw = req.getRaw().toText();
    const respRaw = resp ? resp.getRaw().toText() : "(Sem resposta registrada)";
    const combinedRaw = `${reqRaw}\r\n\r\n--- Resposta HTTP ---\r\n\r\n${respRaw}`.slice(0, 64_000);
    const { sanitized, redactionsCount } = sanitizeHttpText(combinedRaw, activeProjectId);
    const sanitizedSha256 = crypto.createHash("sha256").update(sanitized).digest("hex");

    const record: EvidenceRecord = {
      id: makeId("ev"),
      caidoProjectId: activeProjectId,
      title: input.title?.trim() || `${req.getMethod()} ${req.getHost()}${req.getPath()}`,
      caption: input.caption?.trim() || "",
      originType: "caido_http",
      caidoRequestId: input.requestId,
      profileName: input.profileName?.trim() || "",
      sanitizedText: sanitized,
      sanitizedSha256,
      redactionsCount,
      capturedBy: "",
      capturedAt: new Date().toISOString(),
    };

    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO evidences (
          id, caido_project_id, title, caption, origin_type, caido_request_id,
          profile_name, raw_text, sanitized_text, sanitized_sha256, redactions_count,
          captured_by, captured_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      await stmt.run(
        record.id,
        record.caidoProjectId,
        record.title,
        record.caption,
        record.originType,
        record.caidoRequestId,
        record.profileName,
        combinedRaw,
        record.sanitizedText,
        record.sanitizedSha256,
        record.redactionsCount,
        record.capturedBy,
        record.capturedAt,
      );
    });
    sdk.api.send("eht:workspace-updated", "evidence");
    return ok(record);
  });

  sdk.api.register("addManualEvidence", async (_sdk, input): Promise<Result<EvidenceRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    if (!input.title.trim() || !input.rawText.trim()) return err("Informe o título e o conteúdo da evidência.");
    const raw = input.rawText.slice(0, 64_000);
    const { sanitized, redactionsCount } = sanitizeHttpText(raw, activeProjectId);
    const sanitizedSha256 = crypto.createHash("sha256").update(sanitized).digest("hex");
    const record: EvidenceRecord = {
      id: makeId("ev"),
      caidoProjectId: activeProjectId,
      title: input.title.trim(),
      caption: input.caption.trim(),
      originType: "manual",
      caidoRequestId: null,
      profileName: input.profileName.trim(),
      sanitizedText: sanitized,
      sanitizedSha256,
      redactionsCount,
      capturedBy: "",
      capturedAt: new Date().toISOString(),
    };
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO evidences (
          id, caido_project_id, title, caption, origin_type, caido_request_id,
          profile_name, raw_text, sanitized_text, sanitized_sha256, redactions_count,
          captured_by, captured_at
        ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?);
      `);
      await stmt.run(
        record.id,
        record.caidoProjectId,
        record.title,
        record.caption,
        record.originType,
        record.profileName,
        raw,
        record.sanitizedText,
        record.sanitizedSha256,
        record.redactionsCount,
        record.capturedBy,
        record.capturedAt,
      );
    });
    return ok(record);
  });

  sdk.api.register("deleteEvidence", async (_sdk, id: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM evidences WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(id, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("saveChecklistExecution", async (_sdk, rawInput: ChecklistExecution): Promise<Result<ChecklistExecution>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const parsed = ChecklistExecutionSchema.safeParse({
      ...rawInput,
      updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) return err(`Dados inválidos na checklist: ${parsed.error.message}`);
    const ex = parsed.data;
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO checklist_executions (
          caido_project_id, catalog_item_id, applicability, execution_status,
          outcome, justification, limitations, evidence_notes, linked_evidence_ids_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(caido_project_id, catalog_item_id) DO UPDATE SET
          applicability = excluded.applicability,
          execution_status = excluded.execution_status,
          outcome = excluded.outcome,
          justification = excluded.justification,
          limitations = excluded.limitations,
          evidence_notes = excluded.evidence_notes,
          linked_evidence_ids_json = excluded.linked_evidence_ids_json,
          updated_at = excluded.updated_at;
      `);
      await stmt.run(
        activeProjectId!,
        ex.catalogItemId,
        ex.applicability,
        ex.executionStatus,
        ex.outcome,
        ex.justification,
        ex.limitations,
        ex.evidenceNotes,
        JSON.stringify(ex.linkedEvidenceIds),
        ex.updatedAt,
      );
    });
    return ok(ex);
  });

  sdk.api.register("saveFinding", async (_sdk, rawInput: FindingRecord): Promise<Result<FindingRecord>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido.");
    const id = rawInput.id && rawInput.id.trim() ? rawInput.id : makeId("fnd");
    const db = await getDb(sdk);

    let seqNo = rawInput.sequenceNo;
    if (!seqNo || seqNo <= 0) {
      const maxRow = await (
        await db.prepare("SELECT COALESCE(MAX(sequence_no), 0) as m FROM findings WHERE caido_project_id = ?;")
      ).get<{ m: number }>(activeProjectId);
      seqNo = Number(maxRow?.m ?? 0) + 1;
    }

    const parsed = FindingRecordSchema.safeParse({
      ...rawInput,
      id,
      caidoProjectId: activeProjectId,
      sequenceNo: seqNo,
      updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) return err(`Dados inválidos na vulnerabilidade: ${parsed.error.message}`);
    const f = parsed.data;

    await withSerializedWrite(async () => {
      const stmt = await db.prepare(`
        INSERT INTO findings (
          id, caido_project_id, sequence_no, audit_issue_ref, title,
          owasp_classification, cwe, criticality, cvss_score, cvss_vector,
          status, description, impact, recommendation, affected_assets,
          linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          sequence_no = excluded.sequence_no,
          audit_issue_ref = excluded.audit_issue_ref,
          title = excluded.title,
          owasp_classification = excluded.owasp_classification,
          cwe = excluded.cwe,
          criticality = excluded.criticality,
          cvss_score = excluded.cvss_score,
          cvss_vector = excluded.cvss_vector,
          status = excluded.status,
          description = excluded.description,
          impact = excluded.impact,
          recommendation = excluded.recommendation,
          affected_assets = excluded.affected_assets,
          linked_test_ids_json = excluded.linked_test_ids_json,
          linked_evidence_ids_json = excluded.linked_evidence_ids_json,
          caido_finding_id = excluded.caido_finding_id,
          updated_at = excluded.updated_at;
      `);
      await stmt.run(
        f.id,
        f.caidoProjectId,
        f.sequenceNo,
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
        JSON.stringify(f.linkedEvidenceIds),
        f.caidoFindingId,
        f.updatedAt,
      );
    });
    return ok(f);
  });

  sdk.api.register("deleteFinding", async (_sdk, id: string): Promise<Result<boolean>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    await withSerializedWrite(async () => {
      const stmt = await db.prepare("DELETE FROM findings WHERE id = ? AND caido_project_id = ?;");
      await stmt.run(id, activeProjectId!);
    });
    return ok(true);
  });

  sdk.api.register("createNativeCaidoFinding", async (_sdk, findingId: string, requestId: string): Promise<Result<{ caidoFindingId: string }>> => {
    if (!activeProjectId) return err("Nenhum projeto ativo.");
    const db = await getDb(sdk);
    const fRow = await (
      await db.prepare("SELECT * FROM findings WHERE id = ? AND caido_project_id = ?;")
    ).get<Record<string, unknown>>(findingId, activeProjectId);
    if (!fRow) return err("Vulnerabilidade não encontrada.");

    const pair = await sdk.requests.get(requestId);
    if (!pair) return err("Requisição de referência não encontrada no histórico do Caido.");

    const created = await sdk.findings.create({
      title: `[${String(fRow.criticality)}] ${String(fRow.title)}`,
      description: `${String(fRow.owasp_classification)} · ${String(fRow.cwe)}\n\n${String(fRow.description)}`,
      reporter: "EHT Workbench",
      dedupeKey: `eht:${activeProjectId}:${findingId}`,
      request: pair.request,
    });

    await withSerializedWrite(async () => {
      const upd = await db.prepare("UPDATE findings SET caido_finding_id = ? WHERE id = ? AND caido_project_id = ?;");
      await upd.run(created.getId(), findingId, activeProjectId!);
    });

    return ok({ caidoFindingId: created.getId() });
  });

  sdk.api.register("importWorkspaceJson", async (_sdk, jsonText: string): Promise<Result<WorkspaceSnapshot>> => {
    if (!activeProjectId) return err("Selecione um projeto no Caido antes de importar.");
    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(jsonText);
    } catch {
      return err("Arquivo JSON inválido.");
    }
    const parsed = WorkspaceSnapshotSchema.safeParse(parsedRaw);
    if (!parsed.success) return err(`Estrutura de snapshot incompatível: ${parsed.error.message}`);

    const snap = parsed.data;
    const projectId = activeProjectId;
    const db = await getDb(sdk);
    const nowIso = new Date().toISOString();

    await withSerializedWrite(async () => {
      if (snap.engagement) {
        const eng = { ...snap.engagement, caidoProjectId: projectId, caidoProjectName: activeProjectName ?? snap.engagement.caidoProjectName, updatedAt: nowIso };
        const stmt = await db.prepare(`
          INSERT INTO engagements (
            caido_project_id, id, caido_project_name, work_name, system_name,
            start_date, end_date, lead_auditor, reviewer, modality, authorization_ref,
            classification, methodology_version, hosts_json, surfaces_json, profiles_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(caido_project_id) DO UPDATE SET
            work_name = excluded.work_name, system_name = excluded.system_name,
            start_date = excluded.start_date, end_date = excluded.end_date,
            lead_auditor = excluded.lead_auditor, reviewer = excluded.reviewer,
            modality = excluded.modality, authorization_ref = excluded.authorization_ref,
            classification = excluded.classification, hosts_json = excluded.hosts_json,
            surfaces_json = excluded.surfaces_json, profiles_json = excluded.profiles_json,
            updated_at = excluded.updated_at;
        `);
        await stmt.run(
          projectId, eng.id, eng.caidoProjectName, eng.workName, eng.systemName,
          eng.startDate, eng.endDate, eng.leadAuditor, eng.reviewer, eng.modality,
          eng.authorizationRef, eng.classification, eng.methodologyVersion,
          JSON.stringify(eng.hosts), JSON.stringify(eng.surfaces), JSON.stringify(eng.profiles), eng.updatedAt,
        );
      }

      const exStmt = await db.prepare(`
        INSERT INTO checklist_executions (
          caido_project_id, catalog_item_id, applicability, execution_status,
          outcome, justification, limitations, evidence_notes, linked_evidence_ids_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(caido_project_id, catalog_item_id) DO UPDATE SET
          applicability = excluded.applicability, execution_status = excluded.execution_status,
          outcome = excluded.outcome, justification = excluded.justification,
          limitations = excluded.limitations, evidence_notes = excluded.evidence_notes,
          linked_evidence_ids_json = excluded.linked_evidence_ids_json, updated_at = excluded.updated_at;
      `);
      for (const ex of snap.executions) {
        await exStmt.run(
          projectId, ex.catalogItemId, ex.applicability, ex.executionStatus, ex.outcome,
          ex.justification, ex.limitations, ex.evidenceNotes, JSON.stringify(ex.linkedEvidenceIds), ex.updatedAt,
        );
      }

      const fStmt = await db.prepare(`
        INSERT INTO findings (
          id, caido_project_id, sequence_no, audit_issue_ref, title,
          owasp_classification, cwe, criticality, cvss_score, cvss_vector,
          status, description, impact, recommendation, affected_assets,
          linked_test_ids_json, linked_evidence_ids_json, caido_finding_id, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          audit_issue_ref = excluded.audit_issue_ref, title = excluded.title,
          owasp_classification = excluded.owasp_classification, cwe = excluded.cwe,
          criticality = excluded.criticality, cvss_score = excluded.cvss_score,
          cvss_vector = excluded.cvss_vector, status = excluded.status,
          description = excluded.description, impact = excluded.impact,
          recommendation = excluded.recommendation, affected_assets = excluded.affected_assets,
          linked_test_ids_json = excluded.linked_test_ids_json,
          linked_evidence_ids_json = excluded.linked_evidence_ids_json, updated_at = excluded.updated_at;
      `);
      for (const f of snap.findings) {
        await fStmt.run(
          f.id, projectId, f.sequenceNo, f.auditIssueRef, f.title, f.owaspClassification,
          f.cwe, f.criticality, f.cvssScore, f.cvssVector, f.status, f.description,
          f.impact, f.recommendation, f.affectedAssets, JSON.stringify(f.linkedTestIds),
          JSON.stringify(f.linkedEvidenceIds), null, f.updatedAt,
        );
      }

      const evStmt = await db.prepare(`
        INSERT OR IGNORE INTO evidences (
          id, caido_project_id, title, caption, origin_type, caido_request_id,
          profile_name, raw_text, sanitized_text, sanitized_sha256, redactions_count,
          captured_by, captured_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      for (const ev of snap.evidences) {
        await evStmt.run(
          ev.id, projectId, ev.title, ev.caption, ev.originType, ev.caidoRequestId,
          ev.profileName, ev.sanitizedText, ev.sanitizedText, ev.sanitizedSha256,
          ev.redactionsCount, ev.capturedBy, ev.capturedAt,
        );
      }
    });

    const refreshed = await loadWorkspaceSnapshot(sdk, projectId, activeProjectName);
    return ok(refreshed);
  });

  sdk.api.register("saveFileFallback", async (_sdk, fileName: string, base64Content: string): Promise<Result<{ savedPath: string; bytes: number }>> => {
    const safeName = sanitizeFileName(fileName);
    if (!safeName) return err("Nome de arquivo inválido.");
    const exportDir = path.join(sdk.meta.path(), "exports");
    await mkdir(exportDir, { recursive: true });
    const bytes = Buffer.from(base64Content, "base64");
    const savedPath = path.join(exportDir, safeName);
    await writeFile(savedPath, bytes);
    return ok({ savedPath, bytes: bytes.length });
  });
}
