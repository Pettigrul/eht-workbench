// Confirmação em dois cliques para exclusões. O primeiro clique arma o botão, que passa a
// mostrar "Confirmar"; o segundo, dentro do prazo, executa. Sem caixa de diálogo do navegador,
// que a janela do Caido pode não mostrar.
import { onBeforeUnmount, ref } from "vue";

export function useConfirmClick(timeoutMs = 4000) {
  const pending = ref("");
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear(): void {
    pending.value = "";
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }

  function confirmClick(key: string, action: () => unknown): void {
    if (pending.value === key) {
      clear();
      void action();
      return;
    }
    clear();
    pending.value = key;
    timer = setTimeout(clear, timeoutMs);
  }

  function isPending(key: string): boolean {
    return pending.value === key;
  }

  onBeforeUnmount(clear);
  return { confirmClick, isPending };
}
