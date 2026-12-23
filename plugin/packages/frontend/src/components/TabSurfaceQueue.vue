<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type {
  EndpointRecord,
  EvidenceRecord,
  FindingRecord,
  FindingSeed,
  QueueStatus,
  RequestQueueItem,
  ScopeClass,
  SyncStatus,
} from "@eht/shared";
import {
  ENDPOINT_TEST_LABELS,
  endpointCoverage,
  extractOpenApiOperations,
  parseHostInput,
  resolveHostInput,
  type EndpointTestStatus,
  type OpenApiExtraction,
  qtd,
} from "@eht/shared";
import { parse as parseYaml } from "yaml";
import { openEvidencePreview } from "../plugins/evidenceDialog.ts";
import { markEvidenceInHistory, setMarkEvidenceInHistory } from "../plugins/caidoSync.ts";
import { openInReplay } from "../plugins/replay.ts";
import HttpPairView from "./HttpPairView.vue";
import JsAnalysisPanel from "./JsAnalysisPanel.vue";
import HistoryAnalysisPanel from "./HistoryAnalysisPanel.vue";
import { useSDK } from "../plugins/sdk.ts";
import { useConfirmClick } from "../composables/useConfirmClick.ts";

const props = defineProps<{
  endpoints: EndpointRecord[];
  queue: RequestQueueItem[];
  evidences: EvidenceRecord[];
  profileNames: string[];
  syncStatus: SyncStatus | null;
  findings: FindingRecord[];
  engagementDirty?: boolean;
}>();

const emit = defineEmits<{
  refresh: [];
  createFinding: [seed: FindingSeed];
}>();

const sdk = useSDK();
const { confirmClick, isPending } = useConfirmClick();
const subTab = ref<"endpoints" | "queue" | "evidences" | "javascript" | "history">("endpoints");
const syncing = ref(false);
const search = ref("");
const hostFilter = ref("");
const scopeFilter = ref<"" | ScopeClass>("");
const hideStatic = ref(true);
const originFilter = ref<"" | EndpointRecord["originSource"]>("");
const testFilter = ref<"" | EndpointTestStatus>("");

const ORIGIN_LABELS: Record<EndpointRecord["originSource"], string> = {
  history: "Histórico",
  manual: "Manual",
  openapi: "OpenAPI",
  javascript: "JavaScript",
};

// Importação de OpenAPI/Swagger: lê o arquivo aqui no navegador, mostra o resumo e só grava após confirmação.
const openApi = ref<{ fileName: string; data: OpenApiExtraction } | null>(null);
const openApiHost = ref("");
const importingOpenApi = ref(false);

async function onOpenApiFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    sdk.window.showToast("Arquivo grande demais para uma especificação (limite de 20 MB).", { variant: "error" });
    return;
  }
  try {
    const text = await file.text();
    let doc: unknown;
    try {
      doc = JSON.parse(text);
    } catch {
      doc = parseYaml(text, { maxAliasCount: 100 });
    }
    const data = extractOpenApiOperations(doc);
    if (data.operations.length === 0) {
      sdk.window.showToast("A especificação não tem operações para incluir.", { variant: "warning" });
      return;
    }
    openApi.value = { fileName: file.name, data };
    openApiHost.value = "";
  } catch (e) {
    sdk.window.showToast(`Não foi possível ler a especificação: ${e instanceof Error ? e.message : String(e)}`, { variant: "error" });
  }
}

const openApiNeedsHost = computed(() => openApi.value?.data.operations.some((o) => !o.host) ?? false);

async function confirmOpenApiImport(): Promise<void> {
  const spec = openApi.value;
  if (!spec) return;
  const typed = parseHostInput(openApiHost.value);
  const fallback = typed.host ? resolveHostInput(typed, props.endpoints) : null;
  if (openApiNeedsHost.value && !fallback) {
    sdk.window.showToast("Informe o host para as rotas sem servidor definido na especificação.", { variant: "warning" });
    return;
  }
  const endpoints = spec.data.operations.map((o) => ({
    method: o.method,
    scheme: o.host ? o.scheme : (fallback?.scheme ?? "https"),
    host: o.host || (fallback?.host ?? ""),
    port: o.host ? o.port : (fallback?.port ?? 443),
    path: o.path,
  }));
  importingOpenApi.value = true;
  try {
    const res = await sdk.backend.importEndpointsBatch({ source: "openapi", endpoints });
    if (res.kind === "Ok") {
      const v = res.value;
      const scopeNote = v.authorizedByScope > 0 ? ` ${qtd(v.authorizedByScope, "ficou", "ficaram")} como Autorizado pelo escopo declarado.` : "";
      sdk.window.showToast(
        `${qtd(v.added, "endpoint novo incluído", "endpoints novos incluídos")} a partir de ${spec.fileName}. ${qtd(v.alreadyKnown, "já estava", "já estavam")} no inventário.${scopeNote}`,
        { variant: "success" },
      );
      openApi.value = null;
      originFilter.value = "openapi";
      emit("refresh");
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    importingOpenApi.value = false;
  }
}

// "auto": o backend decide pelo escopo declarado no cadastro do alvo (Autorizado ou Pendente).
const manualEp = reactive({ method: "GET", host: "", path: "/", scopeClass: "auto" as ScopeClass | "auto" });
const manualEv = reactive({ title: "", caption: "", profileName: "", rawText: "" });
const showManualEv = ref(false);

const uniqueHosts = computed(() => Array.from(new Set(props.endpoints.map((e) => e.host))).sort());

const filteredEndpoints = computed(() => {
  // Quem cola uma URL na busca espera achar o host e o caminho, sem o protocolo.
  const q = search.value.trim().toLowerCase().replace(/^https?:\/\//, "");
  return props.endpoints.filter((ep) => {
    if (hideStatic.value && ep.isStaticNoise) return false;
    if (hostFilter.value && ep.host !== hostFilter.value) return false;
    if (scopeFilter.value && ep.scopeClass !== scopeFilter.value) return false;
    if (originFilter.value && ep.originSource !== originFilter.value) return false;
    if (testFilter.value && ep.testStatus !== testFilter.value) return false;
    if (!q) return true;
    return (
      ep.normalizedPath.toLowerCase().includes(q) ||
      ep.host.toLowerCase().includes(q) ||
      `${ep.host}${ep.normalizedPath}`.toLowerCase().includes(q) ||
      ep.method.toLowerCase().includes(q) ||
      ep.operationDiscriminator.toLowerCase().includes(q)
    );
  });
});

const coverageText = computed(() => {
  const st = props.syncStatus;
  if (!st) return "O histórico do Caido ainda não foi lido neste projeto.";
  const when = new Date(st.lastSyncedAt).toLocaleString("pt-BR");
  const state = st.historyComplete
    ? "leitura chegou ao fim do histórico"
    : "ainda há requisições a ler; clique em Sincronizar histórico para continuar de onde parou";
  return `${qtd(st.requestsScannedTotal, "requisição lida", "requisições lidas")}, ${state}. Última leitura em ${when}.`;
});

async function syncHistory(restart = false): Promise<void> {
  syncing.value = true;
  try {
    const res = await sdk.backend.syncSurfaceFromHistory({ maxPages: 10, restart });
    if (res.kind === "Ok") {
      const v = res.value;
      const tail = v.historyComplete ? "Histórico lido até o fim." : "Ainda há requisições a ler; sincronize de novo para continuar.";
      const scopeNote =
        v.declaredHosts === 0
          ? " Nenhum host salvo em Alvo e escopo: os endpoints ficam como Pendente."
          : v.authorizedByScope > 0
            ? ` ${qtd(v.authorizedByScope, "endpoint ficou", "endpoints ficaram")} como Autorizado pelo escopo declarado.`
            : "";
      sdk.window.showToast(
        `${qtd(v.requestsScanned, "requisição lida", "requisições lidas")} nesta rodada. ${qtd(v.endpointsTotal, "endpoint", "endpoints")} no inventário, ${qtd(v.newEndpoints, "novo", "novos")}.${scopeNote} ${tail}`,
        { variant: "success" },
      );
      emit("refresh");
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    syncing.value = false;
  }
}

async function addEndpoint(): Promise<void> {
  const res = await sdk.backend.addManualEndpoint({
    method: manualEp.method,
    host: manualEp.host,
    path: manualEp.path,
    scopeClass: manualEp.scopeClass === "auto" ? undefined : manualEp.scopeClass,
  });
  if (res.kind === "Ok") {
    manualEp.host = "";
    manualEp.path = "/";
    sdk.window.showToast("Endpoint adicionado ao inventário.", { variant: "success" });
    emit("refresh");
  } else {
    sdk.window.showToast(res.error, { variant: "error" });
  }
}

const coverage = computed(() => endpointCoverage(props.endpoints));

async function changeTestStatus(ep: EndpointRecord, next: EndpointTestStatus): Promise<void> {
  const res = await sdk.backend.updateEndpointTestStatus(ep.id, next);
  if (res.kind === "Ok") emit("refresh");
  else sdk.window.showToast(res.error, { variant: "error" });
}

async function changeScope(ep: EndpointRecord, nextScope: ScopeClass): Promise<void> {
  const res = await sdk.backend.updateEndpointScope(ep.id, nextScope);
  if (res.kind === "Ok") emit("refresh");
}

async function removeEndpoint(id: string): Promise<void> {
  const res = await sdk.backend.deleteEndpoint(id);
  if (res.kind === "Ok") emit("refresh");
}

function captureFromQueue(item: RequestQueueItem): void {
  openEvidencePreview(
    sdk,
    {
      mode: "request",
      requestId: item.caidoRequestId,
      title: `${item.method} ${item.host}${item.path}`,
      caption: item.id === selectedQueueId.value ? queueForm.notes : item.notes,
      profileName: item.id === selectedQueueId.value ? queueForm.profileName : item.profileName,
    },
    () => emit("refresh"),
  );
}

async function removeQueueRow(id: string): Promise<void> {
  const res = await sdk.backend.deleteQueueItem(id);
  if (res.kind === "Ok") {
    if (selectedQueueId.value === id) selectedQueueId.value = "";
    emit("refresh");
  }
}

// Fila: clicar numa requisição abre o conteúdo sanitizado ao lado, com as ações.
const selectedQueueId = ref("");
const selectedQueue = computed(() => props.queue.find((q) => q.id === selectedQueueId.value) ?? null);
// Cópia local das anotações: recargas ao fundo (por exemplo, a leitura de JavaScript)
// trocam a lista da fila, mas não apagam o que o auditor está digitando.
const queueForm = reactive({ profileName: "", queueStatus: "queued" as QueueStatus, notes: "" });
const queueFormBaseline = ref("");
const queueFormDirty = computed(() => JSON.stringify(queueForm) !== queueFormBaseline.value);
function loadQueueForm(item: RequestQueueItem): void {
  queueForm.profileName = item.profileName;
  queueForm.queueStatus = item.queueStatus as QueueStatus;
  queueForm.notes = item.notes;
  queueFormBaseline.value = JSON.stringify(queueForm);
}
const viewer = reactive({ loading: false, error: "", text: "", redactions: 0, truncated: false });

async function openQueueItem(item: RequestQueueItem): Promise<void> {
  if (item.id !== selectedQueueId.value && queueFormDirty.value && selectedQueue.value) {
    await saveQueueForm(selectedQueue.value);
  }
  selectedQueueId.value = item.id;
  loadQueueForm(item);
  viewer.loading = true;
  viewer.error = "";
  viewer.text = "";
  const res = await sdk.backend.previewEvidenceFromRequest(item.caidoRequestId);
  if (selectedQueueId.value !== item.id) return; // outro item foi aberto enquanto carregava
  if (res.kind === "Ok") {
    viewer.text = res.value.sanitizedText;
    viewer.redactions = res.value.redactionsCount;
    viewer.truncated = res.value.truncated;
  } else {
    viewer.error = res.error;
  }
  viewer.loading = false;
}

function requestLabel(item: RequestQueueItem): string {
  return `${item.method} ${item.host}${item.path}`;
}

function evidencesOfRequest(requestId: string): EvidenceRecord[] {
  // Evidência em cadeia aparece em cada requisição que faz parte dela.
  return props.evidences.filter((e) => e.caidoRequestId === requestId || (e.caidoRequestIds ?? []).includes(requestId));
}

async function saveQueueForm(item: RequestQueueItem): Promise<void> {
  const res = await sdk.backend.updateQueueItem({
    id: item.id,
    queueStatus: queueForm.queueStatus,
    profileName: queueForm.profileName,
    notes: queueForm.notes,
  });
  if (res.kind === "Ok") {
    queueFormBaseline.value = JSON.stringify(queueForm);
    sdk.window.showToast("Anotações da fila salvas.", { variant: "success" });
    emit("refresh");
  } else {
    sdk.window.showToast(res.error, { variant: "error" });
  }
}

async function markAnalyzed(item: RequestQueueItem): Promise<void> {
  if (item.id === selectedQueueId.value) {
    queueForm.queueStatus = "analyzed";
    await saveQueueForm(item);
    return;
  }
  await sdk.backend.updateQueueItem({ id: item.id, queueStatus: "analyzed", profileName: item.profileName, notes: item.notes });
  emit("refresh");
}

// Captura a evidência pela prévia e, ao salvar, abre uma vulnerabilidade nova já vinculada a ela.
function createFindingFromQueue(item: RequestQueueItem): void {
  openEvidencePreview(
    sdk,
    {
      mode: "request",
      requestId: item.caidoRequestId,
      title: requestLabel(item),
      caption: queueForm.notes,
      profileName: queueForm.profileName,
    },
    (ev) => {
      const notes = queueForm.notes.trim();
      void markAnalyzed(item);
      emit("createFinding", {
        title: notes || requestLabel(item),
        evidenceIds: [ev.id],
        affectedAssets: requestLabel(item),
        analystNote: notes,
      });
    },
  );
}

// Evidências: vínculo com vulnerabilidades, para a evidência sair no relatório.
function findingsLinkedTo(evId: string): FindingRecord[] {
  return props.findings.filter((f) => f.linkedEvidenceIds.includes(evId));
}

function findingLabel(f: FindingRecord): string {
  return `${f.auditIssueRef ? `${f.auditIssueRef} · ` : ""}${f.title || "Sem título"}`;
}

async function setLink(evId: string, findingId: string, linked: boolean): Promise<void> {
  if (!findingId) return;
  const res = await sdk.backend.linkEvidenceToFinding(evId, findingId, linked);
  if (res.kind === "Ok") {
    sdk.window.showToast(linked ? "Evidência vinculada à vulnerabilidade." : "Vínculo removido.", { variant: "success" });
    emit("refresh");
  } else {
    sdk.window.showToast(res.error, { variant: "error" });
  }
}

function onLinkSelect(evId: string, event: Event): void {
  const sel = event.target as HTMLSelectElement;
  const findingId = sel.value;
  sel.value = "";
  void setLink(evId, findingId, true);
}

function createFindingFromEvidence(ev: EvidenceRecord): void {
  emit("createFinding", {
    title: ev.caption.trim() || ev.title,
    evidenceIds: [ev.id],
    affectedAssets: ev.originType === "caido_http" ? ev.title : "",
  });
}

function saveManualEvidence(): void {
  if (!manualEv.title.trim() || !manualEv.rawText.trim()) {
    sdk.window.showToast("Informe o título e o conteúdo da evidência.", { variant: "warning" });
    return;
  }
  openEvidencePreview(
    sdk,
    {
      mode: "manual",
      title: manualEv.title,
      caption: manualEv.caption,
      profileName: manualEv.profileName,
      rawText: manualEv.rawText,
    },
    () => {
      manualEv.title = "";
      manualEv.caption = "";
      manualEv.rawText = "";
      showManualEv.value = false;
      emit("refresh");
    },
  );
}

const markHistory = ref(markEvidenceInHistory(sdk));
async function toggleMarkHistory(on: boolean): Promise<void> {
  markHistory.value = on;
  await setMarkEvidenceInHistory(sdk, on);
}

// Copia só o texto sanitizado, com título e legenda, para colar num chamado ou e-mail.
async function copyEvidence(ev: EvidenceRecord): Promise<void> {
  const head = [ev.title, ev.caption].filter((x) => x.trim()).join("\n");
  try {
    await navigator.clipboard.writeText(`${head}\n\n${ev.sanitizedText}`);
    sdk.window.showToast("Evidência sanitizada copiada.", { variant: "success" });
  } catch (e) {
    sdk.window.showToast(`Não foi possível copiar: ${String(e)}`, { variant: "error" });
  }
}

async function removeEvidence(id: string): Promise<void> {
  const res = await sdk.backend.deleteEvidence(id);
  if (res.kind === "Ok") emit("refresh");
  else sdk.window.showToast(res.error, { variant: "error" });
}
</script>

<template>
  <div>
    <div class="eht-subtabs">
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'endpoints' }" @click="subTab = 'endpoints'">
        Endpoints ({{ filteredEndpoints.length }})
      </button>
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'queue' }" @click="subTab = 'queue'">
        Fila de análise ({{ props.queue.length }})
      </button>
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'evidences' }" @click="subTab = 'evidences'">
        Evidências sanitizadas ({{ props.evidences.length }})
      </button>
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'javascript' }" @click="subTab = 'javascript'">
        JavaScript
      </button>
      <button class="eht-subtab" :class="{ 'eht-subtab--active': subTab === 'history' }" @click="subTab = 'history'">
        Análise do histórico
      </button>
    </div>

    <!-- SUB-ABA 1: ENDPOINTS -->
    <div v-if="subTab === 'endpoints'">
      <div class="eht-section">
        <div class="eht-section-head">
          <div>
            <h3 class="eht-section-title">Inventário de hosts e endpoints</h3>
            <p v-if="coverage.total > 0" class="eht-note" style="margin: 2px 0 0 0; font-variant-numeric: tabular-nums;">
              {{ coverage.tested }} de {{ qtd(coverage.total, "endpoint autorizado testado", "endpoints autorizados testados") }}<template
                v-if="coverage.testing > 0"
                >, {{ coverage.testing }} em teste</template
              >.
            </p>
          </div>
          <div style="display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px;">
            <label class="eht-btn eht-btn--sm" style="cursor: pointer;">
              Importar OpenAPI
              <input type="file" accept=".json,.yaml,.yml" style="display: none;" @change="onOpenApiFile" />
            </label>
            <button class="eht-btn eht-btn--sm" :disabled="syncing" @click="syncHistory(true)">Ler de novo desde o início</button>
            <button class="eht-btn eht-btn--primary" :disabled="syncing" @click="syncHistory(false)">
              {{ syncing ? "Sincronizando..." : "Sincronizar histórico" }}
            </button>
          </div>
        </div>
        <p class="eht-note" style="margin: 0 0 12px 0;">
          {{ coverageText }} Endpoints de hosts declarados no cadastro do alvo entram como Autorizado; os demais, como Pendente, até você classificar.
        </p>
        <div v-if="props.engagementDirty" class="eht-section" style="margin: 0 0 12px 0; border-color: #F4A800;">
          <span class="eht-status eht-status--warn">Alvo e escopo tem alterações não salvas.</span>
          <span class="eht-note" style="margin: 0;">
            A sincronização usa o cadastro salvo. Salve em Alvo e escopo para os hosts novos entrarem como Autorizado.
          </span>
        </div>

        <div v-if="openApi" class="eht-section" style="margin: 0 0 14px 0;">
          <strong style="display: block; margin-bottom: 6px;">
            Importar {{ openApi.fileName }}
            <span v-if="openApi.data.title"> · {{ openApi.data.title }}</span>
            <span v-if="openApi.data.version"> {{ openApi.data.version }}</span>
          </strong>
          <p class="eht-note" style="margin: 0 0 6px 0; font-variant-numeric: tabular-nums;">
            {{ openApi.data.specKind === "openapi3" ? "OpenAPI 3" : "Swagger 2.0" }} ·
            {{ qtd(openApi.data.operations.length, "operação", "operações") }}
            <span v-if="openApi.data.truncated"> (limite atingido; o restante foi ignorado)</span>.
            Servidores: {{ openApi.data.servers.length > 0 ? openApi.data.servers.join(", ") : "nenhum declarado" }}.
          </p>
          <p class="eht-note" style="margin: 0 0 10px 0;">
            Os endpoints entram com zero ocorrências, como documentados e ainda não vistos no tráfego.
            Hosts declarados no cadastro do alvo entram como Autorizado; os demais, como Pendente.
          </p>
          <div v-if="openApiNeedsHost" class="eht-field" style="margin-bottom: 10px; max-width: 420px;">
            <label class="eht-label">Host para as rotas sem servidor absoluto</label>
            <input v-model="openApiHost" class="eht-input" list="eht-known-hosts" placeholder="Ex.: api.exemplo.test" />
            <datalist id="eht-known-hosts">
              <option v-for="h in uniqueHosts" :key="h" :value="h" />
            </datalist>
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="eht-btn eht-btn--primary" :disabled="importingOpenApi" @click="confirmOpenApiImport">
              {{ importingOpenApi ? "Incluindo..." : "Incluir no inventário" }}
            </button>
            <button class="eht-btn" :disabled="importingOpenApi" @click="openApi = null">Cancelar</button>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 12px; align-items: end;">
          <div class="eht-field">
            <label class="eht-label">Buscar rota ou host</label>
            <input v-model="search" class="eht-input" placeholder="Ex.: /api/v1, graphql..." />
          </div>
          <div class="eht-field">
            <label class="eht-label">Host</label>
            <select v-model="hostFilter" class="eht-select">
              <option value="">Todos os hosts</option>
              <option v-for="h in uniqueHosts" :key="h" :value="h">{{ h }}</option>
            </select>
          </div>
          <div class="eht-field">
            <label class="eht-label">Classificação de escopo</label>
            <select v-model="scopeFilter" class="eht-select">
              <option value="">Todas</option>
              <option value="authorized">Autorizado</option>
              <option value="dependency">Dependência</option>
              <option value="excluded">Fora de escopo</option>
              <option value="pending">Pendente</option>
            </select>
          </div>
          <div class="eht-field">
            <label class="eht-label">Origem</label>
            <select v-model="originFilter" class="eht-select">
              <option value="">Todas</option>
              <option value="history">Histórico</option>
              <option value="manual">Manual</option>
              <option value="openapi">OpenAPI</option>
              <option value="javascript">JavaScript</option>
            </select>
          </div>
          <div class="eht-field">
            <label class="eht-label">Teste</label>
            <select v-model="testFilter" class="eht-select">
              <option value="">Todos</option>
              <option v-for="(label, key) in ENDPOINT_TEST_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </div>
          <label style="display: flex; align-items: center; gap: 6px; font-size: 13px; padding-bottom: 6px; cursor: pointer;">
            <input v-model="hideStatic" type="checkbox" />
            Ocultar arquivos estáticos (.png, .css, fontes)
          </label>
        </div>

        <div class="eht-subblock">
          <p class="eht-subblock-title">Adicionar endpoint à mão</p>
          <div style="display: grid; grid-template-columns: 110px minmax(180px, 240px) 1fr 210px auto; gap: 8px; align-items: end;">
            <div class="eht-field">
              <label class="eht-label">Método</label>
              <select v-model="manualEp.method" class="eht-select">
                <option>GET</option>
                <option>POST</option>
                <option>PUT</option>
                <option>PATCH</option>
                <option>DELETE</option>
              </select>
            </div>
            <div class="eht-field">
              <label class="eht-label">Host</label>
              <input v-model="manualEp.host" class="eht-input" placeholder="api.exemplo.test" />
            </div>
            <div class="eht-field">
              <label class="eht-label">Caminho</label>
              <input v-model="manualEp.path" class="eht-input" placeholder="/v1/contratos/{id}" />
            </div>
            <div class="eht-field">
              <label class="eht-label">Escopo</label>
              <select v-model="manualEp.scopeClass" class="eht-select">
                <option value="auto">Pelo escopo declarado</option>
                <option value="pending">Pendente</option>
                <option value="authorized">Autorizado</option>
                <option value="dependency">Dependência</option>
              </select>
            </div>
            <button class="eht-btn" @click="addEndpoint">Adicionar</button>
          </div>
        </div>

        <div v-if="filteredEndpoints.length === 0" class="eht-note">
          Nenhum endpoint listado ainda. Clique em <strong>Sincronizar histórico</strong> para importar as rotas observadas no projeto atual.
        </div>

        <table v-else class="eht-table eht-table--fixed">
          <colgroup>
            <col style="width: 84px;" />
            <col style="width: 24%;" />
            <col />
            <col style="width: 150px;" />
            <col style="width: 64px;" />
            <col style="width: 150px;" />
            <col style="width: 140px;" />
            <col style="width: 52px;" />
          </colgroup>
          <thead>
            <tr>
              <th>Método</th>
              <th>Host</th>
              <th>Endpoint normalizado</th>
              <th>Origem</th>
              <th style="text-align: right;">Hits</th>
              <th>Escopo</th>
              <th>Teste</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="ep in filteredEndpoints.slice(0, 300)" :key="ep.id">
              <td class="eht-mono" style="opacity: 0.8;">{{ ep.method }}</td>
              <td class="eht-mono">{{ ep.host }}</td>
              <td class="eht-mono">
                {{ ep.normalizedPath }}<span v-if="ep.operationDiscriminator" style="opacity: 0.75;"> · {{ ep.operationDiscriminator }}</span>
              </td>
              <td
                style="font-size: 12px; opacity: 0.85;"
                :title="ep.hitCount === 0 ? 'Documentado ou encontrado em código, mas ainda não apareceu no tráfego capturado' : ''"
              >
                {{ ORIGIN_LABELS[ep.originSource] }}<template v-if="ep.hitCount === 0">, sem tráfego</template>
              </td>
              <td style="text-align: right; font-variant-numeric: tabular-nums;">{{ ep.hitCount }}</td>
              <td>
                <select
                  class="eht-select"
                  style="padding: 3px 26px 3px 6px; font-size: 12px; background-position: right 8px center;"
                  :value="ep.scopeClass"
                  @change="changeScope(ep, ($event.target as HTMLSelectElement).value as ScopeClass)"
                >
                  <option value="authorized">Autorizado</option>
                  <option value="dependency">Dependência</option>
                  <option value="excluded">Fora de escopo</option>
                  <option value="pending">Pendente</option>
                </select>
              </td>
              <td>
                <select
                  class="eht-select"
                  style="padding: 3px 26px 3px 6px; font-size: 12px; background-position: right 8px center;"
                  :value="ep.testStatus"
                  aria-label="Situação do teste"
                  @change="changeTestStatus(ep, ($event.target as HTMLSelectElement).value as EndpointTestStatus)"
                >
                  <option v-for="(label, key) in ENDPOINT_TEST_LABELS" :key="key" :value="key">{{ label }}</option>
                </select>
              </td>
              <td>
                <button
                  class="eht-btn eht-btn--danger"
                  :class="isPending(`ep:${ep.id}`) ? 'eht-btn--sm' : 'eht-btn--icon'"
                  :title="isPending(`ep:${ep.id}`) ? 'Clique de novo para remover' : 'Remover endpoint'"
                  :aria-label="isPending(`ep:${ep.id}`) ? 'Confirmar remoção do endpoint' : 'Remover endpoint'"
                  @click="confirmClick(`ep:${ep.id}`, () => removeEndpoint(ep.id))"
                >{{ isPending(`ep:${ep.id}`) ? "Confirmar" : "×" }}</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="filteredEndpoints.length > 300" class="eht-note">
          Exibindo os primeiros 300 de {{ filteredEndpoints.length }} endpoints. Use a busca ou o filtro de host para refinar.
        </p>
      </div>
    </div>

    <!-- SUB-ABA 2: FILA DE REQUISIÇÕES -->
    <div v-else-if="subTab === 'queue'" class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Fila de requisições para análise</h3>
      </div>
      <div v-if="props.queue.length === 0" class="eht-note">
        Nenhuma requisição na fila. No <strong>HTTP History</strong> ou no <strong>Replay</strong>, clique com o botão direito em uma requisição e escolha <strong>EHT: Salvar na fila de análise</strong>.
      </div>
      <div v-else style="display: grid; grid-template-columns: minmax(300px, 2fr) minmax(360px, 3fr); gap: 14px; align-items: start;">
        <table class="eht-table">
          <thead>
            <tr>
              <th>Requisição</th>
              <th style="width: 110px;">Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in props.queue"
              :key="item.id"
              class="eht-row--clickable"
              :class="{ 'eht-row--selected': item.id === selectedQueueId }"
              @click="openQueueItem(item)"
            >
              <td>
                <div class="eht-mono"><strong>{{ item.method }}</strong> {{ item.host }}{{ item.path }}</div>
                <div class="eht-note" style="margin-top: 2px;">
                  Status HTTP {{ item.statusCode ?? "—" }}
                  <span v-if="item.profileName"> · {{ item.profileName }}</span>
                  <span v-if="evidencesOfRequest(item.caidoRequestId).length > 0">
                    · {{ qtd(evidencesOfRequest(item.caidoRequestId).length, "evidência", "evidências") }}
                  </span>
                </div>
              </td>
              <td>
                <span
                  class="eht-status"
                  :class="{
                    'eht-status--info': item.queueStatus === 'queued',
                    'eht-status--warn': item.queueStatus === 'in_analysis',
                    'eht-status--ok': item.queueStatus === 'analyzed',
                    'eht-status--neutral': item.queueStatus === 'archived',
                  }"
                >
                  {{ { queued: "Na fila", in_analysis: "Em análise", analyzed: "Analisada", archived: "Arquivada" }[item.queueStatus] }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="!selectedQueue" class="eht-section" style="margin: 0;">
          <p class="eht-note" style="margin: 0;">Clique em uma requisição para ler o conteúdo e decidir o que fazer com ela.</p>
        </div>

        <div v-else class="eht-section" style="margin: 0;">
          <div class="eht-section-head" style="margin-bottom: 8px;">
            <div class="eht-mono" style="word-break: break-all;">
              <strong>{{ selectedQueue.method }}</strong> {{ selectedQueue.host }}{{ selectedQueue.path }}
            </div>
            <button class="eht-btn eht-btn--sm eht-btn--danger" @click="confirmClick(`rq:${selectedQueue.id}`, () => removeQueueRow(selectedQueue!.id))">
              {{ isPending(`rq:${selectedQueue.id}`) ? "Confirmar remoção" : "Remover da fila" }}
            </button>
          </div>

          <div class="eht-grid-3" style="margin-bottom: 10px; align-items: end;">
            <div class="eht-field">
              <label class="eht-label">Perfil</label>
              <input v-model="queueForm.profileName" class="eht-input" list="eht-profiles-list" placeholder="Perfil" />
            </div>
            <div class="eht-field">
              <label class="eht-label">Situação</label>
              <select v-model="queueForm.queueStatus" class="eht-select">
                <option value="queued">Na fila</option>
                <option value="in_analysis">Em análise</option>
                <option value="analyzed">Analisada</option>
                <option value="archived">Arquivada</option>
              </select>
            </div>
            <div class="eht-field">
              <button class="eht-btn" style="white-space: normal;" :disabled="!queueFormDirty" @click="saveQueueForm(selectedQueue)">
                {{ queueFormDirty ? "Salvar anotações" : "Anotações salvas" }}
              </button>
            </div>
          </div>
          <div class="eht-field" style="margin-bottom: 10px;">
            <label class="eht-label">Anotações</label>
            <input v-model="queueForm.notes" class="eht-input" placeholder="Hipótese ou observação" />
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px;">
            <button class="eht-btn eht-btn--primary" @click="captureFromQueue(selectedQueue)">Transformar em evidência</button>
            <button class="eht-btn" @click="createFindingFromQueue(selectedQueue)">Criar vulnerabilidade com esta requisição</button>
            <button class="eht-btn" @click="openInReplay(sdk, selectedQueue.caidoRequestId)">Abrir no Replay</button>
          </div>

          <div v-if="evidencesOfRequest(selectedQueue.caidoRequestId).length > 0" class="eht-note" style="margin: 0 0 10px 0;">
            Evidências já capturadas desta requisição:
            <span v-for="ev in evidencesOfRequest(selectedQueue.caidoRequestId)" :key="ev.id" style="margin-right: 8px;">
              <strong>{{ ev.title }}</strong>
              <template v-if="findingsLinkedTo(ev.id).length > 0">
                (vinculada a {{ findingsLinkedTo(ev.id).map(findingLabel).join(", ") }})
              </template>
              <template v-else>(sem vulnerabilidade vinculada)</template>
            </span>
          </div>

          <div class="eht-note" style="margin: 0 0 6px 0;">
            Conteúdo com a mesma sanitização das evidências.
            <span v-if="!viewer.loading && !viewer.error">{{ qtd(viewer.redactions, "trecho ocultado", "trechos ocultados") }}.</span>
            <span v-if="viewer.truncated"> A captura foi cortada por tamanho.</span>
          </div>
          <div v-if="viewer.loading" class="eht-note">Carregando a requisição do histórico do Caido…</div>
          <div v-else-if="viewer.error" class="eht-msg eht-msg--err">{{ viewer.error }}</div>
          <HttpPairView v-else :text="viewer.text" max-height="520px" />
        </div>
      </div>
      <datalist id="eht-profiles-list">
        <option v-for="p in props.profileNames" :key="p" :value="p" />
      </datalist>
    </div>

    <JsAnalysisPanel
      v-else-if="subTab === 'javascript'"
      :endpoints="props.endpoints"
      @refresh="emit('refresh')"
      @create-finding="(seed) => emit('createFinding', seed)"
    />

    <HistoryAnalysisPanel v-else-if="subTab === 'history'" />

    <!-- SUB-ABA 3: EVIDÊNCIAS -->
    <div v-else class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Evidências materializadas (variante sanitizada)</h3>
        <div style="display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 12px;">
          <label style="display: flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer;" title="A linha da requisição fica azul no HTTP History do Caido">
            <input :checked="markHistory" type="checkbox" @change="toggleMarkHistory(($event.target as HTMLInputElement).checked)" />
            Marcar no HTTP History as requisições usadas como evidência
          </label>
          <button class="eht-btn eht-btn--sm" @click="showManualEv = !showManualEv">
            {{ showManualEv ? "Cancelar" : "Adicionar evidência manual" }}
          </button>
        </div>
      </div>

      <div v-if="showManualEv" class="eht-section" style="margin-bottom: 14px;">
        <div class="eht-grid-3" style="margin-bottom: 10px;">
          <div class="eht-field">
            <label class="eht-label">Título da evidência</label>
            <input v-model="manualEv.title" class="eht-input" placeholder="Ex.: Resposta da API expondo dados de terceiro" />
          </div>
          <div class="eht-field">
            <label class="eht-label">Perfil utilizado</label>
            <input v-model="manualEv.profileName" class="eht-input" placeholder="Ex.: Usuário padrão" />
          </div>
          <div class="eht-field">
            <label class="eht-label">Legenda / Contexto</label>
            <input v-model="manualEv.caption" class="eht-input" placeholder="Resumo curto do que o trecho comprova" />
          </div>
        </div>
        <div class="eht-field" style="margin-bottom: 10px;">
          <label class="eht-label">Conteúdo HTTP ou trecho técnico (cookies, tokens e CPF são ocultados automaticamente)</label>
          <textarea v-model="manualEv.rawText" class="eht-textarea eht-mono" rows="5"></textarea>
        </div>
        <button class="eht-btn eht-btn--primary" @click="saveManualEvidence">Salvar evidência sanitizada</button>
      </div>

      <div v-if="props.evidences.length === 0" class="eht-note">
        Nenhuma evidência capturada ainda. Use o menu de contexto no HTTP History (<strong>EHT: Capturar evidência sanitizada</strong>) ou adicione manualmente acima. Com várias requisições selecionadas, a evidência sai em passos, na ordem em que aconteceram.
      </div>

      <div v-for="ev in props.evidences" :key="ev.id" class="eht-section" style="margin-bottom: 10px;">
        <div class="eht-section-head" style="margin-bottom: 6px;">
          <div>
            <strong>{{ ev.title }}</strong>
            <span class="eht-note" style="margin: 0 0 0 8px;">
              <template v-if="ev.profileName">{{ ev.profileName }}. </template>
              <template v-if="(ev.caidoRequestIds ?? []).length > 1">{{ ev.caidoRequestIds.length }} passos. </template>
              {{ ev.redactionsCount === 1 ? "1 trecho ocultado" : `${ev.redactionsCount} trechos ocultados` }}.
            </span>
          </div>
          <button class="eht-btn eht-btn--sm eht-btn--danger" @click="confirmClick(`ev:${ev.id}`, () => removeEvidence(ev.id))">
            {{ isPending(`ev:${ev.id}`) ? "Confirmar remoção" : "Remover" }}
          </button>
        </div>
        <div class="eht-note" style="margin-top: 0;">
          SHA-256: <span class="eht-mono">{{ ev.sanitizedSha256.slice(0, 24) }}…</span>
          <span v-if="ev.caption"> · {{ ev.caption }}</span>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 8px 0;">
          <span class="eht-label" style="margin: 0;">Vulnerabilidades:</span>
          <span v-if="findingsLinkedTo(ev.id).length === 0" class="eht-status eht-status--warn">
            Sem vínculo; não sai no relatório
          </span>
          <span v-for="f in findingsLinkedTo(ev.id)" :key="f.id" style="font-size: 12.5px; padding: 1px 0;">
            {{ findingLabel(f) }}
            <button
              type="button"
              title="Remover vínculo"
              aria-label="Remover vínculo"
              style="margin-left: 4px; border: 0; background: transparent; color: inherit; cursor: pointer; font-weight: 700;"
              @click="setLink(ev.id, f.id, false)"
            >
              ×
            </button>
          </span>
          <select
            v-if="props.findings.some((f) => !f.linkedEvidenceIds.includes(ev.id))"
            class="eht-select"
            style="width: auto; padding: 3px 26px 3px 8px; font-size: 12px; background-position: right 8px center;"
            @change="onLinkSelect(ev.id, $event)"
          >
            <option value="">Vincular a uma vulnerabilidade…</option>
            <option v-for="f in props.findings.filter((x) => !x.linkedEvidenceIds.includes(ev.id))" :key="f.id" :value="f.id">
              {{ findingLabel(f) }}
            </option>
          </select>
          <button class="eht-btn eht-btn--sm" @click="createFindingFromEvidence(ev)">Criar vulnerabilidade com esta evidência</button>
          <button class="eht-btn eht-btn--sm" title="Copia título, legenda e texto sanitizado" @click="copyEvidence(ev)">Copiar texto sanitizado</button>
          <button v-if="ev.caidoRequestId" class="eht-btn eht-btn--sm" @click="openInReplay(sdk, ev.caidoRequestId)">
            {{ (ev.caidoRequestIds ?? []).length > 1 ? "Abrir o passo 1 no Replay" : "Abrir no Replay" }}
          </button>
        </div>
        <HttpPairView :text="ev.sanitizedText" max-height="260px" />
      </div>
    </div>
  </div>
</template>
