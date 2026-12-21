<script setup lang="ts">
import { joinHttpPair, qtd, splitHttpPair } from "@eht/shared";
// Prévia da evidência antes de salvar. Abre via sdk.window.showDialog, fora da raiz do plugin;
// por isso usa só estilos inline e não depende das classes escopadas em #plugin--eht-workbench.
import { computed, onMounted, ref } from "vue";
import type { EvidenceRecord } from "@eht/shared";
import { colorEvidenceRequests } from "../plugins/caidoSync.ts";
import type { FrontendSDK } from "../types.ts";

const props = defineProps<{
  sdk: FrontendSDK;
  mode: "request" | "chain" | "manual";
  requestId?: string;
  requestIds?: string[];
  rawText?: string;
  title?: string;
  caption?: string;
  profileName?: string;
}>();

const emit = defineEmits<{
  close: [];
  saved: [evidence: EvidenceRecord];
}>();

// Cada passo guarda requisição e resposta em campos separados; voltam a ser um texto só ao salvar.
// Captura simples e manual têm um passo só, sem legenda.
type Step = { requestId: string; label: string; request: string; response: string; hasResponse: boolean };

const loading = ref(true);
const saving = ref(false);
const error = ref("");
const ready = ref(false);
const redactionsCount = ref(0);
const byKind = ref<Record<string, number>>({});
const truncated = ref(false);
const steps = ref<Step[]>([]);
const title = ref(props.title ?? "");
// Título sugerido pelo plugin. Enquanto o auditor não mexe, ele acompanha a quantidade de passos.
const suggestedTitle = ref("");
let chainHost = "";
const caption = ref(props.caption ?? "");
const isChain = computed(() => props.mode === "chain");

const KIND_LABELS: Record<string, string> = {
  CAMPO: "campos sensíveis",
  EMAIL: "e-mails",
  CPF: "CPFs",
  CNPJ: "CNPJs",
  CARTAO: "cartões",
  JWT: "tokens JWT",
  TOKEN: "tokens de autenticação",
  COOKIE: "valores de cookie",
  "SET-COOKIE": "cookies definidos pelo servidor",
  CHAVE_PRIVADA: "chaves privadas",
  CHAVE_AWS: "chaves de nuvem",
};

const summary = computed(() => {
  if (redactionsCount.value === 0) return "Nenhum dado sensível reconhecido automaticamente. Revise o texto com atenção.";
  const parts = Object.entries(byKind.value).map(([k, n]) => `${n} ${KIND_LABELS[k] ?? `cabeçalho ${k.toLowerCase()}`}`);
  return `${qtd(redactionsCount.value, "trecho ocultado", "trechos ocultados")}: ${parts.join(", ")}.`;
});

function toStep(requestId: string, label: string, text: string): Step {
  const pair = splitHttpPair(text);
  return { requestId, label, request: pair.request, response: pair.response, hasResponse: pair.hasResponse };
}

function stepText(s: Step): string {
  return s.hasResponse ? joinHttpPair(s.request, s.response) : s.request;
}

onMounted(async () => {
  try {
    if (props.mode === "chain") {
      const res = await props.sdk.backend.previewEvidenceChain(props.requestIds ?? []);
      if (res.kind === "Ok") {
        steps.value = res.value.steps.map((s) => toStep(s.requestId, s.label, s.sanitizedText));
        redactionsCount.value = res.value.redactionsCount;
        byKind.value = res.value.byKind;
        truncated.value = res.value.truncated;
        if (!title.value) {
          title.value = res.value.suggestedTitle;
          suggestedTitle.value = res.value.suggestedTitle;
          chainHost = res.value.suggestedTitle.replace(/^Sequência de \d+ requisições em /, "");
        }
        ready.value = true;
      } else {
        error.value = res.error;
      }
      return;
    }
    const res =
      props.mode === "request"
        ? await props.sdk.backend.previewEvidenceFromRequest(props.requestId ?? "")
        : await props.sdk.backend.previewSanitization(props.rawText ?? "");
    if (res.kind === "Ok") {
      steps.value = [toStep(props.requestId ?? "", "", res.value.sanitizedText)];
      redactionsCount.value = res.value.redactionsCount;
      byKind.value = res.value.byKind;
      truncated.value = res.value.truncated;
      if (!title.value) title.value = res.value.suggestedTitle;
      ready.value = true;
    } else {
      error.value = res.error;
    }
  } catch (e) {
    error.value = String(e);
  } finally {
    loading.value = false;
  }
});

function removeStep(i: number): void {
  steps.value.splice(i, 1);
  if (suggestedTitle.value && title.value === suggestedTitle.value && chainHost) {
    const n = steps.value.length;
    // Com um passo só, volta ao título da captura simples: método, host e caminho.
    const [method = "", ...path] = (steps.value[0]?.label ?? "").split(" ");
    const next = n === 1 ? (method ? `${method} ${chainHost}${path.join(" ")}` : "") : `Sequência de ${n} requisições em ${chainHost}`;
    if (next) {
      title.value = next;
      suggestedTitle.value = next;
    }
  }
}

async function save(): Promise<void> {
  if (!title.value.trim()) {
    error.value = "Informe um título para a evidência.";
    return;
  }
  if (steps.value.length === 0) {
    error.value = "A evidência ficou sem passos. Cancele a captura ou selecione as requisições de novo.";
    return;
  }
  const empty = steps.value.findIndex((s) => !s.request.trim() && !s.response.trim());
  if (empty >= 0) {
    error.value = isChain.value
      ? `O texto do passo ${empty + 1} ficou vazio. Restaure o conteúdo ou remova o passo.`
      : "O texto da evidência ficou vazio. Restaure o conteúdo ou cancele a captura.";
    return;
  }
  saving.value = true;
  error.value = "";
  try {
    const common = { title: title.value, caption: caption.value, profileName: props.profileName ?? "" };
    const res =
      props.mode === "chain"
        ? await props.sdk.backend.captureEvidenceChain({
            ...common,
            requestIds: steps.value.map((s) => s.requestId),
            steps: steps.value.map((s) => ({ label: s.label, reviewedText: stepText(s) })),
          })
        : props.mode === "request"
          ? await props.sdk.backend.captureEvidenceFromRequest({
              ...common,
              requestId: props.requestId ?? "",
              reviewedText: stepText(steps.value[0]!),
            })
          : await props.sdk.backend.addManualEvidence({ ...common, rawText: props.rawText ?? "" });
    if (res.kind === "Ok") {
      void colorEvidenceRequests(props.sdk, res.value.caidoRequestIds ?? []);
      props.sdk.window.showToast(`Evidência salva com ${qtd(res.value.redactionsCount, "trecho ocultado", "trechos ocultados")}.`, { variant: "success" });
      emit("saved", res.value);
      emit("close");
    } else {
      error.value = res.error;
    }
  } finally {
    saving.value = false;
  }
}

const box = "display: flex; flex-direction: column; gap: 10px; width: min(1200px, 92vw); font-size: 13px;";
const pairGrid = "display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 10px;";
const field = "width: 100%; box-sizing: border-box; padding: 6px 8px; border: 1px solid rgba(140,174,226,0.4); border-radius: 6px; background: transparent; color: inherit; font: inherit;";
const mono = " font-family: ui-monospace, Consolas, monospace; font-size: 12px; resize: vertical;";
const stepBox = "display: flex; flex-direction: column; gap: 6px; padding: 10px; border: 1px solid rgba(140,174,226,0.3); border-left: 3px solid #2280EC; border-radius: 6px;";
const btn = "padding: 6px 14px; border-radius: 6px; border: 1px solid rgba(140,174,226,0.5); background: transparent; color: inherit; cursor: pointer; font: inherit;";
const btnSmall = "padding: 3px 10px; border-radius: 6px; border: 1px solid rgba(140,174,226,0.5); background: transparent; color: inherit; cursor: pointer; font: inherit; font-size: 12px;";
const btnPrimary = "padding: 6px 14px; border-radius: 6px; border: 1px solid #1953D7; background: #1953D7; color: #FFFFFF; cursor: pointer; font: inherit;";
</script>

<template>
  <div :style="box">
    <div v-if="loading">Preparando a prévia sanitizada…</div>
    <template v-else>
      <div v-if="ready" style="padding: 8px 10px; border-radius: 6px; background: rgba(140,174,226,0.12);">
        {{ summary }}
        <span v-if="truncated && isChain"> Algum passo foi cortado no limite de tamanho; o corte está marcado no fim do passo.</span>
        <span v-else-if="truncated"> A captura foi cortada no limite de tamanho; o corte está marcado no fim do texto.</span>
      </div>
      <label style="display: flex; flex-direction: column; gap: 4px;">
        <span style="font-weight: 500;">Título</span>
        <input v-model="title" :style="field" />
      </label>
      <label style="display: flex; flex-direction: column; gap: 4px;">
        <span style="font-weight: 500;">Legenda (opcional)</span>
        <input v-model="caption" :style="field" placeholder="O que esta evidência demonstra" />
      </label>

      <template v-if="isChain && ready">
        <span style="font-weight: 500;">
          {{ qtd(steps.length, "passo", "passos") }}, na ordem em que as requisições aconteceram. Pode editar o texto para ocultar mais.
        </span>
        <div style="display: flex; flex-direction: column; gap: 10px; max-height: 62vh; overflow-y: auto; padding-right: 4px;">
          <div v-for="(s, i) in steps" :key="s.requestId" :style="stepBox">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums;">Passo {{ i + 1 }} de {{ steps.length }}</span>
              <input v-model="s.label" :style="field" placeholder="O que acontece neste passo" aria-label="Legenda do passo" />
              <button v-if="steps.length > 1" type="button" :style="btnSmall" @click="removeStep(i)">Remover passo</button>
            </div>
            <div :style="pairGrid">
              <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
                <span v-if="s.hasResponse" style="opacity: 0.8;">Requisição</span>
                <textarea v-model="s.request" rows="10" spellcheck="false" :style="field + mono"></textarea>
              </div>
              <div v-if="s.hasResponse" style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
                <span style="opacity: 0.8;">Resposta</span>
                <textarea v-model="s.response" rows="10" spellcheck="false" :style="field + mono"></textarea>
              </div>
            </div>
          </div>
        </div>
        <span style="opacity: 0.75;">
          O texto editado passa de novo pelo sanitizador ao salvar, junto com as legendas. O original fica só no banco local do projeto.
        </span>
      </template>

      <label v-else-if="ready && steps[0]" style="display: flex; flex-direction: column; gap: 4px;">
        <span style="font-weight: 500;">
          {{ mode === "request" ? "Texto que será salvo (pode editar para ocultar mais)" : "Texto que será salvo" }}
        </span>
        <div :style="pairGrid">
          <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
            <span v-if="steps[0].hasResponse" style="opacity: 0.8;">Requisição</span>
            <textarea v-model="steps[0].request" :readonly="mode === 'manual'" rows="18" spellcheck="false" :style="field + mono"></textarea>
          </div>
          <div v-if="steps[0].hasResponse" style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
            <span style="opacity: 0.8;">Resposta</span>
            <textarea v-model="steps[0].response" :readonly="mode === 'manual'" rows="18" spellcheck="false" :style="field + mono"></textarea>
          </div>
        </div>
        <span v-if="mode === 'request'" style="opacity: 0.75;">
          O texto editado passa de novo pelo sanitizador ao salvar. O original fica só no banco local do projeto.
        </span>
        <span v-else style="opacity: 0.75;">Para mudar o conteúdo, feche esta prévia e edite o texto original.</span>
      </label>

      <div v-if="error" style="color: #C22729;">{{ error }}</div>
      <div style="display: flex; justify-content: flex-end; gap: 8px;">
        <button type="button" :style="btn" @click="emit('close')">Cancelar</button>
        <button type="button" :style="btnPrimary" :disabled="saving || !ready" @click="save">
          {{ saving ? "Salvando…" : "Salvar evidência" }}
        </button>
      </div>
    </template>
  </div>
</template>
