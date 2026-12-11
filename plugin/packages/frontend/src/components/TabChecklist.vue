<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import {
  DEFAULT_CATALOG,
  deriveSpreadsheetStatus,
  type CatalogItem,
  type ChecklistExecution,
  type EvidenceRecord,
} from "@eht/shared";
import { useDirty } from "../composables/useDirty.ts";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  executions: ChecklistExecution[];
  evidences: EvidenceRecord[];
}>();

const emit = defineEmits<{
  saved: [exec: ChecklistExecution];
  createFindingFromTest: [item: CatalogItem];
}>();

const sdk = useSDK();
const subTab = ref<"checklist" | "coverage">("checklist");
const search = ref("");
const categoryFilter = ref("");
const statusFilter = ref("");
const selectedId = ref<string>(DEFAULT_CATALOG.items[0]?.id ?? "");
const saving = ref(false);

const execMap = computed(() => {
  const m = new Map<string, ChecklistExecution>();
  for (const ex of props.executions) m.set(ex.catalogItemId, ex);
  return m;
});

const categories = computed(() => {
  const seen = new Map<string, string>();
  for (const item of DEFAULT_CATALOG.items) {
    if (!seen.has(item.categoryCode)) seen.set(item.categoryCode, item.categoryName);
  }
  return Array.from(seen.entries()).map(([code, name]) => ({ code, name }));
});

const filteredItems = computed(() => {
  const q = search.value.trim().toLowerCase();
  return DEFAULT_CATALOG.items.filter((item) => {
    if (categoryFilter.value && item.categoryCode !== categoryFilter.value) return false;
    const st = deriveSpreadsheetStatus(execMap.value.get(item.id));
    if (statusFilter.value && st !== statusFilter.value) return false;
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });
});

const selectedItem = computed<CatalogItem | undefined>(() =>
  DEFAULT_CATALOG.items.find((i) => i.id === selectedId.value),
);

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

const pendingCode = computed(() => DEFAULT_CATALOG.items.find((i) => i.id === selectedId.value)?.code ?? "este item");

const derivedStatus = computed(() => deriveSpreadsheetStatus(form));

function statusBadgeClass(st: string): string {
  if (st === "Ok") return "eht-badge--ok";
  if (st === "Falha") return "eht-badge--fail";
  if (st === "Parcial") return "eht-badge--parcial";
  return "eht-badge--neutral";
}

function applyQuickPreset(preset: "Ok" | "Falha" | "N/A" | "OOS"): void {
  if (preset === "Ok") {
    form.applicability = "applicable";
    form.executionStatus = "completed";
    form.outcome = "no_issue_observed";
  } else if (preset === "Falha") {
    form.applicability = "applicable";
    form.executionStatus = "completed";
    form.outcome = "issue_found";
  } else if (preset === "N/A") {
    form.applicability = "not_applicable";
    form.executionStatus = "completed";
    form.outcome = "none";
  } else {
    form.applicability = "out_of_scope";
    form.executionStatus = "completed";
    form.outcome = "none";
  }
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

const coverageRows = computed(() => {
  const map = new Map<string, { code: string; name: string; total: number; ok: number; fail: number; partial: number; na: number; pending: number }>();
  for (const item of DEFAULT_CATALOG.items) {
    let row = map.get(item.categoryCode);
    if (!row) {
      row = { code: item.categoryCode, name: item.categoryName, total: 0, ok: 0, fail: 0, partial: 0, na: 0, pending: 0 };
      map.set(item.categoryCode, row);
    }
    row.total++;
    const st = deriveSpreadsheetStatus(execMap.value.get(item.id));
    if (st === "Ok") row.ok++;
    else if (st === "Falha") row.fail++;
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
        Checklist OWASP ({{ DEFAULT_CATALOG.items.length }} cenários)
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
              <option value="">Todos os status</option>
              <option value="Pendente">Pendente</option>
              <option value="Ok">Ok</option>
              <option value="Falha">Falha</option>
              <option value="Parcial">Parcial</option>
              <option value="N/A">N/A</option>
              <option value="OOS">OOS</option>
            </select>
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
            </div>
            <span class="eht-badge" :class="statusBadgeClass(deriveSpreadsheetStatus(execMap.get(item.id)))">
              {{ deriveSpreadsheetStatus(execMap.get(item.id)) }}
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
            <span class="eht-badge" :class="statusBadgeClass(derivedStatus)">
              Planilha: {{ derivedStatus }}
            </span>
          </div>

          <div v-if="pendingSelect" class="eht-section" style="border-color: #F4A800; margin-bottom: 12px;">
            <p class="eht-note" style="margin: 0 0 8px 0;">Há alterações não salvas em {{ pendingCode }}.</p>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button class="eht-btn eht-btn--sm eht-btn--primary" :disabled="saving" @click="saveAndContinue">Salvar e continuar</button>
              <button class="eht-btn eht-btn--sm" @click="discardAndContinue">Descartar alterações</button>
              <button class="eht-btn eht-btn--sm" @click="pendingSelect = null">Continuar editando</button>
            </div>
          </div>

          <p style="font-size: 13px; opacity: 0.88; margin: 0 0 12px 0;">{{ selectedItem.description }}</p>
          <p v-if="form.updatedAt" class="eht-note" style="margin: -6px 0 12px 0;">
            Última alteração por {{ form.updatedBy || "autor não declarado" }} em {{ new Date(form.updatedAt).toLocaleString("pt-BR") }}.
          </p>

          <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; align-items: center;">
            <span class="eht-label" style="margin-right: 4px;">Marcação rápida:</span>
            <button class="eht-btn eht-btn--sm" @click="applyQuickPreset('Ok')">Marcar como Ok</button>
            <button class="eht-btn eht-btn--sm" @click="applyQuickPreset('Falha')">Marcar como Falha</button>
            <button class="eht-btn eht-btn--sm" @click="applyQuickPreset('N/A')">Marcar como N/A</button>
            <button class="eht-btn eht-btn--sm" @click="applyQuickPreset('OOS')">Marcar como OOS</button>
          </div>

          <div class="eht-grid-3" style="margin-bottom: 12px;">
            <div class="eht-field">
              <label class="eht-label">Aplicabilidade</label>
              <select v-model="form.applicability" class="eht-select">
                <option value="to_evaluate">A avaliar</option>
                <option value="applicable">Aplicável</option>
                <option value="not_applicable">Não aplicável (N/A)</option>
                <option value="out_of_scope">Fora de escopo (OOS)</option>
              </select>
            </div>
            <div class="eht-field">
              <label class="eht-label">Execução</label>
              <select v-model="form.executionStatus" class="eht-select">
                <option value="not_started">Não iniciado</option>
                <option value="in_progress">Em andamento</option>
                <option value="partial">Parcial</option>
                <option value="completed">Concluído</option>
                <option value="blocked">Bloqueado</option>
              </select>
            </div>
            <div class="eht-field">
              <label class="eht-label">Resultado</label>
              <select v-model="form.outcome" class="eht-select">
                <option value="none">Sem veredito</option>
                <option value="no_issue_observed">Sem falha observada</option>
                <option value="issue_found">Falha identificada</option>
                <option value="inconclusive">Inconclusivo</option>
              </select>
            </div>
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">Evidência / Observações (exportado na coluna da planilha)</label>
            <textarea
              v-model="form.evidenceNotes"
              class="eht-textarea"
              placeholder="Descreva o que foi testado, perfis utilizados e achados ou comportamentos observados."
            ></textarea>
          </div>

          <div
            v-if="form.applicability === 'not_applicable' || form.applicability === 'out_of_scope'"
            class="eht-field"
            style="margin-bottom: 12px;"
          >
            <label class="eht-label">Justificativa obrigatória para N/A ou OOS</label>
            <input v-model="form.justification" class="eht-input" placeholder="Explique por que o cenário não se aplica ou está fora do escopo." />
          </div>

          <div class="eht-field" style="margin-bottom: 12px;">
            <label class="eht-label">Limitações ou bloqueios (opcional)</label>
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
            <th style="width: 72px;">Ok</th>
            <th style="width: 72px;">Falha</th>
            <th style="width: 76px;">Parcial</th>
            <th style="width: 88px;">N/A · OOS</th>
            <th style="width: 86px;">Pendente</th>
            <th style="width: 110px;">Andamento</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in coverageRows" :key="row.code">
            <td><strong>{{ row.code }}</strong> — {{ row.name }}</td>
            <td>{{ row.total }}</td>
            <td><span v-if="row.ok > 0" class="eht-badge eht-badge--ok">{{ row.ok }}</span><span v-else>0</span></td>
            <td><span v-if="row.fail > 0" class="eht-badge eht-badge--fail">{{ row.fail }}</span><span v-else>0</span></td>
            <td>{{ row.partial }}</td>
            <td>{{ row.na }}</td>
            <td>{{ row.pending }}</td>
            <td>{{ Math.round(((row.total - row.pending) / row.total) * 100) }}%</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
