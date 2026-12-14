import assert from "node:assert/strict";
import { test } from "node:test";
import { cvssCriticalityMismatch, parseCvss31, roundUp31 } from "../packages/shared/src/cvss.ts";

// Notas conhecidas da calculadora pública da FIRST para CVSS 3.1.
const KNOWN: Array<[string, number]> = [
  ["AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H", 9.8],
  ["AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H", 10.0],
  ["AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N", 6.5],
  ["AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N", 6.1],
  ["AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N", 5.4],
  ["AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H", 7.8],
  ["AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N", 5.9],
  ["AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H", 7.5],
  ["AV:P/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N", 1.6],
  ["AV:N/AC:L/PR:H/UI:N/S:C/C:H/I:H/A:H", 9.1],
  ["AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N", 0.0],
];

test("cvss 3.1: notas conhecidas", () => {
  for (const [base, score] of KNOWN) {
    const r = parseCvss31(`CVSS:3.1/${base}`);
    assert.ok(r.ok, base);
    if (r.ok) assert.equal(r.score, score, base);
  }
});

test("cvss 3.1: arredondamento para cima sem erro de ponto flutuante", () => {
  assert.equal(roundUp31(4.0), 4.0);
  assert.equal(roundUp31(4.00001), 4.1);
  assert.equal(roundUp31(4.000001), 4.0);
  assert.equal(roundUp31(4.02), 4.1);
  assert.equal(roundUp31(4.00000000001), 4.0);
});

test("cvss 3.1: ordem livre vira ordem da especificação; faixa e criticidade", () => {
  const r = parseCvss31(" CVSS:3.1/C:H/I:H/A:H/AV:N/AC:L/PR:N/UI:N/S:U ");
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.vector, "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H");
  assert.equal(r.severity, "Crítica");
  assert.equal(cvssCriticalityMismatch(9.8, "Crítica"), null);
  assert.equal(cvssCriticalityMismatch(9.8, "A definir"), null);
  assert.equal(cvssCriticalityMismatch(0, "Informativa"), null);
  assert.match(cvssCriticalityMismatch(9.8, "Alta") ?? "", /faixa Crítica/);
});

test("cvss 3.1: vetores inválidos são recusados com motivo", () => {
  const bad: Array<[string, RegExp]> = [
    ["CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N", /CVSS:3\.1/],
    ["AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H", /CVSS:3\.1/],
    ["CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H", /Faltam métricas no vetor: A/],
    ["CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H/A:L", /repetida/],
    ["CVSS:3.1/AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H", /Valor X não existe para AV/],
    ["CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H/E:P", /não é da nota base/],
    ["CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H/", /Trecho inválido/],
  ];
  for (const [vector, reason] of bad) {
    const r = parseCvss31(vector);
    assert.equal(r.ok, false, vector);
    if (!r.ok) assert.match(r.error, reason, vector);
  }
});
