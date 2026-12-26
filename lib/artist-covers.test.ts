import assert from "node:assert/strict";
import { test } from "node:test";
import { coversByTitle } from "./artist-covers";

const art = (n: string) => `https://is1-ssl.mzstatic.com/${n}/100x100bb.jpg`;
const of = coversByTitle("Rosalía", [
  { artistName: "ROSALÍA", collectionName: "Motomami", artworkUrl100: art("a") },
  { artistName: "Rosalía", collectionName: "Despechá - Single", artworkUrl100: art("b") },
  { artistName: "Rosalía de Triana", collectionName: "Coplas", artworkUrl100: art("c") },
]);

test("la portada grande, por título entero y sin la coletilla del sencillo", () => {
  assert.equal(of("MOTOMAMI"), "https://is1-ssl.mzstatic.com/a/600x600bb.jpg");
  assert.equal(of("Despechá"), "https://is1-ssl.mzstatic.com/b/600x600bb.jpg");
});

test("ni la de otro artista ni la de un título parecido", () => {
  assert.equal(of("Coplas"), undefined);
  assert.equal(of("Motomami +"), undefined);
});
