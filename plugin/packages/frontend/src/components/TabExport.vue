<script setup lang="ts">
import { computed, ref } from "vue";
import { evaluateQualityGates, type WorkspaceSnapshot } from "@eht/shared";
import { useSDK } from "../plugins/sdk.ts";
import { generateAuditReportDocx } from "../renderer/docx.ts";
import { renderAuditHtmlReport } from "../renderer/html.ts";
import { generateReviewPackageZip, slugifyWorkName, verifyReviewPackageZip } from "../renderer/package.ts";
import { generateAuditWorkbookXlsx } from "../renderer/xlsx.ts";

const props = defineProps<{
  snapshot: WorkspaceSnapshot;
}>();

const emit = defineEmits<{
  imported: [snap: WorkspaceSnapshot];
}>();

const sdk = useSDK();
const busy = ref(false);
const statusMessage = ref("");

const warnings = computed(() => evaluateQualityGates(props.snapshot));
const baseSlug = computed(() =>
  slugifyWorkName(props.snapshot.engagement?.workName || props.snapshot.engagement?.systemName || "EHT"),
);

function downloadBlob(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportXlsx(): Promise<void> {
  busy.value = true;
  try {
    const bytes = generateAuditWorkbookXlsx(props.snapshot);
    const fileName = `${baseSlug.value}_Planilha_EHT.xlsx`;
    downloadBlob(bytes, fileName, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    statusMessage.value = `Planilha gerada: ${fileName} (${Math.round(bytes.byteLength / 1024)} KB).`;
    sdk.window.showToast("Planilha Excel exportada.", { variant: "success" });
  } catch (e) {
    sdk.window.showToast(`Erro ao gerar planilha: ${String(e)}`, { variant: "error" });
  } finally {
    busy.value = false;
  }
}

async function exportDocx(): Promise<void> {
  busy.value = true;
  try {
    const bytes = await generateAuditReportDocx(props.snapshot);
    const fileName = `${baseSlug.value}_Relatorio_EHT.docx`;
    downloadBlob(bytes, fileName, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    statusMessage.value = `Relatório Word gerado: ${fileName} (${Math.round(bytes.byteLength / 1024)} KB).`;
    sdk.window.showToast("Relatório Word exportado.", { variant: "success" });
  } catch (e) {
    sdk.window.showToast(`Erro ao gerar Word: ${String(e)}`, { variant: "error" });
  } finally {
    busy.value = false;
  }
}

function exportHtml(): void {
  const html = renderAuditHtmlReport(props.snapshot);
  const bytes = new TextEncoder().encode(html);
  const fileName = `${baseSlug.value}_Relatorio_EHT.html`;
  downloadBlob(bytes, fileName, "text/html;charset=utf-8");
  statusMessage.value = `Relatório HTML gerado: ${fileName} (${Math.round(bytes.byteLength / 1024)} KB).`;
  sdk.window.showToast("Relatório HTML exportado.", { variant: "success" });
}

async function exportZip(): Promise<void> {
  busy.value = true;
  try {
    const { zipBytes, packageSha256, fileName } = await generateReviewPackageZip(props.snapshot);
    downloadBlob(zipBytes, fileName, "application/zip");
    statusMessage.value = `Pacote de revisão gerado: ${fileName} (${Math.round(zipBytes.byteLength / 1024)} KB) · SHA-256: ${packageSha256}`;
    sdk.window.showToast("Pacote de revisão exportado.", { variant: "success" });
  } catch (e) {
    sdk.window.showToast(`Erro ao gerar pacote ZIP: ${String(e)}`, { variant: "error" });
  } finally {
    busy.value = false;
  }
}

function exportJsonSnapshot(): void {
  const bytes = new TextEncoder().encode(JSON.stringify(props.snapshot, null, 2));
  const fileName = `${baseSlug.value}_Backup_EHT.json`;
  downloadBlob(bytes, fileName, "application/json");
  statusMessage.value = `Backup JSON exportado: ${fileName}.`;
  sdk.window.showToast("Backup JSON exportado.", { variant: "success" });
}

async function onImportJson(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    const text = await file.text();
    const res = await sdk.backend.importWorkspaceJson(text);
    if (res.kind === "Ok") {
      emit("imported", res.value);
      statusMessage.value = `Dados importados de ${file.name}.`;
      sdk.window.showToast("Backup importado no projeto atual.", { variant: "success" });
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    input.value = "";
    busy.value = false;
  }
}

async function onVerifyZip(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const verdict = await verifyReviewPackageZip(bytes);
    if (verdict.ok) {
      statusMessage.value = `Integridade confirmada em ${file.name}: ${verdict.checkedFiles} arquivo(s) conferido(s) sem divergências.`;
      sdk.window.showToast("Pacote íntegro.", { variant: "success" });
    } else {
      statusMessage.value = `Falha na conferência de ${file.name}: ${verdict.errors.join(" | ")}`;
      sdk.window.showToast("Falha na verificação do pacote.", { variant: "error" });
    }
  } finally {
    input.value = "";
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Conferência pré-entrega</h3>
      </div>
      <div v-if="warnings.length === 0" class="eht-badge eht-badge--ok">
        Nenhuma pendência encontrada na conferência básica.
      </div>
      <ul v-else style="margin: 0; padding-left: 18px; font-size: 13px; display: flex; flex-direction: column; gap: 6px;">
        <li v-for="(w, idx) in warnings" :key="idx">
          <span class="eht-badge" :class="w.level === 'aviso' ? 'eht-badge--parcial' : 'eht-badge--info'" style="margin-right: 6px;">
            {{ w.section }}
          </span>
          {{ w.message }}
        </li>
      </ul>
      <p class="eht-note">
        Os avisos acima não impedem exportar rascunhos intermediários durante a execução do trabalho.
      </p>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Gerar entregáveis</h3>
      </div>

      <div class="eht-grid-2" style="gap: 14px;">
        <div class="eht-section" style="margin: 0;">
          <strong style="display: block; margin-bottom: 4px;">Planilha de auditoria (.xlsx)</strong>
          <p class="eht-note" style="margin: 0 0 12px 0;">
            Quatro abas estruturadas (Dados do Alvo, Checklist Web, Hosts e Endpoints e Vulnerabilidades), prontas para edição no Excel.
          </p>
          <button class="eht-btn eht-btn--primary" :disabled="busy" @click="exportXlsx">Exportar planilha Excel</button>
        </div>

        <div class="eht-section" style="margin: 0;">
          <strong style="display: block; margin-bottom: 4px;">Relatório editável (.docx)</strong>
          <p class="eht-note" style="margin: 0 0 12px 0;">
            Documento Word com identificação do alvo, resumo de criticidades, detalhamento dos apontamentos, evidências sanitizadas e cobertura.
          </p>
          <button class="eht-btn eht-btn--primary" :disabled="busy" @click="exportDocx">Exportar relatório Word</button>
        </div>

        <div class="eht-section" style="margin: 0;">
          <strong style="display: block; margin-bottom: 4px;">Relatório de leitura (.html)</strong>
          <p class="eht-note" style="margin: 0 0 12px 0;">
            Arquivo único navegável para leitura rápida de evidências e impressão direta em PDF pelo navegador.
          </p>
          <button class="eht-btn" :disabled="busy" @click="exportHtml">Exportar HTML</button>
        </div>

        <div class="eht-section" style="margin: 0;">
          <strong style="display: block; margin-bottom: 4px;">Pacote de revisão (.zip)</strong>
          <p class="eht-note" style="margin: 0 0 12px 0;">
            Reúne planilha, relatório Word, HTML, evidências sanitizadas, dados estruturados e arquivo de checksums SHA-256 para envio ao revisor.
          </p>
          <button class="eht-btn" :disabled="busy" @click="exportZip">Exportar pacote ZIP</button>
        </div>
      </div>

      <div v-if="statusMessage" class="eht-note" style="margin-top: 14px; font-weight: 500;">
        {{ statusMessage }}
      </div>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Backup, restauração e conferência de integridade</h3>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center;">
        <button class="eht-btn" :disabled="busy" @click="exportJsonSnapshot">Exportar backup JSON</button>
        <label class="eht-btn" style="cursor: pointer;">
          Importar backup JSON
          <input type="file" accept=".json" style="display: none;" @change="onImportJson" />
        </label>
        <label class="eht-btn" style="cursor: pointer;">
          Verificar integridade de pacote ZIP
          <input type="file" accept=".zip" style="display: none;" @change="onVerifyZip" />
        </label>
      </div>
    </div>
  </div>
</template>
