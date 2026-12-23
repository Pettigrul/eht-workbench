<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import {
  OWASP_CLASSIFICATION_OPTIONS,
  cvssCriticalityMismatch,
  findingConfirmationProblems,
  parseCvss31,
  type Criticality,
  type EndpointRecord,
  type EvidenceRecord,
  type FindingRecord,
  type FindingSeed,
} from "@eht/shared";
import AgentReviewNote from "./AgentReviewNote.vue";
import { useDirty } from "../composables/useDirty.ts";
import { openInReplay } from "../plugins/replay.ts";
import { syncCaidoFinding } from "../plugins/caidoSync.ts";
import { useSDK } from "../plugins/sdk.ts";
import { useConfirmClick } from "../composables/useConfirmClick.ts";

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
const { confirmClick, isPending } = useConfirmClick();
const selectedId = ref<string>("");
const saving = ref(false);
const creatingNative = ref(false);

const critRank: Record<Criticality, number> = { Crítica: 0, Alta: 1, Média: 2, Baixa: 3, Informativa: 4, "A definir": 5 };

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
    owaspClassification: "",
    cwe: "",
    criticality: "A definir",
    cvssScore: "",
    cvssVector: "",
    // Toda vulnerabilidade nasce como rascunho; a confirmação é decisão explícita do auditor.
    status: "Rascunho",
    description: "",
    impact: "",
    recommendation: "",
    affectedAssets: "",
    analystNote: "",
    linkedTestIds: [],
    linkedEvidenceIds: [],
    caidoFindingId: null,
    updatedAt: "",
    updatedBy: "",
    agentOrigin: "",
    reviewState: "reviewed",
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
    if (seed.analystNote) form.analystNote = seed.analystNote;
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

function critClass(c: Criticality): string {
  if (c === "Crítica") return "eht-status--critical";
  if (c === "Alta") return "eht-status--fail";
  if (c === "Média") return "eht-status--warn";
  if (c === "Baixa") return "eht-status--low";
  if (c === "Informativa") return "eht-status--info";
  return "eht-status--none";
}

// Classificação de 2021 gravada antes continua aparecendo na lista, para não sumir ao editar.
const owaspOptions = computed(() => {
  const list: string[] = [...OWASP_CLASSIFICATION_OPTIONS];
  if (form.owaspClassification && !list.includes(form.owaspClassification)) list.unshift(form.owaspClassification);
  return list;
});

// Com vetor, a nota sai do vetor (CVSS 3.1) e não é digitada. Sem vetor, vale a nota informada.
const cvss = computed(() => (form.cvssVector.trim() ? parseCvss31(form.cvssVector) : null));
const cvssScoreShown = computed(() => (cvss.value?.ok ? cvss.value.score.toFixed(1) : form.cvssScore));
const cvssMismatch = computed(() => (cvss.value?.ok ? cvssCriticalityMismatch(cvss.value.score, form.criticality) : null));

// Formulário rápido em cima; o resto fica em "Detalhes para confirmar".
const detailsOpen = ref(false);
const confirmationMissing = computed(() => findingConfirmationProblems({ ...form, status: "Confirmada" }));
watch(
  () => [form.id, form.status] as const,
  () => {
    if (form.status === "Confirmada" || form.description.trim() || form.impact.trim() || form.recommendation.trim()) {
      detailsOpen.value = true;
    }
  },
  { immediate: true },
);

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
      void syncCaidoFinding(sdk, res.value);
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
  const before: FindingRecord = JSON.parse(JSON.stringify(form));
  const res = await sdk.backend.deleteFinding(form.id);
  if (res.kind === "Ok") {
    // O Finding do Caido não é apagado, só ocultado: fica o registro de que existiu.
    void syncCaidoFinding(sdk, before, true);
    startNewFinding();
    sdk.window.showToast("Vulnerabilidade removida.", { variant: "info" });
    emit("refresh");
  } else {
    sdk.window.showToast(res.error, { variant: "error" });
  }
}

const savedCurrent = computed(() => (form.id ? props.findings.find((f) => f.id === form.id) : undefined));
const changedUnderneath = computed(() => isDirty.value && !!savedCurrent.value && savedCurrent.value.updatedAt !== form.updatedAt);
const reviewing = ref(false);
async function markCurrentReviewed(): Promise<void> {
  if (!form.id) return;
  reviewing.value = true;
  try {
    const res = await sdk.backend.markReviewed("finding", form.id, form.updatedAt);
    if (res.kind === "Ok" && !res.value) {
      sdk.window.showToast("A vulnerabilidade mudou depois que você abriu. Confira a versão gravada antes de marcar como revisada.", { variant: "warning" });
    } else if (res.kind === "Ok") {
      if (!isDirty.value) {
        form.reviewState = "reviewed";
        markClean();
      }
      sdk.window.showToast("Vulnerabilidade marcada como revisada.", { variant: "success" });
      emit("refresh");
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    reviewing.value = false;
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
      // Criado já como falso positivo ou rejeitada, o Finding nasce oculto.
      if (form.status === "Falso positivo" || form.status === "Rejeitada") {
        void syncCaidoFinding(sdk, JSON.parse(JSON.stringify(form)) as FindingRecord);
      }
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
            <div class="eht-note" style="margin-top: 2px;">{{ f.status }}{{ f.cwe ? `, ${f.cwe}` : "" }}</div>
            <div v-if="f.agentOrigin === 'synapse'" class="eht-agent-mark">
              <span class="eht-status eht-status--agent">SYNAPSE</span>
              <span v-if="f.reviewState === 'pending'" class="eht-status eht-status--warn">Não revisada</span>
            </div>
          </div>
          <span class="eht-status" :class="critClass(f.criticality)">{{ f.criticality }}</span>
        </button>
      </div>
    </div>

    <div class="eht-pane">
      <div class="eht-pane-scroll">
        <div class="eht-section-head">
          <h3 class="eht-section-title">
            {{ form.id ? "Editar vulnerabilidade" : "Nova vulnerabilidade" }}
            <span v-if="isDirty" class="eht-dirty">Alterações não salvas</span>
          </h3>
          <div style="display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px;">
            <button
              v-if="form.id && firstLinkedRequestId && !form.caidoFindingId"
              class="eht-btn eht-btn--sm"
              :disabled="creatingNative"
              @click="pushToNativeFindings"
            >
              Marcar nos Findings do Caido
            </button>
            <button
              v-if="firstLinkedRequestId"
              class="eht-btn eht-btn--sm"
              title="Abre a requisição da primeira evidência vinculada numa sessão nova do Replay"
              @click="openInReplay(sdk, firstLinkedRequestId)"
            >
              Abrir no Replay
            </button>
            <button v-if="form.id" class="eht-btn eht-btn--sm eht-btn--danger" @click="confirmClick(`fnd:${form.id}`, removeCurrent)">
              {{ isPending(`fnd:${form.id}`) ? "Confirmar remoção" : "Remover" }}
            </button>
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

        <div v-if="changedUnderneath" class="eht-section" style="border-color: #F4A800; margin: 0 0 12px 0; padding: 10px 12px;">
          <p class="eht-note" style="margin: 0;">
            Esta vulnerabilidade mudou enquanto você editava ({{ savedCurrent?.updatedBy || "outro autor" }}). Se salvar, sua versão substitui a gravada.
          </p>
          <button class="eht-btn eht-btn--sm" style="margin-top: 6px;" @click="savedCurrent && selectFinding(savedCurrent)">Descartar minhas alterações e ver a gravada</button>
        </div>

        <AgentReviewNote
          v-if="savedCurrent?.agentOrigin === 'synapse'"
          :updated-at="savedCurrent.updatedAt"
          :pending="savedCurrent.reviewState === 'pending'"
          :busy="reviewing"
          @review="markCurrentReviewed"
        />

        <p v-if="form.updatedAt" class="eht-note" style="margin: 0 0 12px 0;">
          Última alteração por {{ form.updatedBy || "autor não declarado" }} em {{ new Date(form.updatedAt).toLocaleString("pt-BR") }}.
        </p>

        <div class="eht-field" style="margin-bottom: 12px;">
          <label class="eht-label">Nome da vulnerabilidade</label>
          <input v-model="form.title" class="eht-input" placeholder="Ex.: Acesso a contrato de outro cliente" />
        </div>

        <div class="eht-grid-3" style="margin-bottom: 12px;">
          <div class="eht-field">
            <label class="eht-label">Criticidade</label>
            <select v-model="form.criticality" class="eht-select">
              <option value="A definir">A definir</option>
              <option value="Crítica">Crítica</option>
              <option value="Alta">Alta</option>
              <option value="Média">Média</option>
              <option value="Baixa">Baixa</option>
              <option value="Informativa">Informativa</option>
            </select>
          </div>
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
            <label class="eht-label">Ponto de auditoria (opcional)</label>
            <input v-model="form.auditIssueRef" class="eht-input" placeholder="Ex.: Ponto 01" />
          </div>
        </div>

        <p v-if="form.linkedTestIds.length > 0" class="eht-note" style="margin: 0 0 12px 0;">
          Item da checklist: <span class="eht-mono">{{ form.linkedTestIds.join(", ") }}</span>
        </p>

        <div class="eht-field" style="margin-bottom: 12px;">
          <label class="eht-label">Nota do analista</label>
          <textarea
            v-model="form.analystNote"
            class="eht-textarea"
            rows="3"
            placeholder="O que você fez, com qual perfil e o que viu."
          ></textarea>
        </div>

        <div v-if="props.evidences.length > 0" class="eht-field" style="margin-bottom: 12px;">
          <label class="eht-label">Evidências vinculadas</label>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            <label
              v-for="ev in props.evidences"
              :key="ev.id"
              style="display: inline-flex; align-items: center; gap: 5px; font-size: 12px; padding: 4px 8px; border: 1px solid rgba(140,174,226,0.3); border-radius: 4px; cursor: pointer;"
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

        <div class="eht-field" style="margin-bottom: 14px;">
          <label class="eht-label">Endpoints ou ativos afetados</label>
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

        <details class="eht-details" :open="detailsOpen" @toggle="detailsOpen = ($event.target as HTMLDetailsElement).open">
          <summary>
            Detalhes para confirmar
            <span v-if="confirmationMissing.length > 0" class="eht-summary-hint" :title="confirmationMissing.join(', ')">
              · {{ confirmationMissing.length === 1 ? "falta 1 campo" : `faltam ${confirmationMissing.length} campos` }}
            </span>
          </summary>
          <p v-if="confirmationMissing.length > 0" class="eht-note" style="margin: 4px 0 0 0;">
            Para confirmar, preencha: {{ confirmationMissing.join(", ") }}.
          </p>

          <div class="eht-grid-4" style="margin: 12px 0;">
            <div class="eht-field" style="grid-column: span 2;">
              <label class="eht-label">Classificação OWASP</label>
              <select v-model="form.owaspClassification" class="eht-select">
                <option value="">A definir</option>
                <option v-for="c in owaspOptions" :key="c" :value="c">{{ c }}</option>
              </select>
            </div>
            <div class="eht-field">
              <label class="eht-label">CWE (opcional)</label>
              <input v-model="form.cwe" class="eht-input" placeholder="Ex.: CWE-639" />
            </div>
            <div class="eht-field">
              <label class="eht-label">Nota CVSS 3.1 (opcional)</label>
              <input
                v-if="!form.cvssVector.trim()"
                v-model="form.cvssScore"
                class="eht-input"
                placeholder="Ex.: 7.5"
              />
              <input v-else :value="cvssScoreShown" class="eht-input" readonly title="Calculada a partir do vetor" />
            </div>
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">Vetor CVSS 3.1 (opcional)</label>
            <input v-model="form.cvssVector" class="eht-input" placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H" />
            <span v-if="cvss && !cvss.ok" class="eht-note" style="margin: 0; color: #e06c75;">{{ cvss.error }}</span>
            <span v-else-if="cvss && cvss.ok" class="eht-note" style="margin: 0;">
              Nota {{ cvss.score.toFixed(1) }}, faixa {{ cvss.severity }}. Calculada a partir do vetor.
            </span>
            <span v-if="cvssMismatch" class="eht-note" style="margin: 0;">{{ cvssMismatch }} A criticidade continua sendo decisão sua.</span>
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">Descrição técnica</label>
            <textarea
              v-model="form.description"
              class="eht-textarea"
              rows="4"
              placeholder="Cenário reproduzido, parâmetros manipulados e resposta obtida."
            ></textarea>
          </div>

          <div class="eht-grid-2">
            <div class="eht-field">
              <label class="eht-label">Impacto</label>
              <textarea v-model="form.impact" class="eht-textarea" rows="3" placeholder="Impacto técnico e de negócio."></textarea>
            </div>
            <div class="eht-field">
              <label class="eht-label">Recomendação</label>
              <textarea v-model="form.recommendation" class="eht-textarea" rows="3" placeholder="Ação corretiva sugerida."></textarea>
            </div>
          </div>
        </details>
      </div>
    </div>
  </div>
</template>
