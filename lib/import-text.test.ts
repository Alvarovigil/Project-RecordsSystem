/** npx tsx --test lib/import-text.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ImportPreview, ImportStatus } from "@/lib/data/types";
import { doneText, previewRows, progressText, startLabel, stopText, timeText, undoneText } from "./import-text";

const p: ImportPreview = {
  total: 10, already: 0, ready: 1, toFetch: 0, minutes: 0, fromWishlist: 0, makesWishlistPrivate: false,
};
const s: ImportStatus = {
  id: "1", target: "collection", state: "done", startedAt: "", total: 5, pending: 0, added: 1, already: 1, notVinyl: 0, failed: 0,
};

test("la vista previa calla los ceros, menos los que entran", () => {
  assert.deepEqual(previewRows({ ...p, ready: 0, already: 4 }, "collection", { notVinyl: 0, skipped: 0 }), [
    { label: "Van a entrar", n: 0 },
    { label: "Ya los tienes", n: 4 },
  ]);
  assert.equal(startLabel(p), "Traer 1 disco");
  assert.equal(startLabel({ ...p, ready: 200, toFetch: 12 }), "Traer 212 discos");
});

test("lo que tarda, como se diría", () => {
  assert.equal(timeText(0), "Es al momento.");
  assert.equal(timeText(12), "Tardará unos 12 minutos.");
  assert.equal(timeText(125), "Tardará unas 2 horas.");
});

test("el resumen concuerda en número", () => {
  assert.equal(doneText(s), "Ha entrado 1 disco, 1 ya estaba.");
  assert.equal(
    doneText({ ...s, added: 3, already: 0, notVinyl: 1, failed: 2 }),
    "Han entrado 3 discos, 1 no era vinilo, 2 no se han encontrado.",
  );
  assert.equal(doneText({ ...s, added: 0, already: 5 }), "No ha entrado ninguno, 5 ya estaban.");
  assert.equal(doneText({ ...s, already: 0, pending: 120 }), "Ha entrado 1 disco. Quedan 120 sin traer.");
  assert.equal(doneText({ ...s, already: 0, pending: 1 }), "Ha entrado 1 disco. Queda 1 sin traer.");
  assert.match(stopText({ ...s, pending: 1200 }), /^Faltan 1200 discos por traer\. Los que/);
  assert.match(stopText({ ...s, pending: 1 }), /^Falta 1 disco por traer\. .* Para traerlo /);
  assert.equal(stopText(s), "Los que ya han entrado se quedan.");
  assert.equal(undoneText({ removed: 3, kept: 0 }), "Han salido 3 discos.");
  assert.equal(undoneText({ removed: 3, kept: 0 }, true), "Han salido 3 discos. Tus deseos siguen siendo privados.");
  assert.equal(undoneText({ removed: 1, kept: 1 }), "Ha salido 1 disco. 1 se queda, porque ya lo has usado.");
  assert.equal(progressText({ ...s, total: 240, pending: 120 }), "120 de 240");
});
