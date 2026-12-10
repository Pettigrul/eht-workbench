import { Classic } from "@caido/primevue";
import PrimeVue from "primevue/config";
import { createApp, markRaw, type Plugin } from "vue";
import type { CommandContext, ResponseViewModeOptions, ResponseViewModeProps } from "@caido/sdk-frontend";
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
  return [];
}

export const init = (sdk: FrontendSDK) => {
  const root = document.createElement("div");
  Object.assign(root.style, { height: "100%", width: "100%" });
  root.id = "plugin--eht-workbench";

  sdk.navigation.addPage(ROUTE_PATH, { body: root });
  sdk.sidebar.registerItem("EHT Workbench", ROUTE_PATH, { icon: "fas fa-shield-halved" });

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
          sdk.window.showToast(`${res.value.added} requisição(ões) enviada(s) para a fila de análise.`, { variant: "success" });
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
        const res = await sdk.backend.captureEvidenceFromRequest({ requestId: firstId });
        if (res.kind === "Ok") {
          sdk.window.showToast(
            `Evidência salva (${res.value.redactionsCount} dado(s) sensível(is) ocultado(s)).`,
            { variant: "success" },
          );
        } else {
          sdk.window.showToast(res.error, { variant: "error" });
        }
      });
    },
  });

  sdk.menu.registerItem({ type: "RequestRow", commandId: CMD_QUEUE, leadingIcon: "fas fa-list-check" });
  sdk.menu.registerItem({ type: "Request", commandId: CMD_QUEUE, leadingIcon: "fas fa-list-check" });
  sdk.menu.registerItem({ type: "Response", commandId: CMD_QUEUE, leadingIcon: "fas fa-list-check" });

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
