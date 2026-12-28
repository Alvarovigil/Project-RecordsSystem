import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCopy, copySummary, isEmptyCopy, parsePrice, EMPTY_COPY } from "./copy";

test("el precio se lee como lo escribe una persona", () => {
  assert.equal(parsePrice("25"), 25);
  assert.equal(parsePrice("25,50"), 25.5);
  assert.equal(parsePrice(" 25.5 € "), 25.5);
  assert.equal(parsePrice(""), null);
  assert.equal(parsePrice("veinte"), null);
  assert.equal(parsePrice("-3"), null);
  assert.equal(parsePrice("1,234"), null);
});

test("lo que llega de fuera se limpia", () => {
  assert.deepEqual(cleanCopy({ note: "firmado", media: "VG+", sleeve: "XX", paid: "12,5" }), {
    note: "firmado",
    media: "VG+",
    sleeve: null,
    paid: 12.5,
  });
  assert.deepEqual(cleanCopy(null), EMPTY_COPY);
  assert.equal(cleanCopy({ paid: -4 }).paid, null);
});

test("una copia sin nada es una copia vacía", () => {
  assert.equal(isEmptyCopy(EMPTY_COPY), true);
  assert.equal(isEmptyCopy({ ...EMPTY_COPY, note: "   " }), true);
  assert.equal(isEmptyCopy({ ...EMPTY_COPY, paid: 0 }), false);
});

test("el resumen dice solo lo que se sabe", () => {
  assert.equal(copySummary(EMPTY_COPY), null);
  assert.equal(copySummary({ ...EMPTY_COPY, note: "solo una nota" }), null);
  assert.equal(copySummary({ note: "", media: "VG+", sleeve: "NM", paid: 25 }), "Disco muy bueno · funda casi nueva · 25 €");
});

test("el resumen empieza en mayúscula diga lo que diga", () => {
  assert.equal(copySummary({ ...EMPTY_COPY, sleeve: "G" }), "Funda tocada");
  assert.equal(copySummary({ ...EMPTY_COPY, paid: 12 }), "12 €");
});
