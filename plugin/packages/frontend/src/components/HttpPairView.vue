<script setup lang="ts">
// Requisição e resposta lado a lado. O texto vem inteiro da evidência ou da fila; a linha
// separadora é a mesma que o backend grava.
import { computed } from "vue";
import { splitHttpPair } from "@eht/shared";

const props = defineProps<{ text: string; maxHeight?: string }>();
const pair = computed(() => splitHttpPair(props.text));
const height = computed(() => props.maxHeight ?? "420px");
</script>

<template>
  <div class="eht-http-pair">
    <div class="eht-http-pane">
      <div class="eht-http-label">Requisição</div>
      <pre class="eht-pre" :style="{ maxHeight: height }">{{ pair.request }}</pre>
    </div>
    <div class="eht-http-pane">
      <div class="eht-http-label">Resposta</div>
      <pre v-if="pair.hasResponse" class="eht-pre" :style="{ maxHeight: height }">{{ pair.response }}</pre>
      <p v-else class="eht-note" style="margin: 6px 0 0 0;">Texto sem resposta separada. Evidência manual ou capturada sem resposta.</p>
    </div>
  </div>
</template>
