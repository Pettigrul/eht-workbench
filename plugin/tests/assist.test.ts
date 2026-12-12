// Checklist assistida. Dados 100% sintéticos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_REQUESTS_FOR_NA, suggestChecklist, summarizeJs, type AnalysisSignals } from "../packages/shared/src/assist.ts";
import { emptyClientSignals } from "../packages/shared/src/jsextract.ts";
import type { PassiveReport } from "../packages/shared/src/passive.ts";

function report(over: Partial<PassiveReport> = {}): PassiveReport {
  return {
    createdAt: "2026-12-12T10:00:00.000Z",
    requestsAnalyzed: 120,
    truncated: false,
    params: [
      { name: "contaId", location: "query", count: 3, endpoints: ["GET app.exemplo.test/contas"], shapes: ["número"], tags: [{ label: "Referência a objeto", wstg: ["WSTG-ATHZ-04"] }] },
    ],
    hosts: [
      { host: "app.exemplo.test", samples: 50, issues: [{ key: "hsts", label: "Sem HSTS", wstg: ["WSTG-CONF-07"], detail: "", count: 50, examples: ["GET /"] }] },
    ],
    session: [],
    signals: { graphql: 0, websocket: 0, fileUpload: 2, xmlBody: 0, htmlPages: 10, jsonApi: 40, plainHttp: 0 },
    ...over,
  };
}
const noJs = summarizeJs([]);

test("motivos vêm de parâmetros e hosts; nada marca OK ou NOK", () => {
  const m = suggestChecklist({ passive: report(), js: noJs });
  assert.match(m.get("WSTG-ATHZ-04")!.reasons[0]!, /contaId/);
  assert.ok(m.get("WSTG-ATHZ-04")!.points[0]!.includes("contaId"));
  assert.match(m.get("WSTG-CONF-07")!.reasons[0]!, /Sem HSTS/);
  for (const s of m.values()) assert.ok(!("situation" in s));
});

test("N/A só por ausência de tráfego e com volume mínimo", () => {
  const m = suggestChecklist({ passive: report(), js: noJs });
  assert.ok(m.get("WSTG-APIT-01")!.notApplicable?.includes("GraphQL"));
  // Sem JavaScript lido, WebSocket não recebe N/A: o histórico HTTP pode não mostrar a conexão.
  assert.equal(m.get("WSTG-CLNT-10")?.notApplicable ?? null, null);
  const jsLimpo = summarizeJs([{ url: "https://app.exemplo.test/a.js", secrets: [], sourceMapUrl: "", client: emptyClientSignals() }]);
  const comJs = suggestChecklist({ passive: report(), js: jsLimpo });
  assert.ok(comJs.get("WSTG-CLNT-10")!.notApplicable?.includes("WebSocket"));
  // Data em dd/mm/aaaa sem depender da localidade do runtime.
  assert.ok(m.get("WSTG-APIT-01")!.notApplicable!.includes("12/12/2026"));
  // Houve upload: BUSL-08 tem motivo e não recebe N/A.
  assert.equal(m.get("WSTG-BUSL-08")!.notApplicable, null);
  assert.equal(m.get("WSTG-BUSL-08")!.reasons.length, 1);

  const pouco = suggestChecklist({ passive: report({ requestsAnalyzed: MIN_REQUESTS_FOR_NA - 1 }), js: noJs });
  assert.equal(pouco.get("WSTG-APIT-01")?.notApplicable ?? null, null);
  // Flash vale sempre.
  assert.ok(pouco.get("WSTG-CLNT-08")!.notApplicable);
});

test("JavaScript: postMessage e armazenamento viram motivo; Web Messaging N/A só com leitura completa", () => {
  const c = emptyClientSignals();
  c.messageListeners.push({ line: 1, column: 1, originCheck: false, snippet: "x" });
  c.storage.push({ api: "localStorage", key: "accessToken", sensitive: true });
  const js = summarizeJs([{ url: "https://app.exemplo.test/app.js", secrets: [], sourceMapUrl: "", client: c }]);
  const m = suggestChecklist({ passive: null, js } satisfies AnalysisSignals);
  assert.match(m.get("WSTG-CLNT-11")!.reasons[0]!, /sem conferência de origem/);
  assert.match(m.get("WSTG-CLNT-12")!.reasons[0]!, /accessToken/);
  assert.equal(m.get("WSTG-CLNT-11")!.notApplicable, null);

  const limpo = summarizeJs([{ url: "https://app.exemplo.test/a.js", secrets: [], sourceMapUrl: "", client: emptyClientSignals() }]);
  assert.ok(suggestChecklist({ passive: null, js: limpo }).get("WSTG-CLNT-11")!.notApplicable);
  const antigo = summarizeJs([
    { url: "https://app.exemplo.test/a.js", secrets: [], sourceMapUrl: "", client: emptyClientSignals() },
    { url: "https://app.exemplo.test/b.js", secrets: [], sourceMapUrl: "", client: null },
  ]);
  assert.equal(suggestChecklist({ passive: null, js: antigo }).get("WSTG-CLNT-11")?.notApplicable ?? null, null);
});
