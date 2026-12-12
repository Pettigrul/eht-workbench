<script setup lang="ts">
import { qtd } from "@eht/shared";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import type { EndpointRecord, FindingSeed, JsAnalysisState, JsAssetRecord } from "@eht/shared";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  endpoints: EndpointRecord[];
}>();

const emit = defineEmits<{
  refresh: [];
  createFinding: [seed: FindingSeed];
}>();

const sdk = useSDK();
const state = ref<JsAnalysisState | null>(null);
const loading = ref(false);
const scanning = ref(false);
const selectedId = ref("");
const onlyWithHints = ref(false);
let poll: ReturnType<typeof setInterval> | undefined;

async function load(): Promise<void> {
  loading.value = true;
  try {
    const res = await sdk.backend.getJsAnalysisState();
    if (res.kind === "Ok") state.value = res.value;
    else sdk.window.showToast(res.error, { variant: "error" });
  } finally {
    loading.value = false;
  }
}

// Enquanto houver arquivos na fila de leitura, atualiza a lista a cada poucos segundos.
function ensurePolling(): void {
  if (poll) return;
  poll = setInterval(async () => {
    await load();
    if (!state.value || state.value.pending === 0) {
      clearInterval(poll);
      poll = undefined;
      emit("refresh");
    }
  }, 2500);
}

onMounted(async () => {
  await load();
  if (state.value && state.value.pending > 0) ensurePolling();
});
onUnmounted(() => {
  if (poll) clearInterval(poll);
});
// Inventário mudou (por exemplo, rotas novas vindas do JavaScript): atualiza a lista.
watch(
  () => props.endpoints.length,
  () => void load(),
);

async function toggleAuto(): Promise<void> {
  if (!state.value) return;
  const res = await sdk.backend.setJsAutoAnalysis(!state.value.autoEnabled);
  if (res.kind === "Ok") state.value.autoEnabled = res.value;
}

async function scanHistory(): Promise<void> {
  scanning.value = true;
  try {
    const res = await sdk.backend.analyzeJsFromHistory();
    if (res.kind === "Ok") {
      sdk.window.showToast(
        `${qtd(res.value.scanned, "requisição conferida", "requisições conferidas")} no histórico. ${qtd(res.value.enqueued, "arquivo JavaScript entrou", "arquivos JavaScript entraram")} na fila de leitura.`,
        { variant: "success" },
      );
      await load();
      ensurePolling();
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    scanning.value = false;
  }
}

const assets = computed(() => {
  const list = state.value?.assets ?? [];
  return onlyWithHints.value ? list.filter((a) => a.secrets.length > 0 || a.sourceMapUrl) : list;
});
const selected = computed(() => state.value?.assets.find((a) => a.id === selectedId.value) ?? null);

const knownKeys = computed(() => new Set(props.endpoints.map((e) => `${e.host} ${e.normalizedPath}`)));
function inInventory(e: JsAssetRecord["endpoints"][number]): boolean {
  return knownKeys.value.has(`${e.host} ${e.path.replace(/\/\d{1,20}(?=\/|$)/g, "/{id}")}`);
}

function fileName(url: string): string {
  const path = url.replace(/^[a-z]+:\/\/[^/]+/i, "").split("?")[0] ?? "";
  return path.split("/").pop() || path || url;
}

function kb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function findingFromSecret(a: JsAssetRecord, s: JsAssetRecord["secrets"][number]): void {
  emit("createFinding", {
    title: `Possível segredo exposto em JavaScript (${s.kind})`,
    affectedAssets: a.url,
    description:
      `O arquivo ${a.url} contém, na linha ${s.line}, um valor com características de ${s.kind.toLowerCase()} ` +
      `(${s.masked}). Confirmar se o valor é válido e qual acesso ele concede antes de classificar.`,
  });
}

function findingFromSourceMap(a: JsAssetRecord): void {
  emit("createFinding", {
    title: "Referência a source map em JavaScript de produção",
    affectedAssets: a.sourceMapUrl,
    description:
      `O arquivo ${a.url} aponta para o source map ${a.sourceMapUrl}. Se o arquivo estiver acessível, ` +
      "expõe o código-fonte original da aplicação. Confirmar o acesso antes de classificar.",
  });
}
</script>

<template>
  <div class="eht-section">
    <div class="eht-section-head">
      <h3 class="eht-section-title">JavaScript do tráfego</h3>
      <div style="display: flex; gap: 8px; align-items: center;">
        <label style="display: flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer;">
          <input type="checkbox" :checked="state?.autoEnabled ?? true" @change="toggleAuto" />
          Ler automaticamente enquanto navego
        </label>
        <button class="eht-btn eht-btn--sm" :disabled="loading" @click="load">Atualizar</button>
        <button class="eht-btn eht-btn--primary eht-btn--sm" :disabled="scanning" @click="scanHistory">
          {{ scanning ? "Conferindo..." : "Procurar no histórico" }}
        </button>
      </div>
    </div>
    <p class="eht-note" style="margin: 0 0 10px 0;">
      Os arquivos .js que passam pelo Caido são lidos em segundo plano. Rotas do mesmo host ou de hosts do escopo declarado
      entram no inventário com a origem JavaScript. Indícios de segredo aparecem mascarados e nunca são gravados em claro.
      <span v-if="state && state.pending > 0"><strong>{{ qtd(state.pending, "arquivo", "arquivos") }} na fila de leitura.</strong></span>
    </p>

    <div v-if="!state || state.assets.length === 0" class="eht-note">
      Nenhum arquivo JavaScript lido ainda neste projeto. Navegue pela aplicação com o Caido ou clique em Procurar no histórico.
    </div>

    <div v-else style="display: grid; grid-template-columns: minmax(300px, 2fr) minmax(360px, 3fr); gap: 14px; align-items: start;">
      <div>
        <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 6px; cursor: pointer;">
          <input v-model="onlyWithHints" type="checkbox" />
          Só arquivos com indício de segredo ou source map
        </label>
        <table class="eht-table">
          <thead>
            <tr>
              <th>Arquivo</th>
              <th style="width: 70px;">Rotas</th>
              <th style="width: 90px;">Indícios</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="a in assets"
              :key="a.id"
              class="eht-row--clickable"
              :class="{ 'eht-row--selected': a.id === selectedId }"
              @click="selectedId = a.id"
            >
              <td>
                <div class="eht-mono" style="word-break: break-all;"><strong>{{ fileName(a.url) }}</strong></div>
                <div class="eht-note" style="margin-top: 2px;">{{ a.host }} · {{ kb(a.bytes) }}</div>
              </td>
              <td>{{ a.endpoints.length }}</td>
              <td>
                <div v-if="a.secrets.length > 0" class="eht-status eht-status--warn">
                  {{ a.secrets.length === 1 ? "1 indício de segredo" : `${a.secrets.length} indícios de segredo` }}
                </div>
                <div v-if="a.sourceMapUrl" class="eht-note" style="margin: 2px 0 0 0;">Tem source map</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!selected" class="eht-section" style="margin: 0;">
        <p class="eht-note" style="margin: 0;">Clique em um arquivo para ver as rotas, os indícios e o source map encontrados.</p>
      </div>

      <div v-else class="eht-section" style="margin: 0;">
        <div class="eht-mono" style="word-break: break-all; margin-bottom: 6px;"><strong>{{ selected.url }}</strong></div>
        <p class="eht-note" style="margin: 0 0 12px 0;">
          {{ kb(selected.bytes) }} · lido em {{ new Date(selected.analyzedAt).toLocaleString("pt-BR") }} · requisição {{ selected.caidoRequestId }}
          <span v-if="selected.truncated"> · arquivo grande, lido só em parte</span>
        </p>

        <div v-if="selected.secrets.length > 0" style="margin-bottom: 14px;">
          <strong style="display: block; margin-bottom: 6px;">Indícios de segredo</strong>
          <div
            v-for="s in selected.secrets"
            :key="`${s.kind}-${s.line}-${s.masked}`"
            style="display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 6px;"
          >
            <span>
              <span>{{ s.kind }}</span>
              <span class="eht-mono" style="margin-left: 6px;">{{ s.masked }}</span>
              <span class="eht-note"> · linha {{ s.line }}</span>
            </span>
            <button class="eht-btn eht-btn--sm" @click="findingFromSecret(selected, s)">Criar vulnerabilidade</button>
          </div>
          <p class="eht-note" style="margin: 0;">Confira o valor no próprio Caido antes de registrar. Aqui ele aparece só mascarado.</p>
        </div>

        <div v-if="selected.sourceMapUrl" style="margin-bottom: 14px;">
          <strong style="display: block; margin-bottom: 6px;">Source map</strong>
          <div style="display: flex; justify-content: space-between; gap: 8px; align-items: center;">
            <span class="eht-mono" style="word-break: break-all;">{{ selected.sourceMapUrl }}</span>
            <button class="eht-btn eht-btn--sm" @click="findingFromSourceMap(selected)">Criar vulnerabilidade</button>
          </div>
          <p class="eht-note" style="margin: 4px 0 0 0;">
            O plugin não baixa o arquivo. Para confirmar se está acessível, abra a URL no Replay do Caido.
          </p>
        </div>

        <div style="margin-bottom: 14px;">
          <strong style="display: block; margin-bottom: 6px;">Rotas encontradas ({{ selected.endpoints.length }})</strong>
          <div v-if="selected.endpoints.length === 0" class="eht-note">Nenhuma rota encontrada neste arquivo.</div>
          <table v-else class="eht-table">
            <tbody>
              <tr v-for="e in selected.endpoints.slice(0, 400)" :key="`${e.method} ${e.host} ${e.path}`">
                <td style="width: 70px;">
                  <span class="eht-mono" style="opacity: 0.8;">{{ e.method === "ANY" ? "?" : e.method }}</span>
                </td>
                <td class="eht-mono" style="word-break: break-all;">
                  <span v-if="e.host !== selected.host">{{ e.host }}</span>{{ e.path }}
                </td>
                <td style="width: 120px;">
                  <span v-if="inInventory(e)" class="eht-status eht-status--ok">No inventário</span>
                  <span v-else class="eht-status eht-status--none">Fora do inventário</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="eht-note" style="margin: 4px 0 0 0;">
            "?" indica que o método não aparece no código perto da rota. Rotas de hosts fora do escopo declarado não entram no inventário.
          </p>
        </div>

        <div v-if="selected.externalUrls.length > 0">
          <strong style="display: block; margin-bottom: 6px;">Hosts citados no arquivo</strong>
          <div class="eht-mono" style="font-size: 12px; line-height: 1.6;">
            <div v-for="u in selected.externalUrls" :key="u">{{ u }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
