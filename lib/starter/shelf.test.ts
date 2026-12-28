import test from "node:test";
import assert from "node:assert/strict";
import { mix, moreOf, refill, unique, withMore } from "./shelf";

const r = (id: number, artist: string, title: string, format: string[] = ["Vinyl", "LP", "Album"], cover: string | null = "c") => ({
  id, artist, title, format, cover, genre: "Pop", have: 9000 - id,
});

test("más del mismo artista: ni homónimos, ni sencillos, ni lo que ya está", () => {
  const have = [r(1, "Rosalía", "Lux")];
  const rows = [
    r(2, "Rosalía", "LUX"),
    r(3, "Rosalia De Souza", "Brasil"),
    r(4, "Rosalía", "Chica Ye-Yé", ["Vinyl", '7"', "Single"]),
    r(5, "Rosalía", "Sin portada", undefined, null),
    r(6, "Rosalía", "Motomami"),
    r(7, "Rosalía", "Motomami"),
    r(8, "Rosalía", "Los Ángeles"),
    { ...r(10, "Rosalía", "Uno que no conoce nadie"), have: 40 },
    { ...r(11, "Rosalía", "Sin saberlo"), have: undefined },
  ];
  const more = moreOf("Rosalía", rows, have);
  assert.deepEqual(more.map((x) => x.id), [6, 8]);
  assert.ok(!("format" in more[0]));
});

test("entran detrás del que los trae, y no se repiten", () => {
  const all = [r(1, "A", "uno"), r(2, "B", "dos")];
  const out = withMore(all, all[0], [r(3, "A", "tres"), r(4, "B", "Dos")]);
  assert.deepEqual(out.map((x) => x.id), [1, 3, 2]);
  assert.equal(unique([...all, r(9, "a", "UNO")]).length, 2);
});

test("la estantería que se llena: lo nuevo al final, lo quitado se va sin mover a nadie", () => {
  const [a, b, c] = [r(1, "A", "a"), r(2, "B", "b"), r(3, "C", "c")];
  const two = refill([], [a, b]);
  assert.deepEqual(two.map((s) => s.item.id), [1, 2]);
  const less = refill(two, [b, c]);
  assert.deepEqual(less.map((s) => [s.item.id, s.gone]), [[1, true], [2, false], [3, false]]);
  // vuelve antes de irse del todo: en su sitio
  assert.deepEqual(refill(less, [a, b, c]).map((s) => [s.item.id, s.gone]), [[1, false], [2, false], [3, false]]);
});

test("los gustos: cada uno trae los suyos, se los lleva, y los demás no se mueven", () => {
  const pile = (t: string) => Array.from({ length: 12 }, (_, i) => r(t.charCodeAt(0) * 100 + i, t, `${t}${i}`));
  const of = (s: ReturnType<typeof mix>) => s.map((x) => x.item.title);
  const one = mix([], ["a"], pile);
  assert.deepEqual(of(one), ["a0", "a1", "a2", "a3", "a4", "a5", "a6"]);
  const two = mix(one, ["a", "b"], pile);
  assert.equal(two[0].item.title, "b0");
  assert.equal(two.filter((s) => s.taste === "b").length, 4);
  assert.ok(two.filter((s) => s.taste === "a").every((s) => one.some((o) => o.item === s.item)));
  const back = mix(two, ["b"], pile);
  assert.ok(back.every((s) => s.taste === "b"));
  two.forEach((s, i) => s.taste === "b" && assert.equal(back[i].item, s.item));
  const many = mix(two, [..."abcdefghi"], pile);
  assert.equal(new Set(many.map((s) => s.taste)).size, 7);
  assert.deepEqual(mix(two, [], pile), []);
});
