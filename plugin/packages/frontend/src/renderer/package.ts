import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { isSafeZipEntryPath, type WorkspaceSnapshot } from "@eht/shared";
import { generateAuditReportDocx } from "./docx.ts";
import { renderAuditHtmlReport } from "./html.ts";
import { generateAuditWorkbookXlsx } from "./xlsx.ts";

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function slugifyWorkName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return cleaned || "EHT_Trabalho";
}

export async function generateReviewPackageZip(snapshot: WorkspaceSnapshot): Promise<{
  zipBytes: Uint8Array;
  packageSha256: string;
  fileName: string;
}> {
  const slug = slugifyWorkName(snapshot.engagement?.workName || snapshot.engagement?.systemName || "EHT");
  const xlsxBytes = generateAuditWorkbookXlsx(snapshot);
  const docxBytes = await generateAuditReportDocx(snapshot);
  const htmlReport = renderAuditHtmlReport(snapshot);

  const files: Record<string, Uint8Array> = {
    "snapshot.json": strToU8(JSON.stringify(snapshot, null, 2)),
    "dados/endpoints.jsonl": strToU8(snapshot.endpoints.map((e) => JSON.stringify(e)).join("\n") + "\n"),
    "dados/checklist.jsonl": strToU8(snapshot.executions.map((c) => JSON.stringify(c)).join("\n") + "\n"),
    "dados/vulnerabilidades.jsonl": strToU8(snapshot.findings.map((f) => JSON.stringify(f)).join("\n") + "\n"),
    [`relatorios/${slug}_Planilha_EHT.xlsx`]: xlsxBytes,
    [`relatorios/${slug}_Relatorio_EHT.docx`]: docxBytes,
    [`relatorios/${slug}_Relatorio_EHT.html`]: strToU8(htmlReport),
  };

  for (const ev of snapshot.evidences) {
    files[`evidencias/${ev.id}.sanitized.txt`] = strToU8(
      `Título: ${ev.title}\nPerfil: ${ev.profileName || "—"}\nSHA-256: ${ev.sanitizedSha256}\nCapturada em: ${ev.capturedAt}\n` +
        `${(ev.caidoRequestIds ?? []).length > 0 ? `Requisições no Caido, na ordem dos passos: ${ev.caidoRequestIds.join(", ")}\n` : ""}\n${ev.sanitizedText}`,
    );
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
    schemaVersion: "1.0",
    exportedAtUtc: new Date().toISOString(),
    workName: snapshot.engagement?.workName ?? "",
    systemName: snapshot.engagement?.systemName ?? "",
    classification: snapshot.engagement?.classification ?? "CONFIDENCIAL",
    reportStatus: snapshot.engagement?.reportStatus ?? "Rascunho",
    historySync: snapshot.syncStatus,
    evidenceVariant: "sanitized",
    rawIncluded: false,
    files: checksums,
  };

  files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  files["SHA256SUMS.txt"] = strToU8(checksums.map((c) => `${c.sha256}  ${c.path}`).join("\n") + "\n");

  const zipBytes = zipSync(files, { level: 6 });
  const packageSha256 = await sha256Hex(zipBytes);
  return {
    zipBytes,
    packageSha256,
    fileName: `${slug}_Pacote_Revisao.zip`,
  };
}

export async function verifyReviewPackageZip(zipBytes: Uint8Array): Promise<{
  ok: boolean;
  checkedFiles: number;
  errors: string[];
}> {
  const MAX_BYTES = 80 * 1024 * 1024;
  const errors: string[] = [];
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zipBytes);
  } catch (e) {
    return { ok: false, checkedFiles: 0, errors: [`Arquivo ZIP inválido: ${String(e)}`] };
  }

  let total = 0;
  for (const [entryPath, data] of Object.entries(entries)) {
    if (!isSafeZipEntryPath(entryPath)) errors.push(`Caminho bloqueado: ${entryPath}`);
    total += data.byteLength;
    if (total > MAX_BYTES) {
      errors.push("Tamanho descomprimido excede o limite permitido.");
      break;
    }
  }

  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) {
    return { ok: false, checkedFiles: 0, errors: [...errors, "manifest.json não encontrado no pacote."] };
  }

  let checkedFiles = 0;
  try {
    const manifest = JSON.parse(strFromU8(manifestBytes)) as { files?: Array<{ path: string; sha256: string }> };
    for (const item of manifest.files ?? []) {
      const content = entries[item.path];
      if (!content) {
        errors.push(`Arquivo ausente: ${item.path}`);
        continue;
      }
      const actual = await sha256Hex(content);
      if (actual !== item.sha256) errors.push(`Divergência de integridade em ${item.path}`);
      else checkedFiles++;
    }
  } catch (e) {
    errors.push(`Erro ao interpretar manifest.json: ${String(e)}`);
  }

  return { ok: errors.length === 0, checkedFiles, errors };
}
