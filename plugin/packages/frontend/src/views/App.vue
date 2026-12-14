<script setup lang="ts">
import { computed, KeepAlive, onMounted, onUnmounted, ref } from "vue";
import {
  catalogItemsFor,
  deriveSpreadsheetStatus,
  type CatalogItem,
  type ChecklistExecution,
  type ChecklistKind,
  type Engagement,
  type FindingSeed,
  type WorkspaceSnapshot,
} from "@eht/shared";
import TabChecklist from "../components/TabChecklist.vue";
import TabEngagement from "../components/TabEngagement.vue";
import TabExport from "../components/TabExport.vue";
import TabFindings from "../components/TabFindings.vue";
import TabIntelligence from "../components/TabIntelligence.vue";
import TabSurfaceQueue from "../components/TabSurfaceQueue.vue";
import TabSynapse from "../components/TabSynapse.vue";
import { useSDK } from "../plugins/sdk.ts";

type ActiveTab = "engagement" | "intelligence" | "surface" | "checklist" | "findings" | "export" | "synapse";

const sdk = useSDK();
const activeTab = ref<ActiveTab>("engagement");
const engagementDirty = ref(false);
const snapshot = ref<WorkspaceSnapshot | null>(null);
const loading = ref(true);
const findingSeed = ref<FindingSeed | null>(null);

async function loadWorkspace(): Promise<void> {
  loading.value = true;
  try {
    const res = await sdk.backend.getWorkspace();
    if (res.kind === "Ok") {
      snapshot.value = res.value;
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    loading.value = false;
  }
}

const engagementChecklists = computed<ChecklistKind[]>(() => snapshot.value?.engagement?.checklists ?? ["web", "api"]);
const checklistItems = computed(() => catalogItemsFor(engagementChecklists.value));
const evaluatedChecklistCount = computed(() => {
  if (!snapshot.value) return 0;
  const ids = new Set(checklistItems.value.map((i) => i.id));
  return snapshot.value.executions.filter((ex) => ids.has(ex.catalogItemId) && deriveSpreadsheetStatus(ex) !== "Pendente").length;
});

const activeFindingsCount = computed(() => {
  if (!snapshot.value) return 0;
  return snapshot.value.findings.filter((f) => f.status !== "Falso positivo" && f.status !== "Rejeitada").length;
});

const functionalEndpointsCount = computed(() => {
  if (!snapshot.value) return 0;
  return snapshot.value.endpoints.filter((e) => !e.isStaticNoise && e.scopeClass !== "excluded").length;
});

const profileNames = computed(() =>
  (snapshot.value?.engagement?.profiles ?? []).map((p) => p.role.trim()).filter(Boolean),
);

const pendingReviewCount = computed(() => {
  if (!snapshot.value) return 0;
  return (
    snapshot.value.executions.filter((e) => e.reviewState === "pending").length +
    snapshot.value.findings.filter((f) => f.reviewState === "pending").length
  );
});

function onEngagementSaved(eng: Engagement): void {
  if (snapshot.value) snapshot.value.engagement = eng;
}

function onChecklistSaved(exec: ChecklistExecution): void {
  if (!snapshot.value) return;
  const idx = snapshot.value.executions.findIndex((e) => e.catalogItemId === exec.catalogItemId);
  if (idx >= 0) snapshot.value.executions[idx] = exec;
  else snapshot.value.executions.push(exec);
}

function onCreateFindingFromTest(item: CatalogItem): void {
  findingSeed.value = { title: `${item.code}: ${item.title}`, testId: item.id };
  activeTab.value = "findings";
}

function onCreateFinding(seed: FindingSeed): void {
  findingSeed.value = seed;
  activeTab.value = "findings";
}

function onAuditorSaved(name: string): void {
  if (snapshot.value) snapshot.value.auditorName = name;
}

function onImported(snap: WorkspaceSnapshot): void {
  snapshot.value = snap;
}

let stopProj: (() => void) | undefined;
let stopUpd: (() => void) | undefined;

onMounted(async () => {
  await loadWorkspace();
  stopProj = sdk.backend.onEvent("eht:project-changed", async () => {
    await loadWorkspace();
  }).stop;
  stopUpd = sdk.backend.onEvent("eht:workspace-updated", async () => {
    await loadWorkspace();
  }).stop;
});

onUnmounted(() => {
  stopProj?.();
  stopUpd?.();
});
</script>

<template>
  <div style="display: flex; flex-direction: column; height: 100%; width: 100%;">
    <header class="eht-topbar">
      <div class="eht-title-row">
        <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
          <svg
            viewBox="0 0 24 24"
            width="28"
            height="28"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            role="img"
            aria-label="EHT Workbench"
            style="flex: none; color: var(--eht-atlantic);"
          >
            <polygon points="12 2.4 20.31 7.2 20.31 16.8 12 21.6 3.69 16.8 3.69 7.2" />
            <polygon points="12 2.4 20.31 7.2 12 12 3.69 7.2" fill="currentColor" />
            <path d="M12 12L12 21.6" />
          </svg>
          <div style="min-width: 0;">
          <h1 class="eht-title">
            {{ snapshot?.engagement?.workName || "EHT Workbench" }}
          </h1>
          <p class="eht-subtitle">
            <span v-if="snapshot?.activeProjectName">Projeto Caido: {{ snapshot.activeProjectName }}</span>
            <span v-else>Nenhum projeto selecionado no Caido</span>
            <span v-if="snapshot?.engagement?.systemName"> · {{ snapshot.engagement.systemName }}</span>
          </p>
          </div>
        </div>

        <div v-if="snapshot?.activeProjectId" class="eht-metrics">
          <span class="eht-metric"><strong>{{ evaluatedChecklistCount }}</strong> de {{ checklistItems.length }} itens avaliados</span>
          <span class="eht-metric"><strong>{{ functionalEndpointsCount }}</strong> endpoints</span>
          <span class="eht-metric"><strong>{{ activeFindingsCount }}</strong> {{ activeFindingsCount === 1 ? "vulnerabilidade" : "vulnerabilidades" }}</span>
          <button class="eht-btn eht-btn--primary eht-btn--sm" @click="activeTab = 'export'">Exportar</button>
        </div>
      </div>

      <nav class="eht-tabs">
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'engagement' }" @click="activeTab = 'engagement'">
          Alvo e escopo
        </button>
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'surface' }" @click="activeTab = 'surface'">
          Endpoints e fila
        </button>
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'checklist' }" @click="activeTab = 'checklist'">
          Checklist OWASP
        </button>
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'findings' }" @click="activeTab = 'findings'">
          Vulnerabilidades
        </button>
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'export' }" @click="activeTab = 'export'">
          Exportar
        </button>
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'intelligence' }" @click="activeTab = 'intelligence'">
          Inteligência
        </button>
        <button class="eht-tab" :class="{ 'eht-tab--active': activeTab === 'synapse' }" @click="activeTab = 'synapse'">
          SYNAPSE<template v-if="pendingReviewCount > 0"> ({{ pendingReviewCount }} {{ pendingReviewCount === 1 ? "não revisado" : "não revisados" }})</template>
        </button>
      </nav>
    </header>

    <main class="eht-body">
      <div v-if="loading && !snapshot" class="eht-note">Carregando dados do trabalho…</div>

      <div v-else-if="!snapshot || !snapshot.activeProjectId || !snapshot.engagement" class="eht-section">
        <h3 class="eht-section-title" style="margin-bottom: 6px;">Selecione um projeto no Caido</h3>
        <p class="eht-note" style="margin: 0;">
          Abra ou crie um projeto no menu lateral do Caido para vincular o cadastro do alvo, a checklist OWASP e as evidências deste trabalho.
        </p>
      </div>

      <div v-else :key="snapshot.activeProjectId" style="display: contents;">
        <!-- KeepAlive mantém o rascunho de cada aba ao trocar de aba; a chave por projeto descarta tudo ao trocar de projeto. -->
        <KeepAlive>
          <TabEngagement
            v-if="activeTab === 'engagement'"
            :engagement="snapshot.engagement"
            :auditor-name="snapshot.auditorName"
            @saved="onEngagementSaved"
            @auditor-saved="onAuditorSaved"
            @dirty="(v: boolean) => (engagementDirty = v)"
          />

          <TabIntelligence v-else-if="activeTab === 'intelligence'" />

          <TabSurfaceQueue
            v-else-if="activeTab === 'surface'"
            :endpoints="snapshot.endpoints"
            :queue="snapshot.queue"
            :evidences="snapshot.evidences"
            :profile-names="profileNames"
            :sync-status="snapshot.syncStatus"
            :findings="snapshot.findings"
            :engagement-dirty="engagementDirty"
            @refresh="loadWorkspace"
            @create-finding="onCreateFinding"
          />

          <TabChecklist
            v-else-if="activeTab === 'checklist'"
            :executions="snapshot.executions"
            :evidences="snapshot.evidences"
            :checklists="engagementChecklists"
            @saved="onChecklistSaved"
            @create-finding-from-test="onCreateFindingFromTest"
          />

          <TabFindings
            v-else-if="activeTab === 'findings'"
            :project-id="snapshot.activeProjectId"
            :findings="snapshot.findings"
            :evidences="snapshot.evidences"
            :endpoints="snapshot.endpoints"
            :draft-seed="findingSeed"
            @refresh="loadWorkspace"
            @clear-seed="findingSeed = null"
          />

          <TabSynapse v-else-if="activeTab === 'synapse'" :snapshot="snapshot" @refresh="loadWorkspace" />

          <TabExport
            v-else-if="activeTab === 'export'"
            :snapshot="snapshot"
            @imported="onImported"
            @engagement-saved="onEngagementSaved"
          />
        </KeepAlive>
      </div>
    </main>
  </div>
</template>
