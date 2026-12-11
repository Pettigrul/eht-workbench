<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { EndpointRecord, EvidenceRecord, QueueStatus, RequestQueueItem, ScopeClass, SyncStatus } from "@eht/shared";
import { openEvidencePreview } from "../plugins/evidenceDialog.ts";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  endpoints: EndpointRecord[];
  queue: RequestQueueItem[];
  evidences: EvidenceRecord[];
  profileNames: string[];
  syncStatus: SyncStatus | null;
}>();

const emit = defineEmits<{
  refresh: [];
}>();

const sdk = useSDK();
const subTab = ref<"endpoints" | "queue" | "evidences">("endpoints");
const syncing = ref(false);
const search = ref("");
const hostFilter = ref("");
const scopeFilter = ref<"" | ScopeClass>("");
const hideStatic = ref(true);

const manualEp = reactive({ method: "GET", host: "", path: "/", scopeClass: "pending" as ScopeClass });
const manualEv = reactive({ title: "", caption: "", profileName: "", rawText: "" });
const showManualEv = ref(false);

const uniqueHosts = computed(() => Array.from(new Set(props.endpoints.map((e) => e.host))).sort());

const filteredEndpoints = computed(() => {
  const q = search.value.trim().toLowerCase();
  return props.endpoints.filter((ep) => {
    if (hideStatic.value && ep.isStaticNoise) return false;
    if (hostFilter.value && ep.host !== hostFilter.value) return false;
    if (scopeFilter.value && ep.scopeClass !== scopeFilter.value) return false;
    if (!q) return true;
    return (
      ep.normalizedPath.toLowerCase().includes(q) ||
      ep.host.toLowerCase().includes(q) ||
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
  return `${st.requestsScannedTotal} requisição(ões) lidas, ${state}. Última leitura em ${when}.`;
});

async function syncHistory(restart = false): Promise<void> {
  syncing.value = true;
  try {
    const res = await sdk.backend.syncSurfaceFromHistory({ maxPages: 10, restart });
    if (res.kind === "Ok") {
      const v = res.value;
      const tail = v.historyComplete ? "Histórico lido até o fim." : "Ainda há requisições a ler; sincronize de novo para continuar.";
      sdk.window.showToast(
        `${v.requestsScanned} requisição(ões) lidas nesta rodada; ${v.endpointsTotal} endpoint(s) no inventário (${v.newEndpoints} novo(s)). ${tail}`,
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
    scopeClass: manualEp.scopeClass,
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

async function changeScope(ep: EndpointRecord, nextScope: ScopeClass): Promise<void> {
  const res = await sdk.backend.updateEndpointScope(ep.id, nextScope);
  if (res.kind === "Ok") emit("refresh");
}

async function removeEndpoint(id: string): Promise<void> {
  const res = await sdk.backend.deleteEndpoint(id);
  if (res.kind === "Ok") emit("refresh");
}

async function saveQueueRow(item: RequestQueueItem): Promise<void> {
  const res = await sdk.backend.updateQueueItem({
    id: item.id,
    queueStatus: item.queueStatus as QueueStatus,
    profileName: item.profileName,
    notes: item.notes,
  });
  if (res.kind === "Ok") {
    sdk.window.showToast("Item da fila atualizado.", { variant: "success" });
  }
}

function captureFromQueue(item: RequestQueueItem): void {
  openEvidencePreview(
    sdk,
    {
      mode: "request",
      requestId: item.caidoRequestId,
      title: `${item.method} ${item.host}${item.path}`,
      caption: item.notes,
      profileName: item.profileName,
    },
    () => emit("refresh"),
  );
}

async function removeQueueRow(id: string): Promise<void> {
  const res = await sdk.backend.deleteQueueItem(id);
  if (res.kind === "Ok") emit("refresh");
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
    </div>

    <!-- SUB-ABA 1: ENDPOINTS -->
    <div v-if="subTab === 'endpoints'">
      <div class="eht-section">
        <div class="eht-section-head">
          <h3 class="eht-section-title">Inventário de hosts e endpoints</h3>
          <div style="display: flex; gap: 8px;">
            <button class="eht-btn eht-btn--sm" :disabled="syncing" @click="syncHistory(true)">Ler de novo desde o início</button>
            <button class="eht-btn eht-btn--primary" :disabled="syncing" @click="syncHistory(false)">
              {{ syncing ? "Sincronizando..." : "Sincronizar histórico" }}
            </button>
          </div>
        </div>
        <p class="eht-note" style="margin: 0 0 12px 0;">
          {{ coverageText }} Endpoints novos entram como Pendente até você classificar o escopo.
        </p>

        <div class="eht-grid-4" style="margin-bottom: 12px; align-items: end;">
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
          <label style="display: flex; align-items: center; gap: 6px; font-size: 13px; padding-bottom: 6px; cursor: pointer;">
            <input v-model="hideStatic" type="checkbox" />
            Ocultar arquivos estáticos (.png, .css, fontes)
          </label>
        </div>

        <div style="display: grid; grid-template-columns: 100px 220px 1fr 130px auto; gap: 8px; margin-bottom: 14px;">
          <select v-model="manualEp.method" class="eht-select">
            <option>GET</option>
            <option>POST</option>
            <option>PUT</option>
            <option>PATCH</option>
            <option>DELETE</option>
          </select>
          <input v-model="manualEp.host" class="eht-input" placeholder="Host (ex.: api.exemplo.com)" />
          <input v-model="manualEp.path" class="eht-input" placeholder="Caminho (ex.: /v1/contratos/{id})" />
          <select v-model="manualEp.scopeClass" class="eht-select">
            <option value="pending">Pendente</option>
            <option value="authorized">Autorizado</option>
            <option value="dependency">Dependência</option>
          </select>
          <button class="eht-btn" @click="addEndpoint">Adicionar</button>
        </div>

        <div v-if="filteredEndpoints.length === 0" class="eht-note">
          Nenhum endpoint listado ainda. Clique em <strong>Sincronizar histórico</strong> para importar as rotas observadas no projeto atual.
        </div>

        <table v-else class="eht-table">
          <thead>
            <tr>
              <th style="width: 80px;">Método</th>
              <th style="width: 24%;">Host</th>
              <th>Endpoint normalizado</th>
              <th style="width: 64px;">Hits</th>
              <th style="width: 140px;">Escopo</th>
              <th style="width: 44px;"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="ep in filteredEndpoints.slice(0, 300)" :key="ep.id">
              <td><span class="eht-badge eht-badge--info">{{ ep.method }}</span></td>
              <td class="eht-mono">{{ ep.host }}</td>
              <td class="eht-mono">
                {{ ep.normalizedPath }}
                <span v-if="ep.operationDiscriminator" class="eht-badge eht-badge--neutral" style="margin-left: 6px;">
                  {{ ep.operationDiscriminator }}
                </span>
              </td>
              <td>{{ ep.hitCount }}</td>
              <td>
                <select
                  class="eht-select"
                  style="padding: 3px 6px; font-size: 12px;"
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
                <button class="eht-btn eht-btn--sm eht-btn--danger" @click="removeEndpoint(ep.id)">×</button>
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
      <table v-else class="eht-table">
        <thead>
          <tr>
            <th style="width: 28%;">Requisição</th>
            <th style="width: 15%;">Perfil</th>
            <th style="width: 14%;">Situação</th>
            <th>Anotações</th>
            <th style="width: 190px;">Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in props.queue" :key="item.id">
            <td>
              <div class="eht-mono"><strong>{{ item.method }}</strong> {{ item.host }}{{ item.path }}</div>
              <div class="eht-note" style="margin-top: 2px;">Status HTTP: {{ item.statusCode ?? "—" }} · ID {{ item.caidoRequestId }}</div>
            </td>
            <td>
              <input v-model="item.profileName" class="eht-input" list="eht-profiles-list" placeholder="Perfil" />
            </td>
            <td>
              <select v-model="item.queueStatus" class="eht-select">
                <option value="queued">Na fila</option>
                <option value="in_analysis">Em análise</option>
                <option value="analyzed">Analisada</option>
                <option value="archived">Arquivada</option>
              </select>
            </td>
            <td>
              <input v-model="item.notes" class="eht-input" placeholder="Hipótese ou observação" />
            </td>
            <td>
              <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button class="eht-btn eht-btn--sm" @click="saveQueueRow(item)">Salvar</button>
                <button class="eht-btn eht-btn--sm eht-btn--primary" @click="captureFromQueue(item)">Capturar</button>
                <button class="eht-btn eht-btn--sm eht-btn--danger" @click="removeQueueRow(item.id)">×</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <datalist id="eht-profiles-list">
        <option v-for="p in props.profileNames" :key="p" :value="p" />
      </datalist>
    </div>

    <!-- SUB-ABA 3: EVIDÊNCIAS -->
    <div v-else class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Evidências materializadas (variante sanitizada)</h3>
        <button class="eht-btn eht-btn--sm" @click="showManualEv = !showManualEv">
          {{ showManualEv ? "Cancelar" : "Adicionar evidência manual" }}
        </button>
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
        Nenhuma evidência capturada ainda. Use o menu de contexto no HTTP History (<strong>EHT: Capturar evidência sanitizada</strong>) ou adicione manualmente acima.
      </div>

      <div v-for="ev in props.evidences" :key="ev.id" class="eht-section" style="margin-bottom: 10px;">
        <div class="eht-section-head" style="margin-bottom: 6px;">
          <div>
            <strong>{{ ev.title }}</strong>
            <span v-if="ev.profileName" class="eht-badge eht-badge--info" style="margin-left: 8px;">{{ ev.profileName }}</span>
            <span class="eht-badge eht-badge--neutral" style="margin-left: 6px;">{{ ev.redactionsCount }} ocultação(ões)</span>
          </div>
          <button class="eht-btn eht-btn--sm eht-btn--danger" @click="removeEvidence(ev.id)">Remover</button>
        </div>
        <div class="eht-note" style="margin-top: 0;">
          SHA-256: <span class="eht-mono">{{ ev.sanitizedSha256.slice(0, 24) }}…</span>
          <span v-if="ev.caption"> · {{ ev.caption }}</span>
        </div>
        <pre class="eht-pre">{{ ev.sanitizedText }}</pre>
      </div>
    </div>
  </div>
</template>
