import assert from "node:assert/strict";
import { test } from "node:test";
import { buyWords, googleUrl, SHOPS, shopUrl } from "./buy";

test("se busca «vinilo», el título y el artista, sin las marcas del catálogo", () => {
  assert.equal(buyWords({ title: "EL BAIFO", artist: "Quevedo (6)" }), "vinilo EL BAIFO Quevedo");
  assert.equal(buyWords({ title: "Red (Taylor's Version)", artist: "Taylor Swift" }), "vinilo Red Taylor's Version Taylor Swift");
  assert.equal(buyWords({ title: "Grease", artist: "Various" }), "vinilo Grease");
});

test("un título con signos no rompe el enlace", () => {
  const words = buyWords({ title: "Rock & Roll? #1", artist: "AC/DC" });
  assert.equal(new URL(googleUrl(words)).searchParams.get("q"), words);
  for (const shop of SHOPS) assert.ok([...new URL(shopUrl(shop, words)).searchParams.values()].includes(words), shop.name);
});
