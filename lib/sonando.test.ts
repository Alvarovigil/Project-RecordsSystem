import assert from "node:assert/strict";
import { test } from "node:test";
import { after, bareTitle, songsOf } from "./sonando";

const t = (position: string, title: string, duration = "") => ({ position, title, duration });

test("cada canción sabe su cara, su puesto y lo que dura", () => {
  const s = songsOf({ tracklist: [t("A1", "Uno", "3:30"), t("A2", "Dos"), t("B1", "Tres")] });
  assert.deepEqual(s[1], { title: "Dos", side: "Cara A", nth: 2, of: 2, length: 0 });
  assert.equal(s[0].length, 210);
  assert.equal(songsOf({ tracklist: [t("A1", "x"), t("C1", "y")] })[1].side, "Disco 2 · Cara C");
});

test("al final de una cara hay que darle la vuelta; al final del disco, no", () => {
  const s = songsOf({ tracklist: [t("A1", "Uno"), t("A2", "Dos"), t("B1", "Tres")] });
  assert.deepEqual([0, 1, 2].map((i) => after(s, i)), ["next", "flip", "end"]);
});

test("sin caras conocidas, el disco va seguido", () => {
  const s = songsOf({ tracklist: [t("1", "Uno"), t("2", "Dos")] });
  assert.equal(after(s, 0), "next");
  assert.equal(after([], 0), "end");
});

test("el título, sin la edición", () => {
  const cases = {
    "Dreams - 2004 Remaster": "Dreams",
    "Help! - Remastered 2009": "Help!",
    "Feel Good Inc.": "Feel Good Inc.",
    "Angie (2009 Remaster)": "Angie",
    "Don't Stop 'Til You Get Enough - Single Version": "Don't Stop 'Til You Get Enough",
    "Live - Forever": "Live - Forever",
    "(I Can't Get No) Satisfaction": "(I Can't Get No) Satisfaction",
  };
  for (const [long, short] of Object.entries(cases)) assert.equal(bareTitle(long), short);
});
