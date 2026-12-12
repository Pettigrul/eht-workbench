<script setup lang="ts">
import { qtd } from "@eht/shared";
import { computed, onMounted, ref, watch } from "vue";
import type { EvidenceRecord, SynapseBundlePreview, SynapseExportOutcome, SynapseExportState } from "@eht/shared";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  evidences: EvidenceRecord[];
}>();

const sdk = useSDK();
const state = ref<SynapseExportState | null>(null);
const dirInput = ref("");
const savingDir = ref(false);
const selected = ref<Set<string>>(new Set(props.evidences.map((e) => e.id)));
const internalConfirmed = ref(false);
// Contrato 1.1: sinais do tráfego (só nomes e formas) e resumo das vulnerabilidades.
const includeSignals = ref(true);
const includeFindings = ref(false);
const preview = ref<SynapseBundlePreview | null>(null);
// Guarda os hosts internos da última conferência para a caixa de confirmação não sumir.
const knownInternalHosts = ref<string[]>([]);
const previewError = ref("");
const busy = ref(false);
const result = ref<SynapseExportOutcome | null>(null);

// Evidência nova aparece já marcada (padrão do contrato: todas marcadas).
watch(
  () => props.evidences.map((e) => e.id).join(","),
  (_n, old) => {
    const before = new Set((old ?? "").split(",").filter(Boolean));
    for (const e of props.evidences) if (!before.has(e.id)) selected.value.add(e.id);
    preview.value = null;
  },
);

async function loadState(): Promise<void> {
  const res = await sdk.backend.getSynapseExportState();
  if (res.kind === "Ok") {
    state.value = res.value;
    dirInput.value = res.value.engagementDir;
  }
}
onMounted(loadState);

async function saveDir(): Promise<void> {
  savingDir.value = true;
  try {
    const res = await sdk.backend.setSynapseEngagementDir(dirInput.value);
    if (res.kind === "Ok") {
      sdk.window.showToast("Pasta do engagement conferida e salva para este projeto.", { variant: "success" });
      await loadState();
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    savingDir.value = false;
  }
}

function toggle(id: string): void {
  if (selected.value.has(id)) selected.value.delete(id);
  else selected.value.add(id);
  selected.value = new Set(selected.value);
  preview.value = null;
}

function selectAll(all: boolean): void {
  selected.value = new Set(all ? props.evidences.map((e) => e.id) : []);
  preview.value = null;
}

// Só conta e envia evidências que ainda existem.
const selectedIds = computed(() => props.evidences.filter((e) => selected.value.has(e.id)).map((e) => e.id));
const input = computed(() => ({
  evidenceIds: selectedIds.value,
  internalScopeConfirmed: internalConfirmed.value,
  includeSignals: includeSignals.value,
  includeFindings: includeFindings.value,
}));

async function runPreview(): Promise<void> {
  busy.value = true;
  previewError.value = "";
  result.value = null;
  try {
    const res = await sdk.backend.previewSynapseBundle(input.value);
    if (res.kind === "Ok") {
      preview.value = res.value;
      knownInternalHosts.value = res.value.internalHosts;
    } else {
      preview.value = null;
      previewError.value = res.error;
    }
  } finally {
    busy.value = false;
  }
}

async function runExport(): Promise<void> {
  busy.value = true;
  try {
    const res = await sdk.backend.exportSynapseBundle(input.value);
    if (res.kind === "Ok") {
      result.value = res.value;
      // A conferência anterior não vale para a próxima exportação.
      preview.value = null;
      sdk.window.showToast(
        res.value.fallback ? "Bundle gravado na pasta do plugin. Copie para o engagement." : "Bundle gravado na pasta do engagement.",
        { variant: res.value.fallback ? "warning" : "success" },
      );
      await loadState();
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    busy.value = false;
  }
}

// A confirmação muda allowPrivate: confere de novo para a tela mostrar o que vai ser gravado.
watch([internalConfirmed, includeSignals, includeFindings], () => {
  if (preview.value && !busy.value) void runPreview();
});
</script>

<template>
  <div class="eht-section">
    <div class="eht-section-head">
      <h3 class="eht-section-title">Exportar para o SYNAPSE</h3>
    </div>
    <p class="eht-note" style="margin: 0 0 12px 0;">
      Grava uma pasta com alvo, escopo, endpoints, checklist e as evidências escolhidas, já sanitizadas, em
      <span class="eht-mono">4-Analysis/eht/bundles/</span> do engagement. Nomes de pessoas, credenciais de perfis, notas livres,
      texto original das evidências e vulnerabilidades não vão no pacote. O formato segue
      <span class="eht-mono">docs/integration/SYNAPSE_CONTRATO.md</span>.
    </p>

    <div class="eht-field" style="margin-bottom: 6px;">
      <label class="eht-label">Pasta do engagement no SYNAPSE (a que contém .engagement.json)</label>
      <div style="display: flex; gap: 8px;">
        <input v-model="dirInput" class="eht-input eht-mono" placeholder="Ex.: C:\SYNAPSE\engagements\app-exemplo" />
        <button class="eht-btn" :disabled="savingDir" @click="saveDir">Conferir e salvar</button>
      </div>
    </div>
    <p v-if="state?.dirProblem" class="eht-note" style="margin: 0 0 12px 0; color: var(--eht-err-fg);">{{ state.dirProblem }}</p>
    <p v-else-if="state?.engagementDir" class="eht-note" style="margin: 0 0 12px 0; color: var(--eht-ok-fg);">
      Pasta conferida: engagement associado a este projeto do Caido.
    </p>
    <p v-else class="eht-note" style="margin: 0 0 12px 0;">
      Sem pasta configurada, o bundle é gravado na pasta do plugin e você copia para o engagement à mão.
    </p>

    <div class="eht-field" style="margin-bottom: 12px;">
      <label class="eht-label">
        Evidências no pacote ({{ selectedIds.length }} de {{ props.evidences.length }})
        <button class="eht-btn eht-btn--sm" style="margin-left: 8px;" @click="selectAll(true)">Todas</button>
        <button class="eht-btn eht-btn--sm" style="margin-left: 4px;" @click="selectAll(false)">Nenhuma</button>
      </label>
      <div v-if="props.evidences.length === 0" class="eht-note">Nenhuma evidência registrada.</div>
      <div v-else style="display: flex; flex-wrap: wrap; gap: 6px; max-height: 160px; overflow: auto;">
        <label
          v-for="ev in props.evidences"
          :key="ev.id"
          style="display: inline-flex; align-items: center; gap: 5px; font-size: 12px; padding: 4px 8px; border: 1px solid rgba(140,174,226,0.3); border-radius: 6px; cursor: pointer;"
        >
          <input type="checkbox" :checked="selected.has(ev.id)" @change="toggle(ev.id)" />
          {{ ev.title }}
        </label>
      </div>
    </div>

    <label
      v-if="knownInternalHosts.length > 0"
      style="display: flex; align-items: center; gap: 6px; font-size: 13px; margin-bottom: 12px; cursor: pointer;"
    >
      <input v-model="internalConfirmed" type="checkbox" />
      O escopo autorizado inclui destinos internos ({{ knownInternalHosts.join(", ") }})
    </label>

    <label style="display: flex; align-items: flex-start; gap: 6px; font-size: 13px; margin-bottom: 6px; cursor: pointer;">
      <input v-model="includeSignals" type="checkbox" style="margin-top: 3px;" />
      <span>
        Incluir os sinais do tráfego (análise do histórico, leitura de JavaScript e motivos por item da checklist).
        <span class="eht-note">Só nomes de parâmetros, cookies e cabeçalhos; nenhum valor.</span>
      </span>
    </label>
    <label style="display: flex; align-items: flex-start; gap: 6px; font-size: 13px; margin-bottom: 12px; cursor: pointer;">
      <input v-model="includeFindings" type="checkbox" style="margin-top: 3px;" />
      <span>
        Incluir o resumo das vulnerabilidades registradas, para o SYNAPSE não propor o que já existe.
        <span class="eht-note">Título, situação, criticidade, CWE, ativos e itens vinculados. Descrição, impacto e notas ficam fora.</span>
      </span>
    </label>

    <div style="display: flex; gap: 8px; margin-bottom: 12px;">
      <button class="eht-btn" :disabled="busy" @click="runPreview">Conferir antes de exportar</button>
      <button class="eht-btn eht-btn--primary" :disabled="busy || !preview" @click="runExport">Exportar bundle</button>
    </div>

    <p v-if="previewError" class="eht-note" style="color: var(--eht-err-fg);">{{ previewError }}</p>

    <div v-if="preview" class="eht-section" style="margin: 0 0 12px 0;">
      <p class="eht-note" style="margin: 0 0 6px 0; font-variant-numeric: tabular-nums;">
        {{ qtd(preview.counts.endpoints, "endpoint", "endpoints") }}
        ({{ qtd(preview.counts.endpointsOmittedStaticNoise, "estático fica fora", "estáticos ficam fora") }}),
        {{ qtd(preview.counts.checklistItems, "item da checklist", "itens da checklist") }},
        {{ qtd(preview.counts.evidences, "evidência", "evidências") }}<template v-if="includeFindings">
          e {{ qtd(preview.counts.findings, "vulnerabilidade", "vulnerabilidades") }}</template>.
      </p>
      <p class="eht-note" style="margin: 0 0 6px 0;">
        Hosts autorizados para o SYNAPSE: <span class="eht-mono">{{ preview.allowHosts.join(", ") }}</span>.
        Destinos internos {{ preview.allowPrivate ? "liberados" : "bloqueados" }}.
      </p>
      <ul v-if="preview.warnings.length > 0" style="margin: 0; padding-left: 18px; font-size: 13px; color: var(--eht-warn-fg);">
        <li v-for="w in preview.warnings" :key="w">{{ w }}</li>
      </ul>
    </div>

    <div v-if="result" class="eht-section" style="margin: 0 0 12px 0;">
      <strong style="display: block; margin-bottom: 4px;">Bundle {{ result.bundleId }}</strong>
      <p class="eht-note" style="margin: 0 0 4px 0;">Gravado em <span class="eht-mono" style="word-break: break-all;">{{ result.location }}</span></p>
      <p v-if="result.fallback" class="eht-note" style="margin: 0 0 4px 0; color: var(--eht-warn-fg);">
        {{ result.fallbackReason }} Copie a pasta inteira para <span class="eht-mono">4-Analysis/eht/bundles/</span> do engagement.
      </p>
      <p class="eht-note" style="margin: 0 0 4px 0; font-variant-numeric: tabular-nums;">
        {{ qtd(result.counts.endpoints, "endpoint", "endpoints") }}, {{ qtd(result.counts.checklistItems, "item da checklist", "itens da checklist") }} e
        {{ qtd(result.counts.evidences, "evidência", "evidências") }}.
        Hosts autorizados: <span class="eht-mono">{{ result.allowHosts.join(", ") }}</span>.
      </p>
      <ul v-if="result.warnings.length > 0" style="margin: 0 0 4px 0; padding-left: 18px; font-size: 13px; color: var(--eht-warn-fg);">
        <li v-for="w in result.warnings" :key="w">{{ w }}</li>
      </ul>
      <p class="eht-note" style="margin: 0;">Hash do bundle: <span class="eht-mono" style="word-break: break-all;">{{ result.bundleHash }}</span></p>
    </div>

    <p v-if="state?.lastBundle && !result" class="eht-note" style="margin: 0;">
      Última exportação: {{ state.lastBundle.bundleId }}, em {{ new Date(state.lastBundle.createdAt).toLocaleString("pt-BR") }}
      <span v-if="state.lastBundle.fallback">(na pasta do plugin)</span>.
    </p>
  </div>
</template>
