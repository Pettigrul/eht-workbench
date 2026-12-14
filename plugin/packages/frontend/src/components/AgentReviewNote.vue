<script setup lang="ts">
// Faixa do formulário para registro gravado pelo SYNAPSE: quando foi e se já houve revisão.
const props = defineProps<{ updatedAt: string; pending: boolean; busy?: boolean }>();
const emit = defineEmits<{ review: [] }>();

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : ` em ${d.toLocaleString("pt-BR")}`;
}
</script>

<template>
  <div
    class="eht-section"
    :style="`margin: 0 0 12px 0; padding: 10px 12px; border-color: ${props.pending ? '#F4A800' : '#8CAEE2'};`"
  >
    <template v-if="props.pending">
      <p style="margin: 0 0 6px 0; font-size: 13px;">
        <strong>Preenchido pelo SYNAPSE{{ when(props.updatedAt) }}. Você ainda não revisou.</strong>
      </p>
      <p class="eht-note" style="margin: 0 0 8px 0;">
        Confira os campos. Se mudar algo e salvar, o item conta como revisado. Se estiver tudo certo, marque como revisado.
      </p>
      <button class="eht-btn eht-btn--sm" :disabled="props.busy" @click="emit('review')">Marcar como revisado</button>
    </template>
    <p v-else class="eht-note" style="margin: 0;">Preenchido pelo SYNAPSE e revisado por você.</p>
  </div>
</template>
