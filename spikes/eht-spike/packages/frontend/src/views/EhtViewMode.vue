<script setup lang="ts">
import { computed } from "vue";
import type { EditorView } from "@codemirror/view";
import type { ResponseFull } from "@caido/sdk-frontend";
import { sanitizeHttpText } from "@eht-spike/shared";

const props = defineProps<{
  response: ResponseFull;
  view: EditorView;
}>();

const preview = computed(() => {
  const raw = props.response.raw ?? "";
  const clipped = raw.length > 4000 ? `${raw.slice(0, 4000)}\n...[truncado para previa]` : raw;
  return sanitizeHttpText(clipped, "eht-viewmode-preview");
});
</script>

<template>
  <div class="p-3 text-sm" style="height: 100%; overflow: auto;">
    <div style="font-weight: 600; margin-bottom: 6px;">
      EHT Workbench — Aba Oficial ViewMode (Spike S01)
    </div>
    <div style="opacity: 0.8; margin-bottom: 8px;">
      Response ID: <code>{{ props.response?.id ?? "n/a" }}</code> |
      Status: <code>{{ props.response?.statusCode ?? "n/a" }}</code> |
      Redacoes aplicadas na previa: <strong>{{ preview.redactionsCount }}</strong>
    </div>
    <pre style="white-space: pre-wrap; font-size: 12px; padding: 10px; border-radius: 6px; border: 1px solid rgba(128,128,128,0.3);">{{ preview.sanitized || "(Sem corpo de resposta)" }}</pre>
  </div>
</template>
