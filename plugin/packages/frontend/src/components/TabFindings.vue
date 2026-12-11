<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import {
  OWASP_CLASSIFICATIONS,
  type Criticality,
  type EndpointRecord,
  type EvidenceRecord,
  type FindingRecord,
  type FindingSeed,
} from "@eht/shared";
import { useDirty } from "../composables/useDirty.ts";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  projectId: string;
  findings: FindingRecord[];
  evidences: EvidenceRecord[];
  endpoints: EndpointRecord[];
  draftSeed: FindingSeed | null;
}>();

const emit = defineEmits<{
  refresh: [];
  clearSeed: [];
}>();

const sdk = useSDK();
const selectedId = ref<string>("");
const saving = ref(false);
const creatingNative = ref(false);

const critRank: Record<Criticality, number> = { Crítica: 0, Alta: 1, Média: 2, Baixa: 3, Informativa: 4 };

const sortedFindings = computed(() =>
  [...props.findings].sort((a, b) => {
    const diff = critRank[a.criticality] - critRank[b.criticality];
    return diff !== 0 ? diff : a.sequenceNo - b.sequenceNo;
  }),
);

function emptyFinding(): FindingRecord {
  return {
    id: "",
    caidoProjectId: props.projectId,
    sequenceNo: 0,
    auditIssueRef: "",
    title: "",
    owaspClassification: OWASP_CLASSIFICATIONS[0],
    cwe: "",
    criticality: "Média",
    cvssScore: "",
    cvssVector: "",
    // Toda vulnerabilidade nasce como rascunho; a confirmação é decisão explícita do auditor.
    status: "Rascunho",
    description: "",
    impact: "",
    recommendation: "",
    affectedAssets: "",
    linkedTestIds: [],
    linkedEvidenceIds: [],
    caidoFindingId: null,
    updatedAt: "",
    updatedBy: "",
  };
}

const form = reactive<FindingRecord>(emptyFinding());
const { isDirty, markClean } = useDirty(form);

type PendingAction = { kind: "select"; finding: FindingRecord } | { kind: "new"; seed?: FindingSeed };
const pending = ref<PendingAction | null>(null);

function selectFinding(f: FindingRecord): void {
  selectedId.value = f.id;
  Object.assign(form, JSON.parse(JSON.stringify(f)));
  markClean();
}

function startNewFinding(seed?: FindingSeed): void {
  selectedId.value = "";
  Object.assign(form, emptyFinding());
  markClean();
  // O conteúdo trazido de outra tela conta como alteração não salva,
  // para não se perder se o auditor trocar de item antes de salvar.
  if (seed) {
    form.title = seed.title;
    if (seed.testId) form.linkedTestIds = [seed.testId];
    if (seed.evidenceIds) form.linkedEvidenceIds = [...seed.evidenceIds];
    if (seed.affectedAssets) form.affectedAssets = seed.affectedAssets;
    if (seed.description) form.description = seed.description;
  }
}

function runAction(action: PendingAction): void {
  if (action.kind === "select") selectFinding(action.finding);
  else startNewFinding(action.seed);
}

// Troca de vulnerabilidade com edição pendente pede decisão antes.
function request(action: PendingAction): void {
  if (isDirty.value) {
    pending.value = action;
    return;
  }
  runAction(action);
}

function discardPending(): void {
  const action = pending.value;
  pending.value = null;
  if (action) runAction(action);
}

async function savePending(): Promise<void> {
  const action = pending.value;
  const saved = await save();
  pending.value = null;
  if (saved && action) runAction(action);
}

watch(
  () => props.draftSeed,
  (seed) => {
    if (seed) {
      request({ kind: "new", seed });
      emit("clearSeed");
    }
  },
  { immediate: true },
);

// Recarga vinda do backend não apaga edição em andamento.
watch(
  () => props.findings,
  (list) => {
    if (isDirty.value) return;
    if (selectedId.value) {
      const found = list.find((f) => f.id === selectedId.value);
      if (found) {
        Object.assign(form, JSON.parse(JSON.stringify(found)));
        markClean();
      }
    } else if (list.length > 0 && !form.title) {
      const first = sortedFindings.value[0];
      if (first) selectFinding(first);
    }
  },
  { immediate: true },
);

function critBadgeClass(c: Criticality): string {
  if (c === "Crítica") return "eht-badge--critica";
  if (c === "Alta") return "eht-badge--alta";
  if (c === "Média") return "eht-badge--media";
  if (c === "Baixa") return "eht-badge--baixa";
  return "eht-badge--info";
}

function toggleEvidence(evId: string): void {
  const idx = form.linkedEvidenceIds.indexOf(evId);
  if (idx >= 0) form.linkedEvidenceIds.splice(idx, 1);
  else form.linkedEvidenceIds.push(evId);
}

function appendEndpointToAssets(ep: EndpointRecord): void {
  const line = `${ep.scheme}://${ep.host}${ep.normalizedPath}`;
  if (!form.affectedAssets.includes(line)) {
    form.affectedAssets = form.affectedAssets.trim() ? `${form.affectedAssets.trim()}\n${line}` : line;
  }
}

async function save(): Promise<boolean> {
  if (!form.title.trim()) {
    sdk.window.showToast("Informe o nome da vulnerabilidade.", { variant: "warning" });
    return false;
  }
  saving.value = true;
  try {
    const payload: FindingRecord = JSON.parse(JSON.stringify(form));
    const res = await sdk.backend.saveFinding(payload);
    if (res.kind === "Ok") {
      selectedId.value = res.value.id;
      Object.assign(form, res.value);
      markClean();
      sdk.window.showToast("Vulnerabilidade salva.", { variant: "success" });
      emit("refresh");
      return true;
    }
    sdk.window.showToast(res.error, { variant: "error" });
    return false;
  } finally {
    saving.value = false;
  }
}

async function removeCurrent(): Promise<void> {
  if (!form.id) return;
  const res = await sdk.backend.deleteFinding(form.id);
  if (res.kind === "Ok") {
    startNewFinding();
    sdk.window.showToast("Vulnerabilidade removida.", { variant: "info" });
    emit("refresh");
  } else {
    sdk.window.showToast(res.error, { variant: "error" });
  }
}

const firstLinkedRequestId = computed(() => {
  for (const id of form.linkedEvidenceIds) {
    const ev = props.evidences.find((e) => e.id === id);
    if (ev?.caidoRequestId) return ev.caidoRequestId;
  }
  return null;
});

async function pushToNativeFindings(): Promise<void> {
  if (!form.id || !firstLinkedRequestId.value) return;
  creatingNative.value = true;
  try {
    const res = await sdk.backend.createNativeCaidoFinding(form.id, firstLinkedRequestId.value);
    if (res.kind === "Ok") {
      form.caidoFindingId = res.value.caidoFindingId;
      sdk.window.showToast("Referência registrada nos Findings nativos do Caido.", { variant: "success" });
      emit("refresh");
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    creatingNative.value = false;
  }
}
</script>

<template>
  <div class="eht-split" style="height: 100%;">
    <div class="eht-pane">
      <div style="padding: 10px; border-bottom: 1px solid rgba(140,174,226,0.2); display: flex; justify-content: space-between; align-items: center;">
        <strong style="font-size: 13px;">Apontamentos ({{ sortedFindings.length }})</strong>
        <button class="eht-btn eht-btn--sm eht-btn--primary" @click="request({ kind: 'new' })">Nova vulnerabilidade</button>
      </div>
      <div class="eht-pane-scroll" style="padding: 0;">
        <div v-if="sortedFindings.length === 0" class="eht-note" style="padding: 12px;">
          Nenhuma vulnerabilidade cadastrada. Clique em <strong>Nova vulnerabilidade</strong> para registrar um achado.
        </div>
        <button
          v-for="f in sortedFindings"
          :key="f.id"
          class="eht-list-item"
          :class="{ 'eht-list-item--active': f.id === selectedId }"
          @click="request({ kind: 'select', finding: f })"
        >
          <div style="min-width: 0;">
            <div style="font-weight: 700; font-size: 13px;">
              {{ f.auditIssueRef ? `${f.auditIssueRef} — ` : "" }}{{ f.title }}
            </div>
            <div class="eht-note" style="margin-top: 2px;">{{ f.cwe || "Sem CWE" }} · {{ f.status }}</div>
          </div>
          <span class="eht-badge" :class="critBadgeClass(f.criticality)">{{ f.criticality }}</span>
        </button>
      </div>
    </div>

    <div class="eht-pane">
      <div class="eht-pane-scroll">
        <div class="eht-section-head">
          <h3 class="eht-section-title">
            {{ form.id ? "Editar vulnerabilidade" : "Nova vulnerabilidade" }}
            <span v-if="isDirty" class="eht-badge eht-badge--parcial" style="margin-left: 8px;">Alterações não salvas</span>
          </h3>
          <div style="display: flex; gap: 8px;">
            <button
              v-if="form.id && firstLinkedRequestId && !form.caidoFindingId"
              class="eht-btn eht-btn--sm"
              :disabled="creatingNative"
              @click="pushToNativeFindings"
            >
              Marcar nos Findings do Caido
            </button>
            <button v-if="form.id" class="eht-btn eht-btn--sm eht-btn--danger" @click="removeCurrent">Remover</button>
            <button class="eht-btn eht-btn--primary" :disabled="saving" @click="save">
              {{ saving ? "Salvando..." : "Salvar vulnerabilidade" }}
            </button>
          </div>
        </div>

        <div v-if="pending" class="eht-section" style="border-color: #F4A800; margin-bottom: 12px;">
          <p class="eht-note" style="margin: 0 0 8px 0;">Há alterações não salvas nesta vulnerabilidade.</p>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button class="eht-btn eht-btn--sm eht-btn--primary" :disabled="saving" @click="savePending">Salvar e continuar</button>
            <button class="eht-btn eht-btn--sm" @click="discardPending">Descartar alterações</button>
            <button class="eht-btn eht-btn--sm" @click="pending = null">Continuar editando</button>
          </div>
        </div>

        <p v-if="form.updatedAt" class="eht-note" style="margin: 0 0 12px 0;">
          Última alteração por {{ form.updatedBy || "autor não declarado" }} em {{ new Date(form.updatedAt).toLocaleString("pt-BR") }}.
        </p>

        <div class="eht-grid-3" style="margin-bottom: 12px;">
          <div class="eht-field">
            <label class="eht-label">Ponto de auditoria (opcional)</label>
            <input v-model="form.auditIssueRef" class="eht-input" placeholder="Ex.: Ponto 01 de auditoria" />
          </div>
          <div class="eht-field" style="grid-column: span 2;">
            <label class="eht-label">Nome da vulnerabilidade</label>
            <input v-model="form.title" class="eht-input" placeholder="Ex.: Acesso indevido a dados de outros usuários (IDOR / BOLA)" />
          </div>
        </div>

        <div class="eht-grid-4" style="margin-bottom: 12px;">
          <div class="eht-field" style="grid-column: span 2;">
            <label class="eht-label">Classificação OWASP</label>
            <select v-model="form.owaspClassification" class="eht-select">
              <option v-for="c in OWASP_CLASSIFICATIONS" :key="c" :value="c">{{ c }}</option>
            </select>
          </div>
          <div class="eht-field">
            <label class="eht-label">CWE</label>
            <input v-model="form.cwe" class="eht-input" placeholder="Ex.: CWE-639" />
          </div>
          <div class="eht-field">
            <label class="eht-label">Criticidade institucional</label>
            <select v-model="form.criticality" class="eht-select">
              <option value="Crítica">Crítica</option>
              <option value="Alta">Alta</option>
              <option value="Média">Média</option>
              <option value="Baixa">Baixa</option>
              <option value="Informativa">Informativa</option>
            </select>
          </div>
        </div>

        <div class="eht-grid-3" style="margin-bottom: 12px;">
          <div class="eht-field">
            <label class="eht-label">Situação</label>
            <select v-model="form.status" class="eht-select">
              <option value="Rascunho">Rascunho</option>
              <option value="Confirmada">Confirmada</option>
              <option value="Falso positivo">Falso positivo</option>
              <option value="Rejeitada">Rejeitada</option>
            </select>
          </div>
          <div class="eht-field">
            <label class="eht-label">CVSS (opcional)</label>
            <input v-model="form.cvssScore" class="eht-input" placeholder="Ex.: 7.5" />
          </div>
          <div class="eht-field">
            <label class="eht-label">Vetor CVSS (opcional)</label>
            <input v-model="form.cvssVector" class="eht-input" placeholder="CVSS:4.0/..." />
          </div>
        </div>

        <div class="eht-field" style="margin-bottom: 12px;">
          <label class="eht-label">Descrição técnica</label>
          <textarea
            v-model="form.description"
            class="eht-textarea"
            rows="4"
            placeholder="Descreva o cenário reproduzido, parâmetros manipulados e resposta obtida."
          ></textarea>
        </div>

        <div class="eht-grid-2" style="margin-bottom: 12px;">
          <div class="eht-field">
            <label class="eht-label">Impacto</label>
            <textarea v-model="form.impact" class="eht-textarea" rows="3" placeholder="Impacto técnico e de negócio."></textarea>
          </div>
          <div class="eht-field">
            <label class="eht-label">Recomendação</label>
            <textarea v-model="form.recommendation" class="eht-textarea" rows="3" placeholder="Ação corretiva sugerida."></textarea>
          </div>
        </div>

        <div class="eht-field" style="margin-bottom: 12px;">
          <label class="eht-label">Endpoints / Ativos afetados</label>
          <textarea
            v-model="form.affectedAssets"
            class="eht-textarea eht-mono"
            rows="2"
            placeholder="Um endpoint ou ativo por linha"
          ></textarea>
          <div v-if="props.endpoints.length > 0" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
            <span class="eht-label">Inserir do inventário:</span>
            <button
              v-for="ep in props.endpoints.filter((e) => !e.isStaticNoise).slice(0, 6)"
              :key="ep.id"
              class="eht-btn eht-btn--sm eht-mono"
              @click="appendEndpointToAssets(ep)"
            >
              + {{ ep.method }} {{ ep.normalizedPath }}
            </button>
          </div>
        </div>

        <div v-if="props.evidences.length > 0" class="eht-field">
          <label class="eht-label">Evidências sanitizadas vinculadas</label>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            <label
              v-for="ev in props.evidences"
              :key="ev.id"
              style="display: inline-flex; align-items: center; gap: 5px; font-size: 12px; padding: 4px 8px; border: 1px solid rgba(140,174,226,0.3); border-radius: 6px; cursor: pointer;"
            >
              <input
                type="checkbox"
                :checked="form.linkedEvidenceIds.includes(ev.id)"
                @change="toggleEvidence(ev.id)"
              />
              {{ ev.title }}
            </label>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
