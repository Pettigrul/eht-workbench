import { inject, type InjectionKey, type Plugin } from "vue";
import type { FrontendSDK } from "../types";

const SDKKey: InjectionKey<FrontendSDK> = Symbol("EhtSpikeSDK");

export const SDKPlugin: Plugin = {
  install(app, sdk: FrontendSDK) {
    app.provide(SDKKey, sdk);
  },
};

export function useSDK(): FrontendSDK {
  const sdk = inject(SDKKey);
  if (!sdk) {
    throw new Error("FrontendSDK not provided");
  }
  return sdk;
}
