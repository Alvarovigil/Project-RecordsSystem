import assert from "node:assert/strict";
import test from "node:test";
import { highlightsOf } from "./collection-portrait";
import type { Vinyl } from "./types";

const v = (artist: string, year: number, genre = "Rock") => ({ id: `${artist}${year}`, title: `${year}`, artist, year, genre }) as Vinyl;

test("la frase cuenta de qué es y el artista que más se repite", () => {
  const h = highlightsOf([v("A", 1959), v("A", 1970), v("A", 1980), v("B", 1990), v("B", 2000, "Jazz")]);
  assert.deepEqual(h.genres, ["Rock"]);
  assert.deepEqual(h.artists, [{ name: "A", count: 3 }]);
});

test("dos empatados se nombran los dos; tres, ninguno; y «Various» no es nadie", () => {
  const two = [v("A", 1959), v("A", 1970), v("B", 1959), v("B", 1990), v("Various", 2000), v("Various", 2001), v("Various", 2002)];
  assert.deepEqual(highlightsOf(two).artists.map((a) => a.name), ["A", "B"]);
  assert.deepEqual(highlightsOf([...two, v("C", 2003), v("C", 2004)]).artists, []);
});

test("dos géneros parejos se dicen los dos", () => {
  const h = highlightsOf([v("A", 1), v("B", 2), v("C", 3), v("D", 4, "Jazz"), v("E", 5, "Jazz")]);
  assert.deepEqual(h.genres, ["Rock", "Jazz"]);
});

test("con cuatro discos no se saca nada", () => {
  assert.deepEqual(highlightsOf([v("A", 1), v("A", 2), v("A", 3), v("A", 4)]), { genres: [], artists: [] });
});
