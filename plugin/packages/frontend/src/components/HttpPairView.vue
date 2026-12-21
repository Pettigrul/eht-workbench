<script setup lang="ts">
// Requisição e resposta lado a lado. O texto vem inteiro da evidência ou da fila; a linha
// separadora é a mesma que o backend grava. Evidência em cadeia mostra um par por passo.
import { computed } from "vue";
import { splitEvidenceSteps, splitHttpPair } from "@eht/shared";

const props = defineProps<{ text: string; maxHeight?: string }>();
const steps = computed(() => {
  const list = splitEvidenceSteps(props.text);
  return list.map((s) => ({ label: s.label, pair: splitHttpPair(s.text) }));
});
const isChain = computed(() => steps.value.length > 1 || steps.value[0]?.label !== "");
const height = computed(() => props.maxHeight ?? "420px");
</script>

<template>
  <div :class="{ 'eht-http-steps': isChain }">
    <div v-for="(s, i) in steps" :key="i" :class="{ 'eht-http-step': isChain }">
      <div v-if="isChain" class="eht-http-step-title">
        <strong>Passo {{ i + 1 }} de {{ steps.length }}</strong><span v-if="s.label"> · {{ s.label }}</span>
      </div>
      <div class="eht-http-pair">
        <div class="eht-http-pane">
          <div class="eht-http-label">Requisição</div>
          <pre class="eht-pre" :style="{ maxHeight: height }">{{ s.pair.request }}</pre>
        </div>
        <div class="eht-http-pane">
          <div class="eht-http-label">Resposta</div>
          <pre v-if="s.pair.hasResponse" class="eht-pre" :style="{ maxHeight: height }">{{ s.pair.response }}</pre>
          <p v-else class="eht-note" style="margin: 6px 0 0 0;">Texto sem resposta separada. Evidência manual ou capturada sem resposta.</p>
        </div>
      </div>
    </div>
  </div>
</template>
