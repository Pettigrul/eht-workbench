// Abre uma requisição do histórico numa sessão nova do Replay e leva o auditor até ela.
import type { FrontendSDK } from "../types.ts";

export async function openInReplay(sdk: FrontendSDK, requestId: string): Promise<void> {
  try {
    const session = await sdk.replay.createSession({ type: "ID", id: requestId });
    sdk.replay.openTab(session.id, { select: true });
    sdk.navigation.goTo({ id: "Replay" } as Parameters<FrontendSDK["navigation"]["goTo"]>[0]);
  } catch (e) {
    sdk.window.showToast(
      `Não foi possível abrir no Replay. A requisição pode não existir no histórico deste projeto. (${String(e)})`,
      { variant: "error" },
    );
  }
}
