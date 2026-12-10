import { inject, type InjectionKey, type Plugin } from "vue";
import type { FrontendSDK } from "../types.ts";

const SDKKey: InjectionKey<FrontendSDK> = Symbol("EhtWorkbenchSDK");

export const SDKPlugin: Plugin = {
  install(app, sdk: FrontendSDK) {
    app.provide(SDKKey, sdk);
  },
};

export function useSDK(): FrontendSDK {
  const sdk = inject(SDKKey);
  if (!sdk) throw new Error("FrontendSDK indisponível");
  return sdk;
}
