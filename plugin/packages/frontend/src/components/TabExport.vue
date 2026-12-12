<script setup lang="ts">
import { computed, ref } from "vue";
import { PLUGIN_VERSION, evaluateQualityGates, type Engagement, type ImportInspection, type WorkspaceSnapshot, qtd } from "@eht/shared";
import { buildKnowledgeRecord } from "@eht/shared/knowledge";
import { useSDK } from "../plugins/sdk.ts";
import SynapseExportPanel from "./SynapseExportPanel.vue";
import { generateAuditReportDocx } from "../renderer/docx.ts";
import { renderAuditHtmlReport } from "../renderer/html.ts";
import { generateReviewPackageZip, slugifyWorkName, verifyReviewPackageZip } from "../renderer/package.ts";
import { generateAuditWorkbookXlsx } from "../renderer/xlsx.ts";

const props = defineProps<{
  snapshot: WorkspaceSnapshot;
}>();

const emit = defineEmits<{
  imported: [snap: WorkspaceSnapshot];
  engagementSaved: [eng: Engagement];
}>();

const sdk = useSDK();
const busy = ref(false);
const statusMessage = ref("");

const warnings = computed(() => evaluateQualityGates(props.snapshot));
const blockingWarnings = computed(() => warnings.value.filter((w) => w.level === "aviso").length);
const isFinal = computed(() => props.snapshot.engagement?.reportStatus === "Final");

const pendingImport = ref<{ fileName: string; text: string; info: ImportInspection } | null>(null);

async function setReportStatus(status: "Rascunho" | "Final"): Promise<void> {
  const eng = props.snapshot.engagement;
  if (!eng || eng.reportStatus === status) return;
  busy.value = true;
  try {
    const res = await sdk.backend.saveEngagement({ ...eng, reportStatus: status });
    if (res.kind === "Ok") {
      emit("engagementSaved", res.value);
      sdk.window.showToast(
        status === "Final"
          ? "Relatório marcado como versão final. Os arquivos gerados a partir de agora saem sem a marca de rascunho."
          : "Relatório voltou a rascunho. Os arquivos gerados a partir de agora saem com a marca de rascunho.",
        { variant: "success" },
      );
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    busy.value = false;
  }
}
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

// Desmarcado por padrão: o texto da evidência pode ter usuário de teste e dado de cliente.
const kbIncludeEvidence = ref(false);

function exportKnowledge(): void {
  try {
    const record = buildKnowledgeRecord(props.snapshot, {
      generatedAt: new Date().toISOString(),
      pluginVersion: PLUGIN_VERSION,
      includeEvidence: kbIncludeEvidence.value,
    });
    const bytes = new TextEncoder().encode(JSON.stringify(record, null, 2));
    const fileName = `${baseSlug.value}_Base_Conhecimento_EHT.json`;
    downloadBlob(bytes, fileName, "application/json");
    statusMessage.value = `Registro para a base de conhecimento exportado: ${fileName}.`;
    sdk.window.showToast("Registro para a base de conhecimento exportado.", { variant: "success" });
  } catch (e) {
    sdk.window.showToast(e instanceof Error ? e.message : String(e), { variant: "error" });
  }
}

function exportJsonSnapshot(): void {
  const bytes = new TextEncoder().encode(JSON.stringify(props.snapshot, null, 2));
  const fileName = `${baseSlug.value}_Trabalho_EHT.json`;
  downloadBlob(bytes, fileName, "application/json");
  statusMessage.value = `Trabalho exportado: ${fileName}.`;
  sdk.window.showToast(`Trabalho exportado: ${fileName}.`, { variant: "success" });
}

async function onImportJson(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    const text = await file.text();
    const res = await sdk.backend.inspectImportJson(text);
    if (res.kind === "Ok") {
      pendingImport.value = { fileName: file.name, text, info: res.value };
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    input.value = "";
    busy.value = false;
  }
}

function cancelImport(): void {
  pendingImport.value = null;
}

async function confirmImport(): Promise<void> {
  const pending = pendingImport.value;
  if (!pending) return;
  busy.value = true;
  try {
    const res = await sdk.backend.importWorkspaceJson(pending.text, !pending.info.sameProject);
    if (res.kind === "Ok") {
      emit("imported", res.value);
      statusMessage.value = `Dados importados de ${pending.fileName}.`;
      sdk.window.showToast("Trabalho importado no projeto atual.", { variant: "success" });
      pendingImport.value = null;
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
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
      statusMessage.value = `Integridade confirmada em ${file.name}: ${qtd(verdict.checkedFiles, "arquivo conferido", "arquivos conferidos")} sem divergência.`;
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
        <h3 class="eht-section-title">Levar o trabalho para outro Caido</h3>
      </div>
      <p class="eht-note" style="margin: 0 0 10px 0;">
        O arquivo leva o trabalho inteiro: alvo, endpoints, evidências, checklist, vulnerabilidades e fila. Para continuar
        a análise em outro Caido, clique em "Exportar trabalho" aqui. No outro Caido, abra ou crie um projeto, venha a
        esta mesma aba e clique em "Importar trabalho". O mesmo arquivo serve de backup. Em outro projeto, a fila fica de
        fora, porque aponta para o histórico deste Caido; as evidências vão completas, com requisição e resposta.
      </p>
      <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center;">
        <button class="eht-btn eht-btn--primary" :disabled="busy" @click="exportJsonSnapshot">Exportar trabalho (.json)</button>
        <label class="eht-btn eht-btn--primary" style="cursor: pointer;">
          Importar trabalho (.json)
          <input type="file" accept=".json" style="display: none;" @change="onImportJson" />
        </label>
      </div>

      <div
        v-if="pendingImport"
        class="eht-section"
        style="margin: 14px 0 0 0;"
        :style="pendingImport.info.sameProject ? '' : 'border-color: var(--eht-warn-strong); background: var(--eht-warn-bg);'"
      >
        <strong style="display: block; margin-bottom: 6px;">Confirmar importação de {{ pendingImport.fileName }}</strong>
        <p class="eht-note" style="margin: 0 0 6px 0;">
          <template v-if="pendingImport.info.sameProject">
            O backup é deste mesmo projeto. Dados do alvo, checklist, vulnerabilidades e anotações da fila voltam ao
            conteúdo do arquivo. Evidências que já existem ficam como estão; as que faltam são recriadas. Endpoints do
            arquivo entram; os que já existem recebem a decisão de escopo do arquivo, menos quando ela é Pendente.
          </template>
          <template v-else>
            O backup veio de outro projeto
            <template v-if="pendingImport.info.sourceProjectName">({{ pendingImport.info.sourceProjectName }})</template>.
            Alvo, checklist, vulnerabilidades e evidências são copiados com novos identificadores; importar o mesmo
            arquivo outra vez cria cópias repetidas. Endpoints entram sem repetir os que já existem. A fila fica de
            fora, porque aponta para requisições do histórico do outro Caido; as evidências já levam requisição e
            resposta. O projeto de origem não é alterado.
          </template>
        </p>
        <p class="eht-note" style="margin: 0 0 10px 0; font-variant-numeric: tabular-nums;">
          Conteúdo: {{ qtd(pendingImport.info.counts.executions, "item da checklist", "itens da checklist") }},
          {{ qtd(pendingImport.info.counts.findings, "vulnerabilidade", "vulnerabilidades") }},
          {{ qtd(pendingImport.info.counts.evidences, "evidência", "evidências") }},
          {{ qtd(pendingImport.info.counts.endpoints, "endpoint", "endpoints") }} e
          {{ qtd(pendingImport.info.counts.queue, "requisição na fila", "requisições na fila") }}. Versão do formato: {{ pendingImport.info.schemaVersion }}.
          Depois da importação, o relatório volta para rascunho.
        </p>
        <div style="display: flex; gap: 8px;">
          <button class="eht-btn eht-btn--primary" :disabled="busy" @click="confirmImport">
            {{ pendingImport.info.sameProject ? "Restaurar trabalho" : "Importar para o projeto atual" }}
          </button>
          <button class="eht-btn" :disabled="busy" @click="cancelImport">Cancelar</button>
        </div>
      </div>
    </div>
    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Conferência pré-entrega</h3>
      </div>
      <div v-if="warnings.length === 0" class="eht-status eht-status--ok">
        Nenhuma pendência encontrada na conferência básica.
      </div>
      <ul v-else style="margin: 0; padding-left: 18px; font-size: 13px; display: flex; flex-direction: column; gap: 6px;">
        <li v-for="(w, idx) in warnings" :key="idx">
          <span class="eht-status" :class="w.level === 'aviso' ? 'eht-status--warn' : 'eht-status--info'" style="margin-right: 6px; font-weight: 700;">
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
        <h3 class="eht-section-title">Situação do relatório</h3>
        <span class="eht-status" :class="isFinal ? 'eht-status--ok' : 'eht-status--warn'">
          {{ isFinal ? "Versão final" : "Rascunho" }}
        </span>
      </div>
      <p class="eht-note" style="margin: 0 0 12px 0;">
        Enquanto o relatório estiver como rascunho, a planilha, o Word, o HTML e o pacote ZIP saem com a marca
        "Rascunho · versão não submetida". Marque como versão final só quando for enviar ao revisor.
        Vulnerabilidades com situação Rascunho continuam aparecendo como tal.
      </p>
      <p v-if="!isFinal && blockingWarnings > 0" class="eht-note" style="margin: 0 0 12px 0; color: var(--eht-warn-fg);">
        Há {{ qtd(blockingWarnings, "aviso", "avisos") }} na conferência acima. Revise antes de marcar como versão final.
      </p>
      <button v-if="!isFinal" class="eht-btn eht-btn--primary" :disabled="busy" @click="setReportStatus('Final')">
        Marcar como versão final
      </button>
      <button v-else class="eht-btn" :disabled="busy" @click="setReportStatus('Rascunho')">Voltar para rascunho</button>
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
          <div style="display: flex; flex-wrap: wrap; gap: 8px;">
            <button class="eht-btn" :disabled="busy" @click="exportZip">Exportar pacote ZIP</button>
            <label class="eht-btn" style="cursor: pointer;">
              Verificar integridade de um pacote
              <input type="file" accept=".zip" style="display: none;" @change="onVerifyZip" />
            </label>
          </div>
        </div>
      </div>

      <div v-if="statusMessage" class="eht-note" style="margin-top: 14px; font-weight: 500;">
        {{ statusMessage }}
      </div>
    </div>

    <SynapseExportPanel :evidences="props.snapshot.evidences" />

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Base de conhecimento</h3>
      </div>
      <p class="eht-note" style="margin: 0 0 10px 0;">
        Um arquivo JSON por trabalho, sempre no mesmo formato: alvo, hosts, endpoints autorizados, situação da checklist e
        vulnerabilidades com CWE, OWASP, descrição e recomendação. Guarde os arquivos numa pasta só. Um script ou a IA junta
        tudo depois para contar trabalhos, hosts, vulnerabilidades e recorrência. Textos livres passam de novo pela sanitização.
        Formato em <span class="eht-mono">docs/integration/BASE_CONHECIMENTO.md</span>.
      </p>
      <div style="display: flex; flex-wrap: wrap; gap: 14px; align-items: center;">
        <button class="eht-btn" :disabled="busy" @click="exportKnowledge">Exportar para a base de conhecimento</button>
        <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer;">
          <input v-model="kbIncludeEvidence" type="checkbox" />
          Incluir as evidências vinculadas às vulnerabilidades (revise antes de guardar: podem ter usuário de teste e dado de cliente)
        </label>
      </div>
    </div>

  </div>
</template>
