<script setup lang="ts">
import { joinHttpPair, qtd, splitHttpPair } from "@eht/shared";
// Prévia da evidência antes de salvar. Abre via sdk.window.showDialog, fora da raiz do plugin;
// por isso usa só estilos inline e não depende das classes escopadas em #plugin--eht-workbench.
import { computed, onMounted, ref } from "vue";
import type { EvidencePreview, EvidenceRecord } from "@eht/shared";
import type { FrontendSDK } from "../types.ts";

const props = defineProps<{
  sdk: FrontendSDK;
  mode: "request" | "manual";
  requestId?: string;
  rawText?: string;
  title?: string;
  caption?: string;
  profileName?: string;
}>();

const emit = defineEmits<{
  close: [];
  saved: [evidence: EvidenceRecord];
}>();

const loading = ref(true);
const saving = ref(false);
const error = ref("");
const preview = ref<EvidencePreview | null>(null);
// Requisição e resposta em campos separados; voltam a ser um texto só ao salvar.
const reviewedRequest = ref("");
const reviewedResponse = ref("");
const hasResponse = ref(false);
const reviewedText = computed(() =>
  hasResponse.value ? joinHttpPair(reviewedRequest.value, reviewedResponse.value) : reviewedRequest.value,
);
const title = ref(props.title ?? "");
const caption = ref(props.caption ?? "");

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
  const p = preview.value;
  if (!p || p.redactionsCount === 0) return "Nenhum dado sensível reconhecido automaticamente. Revise o texto com atenção.";
  const parts = Object.entries(p.byKind).map(([k, n]) => `${n} ${KIND_LABELS[k] ?? `cabeçalho ${k.toLowerCase()}`}`);
  return `${qtd(p.redactionsCount, "trecho ocultado", "trechos ocultados")}: ${parts.join(", ")}.`;
});

onMounted(async () => {
  try {
    const res =
      props.mode === "request"
        ? await props.sdk.backend.previewEvidenceFromRequest(props.requestId ?? "")
        : await props.sdk.backend.previewSanitization(props.rawText ?? "");
    if (res.kind === "Ok") {
      preview.value = res.value;
      const pair = splitHttpPair(res.value.sanitizedText);
      reviewedRequest.value = pair.request;
      reviewedResponse.value = pair.response;
      hasResponse.value = pair.hasResponse;
      if (!title.value) title.value = res.value.suggestedTitle;
    } else {
      error.value = res.error;
    }
  } catch (e) {
    error.value = String(e);
  } finally {
    loading.value = false;
  }
});

async function save(): Promise<void> {
  if (!title.value.trim()) {
    error.value = "Informe um título para a evidência.";
    return;
  }
  if (!reviewedRequest.value.trim() && !reviewedResponse.value.trim()) {
    error.value = "O texto da evidência ficou vazio. Restaure o conteúdo ou cancele a captura.";
    return;
  }
  saving.value = true;
  error.value = "";
  try {
    const res =
      props.mode === "request"
        ? await props.sdk.backend.captureEvidenceFromRequest({
            requestId: props.requestId ?? "",
            title: title.value,
            caption: caption.value,
            profileName: props.profileName ?? "",
            reviewedText: reviewedText.value,
          })
        : await props.sdk.backend.addManualEvidence({
            title: title.value,
            caption: caption.value,
            profileName: props.profileName ?? "",
            rawText: props.rawText ?? "",
          });
    if (res.kind === "Ok") {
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
const btn = "padding: 6px 14px; border-radius: 6px; border: 1px solid rgba(140,174,226,0.5); background: transparent; color: inherit; cursor: pointer; font: inherit;";
const btnPrimary = "padding: 6px 14px; border-radius: 6px; border: 1px solid #1953D7; background: #1953D7; color: #FFFFFF; cursor: pointer; font: inherit;";
</script>

<template>
  <div :style="box">
    <div v-if="loading">Preparando a prévia sanitizada…</div>
    <template v-else>
      <div v-if="preview" style="padding: 8px 10px; border-radius: 6px; background: rgba(140,174,226,0.12);">
        {{ summary }}
        <span v-if="preview.truncated"> A captura foi cortada no limite de tamanho; o corte está marcado no fim do texto.</span>
      </div>
      <label style="display: flex; flex-direction: column; gap: 4px;">
        <span style="font-weight: 500;">Título</span>
        <input v-model="title" :style="field" />
      </label>
      <label style="display: flex; flex-direction: column; gap: 4px;">
        <span style="font-weight: 500;">Legenda (opcional)</span>
        <input v-model="caption" :style="field" placeholder="O que esta evidência demonstra" />
      </label>
      <label style="display: flex; flex-direction: column; gap: 4px;">
        <span style="font-weight: 500;">
          {{ mode === "request" ? "Texto que será salvo (pode editar para ocultar mais)" : "Texto que será salvo" }}
        </span>
        <div :style="pairGrid">
          <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
            <span v-if="hasResponse" style="opacity: 0.8;">Requisição</span>
            <textarea
              v-model="reviewedRequest"
              :readonly="mode === 'manual'"
              rows="18"
              spellcheck="false"
              :style="field + ' font-family: ui-monospace, Consolas, monospace; font-size: 12px; resize: vertical;'"
            ></textarea>
          </div>
          <div v-if="hasResponse" style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
            <span style="opacity: 0.8;">Resposta</span>
            <textarea
              v-model="reviewedResponse"
              :readonly="mode === 'manual'"
              rows="18"
              spellcheck="false"
              :style="field + ' font-family: ui-monospace, Consolas, monospace; font-size: 12px; resize: vertical;'"
            ></textarea>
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
        <button type="button" :style="btnPrimary" :disabled="saving || !preview" @click="save">
          {{ saving ? "Salvando…" : "Salvar evidência" }}
        </button>
      </div>
    </template>
  </div>
</template>
