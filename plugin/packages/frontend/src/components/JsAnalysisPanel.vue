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
const reanalyzing = ref(false);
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

// Lê de novo os arquivos já guardados e atualiza cada registro; nada é apagado.
async function reanalyze(): Promise<void> {
  reanalyzing.value = true;
  try {
    const res = await sdk.backend.reanalyzeJs();
    if (res.kind === "Ok") {
      selectedId.value = "";
      sdk.window.showToast(
        `${qtd(res.value.reread, "arquivo guardado volta", "arquivos guardados voltam")} para leitura. ${qtd(res.value.enqueued, "arquivo novo entrou", "arquivos novos entraram")} na fila.`,
        { variant: "success" },
      );
      await load();
      ensurePolling();
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    reanalyzing.value = false;
  }
}

function clientHints(a: JsAssetRecord): number {
  const c = a.client;
  if (!c) return 0;
  return c.sinks.length + c.messageListeners.filter((l) => !l.originCheck).length + c.postMessageWildcard.length + c.storage.filter((k) => k.sensitive).length;
}

const assets = computed(() => {
  const list = state.value?.assets ?? [];
  return onlyWithHints.value ? list.filter((a) => a.secrets.length > 0 || a.sourceMapUrl || clientHints(a) > 0) : list;
});
const legacyCount = computed(() => (state.value?.assets ?? []).filter((a) => a.client === null).length);

const sinkGroups = computed(() => {
  const c = selected.value?.client;
  if (!c) return [];
  const map = new Map<string, { kind: string; wstg: string[]; items: typeof c.sinks }>();
  for (const sk of c.sinks) {
    const g = map.get(sk.kind) ?? { kind: sk.kind, wstg: sk.wstg, items: [] };
    g.items.push(sk);
    map.set(sk.kind, g);
  }
  return Array.from(map.values());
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
  const sm = a.client?.sourceMap;
  const known = sm && sm.sources.length > 0;
  emit("createFinding", {
    title: known ? "Source map de produção expõe o código-fonte da aplicação" : "Referência a source map em JavaScript de produção",
    affectedAssets: sm?.status === "embutido" ? a.url : a.sourceMapUrl,
    description: known
      ? `O arquivo ${a.url} traz source map (${sm!.status}) com ${qtd(sm!.sources.length, "arquivo de código próprio", "arquivos de código próprio")}` +
        `${sm!.vendorCount > 0 ? ` e ${qtd(sm!.vendorCount, "arquivo de biblioteca", "arquivos de biblioteca")}` : ""}. ` +
        "O código original da aplicação fica legível para qualquer usuário. Avaliar o que o código revela antes de classificar."
      : `O arquivo ${a.url} aponta para o source map ${a.sourceMapUrl}. Se o arquivo estiver acessível, ` +
        "expõe o código-fonte original da aplicação. Confirmar o acesso antes de classificar.",
  });
}

function findingFromListener(a: JsAssetRecord, l: NonNullable<JsAssetRecord["client"]>["messageListeners"][number]): void {
  emit("createFinding", {
    title: "Ouvinte de postMessage sem conferência de origem",
    affectedAssets: a.url,
    description:
      `O arquivo ${a.url} registra um ouvinte de mensagens (linha ${l.line}, coluna ${l.column}) sem conferir event.origin ` +
      "no trecho seguinte. Uma página de outro domínio pode enviar mensagens a esta janela. Confirmar o que o ouvinte faz " +
      "com o dado recebido antes de classificar.",
  });
}

function findingFromStorage(a: JsAssetRecord): void {
  const keys = (a.client?.storage ?? []).filter((k) => k.sensitive);
  emit("createFinding", {
    title: "Dado sensível guardado no armazenamento do navegador",
    affectedAssets: a.url,
    description:
      `O arquivo ${a.url} grava ou lê no armazenamento do navegador as chaves ${keys.map((k) => `${k.key} (${k.api})`).join(", ")}. ` +
      "Qualquer script na mesma origem lê esse armazenamento. Confirmar no navegador o que fica guardado antes de classificar.",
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
        <button class="eht-btn eht-btn--sm" :disabled="reanalyzing" @click="reanalyze">
          {{ reanalyzing ? "Reanalisando..." : "Reanalisar" }}
        </button>
        <button class="eht-btn eht-btn--primary eht-btn--sm" :disabled="scanning" @click="scanHistory">
          {{ scanning ? "Conferindo..." : "Procurar no histórico" }}
        </button>
      </div>
    </div>
    <p class="eht-note" style="margin: 0 0 10px 0;">
      Os arquivos .js que passam pelo Caido são lidos em segundo plano. Rotas do mesmo host ou de hosts do escopo declarado
      entram no inventário com a origem JavaScript. Indícios de segredo aparecem mascarados e nunca são gravados em claro.
      Também aponta onde o código monta HTML ou executa texto, ouvintes de mensagens entre janelas, chaves do armazenamento
      local e rotas do roteador. O source map só é lido quando vem embutido no arquivo ou já está no histórico.
      <span v-if="state && state.pending > 0"><strong>{{ qtd(state.pending, "arquivo", "arquivos") }} na fila de leitura.</strong></span>
    </p>
    <p v-if="legacyCount > 0" class="eht-note" style="margin: 0 0 10px 0;">
      {{ qtd(legacyCount, "arquivo foi lido", "arquivos foram lidos") }} por uma versão anterior, sem a leitura do lado do cliente.
      Use Reanalisar para ler de novo.
    </p>

    <div v-if="!state || state.assets.length === 0" class="eht-note">
      Nenhum arquivo JavaScript lido ainda neste projeto. Navegue pela aplicação com o Caido ou clique em Procurar no histórico.
    </div>

    <div v-else style="display: grid; grid-template-columns: minmax(300px, 2fr) minmax(360px, 3fr); gap: 14px; align-items: start;">
      <div>
        <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 6px; cursor: pointer;">
          <input v-model="onlyWithHints" type="checkbox" />
          Só arquivos com algum indício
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
                <div v-if="clientHints(a) > 0" class="eht-note" style="margin: 2px 0 0 0;">{{ qtd(clientHints(a), "ponto no cliente", "pontos no cliente") }}</div>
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
          <p v-if="selected.client && selected.client.sourceMap.sources.length > 0" class="eht-note" style="margin: 4px 0 6px 0;">
            Lido {{ selected.client.sourceMap.status === "embutido" ? "do próprio arquivo" : "do histórico do Caido" }}:
            {{ qtd(selected.client.sourceMap.sources.length, "arquivo de código próprio", "arquivos de código próprio") }}<template
              v-if="selected.client.sourceMap.vendorCount > 0">, {{ qtd(selected.client.sourceMap.vendorCount, "arquivo de biblioteca omitido", "arquivos de biblioteca omitidos") }}</template>.
          </p>
          <div
            v-if="selected.client && selected.client.sourceMap.sources.length > 0"
            class="eht-mono"
            style="font-size: 12px; line-height: 1.6; max-height: 220px; overflow: auto; border: 1px solid #E4E4E4; padding: 6px 8px;"
          >
            <div v-for="src in selected.client.sourceMap.sources" :key="src">{{ src }}</div>
          </div>
          <p v-else-if="selected.client && selected.client.sourceMap.status === 'embutido'" class="eht-note" style="margin: 4px 0 0 0;">
            Source map embutido no próprio arquivo, sem fontes próprias legíveis: só bibliotecas ou lista vazia.
          </p>
          <p v-else-if="selected.client && selected.client.sourceMap.status === 'no histórico'" class="eht-note" style="margin: 4px 0 0 0;">
            O arquivo .map está no histórico do Caido, mas só lista arquivos de biblioteca.
          </p>
          <p v-else class="eht-note" style="margin: 4px 0 0 0;">
            O plugin não baixa o arquivo e ele não está no histórico. Para conferir se está acessível, abra a URL no Replay do Caido.
          </p>
        </div>

        <div v-if="selected.client === null" class="eht-note" style="margin-bottom: 14px;">
          Arquivo lido por uma versão anterior. Use Reanalisar para ver os pontos do lado do cliente.
        </div>

        <template v-else>
          <div v-if="sinkGroups.length > 0" style="margin-bottom: 14px;">
            <strong style="display: block; margin-bottom: 6px;">Onde o código monta HTML, executa texto ou redireciona</strong>
            <div v-for="g in sinkGroups" :key="g.kind" style="margin-bottom: 8px;">
              <div>
                {{ g.kind }} <span class="eht-note">({{ g.items.length }}{{ g.items.length >= 15 ? " ou mais" : "" }})</span>
                <span class="eht-mono" style="opacity: 0.75; margin-left: 6px;">{{ g.wstg.join(", ") }}</span>
              </div>
              <div v-for="it in g.items.slice(0, 5)" :key="`${it.line}:${it.column}`" class="eht-mono" style="font-size: 12px; word-break: break-all; opacity: 0.85;">
                {{ it.line }}:{{ it.column }} · {{ it.snippet }}
              </div>
            </div>
            <p class="eht-note" style="margin: 0;">Cada ponto merece conferir se chega dado controlado pelo usuário. Muitos são seguros.</p>
          </div>

          <div v-if="selected.client.messageListeners.length > 0 || selected.client.postMessageWildcard.length > 0" style="margin-bottom: 14px;">
            <strong style="display: block; margin-bottom: 6px;">Mensagens entre janelas <span class="eht-mono" style="opacity: 0.75; font-weight: 400;">WSTG-CLNT-11</span></strong>
            <div
              v-for="l in selected.client.messageListeners"
              :key="`l${l.line}:${l.column}`"
              style="display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 6px;"
            >
              <span>
                <span v-if="l.originCheck" class="eht-status eht-status--ok">Confere a origem</span>
                <span v-else class="eht-status eht-status--warn">Sem conferência de origem</span>
                <span class="eht-mono" style="font-size: 12px; margin-left: 6px; word-break: break-all;">{{ l.line }}:{{ l.column }} · {{ l.snippet }}</span>
              </span>
              <button v-if="!l.originCheck" class="eht-btn eht-btn--sm" @click="findingFromListener(selected, l)">Criar vulnerabilidade</button>
            </div>
            <div v-for="w in selected.client.postMessageWildcard" :key="`w${w.line}:${w.column}`" class="eht-mono" style="font-size: 12px; word-break: break-all;">
              postMessage com destino * · {{ w.line }}:{{ w.column }} · {{ w.snippet }}
            </div>
            <p class="eht-note" style="margin: 4px 0 0 0;">A conferência de origem é procurada só no trecho logo após o registro. Confirme lendo o código.</p>
          </div>

          <div v-if="selected.client.storage.length > 0 || selected.client.storageUses > 0" style="margin-bottom: 14px;">
            <div style="display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 6px;">
              <strong>Armazenamento do navegador <span class="eht-mono" style="opacity: 0.75; font-weight: 400;">WSTG-CLNT-12</span></strong>
              <button v-if="selected.client.storage.some((k) => k.sensitive)" class="eht-btn eht-btn--sm" @click="findingFromStorage(selected)">
                Criar vulnerabilidade
              </button>
            </div>
            <div v-for="k in selected.client.storage" :key="`${k.api}:${k.key}`" style="font-size: 13px;">
              <span class="eht-mono">{{ k.key }}</span> <span class="eht-note">({{ k.api }})</span>
              <span v-if="k.sensitive" class="eht-status eht-status--warn" style="margin-left: 6px;">Nome sugere dado sensível</span>
            </div>
            <p class="eht-note" style="margin: 4px 0 0 0;">
              {{ qtd(selected.client.storageUses, "uso", "usos") }} de localStorage ou sessionStorage no arquivo. Só o nome das chaves é mostrado.
            </p>
          </div>

          <div v-if="selected.client.routes.length > 0" style="margin-bottom: 14px;">
            <strong style="display: block; margin-bottom: 6px;">Rotas do roteador do cliente ({{ selected.client.routes.length }})</strong>
            <div class="eht-mono" style="font-size: 12px; line-height: 1.6; max-height: 220px; overflow: auto;">
              <div v-for="r in selected.client.routes" :key="r">{{ r }}</div>
            </div>
            <p class="eht-note" style="margin: 4px 0 0 0;">Telas da aplicação. Vale abrir as administrativas com perfis diferentes.</p>
          </div>
        </template>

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
