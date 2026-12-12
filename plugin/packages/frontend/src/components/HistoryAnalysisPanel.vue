<script setup lang="ts">
// Análise passiva do histórico: sessão, conferência por host e parâmetros.
// Só lê o que o Caido guardou. Cada achado aponta o item do WSTG; nada é marcado sozinho.
import { computed, onMounted, ref } from "vue";
import { qtd, type PassiveReport } from "@eht/shared";
import { useSDK } from "../plugins/sdk.ts";

const sdk = useSDK();
const report = ref<PassiveReport | null>(null);
const running = ref(false);
const paramSearch = ref("");
const onlyTagged = ref(true);

onMounted(async () => {
  const res = await sdk.backend.getPassiveReport();
  if (res.kind === "Ok") report.value = res.value;
});

async function run(): Promise<void> {
  running.value = true;
  try {
    const res = await sdk.backend.runPassiveAnalysis();
    if (res.kind === "Ok") {
      report.value = res.value;
      sdk.window.showToast(`${qtd(res.value.requestsAnalyzed, "requisição analisada", "requisições analisadas")}.`, { variant: "success" });
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    running.value = false;
  }
}

const filteredParams = computed(() => {
  const r = report.value;
  if (!r) return [];
  const q = paramSearch.value.trim().toLowerCase();
  return r.params.filter((p) => (!onlyTagged.value || p.tags.length > 0) && (!q || p.name.toLowerCase().includes(q))).slice(0, 300);
});

const hostsWithIssues = computed(() => (report.value?.hosts ?? []).filter((h) => h.issues.length > 0));

const signalsText = computed(() => {
  const s = report.value?.signals;
  if (!s) return "";
  const parts = [
    s.graphql > 0 ? qtd(s.graphql, "requisição GraphQL", "requisições GraphQL") : "nenhuma requisição GraphQL",
    s.websocket > 0 ? qtd(s.websocket, "conexão WebSocket", "conexões WebSocket") : "nenhum WebSocket",
    s.fileUpload > 0 ? qtd(s.fileUpload, "envio de arquivo", "envios de arquivo") : "nenhum envio de arquivo",
    s.xmlBody > 0 ? qtd(s.xmlBody, "corpo XML", "corpos XML") : "nenhum corpo XML",
    s.plainHttp > 0 ? qtd(s.plainHttp, "requisição sem TLS", "requisições sem TLS") : "todas com TLS",
  ];
  return `${parts.join(", ")}.`;
});

const when = computed(() => (report.value ? new Date(report.value.createdAt).toLocaleString("pt-BR") : ""));
</script>

<template>
  <div>
    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Análise do histórico</h3>
        <button class="eht-btn eht-btn--primary" :disabled="running" @click="run">
          {{ running ? "Analisando..." : report ? "Analisar de novo" : "Analisar o histórico" }}
        </button>
      </div>
      <p class="eht-note" style="margin: 0;">
        Lê o histórico do Caido, das requisições mais recentes para as mais antigas, sem enviar nada ao alvo. Entram só os
        hosts do escopo declarado e os de endpoints autorizados. Valores de parâmetros, cookies e tokens não são guardados:
        só nomes, forma do valor e atributos. Cada ponto indica o item da checklist; quem decide é você.
      </p>
      <p v-if="report" class="eht-note" style="margin: 8px 0 0 0;">
        {{ qtd(report.requestsAnalyzed, "requisição analisada", "requisições analisadas") }} em {{ when }}.
        <template v-if="report.truncated">O limite de 10 mil requisições foi atingido; as mais antigas ficaram de fora.</template>
        {{ signalsText }}
      </p>
    </div>

    <template v-if="report">
      <div class="eht-section">
        <div class="eht-section-head">
          <h3 class="eht-section-title">Sessão e autenticação</h3>
        </div>
        <p v-if="report.session.length === 0" class="eht-note" style="margin: 0;">Nenhum mecanismo de sessão reconhecido no histórico analisado.</p>
        <div v-for="m in report.session" :key="m.label" class="eht-section" style="margin: 0 0 10px 0;">
          <strong style="display: block; margin-bottom: 4px;">{{ m.label }}</strong>
          <p class="eht-note" style="margin: 0 0 6px 0;">Visto em: {{ m.where.join(", ") }}.</p>
          <ul v-if="m.details.length > 0" style="margin: 0 0 8px 0; padding-left: 18px; font-size: 13px;">
            <li v-for="d in m.details" :key="d">{{ d }}</li>
          </ul>
          <div class="eht-label" style="margin-bottom: 4px;">O que testar</div>
          <ul style="margin: 0 0 6px 0; padding-left: 18px; font-size: 13px;">
            <li v-for="t in m.tests" :key="t.text">
              {{ t.text }} <span class="eht-mono" style="opacity: 0.75;">{{ t.wstg.join(", ") }}</span>
            </li>
          </ul>
          <p v-if="m.examples.length > 0" class="eht-note eht-mono" style="margin: 0; word-break: break-all;">
            Exemplos: {{ m.examples.join(" · ") }}
          </p>
        </div>
      </div>

      <div class="eht-section">
        <div class="eht-section-head">
          <h3 class="eht-section-title">Conferência por host</h3>
        </div>
        <p v-if="hostsWithIssues.length === 0" class="eht-note" style="margin: 0;">Nenhum ponto de atenção nos cabeçalhos e respostas analisados.</p>
        <div v-for="h in hostsWithIssues" :key="h.host" style="margin-bottom: 14px;">
          <div class="eht-mono" style="font-weight: 700; margin-bottom: 4px;">
            {{ h.host }} <span class="eht-note" style="font-family: inherit;">({{ qtd(h.samples, "requisição", "requisições") }})</span>
          </div>
          <table class="eht-table eht-table--fixed">
            <colgroup>
              <col style="width: 34%;" />
              <col style="width: 22%;" />
              <col style="width: 90px;" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>Ponto de atenção</th>
                <th>Item da checklist</th>
                <th style="text-align: right;">Vezes</th>
                <th>Exemplo</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="i in h.issues" :key="i.key">
                <td>
                  <span class="eht-status eht-status--warn">{{ i.label }}</span>
                  <div class="eht-note" style="margin: 2px 0 0 0;">{{ i.detail }}</div>
                </td>
                <td class="eht-mono">{{ i.wstg.join(", ") }}</td>
                <td style="text-align: right;">{{ i.count }}</td>
                <td class="eht-mono">{{ i.examples[0] ?? "" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="eht-section">
        <div class="eht-section-head">
          <h3 class="eht-section-title">Parâmetros ({{ report.params.length }})</h3>
        </div>
        <div style="display: flex; gap: 12px; align-items: center; margin-bottom: 10px; flex-wrap: wrap;">
          <input v-model="paramSearch" class="eht-input" style="max-width: 320px;" placeholder="Buscar parâmetro" />
          <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer;">
            <input v-model="onlyTagged" type="checkbox" /> Só os que merecem teste
          </label>
        </div>
        <p v-if="filteredParams.length === 0" class="eht-note" style="margin: 0;">Nenhum parâmetro com esse filtro.</p>
        <table v-else class="eht-table eht-table--fixed">
          <colgroup>
            <col style="width: 20%;" />
            <col style="width: 100px;" />
            <col style="width: 130px;" />
            <col style="width: 26%;" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>Parâmetro</th>
              <th>Onde</th>
              <th>Forma do valor</th>
              <th>Por que testar</th>
              <th>Endpoints</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filteredParams" :key="`${p.location}:${p.name}`">
              <td class="eht-mono">{{ p.name }}</td>
              <td>{{ p.location }}</td>
              <td>{{ p.shapes.join(", ") }}</td>
              <td>
                <div v-for="t in p.tags" :key="t.label">
                  {{ t.label }} <span class="eht-mono" style="opacity: 0.75;">{{ t.wstg.join(", ") }}</span>
                </div>
              </td>
              <td class="eht-mono">
                {{ p.endpoints[0] ?? "" }}
                <span v-if="p.endpoints.length > 1" class="eht-note" style="font-family: inherit;"> e mais {{ p.endpoints.length - 1 }}</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="filteredParams.length === 300" class="eht-note">Mostrando os primeiros 300. Use a busca para refinar.</p>
      </div>
    </template>
  </div>
</template>
