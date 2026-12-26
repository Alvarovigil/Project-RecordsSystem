import assert from "node:assert/strict";
import { test } from "node:test";
import { discsOf, inSpanish, saysColor } from "./pressing";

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
