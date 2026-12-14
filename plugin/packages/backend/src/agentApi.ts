// Registro das funções da operação direta do SYNAPSE e das funções que a tela usa para
// acompanhar, revisar e desfazer. A regra fica em agentCore.ts.
import crypto from "crypto";
import {
  AgentChecklistInputSchema,
  AgentEndpointInputSchema,
  AgentEvidenceInputSchema,
  AgentFindingInputSchema,
  AgentScopeInputSchema,
  AgentStateInputSchema,
  buildAgentState,
  parseAgentInput,
} from "@eht/shared/agent";
import { err, joinHttpPair, ok } from "@eht/shared";
import {
  agentAddEndpoint,
  agentAddEvidence,
  agentSaveFindingDraft,
  agentSetChecklistResult,
  agentSetEndpointScope,
  isAgentEnabled,
  loadAgentHistory,
  markReviewed,
  setAgentEnabled,
  undoAgentChange,
  ProjectChanged,
  type AgentDb,
  type AgentDeps,
} from "./agentCore.ts";
import { getDb, loadDeclaredScope, loadWorkspaceSnapshot, withSerializedWrite, withTransaction } from "./db.ts";
import type { BackendSDK } from "./types.ts";

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
}

export function registerAgentApi(sdk: BackendSDK, project: () => { id: string | null; name: string | null }): void {
  const agentDb = async (): Promise<AgentDb> => (await getDb(sdk)) as unknown as AgentDb;

  async function deps(): Promise<AgentDeps | null> {
    const projectId = project().id;
    if (!projectId) return null;
    const db = await agentDb();
    return {
      db,
      projectId,
      activeProjectId: () => project().id,
      nowIso: () => new Date().toISOString(),
      newId,
      withWrite: (fn) => withSerializedWrite(() => withTransaction(db, fn)),
      declaredScope: async () => loadDeclaredScope(await getDb(sdk), projectId),
      readRequest: async (requestId) => {
        let pair: Awaited<ReturnType<typeof sdk.requests.get>>;
        try {
          pair = await sdk.requests.get(requestId);
        } catch {
          pair = undefined;
        }
        // O histórico lido é sempre o do projeto ativo: se ele mudou, a leitura não serve.
        if (project().id !== projectId) throw new ProjectChanged();
        if (!pair) return null;
        const req = pair.request;
        const respRaw = pair.response ? pair.response.getRaw().toText() : "(Sem resposta registrada)";
        return { raw: joinHttpPair(req.getRaw().toText(), respRaw), method: req.getMethod(), host: req.getHost(), path: req.getPath() };
      },
    };
  }

  const noProject = "Nenhum projeto ativo no Caido. Nada foi gravado.";

  // Cada escrita: valida a entrada não confiável, grava e avisa a tela para recarregar.
  function write<T>(
    name: Parameters<typeof sdk.api.register>[0],
    schema: Parameters<typeof parseAgentInput<T>>[0],
    run: (d: AgentDeps, input: T, removed: number) => ReturnType<typeof agentSetChecklistResult>,
  ): void {
    sdk.api.register(name, async (_sdk: unknown, raw: unknown) => {
      const parsed = parseAgentInput(schema, raw);
      if (!parsed.ok) return err(parsed.error);
      const d = await deps();
      if (!d) return err(noProject);
      const res = await run(d, parsed.value, parsed.removedChars);
      // Só gravação muda a tela; recusa e repetição não recarregam o trabalho.
      if (res.kind === "Ok" && res.value.status === "applied") sdk.api.send("eht:workspace-updated", "agent");
      return res;
    });
  }

  sdk.api.register("agent_getState", async (_sdk, raw: unknown) => {
    const parsed = parseAgentInput(AgentStateInputSchema, raw);
    if (!parsed.ok) return err(parsed.error);
    const { id, name } = project();
    if (!id) return err(noProject);
    if (parsed.value.caidoProjectId !== id) return err("O projeto ativo do Caido não é o do pedido.");
    const snap = await loadWorkspaceSnapshot(sdk, id, name);
    return ok(buildAgentState(snap, await isAgentEnabled(await agentDb(), id)));
  });

  write("agent_setChecklistResult", AgentChecklistInputSchema, agentSetChecklistResult);
  write("agent_saveFindingDraft", AgentFindingInputSchema, agentSaveFindingDraft);
  write("agent_addEvidence", AgentEvidenceInputSchema, agentAddEvidence);
  write("agent_addEndpoint", AgentEndpointInputSchema, agentAddEndpoint);
  write("agent_setEndpointScope", AgentScopeInputSchema, agentSetEndpointScope);

  sdk.api.register("getAgentHistory", async () => {
    const id = project().id;
    if (!id) return err(noProject);
    return ok(await loadAgentHistory(await agentDb(), id));
  });

  sdk.api.register("setAgentEnabled", async (_sdk, enabled: boolean) => {
    const id = project().id;
    if (!id) return err(noProject);
    const db = await agentDb();
    await withSerializedWrite(() => setAgentEnabled(db, id, enabled === true));
    return ok(enabled === true);
  });

  sdk.api.register("markReviewed", async (_sdk, kind: "checklist" | "finding", targetId: string, seenUpdatedAt: string) => {
    const id = project().id;
    if (!id) return err(noProject);
    if (kind !== "checklist" && kind !== "finding") return err("Tipo de registro inválido.");
    const db = await agentDb();
    const changed = await withSerializedWrite(() => markReviewed(db, id, kind, String(targetId), String(seenUpdatedAt ?? "")));
    sdk.api.send("eht:workspace-updated", "review");
    return ok(changed);
  });

  sdk.api.register("undoAgentChange", async (_sdk, changeId: string) => {
    const d = await deps();
    if (!d) return err(noProject);
    const res = await undoAgentChange(d, String(changeId));
    if (res.kind === "Ok") sdk.api.send("eht:workspace-updated", "agent-undo");
    return res;
  });
}
