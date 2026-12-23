// Abre uma requisição do histórico numa sessão nova do Replay e leva o auditor até ela.
import type { FrontendSDK } from "../types.ts";

export async function openInReplay(sdk: FrontendSDK, requestId: string): Promise<void> {
  try {
    // No Caido 0.58, createSession não devolve a sessão. A sessão nova é a que não existia antes.
    const before = new Set(sdk.replay.getSessions().map((s) => s.id));
    const created = (await sdk.replay.createSession({ type: "ID", id: requestId })) as { id?: string } | undefined;
    const sessionId = created?.id ?? sdk.replay.getSessions().find((s) => !before.has(s.id))?.id;
    if (sessionId) sdk.replay.openTab(sessionId, { select: true });
    sdk.navigation.goTo({ id: "Replay" } as Parameters<FrontendSDK["navigation"]["goTo"]>[0]);
  } catch (e) {
    sdk.window.showToast(
      `Não foi possível abrir no Replay. A requisição pode não existir no histórico deste projeto. (${String(e)})`,
      { variant: "error" },
    );
  }
}
