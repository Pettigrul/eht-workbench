<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import {
  CHECKLIST_SITUATIONS,
  SITUATION_LABELS,
  applySituation,
  catalogItemsFor,
  deriveSpreadsheetStatus,
  situationOf,
  suggestChecklist,
  type AnalysisSignals,
  type CatalogItem,
  type ChecklistExecution,
  type ChecklistKind,
  type ChecklistSituation,
  type EvidenceRecord,
  type SpreadsheetChecklistStatus,
} from "@eht/shared";
import AgentReviewNote from "./AgentReviewNote.vue";
import { useDirty } from "../composables/useDirty.ts";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  executions: ChecklistExecution[];
  evidences: EvidenceRecord[];
  checklists: ChecklistKind[];
}>();

// Só os itens das checklists escolhidas no cadastro do alvo.
const items = computed(() => catalogItemsFor(props.checklists));

const emit = defineEmits<{
  saved: [exec: ChecklistExecution];
  createFindingFromTest: [item: CatalogItem];
}>();

const sdk = useSDK();
const subTab = ref<"checklist" | "coverage">("checklist");
const search = ref("");
const categoryFilter = ref("");
const statusFilter = ref("");
// Quem preencheu: o auditor ou o SYNAPSE (operação direta).
const originFilter = ref<"" | "auditor" | "synapse" | "pending">("");
const selectedId = ref<string>(items.value[0]?.id ?? "");
const saving = ref(false);
const onlyWithSignals = ref(false);

// Sinais do tráfego (análise do histórico e leitura de JavaScript). Só orientam; nada é marcado sozinho.
const signals = ref<AnalysisSignals | null>(null);
const loadingSignals = ref(false);
async function loadSignals(): Promise<void> {
  loadingSignals.value = true;
  try {
    const res = await sdk.backend.getAnalysisSignals();
    if (res.kind === "Ok") signals.value = res.value;
  } finally {
    loadingSignals.value = false;
  }
}
onMounted(() => void loadSignals());
const suggestions = computed(() => (signals.value ? suggestChecklist(signals.value) : new Map()));
function hasSignals(code: string): boolean {
  return (suggestions.value.get(code)?.reasons.length ?? 0) > 0;
}
const showAllPoints = ref(false);

const execMap = computed(() => {
  const m = new Map<string, ChecklistExecution>();
  for (const ex of props.executions) m.set(ex.catalogItemId, ex);
  return m;
});

const categories = computed(() => {
  const seen = new Map<string, string>();
  for (const item of items.value) {
    if (!seen.has(item.categoryCode)) seen.set(item.categoryCode, item.categoryName);
  }
  return Array.from(seen.entries()).map(([code, name]) => ({ code, name }));
});

const filteredItems = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (categoryFilter.value && item.categoryCode !== categoryFilter.value) return false;
    if (statusFilter.value && situationOf(execMap.value.get(item.id)) !== statusFilter.value) return false;
    if (onlyWithSignals.value && !hasSignals(item.code)) return false;
    if (originFilter.value) {
      const ex = execMap.value.get(item.id);
      const fromAgent = ex?.agentOrigin === "synapse";
      if (originFilter.value === "synapse" && !fromAgent) return false;
      if (originFilter.value === "pending" && ex?.reviewState !== "pending") return false;
      if (originFilter.value === "auditor" && (!ex || fromAgent || situationOf(ex) === "Pendente")) return false;
    }
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });
});

const selectedItem = computed<CatalogItem | undefined>(() => items.value.find((i) => i.id === selectedId.value));
const currentSuggestion = computed(() => (selectedItem.value ? suggestions.value.get(selectedItem.value.code) : undefined));
watch(selectedId, () => {
  showAllPoints.value = false;
});
// Checklist trocada no cadastro do alvo: o item aberto pode ter saído da lista.
watch(items, (list) => {
  if (!list.some((i) => i.id === selectedId.value) && !isDirty.value) selectedId.value = list[0]?.id ?? "";
});

function emptyExecution(catalogItemId: string): ChecklistExecution {
  return {
    catalogItemId,
    applicability: "to_evaluate",
    executionStatus: "not_started",
    outcome: "none",
    justification: "",
    limitations: "",
    evidenceNotes: "",
    linkedEvidenceIds: [],
    updatedAt: "",
    updatedBy: "",
    agentOrigin: "",
    reviewState: "reviewed",
  };
}

const form = reactive<ChecklistExecution>(emptyExecution(selectedId.value));
const { isDirty, markClean } = useDirty(form);
const pendingSelect = ref<string | null>(null);

function loadSelectedIntoForm(id: string): void {
  const existing = execMap.value.get(id);
  const next = existing ? JSON.parse(JSON.stringify(existing)) : emptyExecution(id);
  Object.assign(form, next);
  markClean();
}

watch(selectedId, (id) => loadSelectedIntoForm(id), { immediate: true });
// Recarga vinda do backend não apaga edição em andamento.
watch(
  () => props.executions,
  () => {
    if (!isDirty.value) loadSelectedIntoForm(selectedId.value);
  },
  { deep: true },
);

function requestSelect(id: string): void {
  if (id === selectedId.value) return;
  if (isDirty.value) {
    pendingSelect.value = id;
    return;
  }
  selectedId.value = id;
}

function discardAndContinue(): void {
  const next = pendingSelect.value;
  pendingSelect.value = null;
  loadSelectedIntoForm(selectedId.value);
  if (next) selectedId.value = next;
}

async function saveAndContinue(): Promise<void> {
  const next = pendingSelect.value;
  const okSaved = await saveCurrent();
  pendingSelect.value = null;
  if (okSaved && next) selectedId.value = next;
}

const pendingCode = computed(() => items.value.find((i) => i.id === selectedId.value)?.code ?? "este item");

// Um campo na tela: OK, NOK, N/A ou OOS. Aplicabilidade, execução e resultado saem dele.
// "Parcial" só aparece em registro de versão anterior e não pode ser escolhido de novo.
const situation = computed<SpreadsheetChecklistStatus>({
  get: () => situationOf(form),
  set: (value) => {
    if (value !== "Parcial") Object.assign(form, applySituation(form, value as ChecklistSituation));
  },
});
// Justificativa opcional em todas as situações, obrigatória em NOK.
const needsJustification = computed(() => situation.value === "NOK");
const justificationHint = computed(() => {
  if (situation.value === "NOK") return "Explique o que não está ok: o que foi testado, com qual perfil e o que aconteceu.";
  if (situation.value === "N/A") return "Por que o cenário não se aplica a este sistema.";
  if (situation.value === "OOS") return "Por que o cenário ficou fora do escopo.";
  return "Opcional.";
});
const needsLimitation = computed(() => situation.value === "Parcial");
const hasLegacyPartial = computed(() => items.value.some((i) => situationOf(execMap.value.get(i.id)) === "Parcial"));
// Sem item parcial, a opção some do filtro; o filtro não pode ficar preso nela.
watch(hasLegacyPartial, (has) => {
  if (!has && statusFilter.value === "Parcial") statusFilter.value = "";
});

// Preenche N/A e o rascunho da justificativa no formulário. Só grava quando o auditor salvar.
function useNaSuggestion(): void {
  const text = currentSuggestion.value?.notApplicable;
  if (!text) return;
  situation.value = "N/A";
  if (!form.justification.trim()) form.justification = text;
  else sdk.window.showToast("Justificativa já preenchida. O texto sugerido não substituiu o seu.", { variant: "info" });
}

function situationClass(st: SpreadsheetChecklistStatus): string {
  if (st === "OK") return "eht-status--ok";
  if (st === "NOK") return "eht-status--fail";
  if (st === "Parcial") return "eht-status--warn";
  if (st === "N/A" || st === "OOS") return "eht-status--neutral";
  return "eht-status--none";
}

function toggleEvidenceLink(evId: string): void {
  const idx = form.linkedEvidenceIds.indexOf(evId);
  if (idx >= 0) form.linkedEvidenceIds.splice(idx, 1);
  else form.linkedEvidenceIds.push(evId);
}

async function saveCurrent(): Promise<boolean> {
  saving.value = true;
  try {
    const payload: ChecklistExecution = JSON.parse(JSON.stringify(form));
    const res = await sdk.backend.saveChecklistExecution(payload);
    if (res.kind === "Ok") {
      Object.assign(form, res.value);
      markClean();
      emit("saved", res.value);
      sdk.window.showToast(`${selectedItem.value?.code ?? "Item"} salvo.`, { variant: "success" });
      return true;
    }
    sdk.window.showToast(res.error, { variant: "error" });
    return false;
  } finally {
    saving.value = false;
  }
}

const reviewing = ref(false);
async function markCurrentReviewed(): Promise<void> {
  reviewing.value = true;
  try {
    // Marca só a versão que está no formulário. Se o SYNAPSE gravou depois, o auditor confere de novo.
    const res = await sdk.backend.markReviewed("checklist", form.catalogItemId, form.updatedAt);
    if (res.kind === "Ok" && !res.value) {
      sdk.window.showToast("O item mudou depois que você abriu. Confira a versão gravada antes de marcar como revisado.", { variant: "warning" });
    } else if (res.kind === "Ok") {
      const saved = execMap.value.get(form.catalogItemId);
      if (saved) emit("saved", { ...saved, reviewState: "reviewed" });
      if (!isDirty.value) {
        form.reviewState = "reviewed";
        markClean();
      }
      sdk.window.showToast("Item marcado como revisado.", { variant: "success" });
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    reviewing.value = false;
  }
}

// O SYNAPSE gravou o item enquanto o auditor editava: salvar substitui a versão dele.
const changedUnderneath = computed(() => {
  const saved = execMap.value.get(form.catalogItemId);
  return isDirty.value && !!saved && saved.updatedAt !== form.updatedAt;
});

const pendingReviewCount = computed(() => props.executions.filter((e) => e.reviewState === "pending").length);

const coverageRows = computed(() => {
  const map = new Map<string, { code: string; name: string; total: number; ok: number; fail: number; partial: number; na: number; pending: number }>();
  for (const item of items.value) {
    let row = map.get(item.categoryCode);
    if (!row) {
      row = { code: item.categoryCode, name: item.categoryName, total: 0, ok: 0, fail: 0, partial: 0, na: 0, pending: 0 };
      map.set(item.categoryCode, row);
    }
    row.total++;
    const st = deriveSpreadsheetStatus(execMap.value.get(item.id));
    if (st === "OK") row.ok++;
    else if (st === "NOK") row.fail++;
    else if (st === "Parcial") row.partial++;
    else if (st === "N/A" || st === "OOS") row.na++;
    else row.pending++;
  }
  return Array.from(map.values());
});
</script>

<template>
  <div style="display: flex; flex-direction: column; height: 100%; min-height: 0;">
    <div class="eht-subtabs">
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'checklist' }" @click="subTab = 'checklist'">
        Checklist ({{ items.length }} itens)
      </button>
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'coverage' }" @click="subTab = 'coverage'">
        Cobertura por categoria
      </button>
    </div>

    <!-- SUB-ABA 1: CHECKLIST SPLIT VIEW -->
    <div v-if="subTab === 'checklist'" class="eht-split" style="flex: 1;">
      <div class="eht-pane">
        <div style="padding: 10px; border-bottom: 1px solid rgba(140, 174, 226, 0.2); display: flex; flex-direction: column; gap: 8px;">
          <input v-model="search" class="eht-input" placeholder="Buscar por código ou tema (ex.: ATHZ, IDOR, API)..." />
          <div class="eht-grid-2">
            <select v-model="categoryFilter" class="eht-select">
              <option value="">Todas categorias</option>
              <option v-for="c in categories" :key="c.code" :value="c.code">{{ c.code }} — {{ c.name }}</option>
            </select>
            <select v-model="statusFilter" class="eht-select">
              <option value="">Todas as situações</option>
              <option v-for="st in CHECKLIST_SITUATIONS" :key="st" :value="st">{{ st }}</option>
              <option v-if="hasLegacyPartial" value="Parcial">{{ SITUATION_LABELS.Parcial }}</option>
            </select>
          </div>
          <select v-model="originFilter" class="eht-select" aria-label="Quem preencheu">
            <option value="">Quem preencheu: todos</option>
            <option value="auditor">Você</option>
            <option value="synapse">SYNAPSE</option>
            <option value="pending">SYNAPSE, não revisados ({{ pendingReviewCount }})</option>
          </select>
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer;">
              <input v-model="onlyWithSignals" type="checkbox" /> Só itens com sinais do tráfego
            </label>
            <button class="eht-btn eht-btn--sm" :disabled="loadingSignals" @click="loadSignals">
              {{ loadingSignals ? "Atualizando..." : "Atualizar sinais" }}
            </button>
          </div>
        </div>
        <div class="eht-pane-scroll" style="padding: 0;">
          <button
            v-for="item in filteredItems"
            :key="item.id"
            class="eht-list-item"
            :class="{ 'eht-list-item--active': item.id === selectedId }"
            @click="requestSelect(item.id)"
          >
            <div style="min-width: 0;">
              <div class="eht-mono" style="font-weight: 700;">{{ item.code }}</div>
              <div style="font-size: 12.5px; opacity: 0.9;">{{ item.title }}</div>
              <div v-if="hasSignals(item.code)" class="eht-note" style="margin: 2px 0 0 0; color: #1953D7;">Sinais do tráfego</div>
              <div v-if="execMap.get(item.id)?.agentOrigin === 'synapse'" class="eht-agent-mark">
                <span class="eht-status eht-status--agent">SYNAPSE</span>
                <span v-if="execMap.get(item.id)?.reviewState === 'pending'" class="eht-status eht-status--warn">Não revisado</span>
              </div>
            </div>
            <span class="eht-status" :class="situationClass(situationOf(execMap.get(item.id)))">
              {{ situationOf(execMap.get(item.id)) }}
            </span>
          </button>
        </div>
      </div>

      <div v-if="selectedItem" class="eht-pane">
        <div class="eht-pane-scroll">
          <div class="eht-section-head">
            <div>
              <div class="eht-note" style="margin: 0 0 2px 0;">
                {{ selectedItem.standard }} · {{ selectedItem.categoryName }} ({{ selectedItem.categoryCode }})
              </div>
              <h3 class="eht-section-title" style="font-size: 16px;">
                {{ selectedItem.code }} — {{ selectedItem.title }}
              </h3>
            </div>
          </div>

          <div v-if="pendingSelect" class="eht-section" style="border-color: #F4A800; margin-bottom: 12px;">
            <p class="eht-note" style="margin: 0 0 8px 0;">Há alterações não salvas em {{ pendingCode }}.</p>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button class="eht-btn eht-btn--sm eht-btn--primary" :disabled="saving" @click="saveAndContinue">Salvar e continuar</button>
              <button class="eht-btn eht-btn--sm" @click="discardAndContinue">Descartar alterações</button>
              <button class="eht-btn eht-btn--sm" @click="pendingSelect = null">Continuar editando</button>
            </div>
          </div>

          <p style="font-size: 13px; opacity: 0.88; margin: 0 0 6px 0;">{{ selectedItem.description }}</p>
          <ul v-if="selectedItem.objectives.length > 1" style="font-size: 13px; opacity: 0.88; margin: 0 0 6px 0; padding-left: 18px;">
            <li v-for="(o, i) in selectedItem.objectives.slice(1)" :key="i">{{ o }}</li>
          </ul>
          <p v-if="selectedItem.titleOriginal" class="eht-note" style="margin: 0 0 12px 0;">No guia original: {{ selectedItem.titleOriginal }}</p>
          <div v-if="currentSuggestion && (currentSuggestion.reasons.length > 0 || currentSuggestion.notApplicable)" class="eht-section" style="margin: 0 0 12px 0; border-color: #8CAEE2;">
            <template v-if="currentSuggestion.reasons.length > 0">
              <strong style="display: block; margin-bottom: 4px;">Sinais do tráfego</strong>
              <ul style="margin: 0 0 6px 0; padding-left: 18px; font-size: 13px;">
                <li v-for="r in currentSuggestion.reasons" :key="r">{{ r }}</li>
              </ul>
              <template v-if="currentSuggestion.points.length > 0">
                <div class="eht-label" style="margin-bottom: 2px;">Por onde começar</div>
                <div
                  v-for="pt in showAllPoints ? currentSuggestion.points : currentSuggestion.points.slice(0, 5)"
                  :key="pt"
                  class="eht-mono"
                  style="font-size: 12px; word-break: break-all;"
                >
                  {{ pt }}
                </div>
                <button
                  v-if="currentSuggestion.points.length > 5"
                  class="eht-btn eht-btn--sm"
                  style="margin-top: 4px;"
                  @click="showAllPoints = !showAllPoints"
                >
                  {{ showAllPoints ? "Mostrar menos" : `Mostrar todos (${currentSuggestion.points.length})` }}
                </button>
              </template>
            </template>
            <template v-else-if="currentSuggestion.notApplicable">
              <strong style="display: block; margin-bottom: 4px;">Sugestão de N/A</strong>
              <p style="font-size: 13px; margin: 0 0 6px 0;">{{ currentSuggestion.notApplicable }}</p>
              <button class="eht-btn eht-btn--sm" @click="useNaSuggestion">Usar como N/A</button>
              <span class="eht-note" style="margin-left: 8px;">Preenche a situação e a justificativa. Revise e salve.</span>
            </template>
            <p class="eht-note" style="margin: 6px 0 0 0;">
              Vem da análise do histórico e da leitura de JavaScript. Orienta o teste; a situação continua sendo decisão sua.
            </p>
          </div>

          <div v-if="changedUnderneath" class="eht-section" style="border-color: #F4A800; margin: 0 0 12px 0; padding: 10px 12px;">
            <p class="eht-note" style="margin: 0;">
              Este item mudou enquanto você editava ({{ execMap.get(form.catalogItemId)?.updatedBy || "outro autor" }}). Se salvar, sua versão substitui a gravada.
            </p>
            <button class="eht-btn eht-btn--sm" style="margin-top: 6px;" @click="loadSelectedIntoForm(selectedId)">Descartar minhas alterações e ver a gravada</button>
          </div>

          <AgentReviewNote
            v-if="execMap.get(form.catalogItemId)?.agentOrigin === 'synapse'"
            :updated-at="execMap.get(form.catalogItemId)?.updatedAt ?? ''"
            :pending="execMap.get(form.catalogItemId)?.reviewState === 'pending'"
            :busy="reviewing"
            @review="markCurrentReviewed"
          />

          <p v-if="form.updatedAt" class="eht-note" style="margin: -6px 0 12px 0;">
            Última alteração por {{ form.updatedBy || "autor não declarado" }} em {{ new Date(form.updatedAt).toLocaleString("pt-BR") }}.
          </p>

          <div class="eht-field" style="margin-bottom: 12px; max-width: 280px;">
            <label class="eht-label">Situação</label>
            <select v-model="situation" class="eht-select">
              <option v-for="st in CHECKLIST_SITUATIONS" :key="st" :value="st">{{ st }}</option>
              <option v-if="situation === 'Parcial'" value="Parcial" disabled>{{ SITUATION_LABELS.Parcial }}</option>
            </select>
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">Evidência / Observações (exportado na coluna da planilha)</label>
            <textarea
              v-model="form.evidenceNotes"
              class="eht-textarea"
              placeholder="Descreva o que foi testado, perfis utilizados e achados ou comportamentos observados."
            ></textarea>
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">{{ needsJustification ? "Justificativa (obrigatória em NOK)" : "Justificativa (opcional)" }}</label>
            <input v-model="form.justification" class="eht-input" :placeholder="justificationHint" />
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">{{ needsLimitation ? "Limitação (item marcado como parcial)" : "Limitações (opcional)" }}</label>
            <input v-model="form.limitations" class="eht-input" placeholder="Ex.: massa de dados indisponível, WAF bloqueou payloads..." />
          </div>

          <div v-if="props.evidences.length > 0" class="eht-field" style="margin-bottom: 14px;">
            <label class="eht-label">Evidências vinculadas</label>
            <div style="display: flex; flex-wrap: wrap; gap: 6px;">
              <label
                v-for="ev in props.evidences"
                :key="ev.id"
                style="display: inline-flex; align-items: center; gap: 5px; font-size: 12px; padding: 4px 8px; border: 1px solid rgba(140,174,226,0.3); border-radius: 6px; cursor: pointer;"
              >
                <input
                  type="checkbox"
                  :checked="form.linkedEvidenceIds.includes(ev.id)"
                  @change="toggleEvidenceLink(ev.id)"
                />
                {{ ev.title }}
              </label>
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
            <button class="eht-btn" @click="emit('createFindingFromTest', selectedItem)">
              Registrar vulnerabilidade para este teste
            </button>
            <button class="eht-btn eht-btn--primary" :disabled="saving" @click="saveCurrent">
              {{ saving ? "Salvando..." : isDirty ? "Salvar item (alterado)" : "Salvar item" }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- SUB-ABA 2: COBERTURA DERIVADA -->
    <div v-else class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Matriz de cobertura derivada da checklist</h3>
      </div>
      <p class="eht-note" style="margin-top: 0; margin-bottom: 12px;">
        Resumo calculado automaticamente a partir dos itens preenchidos. A cobertura representa apenas o escopo e os fluxos conhecidos durante o trabalho.
      </p>
      <table class="eht-table">
        <thead>
          <tr>
            <th>Categoria</th>
            <th style="width: 72px;">Total</th>
            <th style="width: 72px;">OK</th>
            <th style="width: 72px;">NOK</th>
            <th v-if="hasLegacyPartial" style="width: 76px;">Parcial</th>
            <th style="width: 88px;">N/A · OOS</th>
            <th style="width: 86px;">Pendente</th>
            <th style="width: 110px;">Andamento</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in coverageRows" :key="row.code">
            <td><strong>{{ row.code }}</strong> — {{ row.name }}</td>
            <td>{{ row.total }}</td>
            <td>{{ row.ok }}</td>
            <td :style="row.fail > 0 ? 'font-weight: 700;' : ''">{{ row.fail }}</td>
            <td v-if="hasLegacyPartial">{{ row.partial }}</td>
            <td>{{ row.na }}</td>
            <td>{{ row.pending }}</td>
            <td>{{ Math.round(((row.total - row.pending) / row.total) * 100) }}%</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
