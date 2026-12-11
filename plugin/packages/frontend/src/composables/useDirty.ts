import { computed, ref } from "vue";

// Compara o formulário com a última versão carregada ou salva.
// Enquanto houver alteração pendente, as telas não sobrescrevem o formulário
// com dados que chegam do backend.
export function useDirty<T>(form: T) {
  const baseline = ref(JSON.stringify(form));
  const isDirty = computed(() => JSON.stringify(form) !== baseline.value);
  function markClean(): void {
    baseline.value = JSON.stringify(form);
  }
  return { isDirty, markClean };
}
