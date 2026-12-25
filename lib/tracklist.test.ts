import { test } from "node:test";
import assert from "node:assert/strict";
import { placeTracks } from "./tracklist";

const t = (position: string, title: string, duration = "") => ({ position, title, duration });
const at = (rows: ReturnType<typeof placeTracks>) =>
  rows.map((r) => `${r.disc}${r.side}${r.heading ? "*" : ""} ${r.track.title}`);

test("un título entre caras va con la canción que anuncia", () => {
  assert.deepEqual(
    at(placeTracks([t("", "Mov I"), t("A1", "Uno"), t("", "Mov II"), t("B1", "Dos"), t("", "Mov III"), t("C1", "Tres")])),
    ["1A* Mov I", "1A Uno", "1B* Mov II", "1B Dos", "2C* Mov III", "2C Tres"],
  );
});

test("sin ninguna posición, todo son canciones", () => {
  assert.deepEqual(at(placeTracks([t("", "Uno"), t("", "Dos")])), ["1 Uno", "1 Dos"]);
});

test("un single: una letra, una cara", () => {
  assert.deepEqual(at(placeTracks([t("A", "Uno"), t("B", "Dos")])), ["1A Uno", "1B Dos"]);
});

test("disco y cara escritos juntos", () => {
  assert.deepEqual(at(placeTracks([t("1A1", "Uno"), t("2B1", "Dos")])), ["1A Uno", "2B Dos"]);
});
