import { Classic } from "@caido/primevue";
import PrimeVue from "primevue/config";
import { createApp, markRaw, type Plugin } from "vue";
import type { CommandContext, ResponseViewModeOptions, ResponseViewModeProps } from "@caido/sdk-frontend";
import { SDKPlugin } from "./plugins/sdk";
import "./styles/index.css";
import type { FrontendSDK } from "./types";
import App from "./views/App.vue";
import EhtViewMode from "./views/EhtViewMode.vue";

const ROUTE_PATH = "/eht-spike";
const CMD_TEST_SELECTION = "eht-spike.test-selection";

function runGuarded(sdk: FrontendSDK, fn: () => Promise<void>): void {
  fn().catch((e) => {
    sdk.window.showToast(`EHT Spike erro: ${String(e)}`, { variant: "error" });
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
  // Official fallback for shortcut / BaseContext via sdk.window.getContext().page (zero DOM hacks!)
  const page = sdk.window.getContext().page;
  if (page && page.kind === "HTTPHistory" && page.selection.kind === "Selected") {
    return [page.selection.main, ...page.selection.secondary];
  }
  return [];
}

export const init = (sdk: FrontendSDK) => {
  const root = document.createElement("div");
  Object.assign(root.style, { height: "100%", width: "100%" });
  root.id = "plugin--eht-workbench-spike";

  // Register navigation & sidebar before Vue mount for graceful degradation (vigolium pattern)
  sdk.navigation.addPage(ROUTE_PATH, { body: root });
  sdk.sidebar.registerItem("EHT Spike (F0)", ROUTE_PATH, { icon: "fas fa-shield-halved" });

  // Official Context Menu + Command registration
  sdk.commands.register(CMD_TEST_SELECTION, {
    name: "EHT Spike: Capturar Selecao",
    group: "EHT Spike",
    run: (ctx) => {
      runGuarded(sdk, async () => {
        const ids = extractRequestIds(sdk, ctx);
        if (ids.length === 0) {
          sdk.window.showToast("Nenhuma requisicao selecionada.", { variant: "warning" });
          return;
        }
        const res = await sdk.backend.recordSelectedRequests(ids);
        if (res.kind === "Ok") {
          sdk.window.showToast(`Capturado(s) ${res.value.recorded} request(s) no projeto ${res.value.projectId}`, {
            variant: "success",
          });
        } else {
          sdk.window.showToast(res.error, { variant: "error" });
        }
      });
    },
  });

  sdk.menu.registerItem({ type: "RequestRow", commandId: CMD_TEST_SELECTION, leadingIcon: "fas fa-shield-halved" });
  sdk.menu.registerItem({ type: "Request", commandId: CMD_TEST_SELECTION, leadingIcon: "fas fa-shield-halved" });
  sdk.menu.registerItem({ type: "Response", commandId: CMD_TEST_SELECTION, leadingIcon: "fas fa-shield-halved" });

  // Official static ViewMode tab in HTTP History and Replay (no unregister needed, zero reload!)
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
