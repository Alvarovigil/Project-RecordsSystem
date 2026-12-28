import { test } from "node:test";
import assert from "node:assert/strict";
import { HANDLE_RULE, handleCandidates, handleFrom, handleHint, handleProblem, normaliseHandle } from "./handle";

test("normaliza lo que se escribe", () => {
  assert.equal(normaliseHandle("Álvaro Rodríguez"), "alvaro_rodriguez");
  assert.equal(normaliseHandle("  Ñandú-Club! "), "_nandu_club_");
  assert.equal(normaliseHandle("@Vera.Discos"), "veradiscos");
  assert.equal(normaliseHandle("ana_"), "ana_");
  assert.equal(normaliseHandle("a".repeat(30)).length, 24);
  assert.equal(normaliseHandle("🎵"), "");
});

test("valida longitud y caracteres", () => {
  assert.equal(handleProblem(""), "empty");
  assert.equal(handleProblem("ab"), "short");
  assert.equal(handleProblem("abc"), null);
  assert.equal(handleProblem("a".repeat(24)), null);
  assert.equal(handleProblem("a".repeat(25)), "long");
  assert.equal(handleProblem("Ana"), "chars");
  assert.equal(handleHint(null), null);
  assert.ok(handleHint("short"));
});

test("las alternativas cumplen la regla y no repiten el original", () => {
  const c = handleCandidates("vera", 2026);
  assert.ok(c.length >= 5);
  assert.ok(c.includes("vera_vinilos"));
  assert.ok(c.includes("vera2026"));
  assert.ok(!c.includes("vera"));
  assert.equal(new Set(c).size, c.length);
  for (const h of c) assert.ok(HANDLE_RULE.test(h), h);
  assert.ok(c.some((h) => /^vera\d\d$/.test(h)));
});

test("las alternativas caben en 24 aunque el original sea largo", () => {
  const long = "a".repeat(24);
  for (const h of handleCandidates(long, 2026)) {
    assert.ok(h.length <= 24, h);
    assert.ok(HANDLE_RULE.test(h), h);
  }
});

test("las alternativas son estables", () => {
  assert.deepEqual(handleCandidates("marta", 2026), handleCandidates("marta", 2026));
});

test("sin base usable, algo razonable", () => {
  for (const h of handleCandidates("__", 2026)) assert.ok(HANDLE_RULE.test(h), h);
});

test("del nombre sale una dirección, y vacía si no tiene letras que valgan", () => {
  assert.equal(handleFrom("Marta Gil"), "marta_gil");
  assert.equal(handleFrom(" Íñigo  Núñez- "), "inigo_nunez");
  assert.equal(handleFrom("Jo"), "jo_discos");
  assert.equal(handleFrom("東京"), "");
});
