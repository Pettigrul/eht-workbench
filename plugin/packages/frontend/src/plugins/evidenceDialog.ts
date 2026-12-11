import { markRaw } from "vue";
import type { DialogComponent } from "@caido/sdk-frontend";
import type { FrontendSDK } from "../types.ts";
import EvidencePreviewDialog from "../views/EvidencePreviewDialog.vue";

export type EvidenceDialogInput =
  | { mode: "request"; requestId: string; title?: string; caption?: string; profileName?: string }
  | { mode: "manual"; rawText: string; title: string; caption?: string; profileName?: string };

// Abre a prévia sanitizada. Nada é salvo antes de o auditor confirmar na janela.
export function openEvidencePreview(sdk: FrontendSDK, input: EvidenceDialogInput, onSaved?: () => void): void {
  let dialog: { close: () => void } | undefined;
  const definition = {
    component: markRaw(EvidencePreviewDialog),
    props: { sdk, ...input },
    events: {
      close: () => dialog?.close(),
      saved: () => onSaved?.(),
    },
  } as unknown as DialogComponent;
  dialog = sdk.window.showDialog(definition, {
    title: "Prévia da evidência sanitizada",
    modal: true,
    closeOnEscape: true,
    draggable: false,
  });
}
