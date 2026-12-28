import assert from "node:assert/strict";
import { test } from "node:test";
import { discInPhoto, discsInSpanish, discsOf, inSpanish, saysColor } from "./pressing";

const said = (...texts: string[]) =>
  discsOf(texts.map((text) => ({ text, size: 12, picture: false }))).map((d) => inSpanish(d.look));

test("los textos que escribe la gente en el catálogo", () => {
  const cases: [string, string][] = [
    ["Crystal Clear", "Transparente"],
    ["Red Translucent", "Rojo translúcido"],
    ["Translucent, Red", "Rojo translúcido"],
    ["Clear Red", "Rojo translúcido"],
    ["Blue & Orange Splatter Biovinyl, Anniversary Edition", "Azul con salpicado naranja"],
    ["Translucent Turquoise Marble", "Turquesa translúcido, jaspeado"],
    ["Black/Brown/Clear Swirl", "Negro, marrón y transparente, en espiral"],
    ["Orange Galaxy", "Galaxia naranja"],
    ["Yellow Marbled", "Amarillo, jaspeado"],
    ["Glow In The Dark", "Brilla en la oscuridad"],
    ["180gr, Red", "Rojo"],
    ["Blue, 180 Gram, Gatefold", "Azul"],
    ["Clear With Black Smoke", "Transparente y negro, ahumado"],
    ["Red Splatter On Clear", "Transparente con salpicado rojo"],
    ["Blue In Clear", "Transparente con el centro azul"],
    ["Pink / White Split", "Mitad rosa, mitad blanco"],
    ["Red, White & Blue Swirl", "Rojo, blanco y azul, en espiral"],
    ["Sky Blue", "Azul cielo"],
    ["Red Vinyl With Black Labels", "Rojo"],
    ["Red Vinyl, White Labels", "Rojo"],
    ["Red Vinyl In Printed Inner Sleeve", "Rojo"],
    ["White Vinyl w/ Poster", "Blanco"],
    ["Clear With Red Center", "Transparente con el centro rojo"],
    ["Black Friday Red", "Rojo"],
    ["Blue Half-Speed Mastered", "Azul"],
    ["Coke Bottle Green", "Verde botella"],
    ["Rose Gold", "Oro rosa"],
    ["Bone White", "Crema"],
    ["Teal Blue", "Turquesa"],
    ["Red & Black Splatter On Clear Vinyl", "Transparente con salpicado rojo y negro"],
    ["Red, White, Blue", "A partes: rojo, blanco y azul"],
    ["A Side Red, B Side Blue", "Mitad rojo, mitad azul"],
    ["Clear, Black Splatter", "Transparente con salpicado negro"],
  ];
  for (const [text, spanish] of cases) assert.deepEqual(said(text), [spanish], text);
});

test("lo que no habla del vinilo no le cambia el color", () => {
  for (const text of [
    "",
    "Gatefold",
    "180 Gram",
    "2 Ring, Warner Logo Center, Rim Text Complete",
    "White Labels",
    "Red Hype Sticker, Black Inner Sleeve",
    "Black Friday, Numbered",
    "Cut By Kevin Gray",
    "Gold Numbered",
    "White Gatefold",
    "Red & White Labels",
    "Half-Speed Mastered",
  ])
    assert.deepEqual(said(text), ["Negro"], text);
});

test("una caja con dos discos distintos los cuenta por separado, y repetidos una vez", () => {
  assert.deepEqual(said("Yellow Marbled", "Blue Marbled"), ["Amarillo, jaspeado", "Azul, jaspeado"]);
  assert.deepEqual(said("Red", "Red"), ["Rojo"]);
  assert.deepEqual(said("", "Red"), ["Negro", "Rojo"]);
});

test("el color no se repite en inglés en la línea del formato", () => {
  assert.equal(saysColor("Red Translucent"), true);
  assert.equal(saysColor("Gatefold"), false);
  assert.equal(saysColor("180 Gram"), false);
});

test("si dicen que es de color y no cuál, no se inventa", () => {
  for (const text of ["Coloured", "Colored Vinyl", "Translucent", "Splatter", "Multicolored", "Rainbow", "Eco-Mix"])
    assert.deepEqual(said(text), ["De color"], text);
});

const edition = (...notes: [qty: number, text: string][]) => {
  const pressings = notes.map(([qty, text]) => ({ text, qty, size: 12 as const, picture: false }));
  const discs = discsOf(pressings);
  return { discs, says: discsInSpanish(discs.map((d) => d.look), pressings) };
};

test("tantos vinilos como colores: uno de cada", () => {
  const cases: [number, string, string][] = [
    [2, "blue and yellow color ", "Azul y amarillo, un disco de cada"],
    [2, "Red & Yellow", "Rojo y amarillo, un disco de cada"],
    [2, "Red + Blue", "Rojo y azul, un disco de cada"],
    [2, "Red/Yellow", "Rojo y amarillo, un disco de cada"],
    [2, "Red, Blue", "Rojo y azul, un disco de cada"],
    [2, "Red & Blue, one disc each", "Rojo y azul, un disco de cada"],
    [2, "Red (Sides A/B) & Blue (Sides C/D)", "Rojo y azul, un disco de cada"],
    [2, "translucent blue and yellow", "Azul translúcido y amarillo translúcido, un disco de cada"],
    [2, "Yellow/Clear transparent", "Amarillo y transparente, un disco de cada"],
    [2, "Yellow Marbled / Blue Marbled", "Amarillo, jaspeado · Azul, jaspeado"],
    [3, "Red, White & Blue", "Rojo, blanco y azul, un disco de cada"],
    [3, "Gold, Silver and Black", "Dorado, plateado y negro, un disco de cada"],
  ];
  for (const [qty, text, spanish] of cases) {
    assert.equal(edition([qty, text]).says, spanish, text);
    assert.equal(edition([qty, text]).discs.length, qty, text);
  }
});

test("con un vinilo, o si la nota dice que van mezclados, es un solo aspecto", () => {
  const cases: [number, string, string][] = [
    [1, "blue and yellow color ", "Mitad azul, mitad amarillo"],
    [1, "Red, White & Blue", "A partes: rojo, blanco y azul"],
    [2, "Half Red Half Blue", "Mitad rojo, mitad azul"],
    [2, "Pink / Clear Split", "Mitad rosa, mitad transparente"],
    [2, "Red & Blue Side By Side", "Mitad rojo, mitad azul"],
    [2, "Blue & Yellow Dipped", "Mitad azul, mitad amarillo"],
    [2, "A Side Red, B Side Blue", "Mitad rojo, mitad azul"],
    [2, "Blue & Orange Splatter", "Azul con salpicado naranja"],
    [2, "Red & Blue Swirl", "Rojo y azul, en espiral"],
    [2, "Red & Blue Marbled", "Rojo y azul, jaspeado"],
    [2, "Red And Blue Smoke", "Rojo y azul, ahumado"],
    [2, "Blue In Clear", "Transparente con el centro azul"],
    [2, "Clear, Red", "Rojo translúcido"],
    [2, "Blue, 180 Gram, Gatefold", "Azul"],
    [2, "Crystal Clear", "Transparente"],
    [2, "180 Gram", "Negro"],
  ];
  for (const [qty, text, spanish] of cases) {
    assert.equal(edition([qty, text]).says, spanish, text);
    assert.equal(edition([qty, text]).discs.length, 1, text);
  }
});

test("si los números no cuadran se dicen los colores, sin repartirlos", () => {
  assert.equal(edition([2, "Red, White & Blue"]).says, "Rojo, blanco y azul");
  assert.equal(edition([4, "Red & Blue"]).says, "Rojo y azul");
});

test("cada vinilo con su nota; lo guardado sin cantidad no la inventa", () => {
  assert.equal(edition([1, "Purple"], [1, "Yellow"]).says, "Morado y amarillo, un disco de cada");
  assert.equal(edition([2, "Purple"], [1, "Yellow"]).says, "Morado y amarillo");
  const old = [{ text: "blue and yellow color ", size: 12 as const, picture: false }];
  assert.equal(discsInSpanish(discsOf(old).map((d) => d.look), old), "Mitad azul, mitad amarillo");
});

test("de qué disco es una foto lo dice el color de su vinilo", () => {
  const { discs } = edition([2, "blue and yellow color "]);
  assert.equal(discInPhoto(discs, [16, 56, 169]), 0);
  assert.equal(discInPhoto(discs, [212, 129, 1]), 1);
  assert.equal(discInPhoto(discs, [120, 118, 116]), null);
  assert.equal(discInPhoto(edition([2, "Red & Orange"]).discs, [225, 75, 35]), null);
});
