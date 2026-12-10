import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  WSTG_V42_CATALOG,
  buildEndpointKey,
  isSafeZipEntryPath,
  sanitizeHttpText,
  sanitizeSpreadsheetCell,
} from "../packages/shared/src/index.ts";
import { buildSyntheticDataset } from "../packages/frontend/src/renderer/synthetic.ts";
import { generateFourTabXlsx } from "../packages/frontend/src/renderer/xlsx.ts";
import { generateEditableDocx } from "../packages/frontend/src/renderer/docx.ts";
import { generateEvidencePackageZip, verifyImportedEvidenceZip } from "../packages/frontend/src/renderer/package.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outDir = path.join(rootDir, "out");
mkdirSync(outDir, { recursive: true });

console.log("=== EHT Workbench Spike F0 — Automated Offline Verification ===");

// 1. WSTG v4.2 Catalog integrity
assert.equal(WSTG_V42_CATALOG.categoriesCount, 12, "Expected 12 WSTG v4.2 categories");
assert.equal(WSTG_V42_CATALOG.itemsCount, 97, "Expected 97 WSTG v4.2 test items");
console.log("[PASS] WSTG v4.2 catalog validated via Zod v4 (jitless): 12 categories, 97 items");

// 2. Conservative normalization + GraphQL operation preservation
const ep1 = buildEndpointKey({
  scheme: "https",
  host: "api.exemplo.local",
  port: 443,
  method: "GET",
  path: "/api/v2/contracts/123456/approve",
});
assert.equal(ep1.normalizedPath, "/api/v2/contracts/{id}/approve");
const epGql = buildEndpointKey({
  scheme: "https",
  host: "api.exemplo.local",
  port: 443,
  method: "POST",
  path: "/graphql",
  requestBody: JSON.stringify({ operationName: "GetAccountSummary", query: "query GetAccountSummary { me { id } }" }),
});
assert.equal(epGql.operationDiscriminator, "gql:GetAccountSummary");
console.log("[PASS] Conservative normalization preserves API version (/v2), action (/approve) and GraphQL operationName");

// 3. Pseudonymous redaction preserves distinguishability between User A and User B
const data = buildSyntheticDataset();
const evA = sanitizeHttpText(data.sampleRawEvidences[0].rawHttp, "salt-1");
const evB = sanitizeHttpText(data.sampleRawEvidences[1].rawHttp, "salt-1");
assert(!evA.sanitized.includes("syntheticSigUserA12345"), "JWT A must be redacted");
assert(!evA.sanitized.includes("123.456.789-01"), "CPF must be redacted");
assert.notEqual(evA.sanitized, evB.sanitized, "User A and User B pseudonyms must remain distinguishable for IDOR proof");
console.log(`[PASS] Deterministic pseudonymous redaction (${evA.redactionsCount} redactions; User A != User B)`);

// 4. Formula injection guard
assert.equal(sanitizeSpreadsheetCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
assert.equal(sanitizeSpreadsheetCell("+1+1"), "'+1+1");
assert.equal(sanitizeSpreadsheetCell("Normal text"), "Normal text");
console.log("[PASS] Formula injection sanitization guard verified");

// 5. Generate 4-tab XLSX and inspect OOXML structure
const xlsxBytes = generateFourTabXlsx(data);
const xlsxPath = path.join(outDir, "EHT_Spike_F0_4Abas_Sintetico.xlsx");
writeFileSync(xlsxPath, xlsxBytes);
const xlsxEntries = unzipSync(xlsxBytes);
const wbXml = strFromU8(xlsxEntries["xl/workbook.xml"]);
for (const tab of ["Dados do Alvo", "Checklist Web", "Hosts e Endpoints", "Vulnerabilidades"]) {
  assert(wbXml.includes(`name="${tab}"`), `Missing sheet ${tab}`);
}
const sheet2Xml = strFromU8(xlsxEntries["xl/worksheets/sheet2.xml"]);
assert(sheet2Xml.includes("WSTG-INFO-01") && sheet2Xml.includes("WSTG-APIT-01"), "WSTG v4.2 items missing in sheet2");
const sheet4Xml = strFromU8(xlsxEntries["xl/worksheets/sheet4.xml"]);
assert(sheet4Xml.includes("&apos;+1+1"), "Formula injection cell must be XML-escaped and prefixed with apostrophe in sheet4");
console.log(`[PASS] 4-tab XLSX generated (${xlsxBytes.byteLength} bytes) -> ${xlsxPath}`);

// 6. Generate editable DOCX via docx v9.16.2
const docxBytes = await generateEditableDocx(data);
const docxPath = path.join(outDir, "EHT_Spike_F0_Relatorio_Editavel.docx");
writeFileSync(docxPath, docxBytes);
const docxEntries = unzipSync(docxBytes);
assert(docxEntries["word/document.xml"], "Missing word/document.xml in DOCX");
console.log(`[PASS] Editable DOCX generated (${docxBytes.byteLength} bytes) -> ${docxPath}`);

// 7. Generate and verify Evidence Package ZIP + Anti-ZIP-Slip check
const { zipBytes, packageSha256, entriesCount } = await generateEvidencePackageZip(data);
const zipPath = path.join(outDir, "EHT_Spike_F0_Evidence_Package.zip");
writeFileSync(zipPath, zipBytes);
const verifyRes = await verifyImportedEvidenceZip(zipBytes);
assert.equal(verifyRes.ok, true, `Package verification failed: ${verifyRes.errors.join(", ")}`);
assert.equal(verifyRes.checkedFiles, entriesCount - 2);

const htmlInZip = strFromU8(unzipSync(zipBytes)["reports/EHT_Spike_Offline.html"]);
assert(!htmlInZip.includes("<script>alert("), "XSS script tag must be escaped in offline HTML");
assert(htmlInZip.includes("&lt;script&gt;alert("), "Escaped XSS payload expected in offline HTML");

// Test malicious ZIP-slip payload rejection
const evilZip = zipSync({ "../evil.txt": strToU8("pwned"), "manifest.json": strToU8("{}") });
const evilRes = await verifyImportedEvidenceZip(evilZip);
assert.equal(evilRes.ok, false, "Malicious ZIP-slip archive MUST be rejected");
assert.equal(isSafeZipEntryPath("../evil.txt"), false);
console.log(`[PASS] Evidence Package ZIP (${zipBytes.byteLength} bytes, SHA-256 ${packageSha256.slice(0, 16)}...) + Anti-ZIP-Slip verified`);

// 8. Static compliance audit on built plugin_package.zip (if built)
const pluginZipPath = path.join(rootDir, "dist", "plugin_package.zip");
try {
  const pkgBytes = readFileSync(pluginZipPath);
  const pkgEntries = unzipSync(pkgBytes);
  const names = Object.keys(pkgEntries);
  const manifest = JSON.parse(strFromU8(pkgEntries["manifest.json"]));
  const backendEntry = pkgEntries["backend/index.js"] ?? pkgEntries["backend/script.js"];
  const frontendEntry = pkgEntries["frontend/index.js"] ?? pkgEntries["frontend/script.js"];
  assert(backendEntry && backendEntry.byteLength > 0, "Backend JS bundle missing or empty!");
  assert(frontendEntry && frontendEntry.byteLength > 0, "Frontend JS bundle missing or empty!");
  const backendJs = strFromU8(backendEntry);
  const frontendJs = strFromU8(frontendEntry);

  // Ensure zero forbidden APIs in bundled code
  assert(!backendJs.includes("child_process"), "FORBIDDEN: child_process found in backend bundle!");
  assert(!backendJs.includes("caido:http"), "FORBIDDEN: caido:http external network module found in backend bundle!");
  assert(!frontendJs.includes("fonts.googleapis.com"), "FORBIDDEN: external Google Fonts CDN found in frontend bundle!");

  console.log(
    `[PASS] Built plugin_package.zip audited (${pkgBytes.byteLength} bytes, id=${manifest.id}, files=[${names.join(", ")}], backend=${backendJs.length}B, frontend=${frontendJs.length}B)`,
  );
} catch (e) {
  if (e && typeof e === "object" && "code" in e && e.code === "ENOENT") {
    console.log("[INFO] dist/plugin_package.zip not built yet (run npm run build first).");
  } else {
    throw e;
  }
}
