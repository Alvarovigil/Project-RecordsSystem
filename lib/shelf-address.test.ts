import test from "node:test";
import assert from "node:assert/strict";
import { addressOf, findPlace, isShelf, placeIn } from "./shelf-address";

type M = Parameters<typeof addressOf>[1][number];
const leo = { id: "u2", username: "leo", displayName: "Leo" };
const m = (id: string, kind: M["kind"], slug: string, sharedBy?: typeof leo): M => ({ id, kind, slug, sharedBy });
// la colección no va la primera a propósito
const mine: M[] = [
  m("r1", "custom", "prueba"),
  m("c", "collection", "coleccion"),
  m("w", "wishlist", "lista-de-deseos"),
  m("r2", "custom", "para-bailar"),
  m("r3", "custom", "deseos"),
  m("r4", "custom", "prueba"),
  m("r5", "custom", "coleccion"),
  m("s1", "custom", "prueba", leo),
];
const kept = [{ id: "k1", slug: "jazz", owner: { username: "marta" } }];
const at = (path: string, asked?: string) => {
  const f = findPlace(placeIn(path, asked), mine, kept);
  return f ? (f.mine ?? f.kept).id : null;
};

test("la colección es la suya por lo que es, no por ir la primera", () => {
  assert.equal(at("/coleccion"), "c");
  assert.equal(at("/coleccion/"), "c");
  assert.equal(at("/demo"), "c");
});

test("cada lista vuelve de su dirección, y ninguna la comparte con otra", () => {
  const all = [...mine, ...kept].map((l) => [l.id, addressOf(l, mine)] as const);
  for (const [id, address] of all) assert.equal(at(address), id, address);
  assert.equal(new Set(all.map(([, a]) => a)).size, all.length);
});

test("se leen", () => {
  assert.equal(addressOf(mine[0], mine), "/coleccion/prueba");
  assert.equal(addressOf(mine[2], mine), "/coleccion/deseos");
  assert.equal(addressOf(mine[7], mine), "/coleccion/leo/prueba");
  assert.equal(addressOf(kept[0], mine), "/coleccion/marta/jazz");
});

test("un rack llamado «Deseos», o el segundo con el mismo nombre, va con su id", () => {
  assert.equal(addressOf(mine[4], mine), "/coleccion/r3");
  assert.equal(addressOf(mine[5], mine), "/coleccion/r4");
});

test("los enlaces de siempre", () => {
  assert.equal(at("/coleccion", "deseos"), "w");
  assert.equal(at("/coleccion", "k1"), "k1");
  assert.equal(at("/coleccion", "r2"), "r2");
  assert.equal(at("/coleccion/prueba", "r2"), "r2");
});

test("renombrado: si la dirección ya no lo encuentra, el id sí", () => {
  const after = mine.map((l) => (l.id === "r2" ? { ...l, slug: "para-dormir" } : l));
  assert.equal(findPlace({ path: "para-bailar" }, after, kept), null);
  assert.equal(findPlace({ path: "para-bailar", id: "r2" }, after, kept)?.mine?.id, "r2");
});

test("borrado, ajeno o inventado: no está", () => {
  assert.equal(at("/coleccion/no-existe"), null);
  assert.equal(at("/coleccion/ana/prueba"), null);
  assert.equal(at("/coleccion/leo/jazz"), null);
  assert.equal(at("/coleccion/%E0%A4%A"), null);
  assert.equal(at("/coleccion", "borrado"), null);
});

test("nombres con tildes o espacios en la dirección", () => {
  const raro = m("r9", "custom", "años 80");
  assert.equal(addressOf(raro, [raro]), "/coleccion/a%C3%B1os%2080");
  assert.equal(findPlace(placeIn("/coleccion/a%C3%B1os%2080"), [raro], [])?.mine?.id, "r9");
});

test("qué es la estantería", () => {
  assert.ok(isShelf("/coleccion") && isShelf("/coleccion/leo/prueba"));
  assert.ok(!isShelf("/coleccionistas") && !isShelf("/demo"));
});
