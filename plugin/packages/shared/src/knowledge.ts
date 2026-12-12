// Registro para a base de conhecimento: um JSON por trabalho, com formato fixo, para juntar
// vários trabalhos depois (script ou IA) e levantar hosts, vulnerabilidades, CWE e recorrência.
// Formato documentado em docs/integration/BASE_CONHECIMENTO.md.
import {
  catalogItemsFor,
  deriveSpreadsheetStatus,
  sanitizeHttpText,
  type SpreadsheetChecklistStatus,
  type WorkspaceSnapshot,
} from "./index.ts";

export const KNOWLEDGE_SCHEMA = "eht-base-conhecimento";
export const KNOWLEDGE_SCHEMA_VERSION = "1.0";

export type KnowledgeOptions = {
  generatedAt: string;
  pluginVersion: string;
  // Texto sanitizado das evidências vinculadas a vulnerabilidades.
  includeEvidence: boolean;
};

export type KnowledgeRecord = {
  schema: typeof KNOWLEDGE_SCHEMA;
  schemaVersion: typeof KNOWLEDGE_SCHEMA_VERSION;
  generatedAt: string;
  pluginVersion: string;
  engagement: {
    id: string;
    workName: string;
    systemName: string;
    startDate: string;
    endDate: string;
    modality: string;
    classification: string;
    reportStatus: string;
    authorizationRef: string;
    checklists: string[];
    methodologyVersion: string;
  };
  hosts: Array<{ host: string; asset: string; environment: string }>;
  surface: {
    endpointsTotal: number;
    endpointsAuthorized: number;
    observedHosts: Array<{ host: string; endpoints: number; scopeClass: string }>;
    authorizedEndpoints: Array<{ method: string; host: string; path: string; origin: string }>;
  };
  checklist: {
    totals: Record<SpreadsheetChecklistStatus, number>;
    items: Array<{ catalogItemId: string; code: string; category: string; title: string; status: SpreadsheetChecklistStatus }>;
  };
  findings: Array<{
    id: string;
    ref: string;
    title: string;
    status: string;
    criticality: string;
    owasp: string;
    cwe: string;
    cvssScore: string;
    cvssVector: string;
    description: string;
    impact: string;
    recommendation: string;
    affectedAssets: string;
    analystNote: string;
    checklistCodes: string[];
    evidenceIds: string[];
  }>;
  evidences: Array<{ id: string; title: string; caption: string; text: string; sha256: string }>;
};

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function buildKnowledgeRecord(snapshot: WorkspaceSnapshot, opts: KnowledgeOptions): KnowledgeRecord {
  const eng = snapshot.engagement;
  if (!eng) throw new Error("Preencha o cadastro do alvo antes de exportar para a base de conhecimento.");
  // Texto livre passa de novo pelo sanitizador: o auditor pode ter colado token ou dado pessoal.
  const clean = (t: string): string => sanitizeHttpText(t ?? "", snapshot.activeProjectId ?? "").sanitized;

  const items = catalogItemsFor(eng.checklists);
  // Código do item para qualquer checklist: vínculo antigo pode apontar para checklist desmarcada.
  const byId = new Map(catalogItemsFor(["web", "api"]).map((i) => [i.id, i]));
  const execMap = new Map(snapshot.executions.map((e) => [e.catalogItemId, e]));
  const totals: Record<SpreadsheetChecklistStatus, number> = { OK: 0, NOK: 0, "N/A": 0, OOS: 0, Parcial: 0, Pendente: 0 };
  const checklistItems = items.map((i) => {
    const status = deriveSpreadsheetStatus(execMap.get(i.id));
    totals[status]++;
    return { catalogItemId: i.id, code: i.code, category: i.categoryCode, title: i.title, status };
  });

  const hostCount = new Map<string, { endpoints: number; scopeClass: string }>();
  for (const ep of snapshot.endpoints) {
    const h = hostCount.get(ep.host) ?? { endpoints: 0, scopeClass: ep.scopeClass };
    h.endpoints++;
    // Um endpoint autorizado basta para o host contar como autorizado.
    if (ep.scopeClass === "authorized") h.scopeClass = "authorized";
    hostCount.set(ep.host, h);
  }
  const authorized = snapshot.endpoints.filter((ep) => ep.scopeClass === "authorized" && !ep.isStaticNoise);

  const existing = new Set(snapshot.evidences.map((ev) => ev.id));
  const evidenceIds = new Set(snapshot.findings.flatMap((f) => f.linkedEvidenceIds).filter((id) => existing.has(id)));
  const evidences = opts.includeEvidence
    ? snapshot.evidences
        .filter((ev) => evidenceIds.has(ev.id))
        .map((ev) => ({
          id: ev.id,
          title: clean(ev.title),
          caption: clean(ev.caption),
          text: clean(ev.sanitizedText),
          sha256: ev.sanitizedSha256,
        }))
        .sort((a, b) => cmp(a.id, b.id))
    : [];

  return {
    schema: KNOWLEDGE_SCHEMA,
    schemaVersion: KNOWLEDGE_SCHEMA_VERSION,
    generatedAt: opts.generatedAt,
    pluginVersion: opts.pluginVersion,
    engagement: {
      id: eng.id,
      workName: clean(eng.workName),
      systemName: clean(eng.systemName),
      startDate: eng.startDate,
      endDate: eng.endDate,
      modality: eng.modality,
      classification: eng.classification,
      reportStatus: eng.reportStatus,
      authorizationRef: clean(eng.authorizationRef),
      checklists: eng.checklists && eng.checklists.length > 0 ? [...eng.checklists] : ["web", "api"],
      methodologyVersion: eng.methodologyVersion,
    },
    hosts: eng.hosts
      .filter((h) => h.domainOrIp.trim())
      .map((h) => ({ host: h.domainOrIp.trim(), asset: clean(h.asset), environment: h.environment })),
    surface: {
      endpointsTotal: snapshot.endpoints.length,
      endpointsAuthorized: authorized.length,
      observedHosts: Array.from(hostCount.entries())
        .map(([host, v]) => ({ host, endpoints: v.endpoints, scopeClass: v.scopeClass }))
        .sort((a, b) => cmp(a.host, b.host)),
      authorizedEndpoints: authorized
        .map((ep) => ({ method: ep.method, host: ep.host, path: ep.normalizedPath, origin: ep.originSource }))
        .sort((a, b) => cmp(`${a.host} ${a.path} ${a.method}`, `${b.host} ${b.path} ${b.method}`)),
    },
    checklist: { totals, items: checklistItems },
    findings: [...snapshot.findings]
      .sort((a, b) => a.sequenceNo - b.sequenceNo)
      .map((f) => ({
        id: f.id,
        ref: f.auditIssueRef.trim(),
        title: clean(f.title),
        status: f.status,
        criticality: f.criticality,
        owasp: f.owaspClassification,
        cwe: f.cwe.trim(),
        cvssScore: f.cvssScore.trim(),
        cvssVector: f.cvssVector.trim(),
        description: clean(f.description),
        impact: clean(f.impact),
        recommendation: clean(f.recommendation),
        affectedAssets: clean(f.affectedAssets),
        analystNote: clean(f.analystNote),
        checklistCodes: f.linkedTestIds.map((id) => byId.get(id)?.code ?? id),
        evidenceIds: opts.includeEvidence ? f.linkedEvidenceIds.filter((id) => evidenceIds.has(id)) : [],
      })),
    evidences,
  };
}
