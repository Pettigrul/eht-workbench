// Checklist assistida: junta o que a análise do histórico e a leitura de JavaScript viram
// e aponta, por item do WSTG, motivos para testar e pontos de partida.
// Nunca marca OK ou NOK. Sugestão de N/A só sai com volume mínimo de tráfego analisado
// e vem com rascunho de justificativa para o auditor revisar.

import type { JsClientSignals } from "./jsextract.ts";
import type { PassiveReport } from "./passive.ts";

export type JsSignalsSummary = {
  files: number;
  filesWithClientReading: number;
  sinks: Array<{ kind: string; wstg: string[]; count: number; files: string[] }>;
  listeners: number;
  listenersNoOrigin: number;
  postMessageWildcard: number;
  sensitiveStorage: string[];
  storageUses: number;
  websocketUses: number;
  routes: number;
  sourceMaps: number;
  sourceMapSources: number;
  secrets: number;
};

export type AnalysisSignals = {
  passive: PassiveReport | null;
  js: JsSignalsSummary;
};

export type ChecklistSuggestion = {
  reasons: string[];
  points: string[];
  notApplicable: string | null;
};

// Mínimo de requisições analisadas para sugerir N/A por ausência de tráfego.
export const MIN_REQUESTS_FOR_NA = 50;
const MAX_REASONS = 8;
const MAX_POINTS = 12;

type JsAssetLike = {
  url: string;
  secrets: unknown[];
  sourceMapUrl: string;
  client: JsClientSignals | null;
};

function fileOf(url: string): string {
  const path = url.replace(/^[a-z]+:\/\/[^/]+/i, "").split("?")[0] ?? "";
  return path.split("/").pop() || url;
}

export function summarizeJs(assets: JsAssetLike[]): JsSignalsSummary {
  const sinkMap = new Map<string, { kind: string; wstg: string[]; count: number; files: Set<string> }>();
  const sensitive = new Set<string>();
  const out: JsSignalsSummary = {
    files: assets.length,
    filesWithClientReading: 0,
    sinks: [],
    listeners: 0,
    listenersNoOrigin: 0,
    postMessageWildcard: 0,
    sensitiveStorage: [],
    storageUses: 0,
    websocketUses: 0,
    routes: 0,
    sourceMaps: 0,
    sourceMapSources: 0,
    secrets: 0,
  };
  for (const a of assets) {
    out.secrets += a.secrets.length;
    if (a.sourceMapUrl) out.sourceMaps++;
    const c = a.client;
    if (!c) continue;
    // Leitura completa só quando o arquivo já tem todos os campos desta versão.
    if (typeof c.websocketUses === "number") out.filesWithClientReading++;
    out.websocketUses += c.websocketUses ?? 0;
    for (const s of c.sinks) {
      const g = sinkMap.get(s.kind) ?? { kind: s.kind, wstg: s.wstg, count: 0, files: new Set<string>() };
      g.count++;
      g.files.add(fileOf(a.url));
      sinkMap.set(s.kind, g);
    }
    out.listeners += c.messageListeners.length;
    out.listenersNoOrigin += c.messageListeners.filter((l) => !l.originCheck).length;
    out.postMessageWildcard += c.postMessageWildcard.length;
    for (const k of c.storage) if (k.sensitive) sensitive.add(`${k.key} (${k.api})`);
    out.storageUses += c.storageUses;
    out.routes += c.routes.length;
    out.sourceMapSources += c.sourceMap.sources.length;
  }
  out.sinks = Array.from(sinkMap.values()).map((g) => ({ kind: g.kind, wstg: g.wstg, count: g.count, files: Array.from(g.files).slice(0, 5) }));
  out.sensitiveStorage = Array.from(sensitive).slice(0, 30);
  return out;
}

// Data dd/mm/aaaa direto do ISO: o backend do Caido pode ignorar a localidade.
function dateBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function suggestChecklist(signals: AnalysisSignals): Map<string, ChecklistSuggestion> {
  const map = new Map<string, ChecklistSuggestion>();
  const get = (code: string): ChecklistSuggestion => {
    let s = map.get(code);
    if (!s) {
      s = { reasons: [], points: [], notApplicable: null };
      map.set(code, s);
    }
    return s;
  };
  const reason = (codes: string[], text: string): void => {
    for (const c of codes) {
      const s = get(c);
      if (!s.reasons.includes(text) && s.reasons.length < MAX_REASONS) s.reasons.push(text);
    }
  };
  const point = (codes: string[], text: string): void => {
    for (const c of codes) {
      const s = get(c);
      if (!s.points.includes(text) && s.points.length < MAX_POINTS) s.points.push(text);
    }
  };

  const p = signals.passive;
  if (p) {
    // Parâmetros agrupados por motivo.
    const byTag = new Map<string, { wstg: string[]; names: string[]; points: string[] }>();
    for (const prm of p.params) {
      for (const t of prm.tags) {
        const g = byTag.get(t.label) ?? { wstg: t.wstg, names: [], points: [] };
        if (!g.names.includes(prm.name)) g.names.push(prm.name);
        for (const ep of prm.endpoints.slice(0, 2)) g.points.push(`${ep} · ${prm.name} (${prm.location})`);
        byTag.set(t.label, g);
      }
    }
    for (const [label, g] of byTag) {
      const names = g.names.slice(0, 6).join(", ") + (g.names.length > 6 ? ` e mais ${g.names.length - 6}` : "");
      reason(g.wstg, `Parâmetros no tráfego (${label}): ${names}.`);
      for (const pt of g.points) point(g.wstg, pt);
    }

    for (const h of p.hosts) {
      for (const i of h.issues) {
        reason(i.wstg, `${h.host}: ${i.label} (${plural(i.count, "vez", "vezes")}).`);
        if (i.examples[0]) point(i.wstg, i.examples[0]);
      }
    }

    for (const m of p.session) {
      for (const t of m.tests) reason(t.wstg, `${m.label}: ${t.text}`);
      for (const ex of m.examples.slice(0, 2)) for (const t of m.tests) point(t.wstg, ex);
    }

    const sg = p.signals;
    if (sg.graphql > 0) reason(["WSTG-APIT-01"], `${plural(sg.graphql, "requisição GraphQL", "requisições GraphQL")} no histórico.`);
    if (sg.websocket > 0) reason(["WSTG-CLNT-10"], `${plural(sg.websocket, "conexão WebSocket", "conexões WebSocket")} no histórico.`);
    if (sg.fileUpload > 0) {
      reason(["WSTG-BUSL-08", "WSTG-BUSL-09"], `${plural(sg.fileUpload, "envio de arquivo", "envios de arquivo")} no histórico.`);
    }
    if (sg.xmlBody > 0) reason(["WSTG-INPV-07"], `${plural(sg.xmlBody, "requisição com corpo XML", "requisições com corpo XML")}: vale testar XXE.`);

    // N/A só com volume mínimo e só por ausência de tráfego do tipo.
    if (p.requestsAnalyzed >= MIN_REQUESTS_FOR_NA) {
      const base = `Nas ${p.requestsAnalyzed} requisições do histórico analisadas em ${dateBr(p.createdAt)}`;
      if (sg.graphql === 0) get("WSTG-APIT-01").notApplicable = `${base}, não há tráfego GraphQL. A aplicação não expõe GraphQL nas funcionalidades navegadas.`;
      // WebSocket: o histórico HTTP pode não mostrar a conexão; exige também o JavaScript lido sem sinal de uso.
      const jsClean = signals.js.files > 0 && signals.js.filesWithClientReading === signals.js.files && signals.js.websocketUses === 0;
      if (sg.websocket === 0 && jsClean) {
        get("WSTG-CLNT-10").notApplicable = `${base}, não há conexão WebSocket, e os ${signals.js.files} arquivos JavaScript lidos não abrem WebSocket. A aplicação não usa WebSocket nas funcionalidades navegadas.`;
      }
      if (sg.fileUpload === 0) {
        const t = `${base}, não há envio de arquivo. As funcionalidades navegadas não recebem upload.`;
        get("WSTG-BUSL-08").notApplicable = t;
        get("WSTG-BUSL-09").notApplicable = t;
      }
    }
  }

  // Flash não roda nos navegadores atuais; vale para qualquer volume de tráfego.
  get("WSTG-CLNT-08").notApplicable =
    "O Flash Player foi descontinuado em dezembro de 2020 e os navegadores atuais não o executam. Não há conteúdo Flash a testar.";

  const js = signals.js;
  for (const s of js.sinks) {
    reason(s.wstg, `${s.kind} em ${plural(s.count, "ponto", "pontos")} do JavaScript (${s.files.join(", ")}).`);
  }
  if (js.listeners > 0) {
    reason(
      ["WSTG-CLNT-11"],
      `${plural(js.listeners, "ouvinte de postMessage", "ouvintes de postMessage")} no JavaScript` +
        (js.listenersNoOrigin > 0 ? `, ${js.listenersNoOrigin} sem conferência de origem aparente.` : "."),
    );
  }
  if (js.websocketUses > 0) reason(["WSTG-CLNT-10"], `${plural(js.websocketUses, "referência", "referências")} a WebSocket no JavaScript.`);
  if (js.postMessageWildcard > 0) reason(["WSTG-CLNT-11"], `${plural(js.postMessageWildcard, "chamada", "chamadas")} de postMessage com destino *.`);
  if (js.sensitiveStorage.length > 0) {
    reason(["WSTG-CLNT-12"], `Chaves com nome sensível no armazenamento do navegador: ${js.sensitiveStorage.slice(0, 6).join(", ")}.`);
  } else if (js.storageUses > 0) {
    reason(["WSTG-CLNT-12"], `${plural(js.storageUses, "uso", "usos")} de localStorage ou sessionStorage no JavaScript.`);
  }
  if (js.sourceMaps > 0) {
    reason(
      ["WSTG-INFO-05"],
      `${plural(js.sourceMaps, "arquivo JavaScript aponta", "arquivos JavaScript apontam")} para source map` +
        (js.sourceMapSources > 0 ? `; ${plural(js.sourceMapSources, "fonte própria legível", "fontes próprias legíveis")}.` : "."),
    );
  }
  if (js.secrets > 0) reason(["WSTG-INFO-05"], `${plural(js.secrets, "indício de segredo", "indícios de segredo")} no JavaScript.`);
  if (js.routes > 0) reason(["WSTG-INFO-07", "WSTG-ATHZ-02"], `${plural(js.routes, "rota", "rotas")} do roteador do cliente no JavaScript.`);

  // Web Messaging: N/A só se todo o JavaScript lido tem leitura do lado do cliente e nada apareceu.
  if (js.files > 0 && js.filesWithClientReading === js.files && js.listeners === 0 && js.postMessageWildcard === 0) {
    get("WSTG-CLNT-11").notApplicable =
      `Nenhum ouvinte nem envio de postMessage nos ${js.files} arquivos JavaScript lidos do tráfego. A aplicação não usa mensagens entre janelas nas funcionalidades navegadas.`;
  }

  // Item com motivo para testar não recebe sugestão de N/A.
  for (const s of map.values()) if (s.reasons.length > 0) s.notApplicable = null;
  return map;
}
