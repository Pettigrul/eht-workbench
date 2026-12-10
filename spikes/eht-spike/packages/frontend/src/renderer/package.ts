import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { escapeHtml, isSafeZipEntryPath, sanitizeHttpText } from "@eht-spike/shared";
import type { SyntheticEngagementData } from "./synthetic.ts";
import { generateFourTabXlsx } from "./xlsx.ts";

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function renderOfflineHtmlReport(
  data: SyntheticEngagementData,
  sanitizedEvidences: Array<{ id: string; title: string; sanitized: string; redactionsCount: number }>,
): string {
  const findingsHtml = data.findings
    .map(
      (f) => `
      <article class="card">
        <h3>#${f.index} ${f.auditIssueRef ? `[${escapeHtml(f.auditIssueRef)}] ` : ""}${escapeHtml(f.title)}</h3>
        <p><strong>Criticidade:</strong> ${escapeHtml(f.criticality)} | <strong>OWASP:</strong> ${escapeHtml(f.owaspClassification)} | <strong>CWE:</strong> ${escapeHtml(f.cwe)}</p>
        <p><strong>Ativo:</strong> <code>${escapeHtml(f.affectedAsset)}</code></p>
        <p>${escapeHtml(f.description)}</p>
      </article>`,
    )
    .join("\n");

  const evidencesHtml = sanitizedEvidences
    .map(
      (ev) => `
      <details class="card" open>
        <summary><strong>${escapeHtml(ev.id)}</strong> — ${escapeHtml(ev.title)} (${ev.redactionsCount} redacoes aplicadas)</summary>
        <pre>${escapeHtml(ev.sanitized)}</pre>
      </details>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
  <title>EHT Report (Offline) — ${escapeHtml(data.engagement.workName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; color: #1a1a1a; background: #f8f9fa; }
    header { background: #1B365D; color: #fff; padding: 18px 22px; border-radius: 8px; margin-bottom: 18px; }
    .card { background: #fff; border: 1px solid #d9dee3; border-radius: 6px; padding: 14px; margin-bottom: 12px; }
    pre { background: #111827; color: #e5e7eb; padding: 12px; border-radius: 4px; overflow-x: auto; font-size: 12px; }
    @media print { body { background: #fff; margin: 0; } .card { break-inside: avoid; } }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(data.engagement.workName)}</h1>
    <p>${escapeHtml(data.engagement.systemName)} | ${escapeHtml(data.engagement.startDate)} a ${escapeHtml(data.engagement.endDate)} | Revisor: ${escapeHtml(data.engagement.reviewer)}</p>
    <p><small>Relatorio 100% offline • Zero CDN • Zero JS • Gerado pelo EHT Workbench Spike F0</small></p>
  </header>
  <h2>Vulnerabilidades Identificadas (${data.findings.length})</h2>
  ${findingsHtml}
  <h2>Evidencias Sanitizadas (Pseudonimizacao Deterministica)</h2>
  ${evidencesHtml}
</body>
</html>`;
}

export async function generateEvidencePackageZip(data: SyntheticEngagementData): Promise<{
  zipBytes: Uint8Array;
  packageSha256: string;
  entriesCount: number;
}> {
  const salt = "eht-spike-f0-synthetic-salt";
  const sanitizedEvidences = data.sampleRawEvidences.map((ev) => {
    const res = sanitizeHttpText(ev.rawHttp, salt);
    return { id: ev.id, title: ev.title, ...res };
  });

  const xlsxBytes = generateFourTabXlsx(data);
  const htmlReport = renderOfflineHtmlReport(data, sanitizedEvidences);

  const files: Record<string, Uint8Array> = {
    "engagement.json": strToU8(JSON.stringify(data.engagement, null, 2)),
    "surface/endpoints.jsonl": strToU8(data.endpoints.map((e) => JSON.stringify(e)).join("\n") + "\n"),
    "methodology/executions.jsonl": strToU8(data.checklist.map((c) => JSON.stringify(c)).join("\n") + "\n"),
    "findings/findings.jsonl": strToU8(data.findings.map((f) => JSON.stringify(f)).join("\n") + "\n"),
    "reports/EHT_Spike_4Abas.xlsx": xlsxBytes,
    "reports/EHT_Spike_Offline.html": strToU8(htmlReport),
  };

  for (const ev of sanitizedEvidences) {
    files[`evidence/artifacts/${ev.id}.sanitized.http`] = strToU8(ev.sanitized);
  }

  const checksums: Array<{ path: string; sha256: string; bytes: number }> = [];
  for (const [entryPath, content] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    checksums.push({
      path: entryPath,
      sha256: await sha256Hex(content),
      bytes: content.byteLength,
    });
  }

  const manifest = {
    schemaVersion: "1.0-spike",
    generatedAtUtc: new Date().toISOString(),
    generator: "eht-workbench-spike@0.1.0",
    variant: "sanitized",
    rawIncluded: false,
    wstgCatalog: "owasp-wstg-4.2 (97 items)",
    files: checksums,
  };

  files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  files["SHA256SUMS.txt"] = strToU8(checksums.map((c) => `${c.sha256}  ${c.path}`).join("\n") + "\n");

  const zipBytes = zipSync(files, { level: 6 });
  const packageSha256 = await sha256Hex(zipBytes);
  return { zipBytes, packageSha256, entriesCount: Object.keys(files).length };
}

export async function verifyImportedEvidenceZip(zipBytes: Uint8Array): Promise<{
  ok: boolean;
  checkedFiles: number;
  errors: string[];
}> {
  const MAX_TOTAL_UNCOMPRESSED = 50 * 1024 * 1024;
  const errors: string[] = [];

  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zipBytes);
  } catch (e) {
    return { ok: false, checkedFiles: 0, errors: [`ZIP invalido: ${String(e)}`] };
  }

  let totalBytes = 0;
  for (const [entryPath, data] of Object.entries(entries)) {
    if (!isSafeZipEntryPath(entryPath)) {
      errors.push(`Path bloqueado (anti-ZIP-slip): ${entryPath}`);
    }
    totalBytes += data.byteLength;
    if (totalBytes > MAX_TOTAL_UNCOMPRESSED) {
      errors.push("Limite anti-ZIP-bomb excedido (>50MB descomprimido).");
      break;
    }
  }

  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) {
    errors.push("manifest.json ausente no pacote.");
    return { ok: false, checkedFiles: 0, errors };
  }

  let checkedFiles = 0;
  try {
    const manifest = JSON.parse(strFromU8(manifestBytes)) as {
      files?: Array<{ path: string; sha256: string }>;
    };
    for (const item of manifest.files ?? []) {
      const content = entries[item.path];
      if (!content) {
        errors.push(`Arquivo listado no manifesto ausente: ${item.path}`);
        continue;
      }
      const actual = await sha256Hex(content);
      if (actual !== item.sha256) {
        errors.push(`Hash divergente em ${item.path}`);
      } else {
        checkedFiles++;
      }
    }
  } catch (e) {
    errors.push(`Erro ao ler manifest.json: ${String(e)}`);
  }

  return { ok: errors.length === 0, checkedFiles, errors };
}
