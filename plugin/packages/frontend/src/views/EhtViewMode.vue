<script setup lang="ts">
import { computed } from "vue";
import type { EditorView } from "@codemirror/view";
import type { ResponseFull } from "@caido/sdk-frontend";
import { sanitizeHttpText, qtd } from "@eht/shared";

const props = defineProps<{
  response: ResponseFull;
  view: EditorView;
}>();

const preview = computed(() => {
  const raw = props.response.raw ?? "";
  const clipped = raw.length > 6000 ? `${raw.slice(0, 6000)}\n… [conteúdo truncado na prévia]` : raw;
  return sanitizeHttpText(clipped, "eht-response-preview");
});
</script>

<template>
  <div style="height: 100%; overflow: auto; padding: 12px; font-family: 'BV Leve Textos', Inter, Arial, sans-serif; font-size: 13px;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
      <strong style="font-family: 'BV Leve Titulos', Inter, Arial, sans-serif; font-weight: 700;">Prévia sanitizada de evidência (EHT)</strong>
      <span style="opacity: 0.78; font-size: 12px;">
        Status HTTP {{ props.response.statusCode }}. {{ qtd(preview.redactionsCount, "dado sensível ocultado", "dados sensíveis ocultados") }}
      </span>
    </div>
    <pre style="white-space: pre-wrap; font-family: Consolas, ui-monospace, monospace; font-size: 12px; padding: 10px; border-radius: 6px; border: 1px solid rgba(140,174,226,0.28);">{{ preview.sanitized || "(Sem conteúdo de resposta)" }}</pre>
  </div>
</template>
