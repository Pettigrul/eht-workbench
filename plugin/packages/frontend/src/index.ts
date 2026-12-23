import { Classic } from "@caido/primevue";
import PrimeVue from "primevue/config";
import { createApp, markRaw, type Plugin } from "vue";
import type { CommandContext, ResponseViewModeOptions, ResponseViewModeProps } from "@caido/sdk-frontend";
import { EVIDENCE_MAX_STEPS } from "@eht/shared";
import { openEvidencePreview } from "./plugins/evidenceDialog.ts";
import { SDKPlugin } from "./plugins/sdk.ts";
import "./styles/index.css";
import type { FrontendSDK } from "./types.ts";
import App from "./views/App.vue";
import EhtViewMode from "./views/EhtViewMode.vue";

const ROUTE_PATH = "/eht-workbench";
const CMD_QUEUE = "eht-workbench.add-to-queue";
const CMD_EVIDENCE = "eht-workbench.capture-evidence";

function runGuarded(sdk: FrontendSDK, fn: () => Promise<void>): void {
  fn().catch((e) => {
    sdk.window.showToast(`Erro na operação: ${String(e)}`, { variant: "error" });
  });
}

function extractRequestIds(sdk: FrontendSDK, ctx: CommandContext): string[] {
  if (ctx.type === "RequestRowContext") {
    return ctx.requests.map((r) => r.id);
  }
  if (ctx.type === "RequestContext" && "id" in ctx.request && typeof ctx.request.id === "string") {
    return [ctx.request.id];
  }
  if (ctx.type === "ResponseContext") {
    return [ctx.request.id];
  }
  const page = sdk.window.getContext().page;
  if (page && page.kind === "HTTPHistory" && page.selection.kind === "Selected") {
    return [page.selection.main, ...page.selection.secondary];
  }
  // No Replay, vale a requisição enviada que está na tela. Rascunho ainda não enviado não tem
  // registro no histórico; nesse caso o auditor envia antes de salvar.
  if (page && page.kind === "Replay") {
    // getSelectedExchange só existe a partir do Caido 0.60. No 0.58, a entrada atual traz o id.
    const replay = sdk.replay as unknown as {
      getSelectedExchange?: () => { kind: string; request: { id: string } } | undefined;
      getCurrentEntry?: () => { requestId?: string } | undefined;
    };
    if (typeof replay.getSelectedExchange === "function") {
      const exchange = replay.getSelectedExchange();
      if (exchange && exchange.kind === "HTTP") return [exchange.request.id];
    } else if (typeof replay.getCurrentEntry === "function") {
      const entry = replay.getCurrentEntry();
      if (entry?.requestId) return [entry.requestId];
    }
  }
  return [];
}

export const init = (sdk: FrontendSDK) => {
  const root = document.createElement("div");
  Object.assign(root.style, { height: "100%", width: "100%" });
  root.id = "plugin--eht-workbench";

  sdk.navigation.addPage(ROUTE_PATH, { body: root });
  sdk.sidebar.registerItem("EHT Workbench", ROUTE_PATH, { icon: "fas fa-cube" });

  sdk.commands.register(CMD_QUEUE, {
    name: "EHT: Salvar na fila de análise",
    group: "EHT Workbench",
    run: (ctx) => {
      runGuarded(sdk, async () => {
        const ids = extractRequestIds(sdk, ctx);
        if (ids.length === 0) {
          sdk.window.showToast("Selecione ao menos uma requisição.", { variant: "warning" });
          return;
        }
        const res = await sdk.backend.addRequestsToQueue(ids);
        if (res.kind === "Ok") {
          sdk.window.showToast(`${res.value.added === 1 ? "1 requisição enviada" : `${res.value.added} requisições enviadas`} para a fila de análise.`, { variant: "success" });
        } else {
          sdk.window.showToast(res.error, { variant: "error" });
        }
      });
    },
  });

  sdk.commands.register(CMD_EVIDENCE, {
    name: "EHT: Capturar evidência sanitizada",
    group: "EHT Workbench",
    run: (ctx) => {
      runGuarded(sdk, async () => {
        const ids = extractRequestIds(sdk, ctx);
        const firstId = ids[0];
        if (!firstId) {
          sdk.window.showToast("Selecione uma requisição para capturar como evidência.", { variant: "warning" });
          return;
        }
        // Abre a prévia; a evidência só é gravada depois da confirmação do auditor.
        // Várias requisições selecionadas viram uma evidência em cadeia, um passo por requisição.
        const unique = Array.from(new Set(ids));
        if (unique.length > EVIDENCE_MAX_STEPS) {
          sdk.window.showToast(
            `Uma evidência em cadeia aceita até ${EVIDENCE_MAX_STEPS} requisições. Foram selecionadas ${unique.length}.`,
            { variant: "warning" },
          );
          return;
        }
        if (unique.length > 1) openEvidencePreview(sdk, { mode: "chain", requestIds: unique });
        else openEvidencePreview(sdk, { mode: "request", requestId: firstId });
      });
    },
  });

  sdk.menu.registerItem({ type: "RequestRow", commandId: CMD_QUEUE, leadingIcon: "fas fa-list-check" });
  sdk.menu.registerItem({ type: "Request", commandId: CMD_QUEUE, leadingIcon: "fas fa-list-check" });
  sdk.menu.registerItem({ type: "Response", commandId: CMD_QUEUE, leadingIcon: "fas fa-list-check" });

  // Barra da sessão no Replay: salvar sem abrir o menu de contexto.
  type ReplaySlotName = Parameters<FrontendSDK["replay"]["addToSlot"]>[0];
  const replayToolbar = "session-toolbar-secondary" as ReplaySlotName;
  sdk.replay.addToSlot(replayToolbar, { type: "Command", commandId: CMD_QUEUE, icon: "fas fa-list-check" });
  sdk.replay.addToSlot(replayToolbar, { type: "Command", commandId: CMD_EVIDENCE, icon: "fas fa-camera" });

  sdk.menu.registerItem({ type: "RequestRow", commandId: CMD_EVIDENCE, leadingIcon: "fas fa-camera" });
  sdk.menu.registerItem({ type: "Request", commandId: CMD_EVIDENCE, leadingIcon: "fas fa-camera" });
  sdk.menu.registerItem({ type: "Response", commandId: CMD_EVIDENCE, leadingIcon: "fas fa-camera" });

  const viewModeDef: ResponseViewModeOptions<ResponseViewModeProps> = {
    label: "EHT",
    view: {
      component: markRaw(EhtViewMode) as unknown as ResponseViewModeOptions<ResponseViewModeProps>["view"]["component"],
    },
  };
  sdk.httpHistory.addResponseViewMode(viewModeDef);
  sdk.replay.addResponseViewMode(viewModeDef);

  const app = createApp(App);
  app.use(PrimeVue as unknown as Plugin, { unstyled: true, pt: Classic });
  app.use(SDKPlugin, sdk);
  app.mount(root);
};
