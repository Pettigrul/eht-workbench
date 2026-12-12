// Leitura do lado do cliente no JavaScript. Dados 100% sintéticos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeJavaScript, sourceMapSources } from "../packages/shared/src/jsextract.ts";

test("aponta sinks, ouvinte sem origem, postMessage curinga, armazenamento e rotas", () => {
  const src = [
    `el.innerHTML = dados.nome;`,
    `if (a == b) { x.innerHTML == y; }`,
    `window.addEventListener("message", function (e) { render(e.data); });`,
    `window.addEventListener("message", (e) => { if (e.origin !== "https://app.exemplo.test") return; ok(e.data); });`,
    `parent.postMessage({ t: 1 }, "*");`,
    `localStorage.setItem("accessToken", t); sessionStorage["tema"] = "claro";`,
    `const rotas = [{ path: "/admin/usuarios/:id" }, { path: "relatorios" }, { path: "/" }];`,
    `setTimeout("tick()", 10); var f = new Function("a", "return a");`,
    `location.href = destino;`,
  ].join("\n");
  const r = analyzeJavaScript(src);
  const kinds = r.client.sinks.map((s) => s.kind);
  assert.equal(kinds.filter((k) => k === "innerHTML").length, 1, "comparação não conta como atribuição");
  assert.ok(kinds.includes("new Function"));
  assert.ok(kinds.includes("setTimeout/setInterval com texto"));
  assert.ok(kinds.includes("Atribuição de location"));
  assert.equal(r.client.messageListeners.length, 2);
  assert.equal(r.client.messageListeners[0]!.originCheck, false);
  assert.equal(r.client.messageListeners[1]!.originCheck, true);
  assert.equal(r.client.messageListeners[0]!.line, 3);
  assert.equal(r.client.postMessageWildcard.length, 1);
  assert.deepEqual(
    r.client.storage.map((k) => [k.api, k.key, k.sensitive]),
    [
      ["localStorage", "accessToken", true],
      ["sessionStorage", "tema", false],
    ],
  );
  assert.deepEqual(r.client.routes, ["/admin/usuarios/:id", "/relatorios"]);
  assert.equal(r.client.sourceMap.status, "ausente");
});

test("trecho de código mascara segredo conhecido", () => {
  const src = `el.innerHTML = "AKIA" + k; var key = "AKIAABCDEFGHIJKLMNOP"; el.innerHTML = key;`;
  const r = analyzeJavaScript(src);
  for (const s of r.client.sinks) assert.ok(!s.snippet.includes("AKIAABCDEFGHIJKLMNOP"), s.snippet);
});

test("source map embutido: lista só fontes próprias e conta bibliotecas", () => {
  const map = JSON.stringify({
    version: 3,
    sources: ["webpack://app/./src/api/cliente.ts", "webpack://app/./node_modules/lib/index.js", "webpack://app/./src/views/Painel.vue?abc", "webpack/bootstrap"],
    sourcesContent: ["conteudo que não deve ser guardado"],
  });
  const b64 = Buffer.from(map, "utf8").toString("base64");
  const r = analyzeJavaScript(`console.log(1);\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${b64}`);
  assert.equal(r.client.sourceMap.status, "embutido");
  assert.deepEqual(r.client.sourceMap.sources, ["src/api/cliente.ts", "src/views/Painel.vue"]);
  assert.equal(r.client.sourceMap.vendorCount, 2);
  assert.equal(r.sourceMapUrl, "embutido no próprio arquivo (data URI)");
  assert.ok(!JSON.stringify(r.client).includes("conteudo que não deve"));
});

test("source map externo fica como fora do histórico; JSON inválido não quebra", () => {
  const r = analyzeJavaScript(`a();\n//# sourceMappingURL=app.min.js.map`);
  assert.equal(r.sourceMapUrl, "app.min.js.map");
  assert.equal(r.client.sourceMap.status, "fora do histórico");
  assert.equal(sourceMapSources("{nao é json"), null);
});
