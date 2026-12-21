// Mantém o Caido em dia com o que o auditor faz no plugin, sem tela nova:
// - o Finding nativo acompanha o título, a descrição e a situação da vulnerabilidade;
// - a requisição usada como evidência ganha cor no HTTP History, se o auditor quiser.
// As duas coisas usam o GraphQL do próprio Caido pelo SDK do frontend. Falha aqui nunca
// impede o salvamento no plugin; no máximo vira um aviso.
import { caidoFindingText, type FindingRecord } from "@eht/shared";
import type { FrontendSDK } from "../types.ts";

// Francia, do DS BV. Cor que o Caido mostra na linha do HTTP History.
export const EVIDENCE_ROW_COLOR = "#2280EC";

type PluginPrefs = { markEvidenceInHistory?: boolean };

function prefs(sdk: FrontendSDK): PluginPrefs {
  const v = sdk.storage.get();
  return v && typeof v === "object" && !Array.isArray(v) ? (v as PluginPrefs) : {};
}

export function markEvidenceInHistory(sdk: FrontendSDK): boolean {
  return prefs(sdk).markEvidenceInHistory !== false;
}

export async function setMarkEvidenceInHistory(sdk: FrontendSDK, on: boolean): Promise<void> {
  await sdk.storage.set({ ...prefs(sdk), markEvidenceInHistory: on });
}

// Pinta as requisições da evidência. Requisição que já tem cor fica como está, para não trocar
// uma cor posta à mão. Excluir a evidência não apaga a cor pelo mesmo motivo.
export async function colorEvidenceRequests(sdk: FrontendSDK, requestIds: string[]): Promise<void> {
  if (!markEvidenceInHistory(sdk) || requestIds.length === 0) return;
  let failed = 0;
  for (const id of requestIds) {
    try {
      const current = await sdk.graphql.request({ id });
      if (current.request?.metadata?.color) continue;
      await sdk.graphql.updateRequestMetadata({ id, input: { color: EVIDENCE_ROW_COLOR } });
    } catch {
      failed++;
    }
  }
  if (failed > 0) {
    sdk.window.showToast(`A evidência foi salva, mas ${failed === 1 ? "uma requisição não recebeu" : `${failed} requisições não receberam`} a cor no HTTP History.`, {
      variant: "warning",
    });
  }
}

// Aviso de Finding apagado no Caido sai uma vez por sessão, não a cada salvamento.
const missingWarned = new Set<string>();

export async function syncCaidoFinding(sdk: FrontendSDK, f: FindingRecord, removed = false): Promise<void> {
  if (!f.caidoFindingId) return;
  const text = caidoFindingText(f);
  const input = removed ? { hidden: true } : text;
  try {
    const res = await sdk.graphql.updateFinding({ id: f.caidoFindingId, input });
    const error = res.updateFinding.error;
    if (error && !missingWarned.has(f.caidoFindingId)) {
      missingWarned.add(f.caidoFindingId);
      sdk.window.showToast(
        error.__typename === "UnknownIdUserError"
          ? "O Finding desta vulnerabilidade não existe mais no Caido. O plugin seguiu sem ele."
          : "Não foi possível atualizar o Finding no Caido. A vulnerabilidade foi salva no plugin.",
        { variant: "warning" },
      );
    }
  } catch {
    sdk.window.showToast("Não foi possível atualizar o Finding no Caido. A vulnerabilidade foi salva no plugin.", { variant: "warning" });
  }
}
