<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import type { Engagement } from "@eht/shared";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  engagement: Engagement;
}>();

const emit = defineEmits<{
  saved: [eng: Engagement];
}>();

const sdk = useSDK();
const saving = ref(false);
const syncingScope = ref(false);

const form = reactive<Engagement>(JSON.parse(JSON.stringify(props.engagement)));

watch(
  () => props.engagement,
  (next) => {
    Object.assign(form, JSON.parse(JSON.stringify(next)));
  },
  { deep: true },
);

function addHost(): void {
  form.hosts.push({
    id: `host-${Date.now()}`,
    asset: "",
    domainOrIp: "",
    environment: "HML",
    notes: "",
  });
}

function removeHost(idx: number): void {
  form.hosts.splice(idx, 1);
}

function addSurface(): void {
  form.surfaces.push({
    id: `surf-${Date.now()}`,
    surface: "",
    applicable: "Sim",
    specificScope: "",
    notes: "",
  });
}

function removeSurface(idx: number): void {
  form.surfaces.splice(idx, 1);
}

function addProfile(): void {
  form.profiles.push({
    id: `prof-${Date.now()}`,
    role: "",
    username: "",
    credentialOrigin: "",
    privilegeLevel: "",
  });
}

function removeProfile(idx: number): void {
  form.profiles.splice(idx, 1);
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    const payload: Engagement = JSON.parse(JSON.stringify(form));
    const res = await sdk.backend.saveEngagement(payload);
    if (res.kind === "Ok") {
      emit("saved", res.value);
      sdk.window.showToast("Dados do alvo salvos.", { variant: "success" });
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    saving.value = false;
  }
}

async function syncScopeToCaido(): Promise<void> {
  syncingScope.value = true;
  try {
    const rawHosts: string[] = [];
    for (const h of form.hosts) {
      const cleaned = h.domainOrIp
        .trim()
        .replace(/^https?:\/\//i, "")
        .replace(/\/.*$/, "");
      if (cleaned) rawHosts.push(cleaned);
    }
    for (const s of form.surfaces) {
      if (s.applicable !== "Sim") continue;
      for (const piece of s.specificScope.split(/[,;\s]+/)) {
        const cleaned = piece
          .trim()
          .replace(/^https?:\/\//i, "")
          .replace(/\/.*$/, "");
        if (cleaned && cleaned.includes(".")) rawHosts.push(cleaned);
      }
    }
    const allowlist = Array.from(new Set(rawHosts));
    if (allowlist.length === 0) {
      sdk.window.showToast("Informe ao menos um domínio em Hosts ou Superfície antes de sincronizar o escopo.", {
        variant: "warning",
      });
      return;
    }

    const scopeName = `EHT: ${form.workName.trim() || form.systemName.trim() || "Trabalho ativo"}`;
    const existing = sdk.scopes.getScopes().find((sc) => sc.name === scopeName);
    if (existing) {
      await sdk.scopes.updateScope(existing.id, { name: scopeName, allowlist, denylist: existing.denylist });
    } else {
      await sdk.scopes.createScope({ name: scopeName, allowlist, denylist: [] });
    }
    sdk.window.showToast(`Escopo sincronizado no Caido (${allowlist.length} domínio(s)).`, { variant: "success" });
  } catch (e) {
    sdk.window.showToast(`Erro ao sincronizar escopo: ${String(e)}`, { variant: "error" });
  } finally {
    syncingScope.value = false;
  }
}
</script>

<template>
  <div>
    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Identificação do engajamento</h3>
        <div style="display: flex; gap: 8px;">
          <button class="eht-btn" :disabled="syncingScope" @click="syncScopeToCaido">
            Sincronizar escopo no Caido
          </button>
          <button class="eht-btn eht-btn--primary" :disabled="saving" @click="save">
            {{ saving ? "Salvando..." : "Salvar alterações" }}
          </button>
        </div>
      </div>

      <div class="eht-grid-2" style="margin-bottom: 12px;">
        <div class="eht-field">
          <label class="eht-label">Nome do trabalho relacionado</label>
          <input v-model="form.workName" class="eht-input" placeholder="Ex.: 2026_014 - EHT Portal Corporativo" />
        </div>
        <div class="eht-field">
          <label class="eht-label">Sistema / Aplicação</label>
          <input v-model="form.systemName" class="eht-input" placeholder="Nome da aplicação avaliada" />
        </div>
      </div>

      <div class="eht-grid-4" style="margin-bottom: 12px;">
        <div class="eht-field">
          <label class="eht-label">Data de início</label>
          <input v-model="form.startDate" class="eht-input" placeholder="DD/MM/AAAA" />
        </div>
        <div class="eht-field">
          <label class="eht-label">Data de conclusão</label>
          <input v-model="form.endDate" class="eht-input" placeholder="DD/MM/AAAA" />
        </div>
        <div class="eht-field">
          <label class="eht-label">Responsável técnico</label>
          <input v-model="form.leadAuditor" class="eht-input" placeholder="Nome do auditor" />
        </div>
        <div class="eht-field">
          <label class="eht-label">Revisor</label>
          <input v-model="form.reviewer" class="eht-input" placeholder="Nome do revisor" />
        </div>
      </div>

      <div class="eht-grid-3">
        <div class="eht-field">
          <label class="eht-label">Modalidade</label>
          <select v-model="form.modality" class="eht-select">
            <option value="Caixa preta">Caixa preta</option>
            <option value="Caixa cinza">Caixa cinza</option>
            <option value="Caixa branca">Caixa branca</option>
          </select>
        </div>
        <div class="eht-field">
          <label class="eht-label">Referência de autorização</label>
          <input v-model="form.authorizationRef" class="eht-input" placeholder="Chamado, OS ou documento de aprovação" />
        </div>
        <div class="eht-field">
          <label class="eht-label">Classificação do documento</label>
          <select v-model="form.classification" class="eht-select">
            <option value="CONFIDENCIAL">CONFIDENCIAL</option>
            <option value="INTERNO">INTERNO</option>
          </select>
        </div>
      </div>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Dados do host alvo</h3>
        <button class="eht-btn eht-btn--sm" @click="addHost">Adicionar host</button>
      </div>
      <table class="eht-table">
        <thead>
          <tr>
            <th style="width: 24%;">Host / Ativo alvo</th>
            <th style="width: 26%;">IP / Domínio</th>
            <th style="width: 14%;">Ambiente</th>
            <th>Observações</th>
            <th style="width: 48px;"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(h, idx) in form.hosts" :key="h.id">
            <td><input v-model="h.asset" class="eht-input" placeholder="Ex.: Portal Web + API" /></td>
            <td><input v-model="h.domainOrIp" class="eht-input" placeholder="https://..." /></td>
            <td><input v-model="h.environment" class="eht-input" placeholder="HML / PRD" /></td>
            <td><input v-model="h.notes" class="eht-input" placeholder="Backends, gateways ou restrições" /></td>
            <td>
              <button class="eht-btn eht-btn--sm eht-btn--danger" @click="removeHost(idx)">×</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Superfície coberta</h3>
        <button class="eht-btn eht-btn--sm" @click="addSurface">Adicionar superfície</button>
      </div>
      <table class="eht-table">
        <thead>
          <tr>
            <th style="width: 18%;">Superfície</th>
            <th style="width: 14%;">Aplicável</th>
            <th style="width: 30%;">Escopo específico</th>
            <th>Observações</th>
            <th style="width: 48px;"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, idx) in form.surfaces" :key="s.id">
            <td><input v-model="s.surface" class="eht-input" placeholder="Web, API, Mobile..." /></td>
            <td>
              <select v-model="s.applicable" class="eht-select">
                <option value="Sim">Sim</option>
                <option value="Não">Não</option>
              </select>
            </td>
            <td><input v-model="s.specificScope" class="eht-input" placeholder="Domínios ou módulos incluídos" /></td>
            <td><input v-model="s.notes" class="eht-input" placeholder="Observações de escopo" /></td>
            <td>
              <button class="eht-btn eht-btn--sm eht-btn--danger" @click="removeSurface(idx)">×</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">Credenciais utilizadas em teste</h3>
        <button class="eht-btn eht-btn--sm" @click="addProfile">Adicionar perfil</button>
      </div>
      <table class="eht-table">
        <thead>
          <tr>
            <th style="width: 24%;">Perfil / Papel</th>
            <th style="width: 24%;">Usuário</th>
            <th style="width: 24%;">Origem da credencial</th>
            <th>Nível de privilégio</th>
            <th style="width: 48px;"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, idx) in form.profiles" :key="p.id">
            <td><input v-model="p.role" class="eht-input" placeholder="Ex.: Usuário padrão" /></td>
            <td><input v-model="p.username" class="eht-input" placeholder="Identificador ou login" /></td>
            <td><input v-model="p.credentialOrigin" class="eht-input" placeholder="Ex.: Cofre corporativo / Entra ID" /></td>
            <td><input v-model="p.privilegeLevel" class="eht-input" placeholder="Permissões do perfil" /></td>
            <td>
              <button class="eht-btn eht-btn--sm eht-btn--danger" @click="removeProfile(idx)">×</button>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="eht-note">
        Não registre senhas em texto claro. Informe apenas a referência do cofre ou gerenciador de segredos.
      </p>
    </div>
  </div>
</template>
