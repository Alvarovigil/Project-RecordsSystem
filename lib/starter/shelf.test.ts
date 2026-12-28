import test from "node:test";
import assert from "node:assert/strict";
import { moreOf, unique, withMore } from "./shelf";

const r = (id: number, artist: string, title: string, format: string[] = ["Vinyl", "LP", "Album"], cover: string | null = "c") => ({
  id, artist, title, format, cover, genre: "Pop",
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
