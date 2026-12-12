<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { CHECKLIST_KINDS, declaredScopePatterns, type ChecklistKind, type Engagement, qtd } from "@eht/shared";
import { useDirty } from "../composables/useDirty.ts";
import { useSDK } from "../plugins/sdk.ts";

const props = defineProps<{
  engagement: Engagement;
  auditorName: string;
}>();

const emit = defineEmits<{
  saved: [eng: Engagement];
  auditorSaved: [name: string];
  dirty: [value: boolean];
}>();

const sdk = useSDK();
const saving = ref(false);
const syncingScope = ref(false);
const externalChange = ref(false);

const form = reactive<Engagement>(JSON.parse(JSON.stringify(props.engagement)));
if (!Array.isArray(form.checklists) || form.checklists.length === 0) form.checklists = ["web", "api"];

// Pelo menos uma checklist fica marcada.
function toggleChecklist(kind: ChecklistKind): void {
  const has = form.checklists.includes(kind);
  if (has && form.checklists.length === 1) {
    sdk.window.showToast("O trabalho precisa de pelo menos uma checklist.", { variant: "warning" });
    return;
  }
  form.checklists = has ? form.checklists.filter((k) => k !== kind) : [...form.checklists, kind];
}
const { isDirty, markClean } = useDirty(form);
// A aba Endpoints avisa quando há host digitado e ainda não salvo: a sincronização usa o cadastro salvo.
watch(isDirty, (v) => emit("dirty", v), { immediate: true });

// Conteúdo comparável dos dados do alvo. Ignora a data de gravação, que muda a cada recarga
// de um cadastro nunca salvo, e a situação do relatório, que é decidida na aba Exportar.
function contentKey(eng: Engagement): string {
  const { updatedAt: _u, reportStatus: _r, ...rest } = eng;
  return JSON.stringify(rest);
}
let lastLoadedKey = contentKey(props.engagement);

function loadFromProps(): void {
  Object.assign(form, JSON.parse(JSON.stringify(props.engagement)));
  lastLoadedKey = contentKey(props.engagement);
  markClean();
  externalChange.value = false;
}

// Dados novos do backend só substituem o formulário se não houver edição pendente.
// O aviso de mudança externa só aparece quando o conteúdo de fato mudou.
watch(
  () => props.engagement,
  (next) => {
    if (!isDirty.value) {
      loadFromProps();
      return;
    }
    if (contentKey(next) !== lastLoadedKey) externalChange.value = true;
  },
  { deep: true },
);

const auditor = ref(props.auditorName);
const savingAuditor = ref(false);
watch(
  () => props.auditorName,
  (next) => {
    auditor.value = next;
  },
);

async function saveAuditor(): Promise<void> {
  savingAuditor.value = true;
  try {
    const res = await sdk.backend.setAuditorName(auditor.value);
    if (res.kind === "Ok") {
      auditor.value = res.value;
      emit("auditorSaved", res.value);
      sdk.window.showToast("Nome registrado. Os próximos itens salvos levam essa autoria.", { variant: "success" });
    } else {
      sdk.window.showToast(res.error, { variant: "error" });
    }
  } finally {
    savingAuditor.value = false;
  }
}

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
    // A situação do relatório é decidida na aba Exportar; esta aba nunca a sobrescreve.
    payload.reportStatus = props.engagement.reportStatus;
    const res = await sdk.backend.saveEngagement(payload);
    if (res.kind === "Ok") {
      Object.assign(form, JSON.parse(JSON.stringify(res.value)));
      lastLoadedKey = contentKey(res.value);
      markClean();
      externalChange.value = false;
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
    // Mesma leitura de escopo usada no resto do plugin: sem protocolo, porta nem caminho.
    const rawHosts = declaredScopePatterns(form);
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
    sdk.window.showToast(`Escopo sincronizado no Caido: ${qtd(allowlist.length, "domínio", "domínios")}.`, { variant: "success" });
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
        <h3 class="eht-section-title">Autoria nesta máquina</h3>
      </div>
      <div style="display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap;">
        <div class="eht-field" style="flex: 1 1 320px;">
          <label class="eht-label">Seu nome</label>
          <input v-model="auditor" class="eht-input" placeholder="Nome de quem está registrando evidências e itens" />
        </div>
        <button class="eht-btn" :disabled="savingAuditor || auditor === props.auditorName" @click="saveAuditor">
          Registrar nome
        </button>
      </div>
      <p class="eht-note">
        O nome fica gravado em cada evidência, item da checklist e vulnerabilidade que você salvar a partir de agora.
      </p>
    </div>

    <div v-if="externalChange" class="eht-section" style="border-color: #F4A800;">
      <p class="eht-note" style="margin: 0 0 8px 0;">
        Os dados do alvo mudaram fora desta tela enquanto você editava. Suas alterações continuam no formulário.
        Salve para mantê-las ou descarte para carregar a versão gravada.
      </p>
      <button class="eht-btn eht-btn--sm" @click="loadFromProps">Descartar minhas alterações</button>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">
          Identificação do engajamento
          <span v-if="isDirty" class="eht-dirty">Alterações não salvas</span>
        </h3>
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
            <option value="Blackbox">Blackbox</option>
            <option value="Graybox">Graybox</option>
            <option value="Whitebox">Whitebox</option>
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

      <div class="eht-field" style="margin-top: 12px;">
        <label class="eht-label">Checklists do trabalho</label>
        <div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: center; font-size: 13px;">
          <label
            v-for="k in CHECKLIST_KINDS"
            :key="k.id"
            style="display: inline-flex; align-items: center; gap: 6px;"
            :style="k.available ? 'cursor: pointer;' : 'opacity: 0.55;'"
          >
            <input
              type="checkbox"
              :disabled="!k.available"
              :checked="k.available && form.checklists.includes(k.id as ChecklistKind)"
              @change="toggleChecklist(k.id as ChecklistKind)"
            />
            {{ k.label }}<span v-if="!k.available" class="eht-note" style="margin: 0;">(em construção)</span>
          </label>
        </div>
        <p class="eht-note" style="margin: 6px 0 0 0;">
          Web traz os 97 itens do OWASP WSTG. API traz os itens complementares de API e os itens do WSTG que valem sem navegador.
        </p>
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
            <td><input v-model="h.domainOrIp" class="eht-input" placeholder="app.exemplo.com ou *.exemplo.com" /></td>
            <td><input v-model="h.environment" class="eht-input" placeholder="UAT / PRD" /></td>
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
