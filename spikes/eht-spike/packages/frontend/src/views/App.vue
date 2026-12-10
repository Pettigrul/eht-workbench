<script setup lang="ts">
import Button from "primevue/button";
import { onMounted, onUnmounted, ref } from "vue";
import type { SpikeStatus, SpikeSuiteReport, SurfaceSyncSummary } from "@eht-spike/shared";
import { useSDK } from "../plugins/sdk";
import { generateEditableDocx } from "../renderer/docx";
import { generateEvidencePackageZip, verifyImportedEvidenceZip } from "../renderer/package";
import { buildSyntheticDataset } from "../renderer/synthetic";
import { generateFourTabXlsx } from "../renderer/xlsx";

const sdk = useSDK();

const status = ref<SpikeStatus | null>(null);
const sqliteReport = ref<SpikeSuiteReport | null>(null);
const surfaceReport = ref<SurfaceSyncSummary | null>(null);
const lastActionLog = ref<string>("Pronto para executar os Technical Spikes (S01-S05).");
const selectedFromMenu = ref<string[]>([]);
const busy = ref(false);

function triggerBlobDownload(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function refreshStatus(): Promise<void> {
  const res = await sdk.backend.getSpikeStatus();
  if (res.kind === "Ok") {
    status.value = res.value;
  } else {
    lastActionLog.value = `Erro ao ler status: ${res.error}`;
  }
}

async function runS02(): Promise<void> {
  busy.value = true;
  try {
    const res = await sdk.backend.runSqliteIsolationSpike();
    if (res.kind === "Ok") {
      sqliteReport.value = res.value;
      lastActionLog.value = `S02 concluido (${res.value.allPassed ? "PASS" : "FAIL"}) em ${res.value.durationMs}ms.`;
      await refreshStatus();
    } else {
      lastActionLog.value = res.error;
    }
  } finally {
    busy.value = false;
  }
}

async function runS03(): Promise<void> {
  busy.value = true;
  try {
    const res = await sdk.backend.runSurfaceSyncSpike(4);
    if (res.kind === "Ok") {
      surfaceReport.value = res.value;
      lastActionLog.value = `S03 concluido: ${res.value.requestsScanned} reqs -> ${res.value.uniqueEndpointsPersisted} endpoints unicos em ${res.value.durationMs}ms.`;
    } else {
      lastActionLog.value = res.error;
    }
  } finally {
    busy.value = false;
  }
}

async function downloadXlsx(alsoTestBackendFallback = false): Promise<void> {
  busy.value = true;
  try {
    const t0 = performance.now();
    const data = buildSyntheticDataset();
    const bytes = generateFourTabXlsx(data);
    const ms = Math.round(performance.now() - t0);
    const fileName = "EHT_Spike_F0_4Abas_Sintetico.xlsx";
    triggerBlobDownload(bytes, fileName, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    let msg = `S04 XLSX gerado em ${ms}ms (${bytes.byteLength} bytes, 4 abas + 97 itens WSTG v4.2) e enviado via Blob.`;
    if (alsoTestBackendFallback) {
      const fb = await sdk.backend.saveFileFallbackToMetaDir(fileName, uint8ToBase64(bytes));
      if (fb.kind === "Ok") {
        msg += ` | Fallback FS OK: ${fb.value.savedPath}`;
      } else {
        msg += ` | Fallback FS erro: ${fb.error}`;
      }
    }
    lastActionLog.value = msg;
    sdk.window.showToast("XLSX 4 abas gerado offline!", { variant: "success" });
  } catch (e) {
    lastActionLog.value = `Erro XLSX: ${String(e)}`;
    sdk.window.showToast("Erro ao gerar XLSX", { variant: "error" });
  } finally {
    busy.value = false;
  }
}

async function downloadDocx(): Promise<void> {
  busy.value = true;
  try {
    const t0 = performance.now();
    const data = buildSyntheticDataset();
    const bytes = await generateEditableDocx(data);
    const ms = Math.round(performance.now() - t0);
    triggerBlobDownload(
      bytes,
      "EHT_Spike_F0_Relatorio_Editavel.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    lastActionLog.value = `S06 DOCX gerado em ${ms}ms (${bytes.byteLength} bytes) via docx v9.16.2 + fflate (100% offline).`;
    sdk.window.showToast("DOCX editavel gerado offline!", { variant: "success" });
  } catch (e) {
    lastActionLog.value = `Erro DOCX: ${String(e)}`;
  } finally {
    busy.value = false;
  }
}

async function downloadZipPackage(): Promise<void> {
  busy.value = true;
  try {
    const t0 = performance.now();
    const data = buildSyntheticDataset();
    const { zipBytes, packageSha256, entriesCount } = await generateEvidencePackageZip(data);
    const ms = Math.round(performance.now() - t0);
    triggerBlobDownload(zipBytes, "EHT_Spike_F0_Evidence_Package.zip", "application/zip");
    lastActionLog.value = `S05 Evidence Package ZIP gerado em ${ms}ms (${zipBytes.byteLength} bytes, ${entriesCount} arquivos, SHA-256: ${packageSha256.slice(0, 16)}...).`;
    sdk.window.showToast("Evidence Package ZIP gerado offline!", { variant: "success" });
  } catch (e) {
    lastActionLog.value = `Erro ZIP: ${String(e)}`;
  } finally {
    busy.value = false;
  }
}

async function onImportZip(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    const arr = new Uint8Array(await file.arrayBuffer());
    const verdict = await verifyImportedEvidenceZip(arr);
    if (verdict.ok) {
      lastActionLog.value = `S05 Importacao ZIP PASS: ${verdict.checkedFiles} arquivos verificados com SHA-256 integro e zero ZIP-slip.`;
      sdk.window.showToast("Pacote ZIP verificado com sucesso!", { variant: "success" });
    } else {
      lastActionLog.value = `S05 Importacao ZIP FAIL: ${verdict.errors.join(" | ")}`;
      sdk.window.showToast("Falha na validacao do ZIP", { variant: "error" });
    }
  } finally {
    input.value = "";
    busy.value = false;
  }
}

let stopProjListener: (() => void) | undefined;
let stopSelListener: (() => void) | undefined;

onMounted(async () => {
  await refreshStatus();
  const h1 = sdk.backend.onEvent("eht-spike:project-changed", async () => {
    await refreshStatus();
    lastActionLog.value = "Evento onProjectChange recebido: contexto recarregado automaticamente.";
  });
  stopProjListener = h1.stop;

  const h2 = sdk.backend.onEvent("eht-spike:requests-selected", (ids: string[]) => {
    selectedFromMenu.value = ids;
    lastActionLog.value = `Menu contextual oficial capturou ${ids.length} request(s): ${ids.join(", ")}`;
  });
  stopSelListener = h2.stop;
});

onUnmounted(() => {
  stopProjListener?.();
  stopSelListener?.();
});
</script>

<template>
  <div class="eht-spike-root">
    <div class="eht-spike-card">
      <h2 style="margin: 0 0 6px 0;">EHT Workbench — Technical Spikes F0 (S01–S05)</h2>
      <p style="margin: 0 0 10px 0; opacity: 0.85;">
        Plugin 100% offline, zero processos externos, zero CDN, Zod v4 <code>jitless: true</code>, dados 100% sinteticos.
      </p>
      <div v-if="status" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; font-size: 13px;">
        <div><strong>Runtime Caido:</strong> {{ status.runtimeVersion }}</div>
        <div><strong>Projeto Ativo:</strong> {{ status.activeProjectName ?? "(nenhum)" }} ({{ status.activeProjectId ?? "-" }})</div>
        <div><strong>SQLite Mode:</strong> <code>{{ status.sqliteMode }}</code></div>
        <div><strong>Catalogo WSTG v4.2:</strong> {{ status.wstgCatalogItems }} cenarios</div>
        <div><strong>Zod jitless (CSP):</strong> {{ status.zodJitlessActive ? "ON" : "OFF" }}</div>
        <div><strong>Meta Path:</strong> <code>{{ status.metaPath }}</code></div>
      </div>
      <div style="margin-top: 10px; padding: 8px; border-radius: 6px; border: 1px solid rgba(128,128,128,0.3); font-size: 13px;">
        <strong>Log:</strong> {{ lastActionLog }}
      </div>
    </div>

    <div class="eht-spike-card">
      <h3 style="margin: 0 0 8px 0;">S04 / S05 / S06 — Renderizador Embarcado no Frontend (Zero Subprocessos)</h3>
      <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
        <Button label="Baixar XLSX 4 Abas (Sintetico)" :disabled="busy" @click="downloadXlsx(false)" />
        <Button label="XLSX + Testar Fallback FS" severity="contrast" :disabled="busy" @click="downloadXlsx(true)" />
        <Button label="Baixar DOCX Editavel (Word)" severity="contrast" :disabled="busy" @click="downloadDocx" />
        <Button label="Baixar Evidence Package ZIP" severity="contrast" :disabled="busy" @click="downloadZipPackage" />
        <label style="cursor: pointer; padding: 6px 12px; border: 1px solid rgba(128,128,128,0.5); border-radius: 6px; font-size: 13px;">
          Verificar ZIP Importado (Anti-ZIP-Slip)
          <input type="file" accept=".zip" style="display: none;" @change="onImportZip" />
        </label>
      </div>
    </div>

    <div class="eht-spike-card">
      <h3 style="margin: 0 0 8px 0;">S02 — SQLite Transacional, Foreign Keys e Isolamento entre Projetos</h3>
      <Button label="Executar Suite S02 (SQLite + Rollback + Isolamento)" :disabled="busy" @click="runS02" />
      <div v-if="sqliteReport" style="margin-top: 10px; font-size: 13px;">
        <div><strong>Resultado Geral:</strong> {{ sqliteReport.allPassed ? "PASS" : "FAIL" }} ({{ sqliteReport.durationMs }}ms)</div>
        <ul style="margin: 6px 0 0 18px; padding: 0;">
          <li v-for="c in sqliteReport.checks" :key="c.name">
            <strong>[{{ c.passed ? "PASS" : "FAIL" }}] {{ c.name }}:</strong> {{ c.detail }}
          </li>
        </ul>
      </div>
    </div>

    <div class="eht-spike-card">
      <h3 style="margin: 0 0 8px 0;">S03 — Sync Incremental Paginado de Superficie (Sem Hot-Path em onInterceptResponse)</h3>
      <Button label="Executar Sync Paginado (ate 1000 reqs)" :disabled="busy" @click="runS03" />
      <div v-if="surfaceReport" style="margin-top: 10px; font-size: 13px;">
        <div>
          Paginas: <strong>{{ surfaceReport.pagesFetched }}</strong> |
          Requisicoes lidas: <strong>{{ surfaceReport.requestsScanned }}</strong> |
          Endpoints unicos: <strong>{{ surfaceReport.uniqueEndpointsPersisted }}</strong> |
          Ruido estatico: <strong>{{ surfaceReport.staticNoiseCount }}</strong> |
          Tempo: <strong>{{ surfaceReport.durationMs }}ms</strong>
        </div>
        <ul v-if="surfaceReport.sampleEndpoints.length > 0" style="margin: 6px 0 0 18px; padding: 0;">
          <li v-for="(ep, idx) in surfaceReport.sampleEndpoints" :key="idx">
            <code>[{{ ep.method }}] {{ ep.host }}{{ ep.path }}</code>
            <span v-if="ep.discriminator"> ({{ ep.discriminator }})</span> — {{ ep.hits }}x
          </li>
        </ul>
      </div>
    </div>

    <div v-if="selectedFromMenu.length > 0" class="eht-spike-card">
      <h3 style="margin: 0 0 6px 0;">S01 — Ultimas Requisicoes Capturadas via Menu Contextual Oficial</h3>
      <code>{{ selectedFromMenu.join(", ") }}</code>
    </div>
  </div>
</template>
