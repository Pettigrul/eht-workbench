// Análise passiva: parâmetros, conferência por host e sessão. Dados 100% sintéticos.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PassiveAccumulator, inspectJwt, valueShape, type HttpSample } from "../packages/shared/src/passive.ts";

const b64 = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString("base64url");
const JWT = `${b64({ alg: "HS256", typ: "JWT", kid: "k1" })}.${b64({ sub: "123", role: "papel-sintetico-x", iat: 1000, exp: 4600 })}.assinatura`;

function sample(p: Partial<HttpSample>): HttpSample {
  return {
    method: "GET",
    scheme: "https",
    host: "app.exemplo.test",
    path: "/",
    query: "",
    reqHeaders: {},
    reqBody: "",
    status: 200,
    respHeaders: { "Content-Type": ["application/json"] },
    respBody: "",
    ...p,
  };
}

test("forma do valor sem guardar o valor", () => {
  assert.equal(valueShape("123"), "número");
  assert.equal(valueShape("3f2504e0-4f89-11d3-9a0c-0305e82c3301"), "UUID");
  assert.equal(valueShape("https://outro.exemplo.test/x"), "URL");
  assert.equal(valueShape("fulano@exemplo.test"), "e-mail");
});

test("JWT: algoritmo, claims e validade, sem valores", () => {
  const info = inspectJwt(JWT)!;
  assert.equal(info.alg, "HS256");
  assert.deepEqual(info.claims, ["sub", "role", "iat", "exp"]);
  assert.equal(info.lifetimeMinutes, 60);
  assert.equal(info.hasKid, true);
});

test("parâmetros marcados com o item do WSTG", () => {
  const acc = new PassiveAccumulator();
  acc.add(sample({ path: "/v1/contratos", query: "contratoId=77&redirect=https%3A%2F%2Foutro.exemplo.test&q=abc" }));
  acc.add(
    sample({
      method: "POST",
      path: "/v1/perfil",
      reqHeaders: { "Content-Type": ["application/json"] },
      reqBody: JSON.stringify({ nome: "x", role: "admin", conta: { id: 5 } }),
    }),
  );
  const r = acc.result("t", false);
  const byName = new Map(r.params.map((p) => [`${p.location}:${p.name}`, p]));
  assert.ok(byName.get("query:contratoId")!.tags.some((t) => t.wstg.includes("WSTG-ATHZ-04")));
  assert.ok(byName.get("query:redirect")!.tags.some((t) => t.wstg.includes("WSTG-CLNT-04")));
  assert.deepEqual(byName.get("query:redirect")!.shapes, ["URL"]);
  assert.ok(byName.get("JSON:role")!.tags.some((t) => t.wstg.includes("WSTG-ATHZ-03")));
  assert.ok(byName.get("JSON:conta.id")!.tags.some((t) => t.label === "Referência a objeto"));
  assert.ok(!JSON.stringify(r).includes("outro.exemplo.test"), "valor do parâmetro não sai");
});

test("conferência por host: HSTS, cookie, CORS, versão e erro detalhado", () => {
  const acc = new PassiveAccumulator();
  acc.add(
    sample({
      reqHeaders: { Origin: ["https://atacante.exemplo.test"] },
      respHeaders: {
        "Content-Type": ["text/html"],
        "Set-Cookie": ["JSESSIONID=abc; Path=/"],
        "Access-Control-Allow-Origin": ["https://atacante.exemplo.test"],
        "Access-Control-Allow-Credentials": ["true"],
        Server: ["Apache/2.4.41"],
      },
    }),
  );
  acc.add(sample({ status: 500, respBody: "java.lang.NullPointerException\n\tat org.springframework.web.Servlet.run(Servlet.java:10)" }));
  const h = acc.result("t", false).hosts[0]!;
  const keys = h.issues.map((i) => i.key);
  for (const k of ["hsts", "csp", "frame", "cookie:JSESSIONID", "cors-reflete", "erro:pilha de chamadas Java"]) {
    assert.ok(keys.includes(k), `faltou ${k}: ${keys.join(", ")}`);
  }
  assert.ok(keys.some((k) => k.startsWith("versao:server")));
  assert.ok(h.issues.find((i) => i.key === "cors-reflete")!.label.includes("com credenciais"));
});

test("sessão: cookie, JWT, OAuth sem state e sem PKCE, token na URL, SAML e chave de API", () => {
  const acc = new PassiveAccumulator();
  acc.add(sample({ respHeaders: { "Set-Cookie": ["JSESSIONID=abc; Secure; HttpOnly; SameSite=Lax"] } }));
  acc.add(sample({ reqHeaders: { Authorization: [`Bearer ${JWT}`], "X-API-Key": ["k"] } }));
  acc.add(sample({ host: "sso.exemplo.test", path: "/authorize", query: "response_type=code&client_id=app&redirect_uri=https%3A%2F%2Fapp.exemplo.test%2Fcb" }));
  acc.add(sample({ path: "/cb", query: "access_token=xyz" }));
  acc.add(sample({ method: "POST", path: "/saml/acs", reqHeaders: { "Content-Type": ["application/x-www-form-urlencoded"] }, reqBody: "SAMLResponse=PHNhbWw%2B" }));
  const r = acc.result("t", false);
  const kinds = r.session.map((m) => m.kind).sort();
  assert.deepEqual(kinds, ["apikey", "cookie", "jwt", "oauth", "saml"]);
  const jwt = r.session.find((m) => m.kind === "jwt")!;
  assert.ok(jwt.details.some((d) => d.includes("HS256")));
  assert.ok(jwt.details.some((d) => d.includes("60 min")));
  assert.ok(!JSON.stringify(r).includes("papel-sintetico-x"), "valor de claim não sai");
  const oauth = r.session.find((m) => m.kind === "oauth")!;
  for (const f of ["pedido de autorização sem state", "pedido de autorização sem PKCE", "token na URL"]) {
    assert.ok(oauth.details.includes(f), `faltou ${f}`);
  }
  assert.ok(jwt.tests.length > 0 && jwt.tests.every((t) => t.wstg.length > 0));
});

test("revisão: SameSite=None vira ponto próprio, nome só de campo, caminho sem token, CORS com porta", () => {
  const acc = new PassiveAccumulator();
  acc.add({
    method: "POST",
    scheme: "https",
    host: "app.exemplo.test",
    path: "/confirmar/a8F3c2D1e0B9x7Y6z5W4v3U2",
    query: "fulano.ficticio@exemplo.test&a8f3c2d1e0b9&valid=1&paid=0&contaId=7",
    reqHeaders: { "content-type": ["application/json"], origin: ["https://app.exemplo.test:8443"] },
    reqBody: JSON.stringify({ "12345678909": { nome: "x" }, pedidoId: 3 }),
    status: 200,
    respHeaders: {
      "set-cookie": ["sid=abc; Secure; HttpOnly; SameSite=None"],
      "access-control-allow-origin": ["https://app.exemplo.test:8443"],
    },
    respBody: "",
  });
  const r = acc.result("2026-12-12T10:00:00.000Z", false);
  const names = r.params.map((p) => p.name);
  assert.ok(!names.some((n) => n.includes("@") || n.includes("a8f3c2d1e0b9") || n.includes("12345678909")), names.join(","));
  assert.ok(names.includes("contaId") && names.includes("pedidoId"));
  const idor = (n: string) => r.params.find((p) => p.name === n)?.tags.some((t) => t.label === "Referência a objeto") ?? false;
  assert.equal(idor("valid"), false);
  assert.equal(idor("paid"), false);
  assert.equal(idor("contaId"), true);
  assert.ok(r.params.every((p) => p.endpoints.every((e) => !e.includes("a8F3c2D1e0B9"))), "token no caminho");
  const host = r.hosts.find((h) => h.host === "app.exemplo.test")!;
  const labels = host.issues.map((i) => i.label);
  assert.ok(labels.includes("Cookie sid com SameSite=None"), labels.join(" | "));
  assert.ok(!labels.some((l) => l.includes("sem SameSite")), labels.join(" | "));
  assert.ok(!host.issues.some((i) => i.key === "cors-reflete"), "mesma origem com porta não é reflexo");
});
