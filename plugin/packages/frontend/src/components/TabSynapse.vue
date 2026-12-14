<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { situationOf, type ChecklistExecution, type FindingRecord, type WorkspaceSnapshot } from "@eht/shared";
import type { AgentChange, AgentHistory } from "@eht/shared/agent";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{ snapshot: WorkspaceSnapshot }>();
const emit = defineEmits<{ refresh: [] }>();
const sdk = useSDK();

const history = ref<AgentHistory | null>(null);
const loading = ref(false);
const busy = ref(false);
const runFilter = ref("");
const showFilter = ref<"all" | "applied" | "refused">("all");
const confirmBulk = ref(false);

async function load(): Promise<void> {
  loading.value = true;
  try {
    const res = await sdk.backend.getAgentHistory();
    if (res.kind === "Ok") history.value = res.value;
    else sdk.window.showToast(res.error, { variant: "error" });
  } finally {
    loading.value = false;
  }
}
onMounted(() => void load());
// Cada gravação do SYNAPSE recarrega o trabalho; o histórico acompanha.
watch(
  () => [props.snapshot.executions, props.snapshot.findings, props.snapshot.evidences, props.snapshot.endpoints],
  () => void load(),
);

async function toggleEnabled(enabled: boolean): Promise<void> {
  busy.value = true;
  try {
    const res = await sdk.backend.setAgentEnabled(enabled);
    if (res.kind === "Ok") {
      sdk.window.showToast(enabled ? "O SYNAPSE pode alterar este projeto." : "O SYNAPSE não altera mais este projeto.", { variant: "info" });
      await load();
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    busy.value = false;
  }
}

const runs = computed(() => Array.from(new Set((history.value?.changes ?? []).map((c) => c.runId))));

const rows = computed(() =>
  (history.value?.changes ?? []).filter((c) => {
    if (runFilter.value && c.runId !== runFilter.value) return false;
    if (showFilter.value === "applied" && c.status !== "applied") return false;
    if (showFilter.value === "refused" && c.status !== "refused" && c.status !== "needs_consent") return false;
    return true;
  }),
);

const execById = computed(() => new Map(props.snapshot.executions.map((e) => [e.catalogItemId, e])));
const findingById = computed(() => new Map(props.snapshot.findings.map((f) => [f.id, f])));

const pendingTargets = computed(() => [
  ...props.snapshot.executions
    .filter((e) => e.reviewState === "pending")
    .map((e) => ({ kind: "checklist" as const, id: e.catalogItemId, seen: e.updatedAt })),
  ...props.snapshot.findings.filter((f) => f.reviewState === "pending").map((f) => ({ kind: "finding" as const, id: f.id, seen: f.updatedAt })),
]);

async function markAllReviewed(): Promise<void> {
  busy.value = true;
  try {
    let done = 0;
    let changed = 0;
    // Marca só a versão que estava na tela quando o auditor confirmou.
    for (const t of pendingTargets.value) {
      const res = await sdk.backend.markReviewed(t.kind, t.id, t.seen);
      if (res.kind === "Ok" && res.value) done += 1;
      else changed += 1;
    }
    confirmBulk.value = false;
    const rest = changed > 0 ? ` ${changed} mudaram nesse meio-tempo e continuam não revisados.` : "";
    sdk.window.showToast(`${done} ${done === 1 ? "registro marcado" : "registros marcados"} como revisado.${rest}`, { variant: "success" });
    emit("refresh");
  } finally {
    busy.value = false;
  }
}

async function undo(c: AgentChange): Promise<void> {
  busy.value = true;
  try {
    const res = await sdk.backend.undoAgentChange(c.id);
    if (res.kind === "Ok") {
      sdk.window.showToast(res.value.message, { variant: "success" });
      emit("refresh");
      await load();
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    busy.value = false;
  }
}

const KIND_LABEL: Record<string, string> = {
  checklist: "Checklist",
  finding: "Vulnerabilidade",
  evidence: "Evidência",
  endpoint: "Endpoint",
};

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR");
}

function ownedByAuditor(before: unknown): boolean {
  const b = before as { agentOrigin?: string; reviewState?: string } | null;
  return !!b && !(b.agentOrigin === "synapse" && b.reviewState === "pending");
}

function whatChanged(c: AgentChange): string {
  if (c.functionName === "undo") return `Desfeito por você. ${c.message}`;
  if (c.status === "refused") return `Recusado: ${c.message} Nada mudou.`;
  if (c.status === "needs_consent") {
    const cur = c.before as { scopeClass?: string } | null;
    if (c.targetKind === "endpoint" && cur?.scopeClass === "pending") {
      return "Recusado: marcar como Autorizado amplia o escopo do SYNAPSE e exige a sua autorização. Nada mudou.";
    }
    return "Recusado: o registro foi preenchido ou revisado por você e o pedido veio sem a sua autorização. Nada mudou.";
  }
  if (c.status === "unchanged") return c.message;
  if (c.targetKind === "checklist") {
    const before = c.before as ChecklistExecution | null;
    const after = c.after as ChecklistExecution;
    const mine = before && ownedByAuditor(before) ? " Este item tinha sido preenchido por você." : "";
    return `Situação: ${situationOf(before ?? undefined)} → ${situationOf(after)}.${mine}`;
  }
  if (c.targetKind === "finding") {
    const before = c.before as FindingRecord | null;
    const after = c.after as FindingRecord;
    const cwe = after.cwe ? `, ${after.cwe}` : "";
    if (!before) return `Cadastrada como Rascunho, criticidade ${after.criticality}${cwe}.`;
    const crit = before.criticality !== after.criticality ? ` Criticidade ${before.criticality} → ${after.criticality}.` : "";
    const mine = ownedByAuditor(before) ? " Esta vulnerabilidade tinha sido preenchida por você." : "";
    return `Texto atualizado.${crit}${mine}`;
  }
  if (c.targetKind === "evidence") {
    const after = c.after as { caidoRequestId?: string | null; textOrigin?: string | null } | null;
    const ORIGIN: Record<string, string> = { caido_replay: "do Replay", browser: "do navegador", other: "de outra fonte" };
    const origin = after?.caidoRequestId
      ? `Criada a partir da requisição ${after.caidoRequestId}`
      : `Criada a partir de texto enviado pelo SYNAPSE, ${ORIGIN[after?.textOrigin ?? "other"] ?? "de outra fonte"}`;
    return `${origin}, já sanitizada.`;
  }
  return c.message;
}

function base(c: AgentChange): string {
  const parts = [c.investigationId];
  if (c.consent) parts.push(`autorização ${c.consent.consentId}`);
  if (c.activeTrafficUsed) parts.push("tráfego ativo");
  return parts.join(" · ");
}

function situation(c: AgentChange): { label: string; cls: string } {
  if (c.functionName === "undo") return { label: "Desfeito", cls: "eht-status--neutral" };
  if (c.undoneBy) return { label: "Desfeito", cls: "eht-status--neutral" };
  if (c.status === "refused" || c.status === "needs_consent") return { label: "Recusado", cls: "eht-status--fail" };
  if (c.status === "unchanged") return { label: "Sem mudança", cls: "eht-status--none" };
  const target =
    c.targetKind === "checklist" ? execById.value.get(c.targetId) : c.targetKind === "finding" ? findingById.value.get(c.targetId) : undefined;
  if (target && target.agentOrigin === "synapse" && target.reviewState === "pending") return { label: "Não revisado", cls: "eht-status--warn" };
  if (target) return { label: "Revisado", cls: "eht-status--ok" };
  return { label: "Gravado", cls: "eht-status--agent" };
}

function short(text: string): string {
  return text.length > 300 ? `${text.slice(0, 300)}…` : text;
}

function canUndo(c: AgentChange): boolean {
  return c.status === "applied" && c.functionName !== "undo" && !c.undoneBy;
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 12px;">
    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">SYNAPSE neste projeto</h3>
      </div>
      <label style="display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer;">
        <input
          type="checkbox"
          :checked="history?.enabled === true"
          :disabled="busy || !history"
          @change="toggleEnabled(($event.target as HTMLInputElement).checked)"
        />
        Permitir que o SYNAPSE altere este projeto
      </label>
      <p class="eht-note" style="margin: 6px 0 0 0;">
        Desligado, o plugin recusa todo pedido de gravação do SYNAPSE neste projeto e registra a recusa abaixo. A chave vale só para este
        projeto do Caido. Ela evita gravação no projeto errado. Não impede quem tem o token do Caido de chamar o plugin.
      </p>
      <p class="eht-note" style="margin: 6px 0 0 0;">
        O SYNAPSE não apaga nada, não confirma vulnerabilidade e não muda o que você preencheu sem a sua autorização no chat.
        Tudo o que ele grava fica marcado como não revisado até você salvar ou marcar como revisado.
      </p>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <div>
          <h3 class="eht-section-title">O que o SYNAPSE fez neste projeto</h3>
          <p class="eht-note" style="margin: 2px 0 0 0;">O histórico só cresce. Desfazer volta o valor anterior e grava uma linha nova.</p>
        </div>
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <select v-model="runFilter" class="eht-select" aria-label="Execução" style="width: auto;">
            <option value="">Todas as execuções</option>
            <option v-for="r in runs" :key="r" :value="r">Execução {{ r }}</option>
          </select>
          <select v-model="showFilter" class="eht-select" aria-label="Mostrar" style="width: auto;">
            <option value="all">Mostrar tudo</option>
            <option value="applied">Só o que foi gravado</option>
            <option value="refused">Só recusas</option>
          </select>
          <button class="eht-btn eht-btn--sm" :disabled="busy || pendingTargets.length === 0" @click="confirmBulk = true">
            Marcar todos como revisados
          </button>
        </div>
      </div>

      <div v-if="confirmBulk" class="eht-section" style="border-color: #F4A800; margin: 0 0 12px 0;">
        <p class="eht-note" style="margin: 0 0 8px 0;">
          Marcar {{ pendingTargets.length }} {{ pendingTargets.length === 1 ? "registro" : "registros" }} como revisado sem abrir cada um?
          A marca diz que você conferiu o conteúdo.
        </p>
        <div style="display: flex; gap: 8px;">
          <button class="eht-btn eht-btn--sm eht-btn--primary" :disabled="busy" @click="markAllReviewed">Marcar todos</button>
          <button class="eht-btn eht-btn--sm" @click="confirmBulk = false">Cancelar</button>
        </div>
      </div>

      <p v-if="history && history.pendingReview > 0" class="eht-note" style="margin: 0 0 10px 0;">
        {{ history.pendingReview }} {{ history.pendingReview === 1 ? "registro aguarda" : "registros aguardam" }} a sua revisão na checklist e nas vulnerabilidades.
      </p>

      <div v-if="loading && !history" class="eht-note">Carregando o histórico…</div>
      <div v-else-if="rows.length === 0" class="eht-note">Nenhuma alteração do SYNAPSE neste projeto.</div>
      <table v-else class="eht-table">
        <thead>
          <tr>
            <th style="width: 150px;">Quando</th>
            <th style="width: 220px;">Onde</th>
            <th>O que mudou</th>
            <th style="width: 180px;">Base</th>
            <th style="width: 120px;">Situação</th>
            <th style="width: 90px;">Ação</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in rows" :key="c.id">
            <td style="font-variant-numeric: tabular-nums;">{{ when(c.createdAt) }}</td>
            <td>
              <div>{{ KIND_LABEL[c.targetKind] ?? "Pedido" }}</div>
              <div class="eht-note" style="margin: 0; word-break: break-word;">{{ c.targetLabel || c.targetId || "—" }}</div>
            </td>
            <td>
              <div>{{ whatChanged(c) }}</div>
              <div v-if="c.rationale && c.functionName !== 'undo'" class="eht-note" style="margin: 2px 0 0 0;">Motivo do SYNAPSE: {{ short(c.rationale) }}</div>
            </td>
            <td class="eht-mono" style="font-size: 12px; word-break: break-all;">{{ base(c) }}</td>
            <td><span class="eht-status" :class="situation(c).cls">{{ situation(c).label }}</span></td>
            <td>
              <button v-if="canUndo(c)" class="eht-btn eht-btn--sm" :disabled="busy" @click="undo(c)">Desfazer</button>
              <span v-else class="eht-note" style="margin: 0;">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="eht-note" style="margin: 10px 0 0 0;">
        Desfazer só volta o valor se ninguém mexeu no registro depois. Se você já editou, o plugin avisa e o ajuste fica com você.
      </p>
    </div>
  </div>
</template>
