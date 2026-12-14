// Montagem do bundle de exportação para o SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md, seção 5).
// Função pura: recebe o snapshot e devolve o conteúdo de cada arquivo. Quem grava é o backend.
// O hash vem de fora (crypto do backend ou do Node nos testes).

import {
  DEFAULT_CATALOG,
  SANITIZER_VERSION,
  catalogItemsFor,
  normalizeModality,
  declaredScopePatterns,
  deriveSpreadsheetStatus,
  sanitizeHttpText,
  type EndpointRecord,
  type WorkspaceSnapshot,
} from "./index.ts";
import { suggestChecklist, type AnalysisSignals } from "./assist.ts";
import type { PassiveReport } from "./passive.ts";

export const SYNAPSE_CONTRACT_VERSION = "1.2";
export const SYNAPSE_LIMITS = { endpoints: 20_000, evidences: 500, totalBytes: 64 * 1024 * 1024 };

export type BundleOptions = {
  bundleId: string;
  createdAt: string;
  pluginVersion: string;
  evidenceIds: string[];
  internalScopeConfirmed: boolean;
  previousBundleHash: string | null;
  sha256: (text: string) => string;
  // Contrato 1.1: arquivos opcionais, só com escolha do auditor.
  includeFindings?: boolean;
  signals?: AnalysisSignals | null;
};

export type BundleFile = { path: string; content: string };

export type BundleResult = {
  files: BundleFile[]; // inclui SHA256SUMS.txt e manifesto.json
  bundleHash: string;
  counts: { endpoints: number; endpointsOmittedStaticNoise: number; checklistItems: number; evidences: number; findings: number };
  allowHosts: string[];
  internalHosts: string[];
  allowPrivate: boolean;
  warnings: string[];
};

export class BundleRefusal extends Error {}

export function newBundleId(now: Date, randomHex6: string): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const d = `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}`;
  const t = `${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}`;
  return `eht-${d}-${t}-${randomHex6.toLowerCase().slice(0, 6)}`;
}

export function utf8Length(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

// Critério de destino interno do Execution Context do SYNAPSE (contrato, seção 5.5).
export function isInternalHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\./, "");
  const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (h.includes(":")) return h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
  if (!h.includes(".")) return true;
  return /(^|\.)(localhost|local|internal|lan|intranet|corp|home)$/.test(h);
}

// Semântica do SYNAPSE: "x" cobre só x; ".x" cobre x e subdomínios.
// Formas do allowHosts do SYNAPSE: "x" só o host; ".x" o próprio x e os subdomínios;
// "*.x" só os subdomínios (aceita desde o PS-03, contrato 1.2).
function coveredBySynapse(host: string, allow: Set<string>): boolean {
  if (allow.has(host)) return true;
  for (const a of allow) {
    if (a.startsWith(".")) {
      if (host === a.slice(1) || host.endsWith(a)) return true;
    } else if (a.startsWith("*.")) {
      if (host.endsWith(a.slice(1)) && host !== a.slice(2)) return true;
    }
  }
  return false;
}

const json = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

function modalityToContext(m: string): "blackbox" | "graybox" | "whitebox" {
  const n = normalizeModality(m);
  return n === "Whitebox" ? "whitebox" : n === "Graybox" ? "graybox" : "blackbox";
}

// Comparação por unidade de código: a ordem não depende do idioma nem do runtime.
function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const SAFE_EVIDENCE_ID = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,79}$/;

export function buildSynapseBundle(snapshot: WorkspaceSnapshot, opts: BundleOptions): BundleResult {
  const eng = snapshot.engagement;
  const projectId = snapshot.activeProjectId;
  if (!eng || !projectId) throw new BundleRefusal("Selecione um projeto do Caido com cadastro do alvo antes de exportar.");
  const salt = projectId;
  const clean = (t: string): { text: string; count: number } => {
    const r = sanitizeHttpText(t ?? "", salt);
    return { text: r.sanitized, count: r.redactionsCount };
  };
  const warnings: string[] = [];

  // ---------- Escopo ----------
  const endpoints = snapshot.endpoints;
  const patterns = declaredScopePatterns(eng);
  const allow = new Set<string>();
  const sources: Array<{ entry: string; from: "declarado" | "endpoint" }> = [];
  const notConverted: Array<{ pattern: string; reason: string }> = [];
  const plain = new Set(patterns.filter((p) => !p.startsWith("*.")));

  const wildcards = patterns.filter((p) => p.startsWith("*.")).sort((a, b) => a.length - b.length);
  // Primeiro os pares "*.x" + "x", que viram ".x"; depois os curingas que sobraram.
  for (const p of wildcards) {
    const base = p.slice(2);
    if (!plain.has(base)) continue;
    allow.add(`.${base}`);
    sources.push({ entry: `.${base}`, from: "declarado" });
  }
  // Curinga sem o domínio-base segue como "*.x": cobre só os subdomínios, como no cadastro.
  for (const p of wildcards) {
    const base = p.slice(2);
    if (plain.has(base) || coveredBySynapse(`sub.${base}`, allow)) continue;
    allow.add(p);
    sources.push({ entry: p, from: "declarado" });
  }
  for (const p of plain) {
    if (coveredBySynapse(p, allow)) continue;
    allow.add(p);
    sources.push({ entry: p, from: "declarado" });
  }
  for (const e of endpoints) {
    if (e.scopeClass !== "authorized" || coveredBySynapse(e.host, allow)) continue;
    allow.add(e.host);
    sources.push({ entry: e.host, from: "endpoint" });
  }
  // ".x" já cobre "x" e "*.x"; "*.x" já cobre os subdomínios: remove o que ficou repetido.
  for (const a of Array.from(allow)) {
    if (a.startsWith(".")) {
      allow.delete(a.slice(1));
      allow.delete(`*${a}`);
    }
  }
  for (const a of Array.from(allow)) {
    if (a.startsWith(".") || a.startsWith("*.")) continue;
    const others = new Set(Array.from(allow).filter((x) => x !== a));
    if (coveredBySynapse(a, others)) allow.delete(a);
  }
  const allowHosts = Array.from(allow).sort();
  if (allowHosts.length === 0) {
    throw new BundleRefusal(
      "Nenhum host autorizado. Declare os hosts no cadastro do alvo ou marque endpoints como Autorizado antes de exportar.",
    );
  }

  // Endpoint excluído em host autorizado não gera mais aviso: o Scope Guard do SYNAPSE nega
  // o caminho pela lista exclusions.endpoints (PS-03).
  const excluded = endpoints.filter((e) => e.scopeClass === "excluded");
  if (endpoints.some((e) => e.scopeClass === "authorized" && e.port !== 80 && e.port !== 443)) {
    warnings.push("Há porta não padrão em host autorizado: o escopo do SYNAPSE não restringe porta.");
  }
  const nonDepHosts = new Set(endpoints.filter((e) => e.scopeClass !== "dependency").map((e) => e.host));
  const dependencyHosts = Array.from(
    new Set(endpoints.filter((e) => e.scopeClass === "dependency" && !nonDepHosts.has(e.host)).map((e) => e.host)),
  ).sort();
  const internalHosts = allowHosts.filter(isInternalHost);
  const allowPrivate = internalHosts.length > 0 && opts.internalScopeConfirmed;
  if (internalHosts.length > 0 && !allowPrivate) {
    warnings.push(
      `Hosts internos no escopo (${internalHosts.join(", ")}): sem a confirmação de destinos internos, o SYNAPSE vai bloqueá-los.`,
    );
  }

  // ---------- Endpoints ----------
  const nonStatic = endpoints.filter((e) => !e.isStaticNoise);
  if (nonStatic.length > SYNAPSE_LIMITS.endpoints) {
    throw new BundleRefusal(`São ${nonStatic.length} endpoints; o limite do bundle é ${SYNAPSE_LIMITS.endpoints}.`);
  }
  const sortedEps = [...nonStatic].sort(
    (a, b) => cmp(a.host, b.host) || cmp(a.normalizedPath, b.normalizedPath) || cmp(a.method, b.method) || cmp(a.id, b.id),
  );

  // ---------- Evidências ----------
  const selected = new Set(opts.evidenceIds);
  const evs = snapshot.evidences.filter((e) => selected.has(e.id));
  if (evs.length > SYNAPSE_LIMITS.evidences) {
    throw new BundleRefusal(`Foram escolhidas ${evs.length} evidências; o limite do bundle é ${SYNAPSE_LIMITS.evidences}.`);
  }
  const seenNames = new Set<string>();
  for (const ev of evs) {
    const key = ev.id.toLowerCase();
    if (!SAFE_EVIDENCE_ID.test(ev.id) || seenNames.has(key)) {
      throw new BundleRefusal(
        `A evidência "${ev.title.slice(0, 80)}" tem identificador que não serve como nome de arquivo. Desmarque-a para exportar.`,
      );
    }
    seenNames.add(key);
  }
  const evIds = new Set(evs.map((e) => e.id));
  const linkedCatalog = new Map<string, string[]>();
  const exportedItems = new Set(catalogItemsFor(eng.checklists).map((i) => i.id));
  for (const ex of snapshot.executions) {
    if (!exportedItems.has(ex.catalogItemId)) continue;
    for (const id of ex.linkedEvidenceIds) {
      if (!evIds.has(id)) continue;
      linkedCatalog.set(id, [...(linkedCatalog.get(id) ?? []), ex.catalogItemId]);
    }
  }

  const files: BundleFile[] = [];
  const evIndex = evs.map((ev) => {
    const file = `evidencias/${ev.id}.txt`;
    const body = clean(ev.sanitizedText);
    files.push({ path: file, content: body.text });
    return {
      evidenceId: ev.id,
      file,
      title: clean(ev.title).text.slice(0, 200),
      caption: clean(ev.caption).text.slice(0, 2000),
      originType: ev.originType,
      caidoRequestId: ev.caidoRequestId,
      profileName: clean(ev.profileName).text.slice(0, 200),
      sha256: opts.sha256(body.text),
      storedSanitizedSha256: ev.sanitizedSha256,
      resanitized: body.count > 0,
      redactionsCount: ev.redactionsCount + body.count,
      capturedAt: ev.capturedAt,
      linkedCatalogItemIds: linkedCatalog.get(ev.id) ?? [],
    };
  });

  // ---------- Arquivos de dados ----------
  files.push({
    path: "engagement.json",
    content: json({
      schemaVersion: SYNAPSE_CONTRACT_VERSION,
      caidoProjectId: projectId,
      caidoProjectName: eng.caidoProjectName,
      workName: eng.workName,
      systemName: eng.systemName,
      startDate: eng.startDate,
      endDate: eng.endDate,
      modality: eng.modality,
      modalityExecutionContext: modalityToContext(eng.modality),
      authorizationRef: eng.authorizationRef,
      classification: eng.classification,
      methodologyVersion: eng.methodologyVersion,
      reportStatus: eng.reportStatus,
      hosts: eng.hosts.map((h) => ({ id: h.id, asset: h.asset, domainOrIp: h.domainOrIp, environment: h.environment })),
      surfaces: eng.surfaces.map((s) => ({ id: s.id, surface: s.surface, applicable: s.applicable, specificScope: s.specificScope })),
      profiles: eng.profiles.map((p) => ({ id: p.id, role: p.role, privilegeLevel: p.privilegeLevel })),
      updatedAt: eng.updatedAt,
    }),
  });

  files.push({
    path: "escopo.json",
    content: json({
      schemaVersion: SYNAPSE_CONTRACT_VERSION,
      executionContextScope: { allowHosts, allowUrls: [], allowPrivate },
      declaredPatterns: patterns,
      sources,
      notConverted,
      internalHosts,
      exclusions: {
        endpoints: excluded.map((e: EndpointRecord) => ({
          endpointId: e.id,
          method: e.method,
          host: e.host,
          normalizedPath: e.normalizedPath,
        })),
      },
      dependencies: { hosts: dependencyHosts },
      warnings,
    }),
  });

  files.push({
    path: "endpoints.json",
    content: json({
      schemaVersion: SYNAPSE_CONTRACT_VERSION,
      items: sortedEps.map((e) => ({
        endpointId: e.id,
        scheme: e.scheme,
        host: e.host,
        port: e.port,
        method: e.method,
        normalizedPath: e.normalizedPath,
        operationDiscriminator: e.operationDiscriminator,
        scopeClass: e.scopeClass,
        originSource: e.originSource,
        hitCount: e.hitCount,
        lastSeenAt: e.lastSeenAt,
      })),
    }),
  });

  const execByItem = new Map(snapshot.executions.map((x) => [x.catalogItemId, x]));
  const checklistItems = catalogItemsFor(eng.checklists);
  files.push({
    path: "checklist.json",
    content: json({
      schemaVersion: SYNAPSE_CONTRACT_VERSION,
      catalog: { catalogId: DEFAULT_CATALOG.catalogId, version: DEFAULT_CATALOG.version, license: DEFAULT_CATALOG.license },
      checklists: eng.checklists,
      items: checklistItems.map((item) => {
        const ex = execByItem.get(item.id);
        return {
          catalogItemId: item.id,
          code: item.code,
          standard: item.standard,
          platform: item.platform,
          categoryCode: item.categoryCode,
          title: item.title,
          applicability: ex?.applicability ?? "to_evaluate",
          executionStatus: ex?.executionStatus ?? "not_started",
          outcome: ex?.outcome ?? "none",
          sheetStatus: deriveSpreadsheetStatus(ex),
          justification: clean(ex?.justification ?? "").text,
          limitations: clean(ex?.limitations ?? "").text,
          linkedEvidenceIds: (ex?.linkedEvidenceIds ?? []).filter((id) => evIds.has(id)),
          updatedAt: ex?.updatedAt || null,
        };
      }),
    }),
  });

  files.push({ path: "evidencias/indice.json", content: json({ schemaVersion: SYNAPSE_CONTRACT_VERSION, items: evIndex }) });

  // ---------- Vulnerabilidades (1.1, opcional) ----------
  // Resumo para o SYNAPSE não propor o que já está registrado. Sem descrição, impacto,
  // recomendação, nota do analista, autor nem referência interna.
  let findingsCount = 0;
  if (opts.includeFindings) {
    const items = [...snapshot.findings]
      .sort((a, b) => a.sequenceNo - b.sequenceNo || cmp(a.id, b.id))
      .map((f) => ({
        findingId: f.id,
        sequenceNo: f.sequenceNo,
        title: clean(f.title).text.slice(0, 200),
        status: f.status,
        criticality: f.criticality,
        cwe: clean(f.cwe).text.slice(0, 40),
        owaspClassification: clean(f.owaspClassification).text.slice(0, 200),
        cvssScore: clean(f.cvssScore).text.slice(0, 10),
        cvssVector: clean(f.cvssVector).text.slice(0, 200),
        affectedAssets: clean(f.affectedAssets).text.slice(0, 2000),
        linkedCatalogItemIds: f.linkedTestIds.filter((id) => exportedItems.has(id)),
        linkedEvidenceIds: f.linkedEvidenceIds.filter((id) => evIds.has(id)),
        updatedAt: f.updatedAt || null,
      }));
    findingsCount = items.length;
    files.push({ path: "vulnerabilidades.json", content: json({ schemaVersion: SYNAPSE_CONTRACT_VERSION, items }) });
  }

  // ---------- Sinais do tráfego (1.1, opcional) ----------
  // Nomes e formas, nunca valores. Exemplos de URL passam pelo sanitizador.
  if (opts.signals) {
    const sg = opts.signals;
    const exportedCodes = new Set(checklistItems.map((i) => i.code));
    // A análise pode ter rodado antes do escopo atual: só sai o que está em host autorizado.
    const excludedEps = new Set(excluded.map((e) => `${e.method} ${e.host}${e.normalizedPath}`));
    const epAllowed = (ep: string): boolean => {
      const host = (ep.split(" ")[1] ?? "").split("/")[0] ?? "";
      return coveredBySynapse(host.toLowerCase(), allow) && !excludedEps.has(ep);
    };
    const p: PassiveReport | null = sg.passive
      ? {
          ...sg.passive,
          params: sg.passive.params
            .map((x) => ({ ...x, endpoints: x.endpoints.filter(epAllowed) }))
            .filter((x) => x.endpoints.length > 0),
          hosts: sg.passive.hosts
            .filter((h) => coveredBySynapse(h.host.toLowerCase(), allow))
            .map((h) => ({ ...h, issues: h.issues.map((i) => ({ ...i, examples: i.examples.filter(epAllowed) })) })),
          // "Set-Cookie em <host>" cita o host: só fica se o host está no escopo. Mecanismo
          // visto só fora do escopo sai inteiro.
          session: sg.passive.session
            .map((m) => ({
              ...m,
              where: m.where.filter((w) => {
                const host = /^Set-Cookie em (.+)$/.exec(w)?.[1];
                return !host || coveredBySynapse(host.toLowerCase(), allow);
              }),
              examples: m.examples.filter(epAllowed),
            }))
            .filter((m) => m.examples.length > 0),
        }
      : null;
    // Os motivos por item saem do relatório já filtrado.
    const hints = suggestChecklist({ passive: p, js: sg.js });
    files.push({
      path: "sinais.json",
      content: json({
        schemaVersion: SYNAPSE_CONTRACT_VERSION,
        historyAnalysis: p
          ? {
              createdAt: p.createdAt,
              requestsAnalyzed: p.requestsAnalyzed,
              truncated: p.truncated,
              traffic: p.signals,
              params: p.params.map((x) => ({
                name: clean(x.name).text,
                location: x.location,
                count: x.count,
                shapes: x.shapes,
                tags: x.tags,
                endpoints: x.endpoints.map((e) => clean(e).text),
              })),
              hosts: p.hosts.map((h) => ({
                host: h.host,
                samples: h.samples,
                issues: h.issues.map((i) => ({
                  key: i.key,
                  label: i.label,
                  wstg: i.wstg,
                  detail: clean(i.detail).text,
                  count: i.count,
                  examples: i.examples.map((e) => clean(e).text),
                })),
              })),
              session: p.session.map((m) => ({
                kind: m.kind,
                label: m.label,
                where: m.where,
                details: m.details.map((d) => clean(d).text),
                tests: m.tests,
                examples: m.examples.map((e) => clean(e).text),
              })),
            }
          : null,
        javascript: sg.js,
        checklistHints: Array.from(hints.entries())
          .filter(([code, h]) => exportedCodes.has(code) && (h.reasons.length > 0 || h.notApplicable))
          .sort((a, b) => cmp(a[0], b[0]))
          .map(([code, h]) => ({
            code,
            reasons: h.reasons.map((r) => clean(r).text),
            points: h.points.map((x) => clean(x).text),
            notApplicableDraft: h.notApplicable,
          })),
      }),
    });
  }

  // ---------- Integridade ----------
  const dataFiles = [...files].sort((a, b) => cmp(a.path, b.path));
  const sums = dataFiles.map((f) => `${opts.sha256(f.content)}  ${f.path}\n`).join("");
  const bundleHash = opts.sha256(sums);
  const totalBytes = dataFiles.reduce((n, f) => n + utf8Length(f.content), 0);
  if (totalBytes > SYNAPSE_LIMITS.totalBytes) {
    throw new BundleRefusal(`O bundle teria ${Math.round(totalBytes / 1048576)} MiB; o limite é 64 MiB. Reduza as evidências.`);
  }
  const counts = {
    endpoints: sortedEps.length,
    endpointsOmittedStaticNoise: endpoints.length - nonStatic.length,
    checklistItems: checklistItems.length,
    evidences: evs.length,
    findings: findingsCount,
  };
  const manifest = {
    schemaVersion: SYNAPSE_CONTRACT_VERSION,
    kind: "eht-bundle",
    bundleId: opts.bundleId,
    createdAt: opts.createdAt,
    caidoProjectId: projectId,
    classification: eng.classification,
    generator: {
      name: "EHT Workbench",
      pluginVersion: opts.pluginVersion,
      catalogId: DEFAULT_CATALOG.catalogId,
      catalogVersion: DEFAULT_CATALOG.version,
      sanitizerVersion: SANITIZER_VERSION,
    },
    files: dataFiles.map((f) => ({
      path: f.path,
      bytes: utf8Length(f.content),
      sha256: opts.sha256(f.content),
      mediaType: f.path.endsWith(".json") ? "application/json" : "text/plain; charset=utf-8",
    })),
    counts,
    includes: { findings: opts.includeFindings === true, signals: Boolean(opts.signals) },
    previousBundleHash: opts.previousBundleHash,
    bundleHash,
  };

  return {
    files: [...dataFiles, { path: "SHA256SUMS.txt", content: sums }, { path: "manifesto.json", content: json(manifest) }],
    bundleHash,
    counts,
    allowHosts,
    internalHosts,
    allowPrivate,
    warnings,
  };
}
