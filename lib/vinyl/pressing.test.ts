import assert from "node:assert/strict";
import { test } from "node:test";
import { apartInPhotos, discInPhoto, discsInSpanish, discsOf, inSpanish, listed, saysColor } from "./pressing";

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

/** `apart`: lo que dirían las fotos; sin ellas, solo si los apuntan uno a uno */
const edition = (...notes: [qty: number, text: string][]) => {
  const pressings = notes.map(([qty, text]) => ({ text, qty, size: 12 as const, picture: false }));
  const discs = discsOf(pressings);
  return { discs, says: discsInSpanish(discs.map((d) => d.look), listed(pressings)) };
};

test("tantos vinilos como colores: uno de cada", () => {
  const cases: [number, string, string][] = [
    [2, "blue and yellow color ", "Azul y amarillo"],
    [2, "Red & Yellow", "Rojo y amarillo"],
    [2, "Red + Blue", "Rojo y azul"],
    [2, "Red/Yellow", "Rojo y amarillo"],
    [2, "Red, Blue", "Rojo y azul"],
    [2, "Red & Blue, one disc each", "Rojo y azul"],
    [2, "Red (Sides A/B) & Blue (Sides C/D)", "Rojo y azul"],
    [2, "translucent blue and yellow", "Azul translúcido y amarillo translúcido"],
    [2, "Yellow/Clear transparent", "Amarillo y transparente"],
    [2, "Yellow Marbled / Blue Marbled", "Amarillo, jaspeado · Azul, jaspeado"],
    [3, "Red, White & Blue", "Rojo, blanco y azul"],
    [3, "Gold, Silver and Black", "Dorado, plateado y negro"],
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
  assert.equal(discsInSpanish(discsOf(old).map((d) => d.look), listed(old)), "Mitad azul, mitad amarillo");
});

test("de qué disco es una foto lo dice el color de su vinilo", () => {
  const { discs } = edition([2, "blue and yellow color "]);
  assert.equal(discInPhoto(discs, [16, 56, 169]), 0);
  assert.equal(discInPhoto(discs, [212, 129, 1]), 1);
  assert.equal(discInPhoto(discs, [120, 118, 116]), null);
  assert.equal(discInPhoto(edition([2, "Red & Orange"]).discs, [225, 75, 35]), null);
});

/* Notas tal y como están en el catálogo (dic. 2026), de ediciones de dos o más
   vinilos: cuántos discos distintos salen y qué se dice sin haber visto fotos. */
test("notas reales de ediciones de varios vinilos", () => {
  const cases: [notes: [qty: number, text: string][], discs: number, says: string][] = [
    [[[1,"Pink"],[1,"White"],[1,"Orange"],[2,"Blue, Teal"],[1,"Hot Pink"]], 6, "Rosa, blanco, naranja, azul, turquesa y fucsia"],
    [[[2,"Black/Silver Sparkle"]], 1, "Negro y plateado"],
    [[[2,"Green/Lime Clear"]], 2, "Verde y verde lima translúcido"],
    [[[2,"Clear & Black"]], 2, "Transparente y negro"],
    [[[2,"White & Black"]], 2, "Blanco y negro"],
    [[[2,"Yellow / Gold"]], 2, "Amarillo y dorado"],
    [[[2,"Gold/Black"]], 2, "Dorado y negro"],
    [[[2,"Translucent Pink/Clear"]], 2, "Rosa translúcido y transparente"],
    [[[2,"Gold/Purple"]], 2, "Dorado y morado"],
    [[[2,"Yellow With A Tip Of Black, Gatefold, 180g"]], 1, "Amarillo y negro"],
    [[[2,"Red / Blue"]], 2, "Rojo y azul"],
    [[[2,"Red, Black and Blue Starburst"]], 1, "Rojo, negro y azul"],
    [[[2,"Red And Blue Starburst"]], 1, "Rojo y azul"],
    [[[2,"Blue / Clear"]], 2, "Azul y transparente"],
    [[[2,"Cornetto Silver & Green"]], 1, "Plateado y verde"],
    [[[2,"Black w/ Gold Sparkle"]], 1, "Negro y dorado"],
    [[[2,"Red With Silver Sparkle"]], 1, "Rojo y plateado"],
    [[[2,"Brown and Oxblood"]], 2, "Marrón y granate"],
    [[[2,"Blue Translucent, Red Translucent"]], 2, "Azul translúcido y rojo translúcido"],
    [[[2,"Translucent green and clear"]], 2, "Verde translúcido y transparente"],
    [[[2,"Translucent Red & Pink"]], 2, "Rojo translúcido y rosa translúcido"],
    [[[2,"Red and Black, Gatefold, 180g"]], 2, "Rojo y negro"],
    [[[2,"Black & Purple Smash"]], 1, "Negro y morado"],
    [[[2,"Ash Black And Blood Red"]], 2, "Negro y granate"],
    [[[2,"Green w/ White Cornetto [\"Tape Reel\"]"]], 1, "Verde y blanco"],
    [[[2,"Blue vinyl, Pink vinyl"]], 2, "Azul y rosa"],
    [[[2,"Red And Black "]], 2, "Rojo y negro"],
    [[[2,"Purple and Green "]], 2, "Morado y verde"],
    [[[2,"White & Orange"]], 2, "Blanco y naranja"],
    [[[2,"Navy Marble + Yellow Marble Vinyl"]], 2, "Azul noche, jaspeado · Amarillo, jaspeado"],
    [[[2,"opaque Purple/blue"]], 2, "Morado y azul"],
    [[[2,"Red & Yellow, Gatefold"]], 2, "Rojo y amarillo"],
    [[[4,"Bi-color Pink/Blue, Bi-color Green/Gold"]], 1, "Rosa, azul, verde y dorado"],
    [[[2,"Clear w/ Black Haze"]], 1, "Transparente y negro, ahumado"],
    [[[2,"Red/Black Marbled"]], 1, "Rojo y negro, jaspeado"],
    [[[2,"White W/ Black Splatter"]], 1, "Blanco con salpicado negro"],
    [[[2,"Dark Red and Black Swirl"]], 1, "Granate y negro, en espiral"],
    [[[2,"Clear [Frosted Clear] With White Blue And Red Splatter"]], 1, "Transparente con salpicado blanco, azul y rojo"],
    [[[2,"Clear w/ Red Splatter"]], 1, "Transparente con salpicado rojo"],
    [[[2,"Clear With Red, Yellow And Blue Splatter, 180g"]], 1, "Transparente con salpicado rojo, amarillo y azul"],
    [[[2,"150g Red and Black Smoke Vinyl"]], 1, "Rojo y negro, ahumado"],
    [[[2,"Blue And Black Swirl"]], 1, "Azul y negro, en espiral"],
    [[[2,"Green In Yellow With Black Splatter"]], 1, "Amarillo con salpicado negro y verde"],
    [[[2,"Orange Translucent w/ Black Splatter, Lenticular Cover"]], 1, "Naranja translúcido con salpicado negro"],
    [[[2,"Red w/ Black Splatter"]], 1, "Rojo con salpicado negro"],
    [[[2,"Tricolour: Red / White / Blue"]], 1, "A partes: rojo, blanco y azul"],
    [[[2,"Clear With Black, Green & White Splatter"]], 1, "Transparente con salpicado negro, verde y blanco"],
    [[[2,"Red And Silver Swirl"]], 1, "Rojo y plateado, en espiral"],
    [[[2,"Translucent Clear Blue & Green Smoke"]], 1, "Azul y verde translúcido, ahumado"],
    [[[2,"Opaque White With Pink Splatter"]], 1, "Blanco con salpicado rosa"],
    [[[2,"Purple w/ Orange & Yellow Splatter [Warp Speed]"]], 1, "Morado con salpicado naranja y amarillo"],
    [[[2,"Green & Black Galaxy Effect"]], 1, "Galaxia verde y negro"],
    [[[2,"Red with white splatter"]], 1, "Rojo con salpicado blanco"],
    [[[2,"Burgundy/Beige Split"]], 1, "Mitad granate, mitad arena"],
  ];
  for (const [notes, discs, says] of cases) {
    const got = edition(...notes);
    assert.equal(got.discs.length, discs, notes.map(([, t]) => t).join(" + "));
    assert.equal(got.says, says);
  }
});

test("si van en discos distintos lo dicen las fotos", () => {
  type RGB = [number, number, number];
  const discs = discsOf([{ text: "Red & Black", size: 12, picture: false, qty: 2 }]);
  const [red, black]: RGB[] = [[195, 40, 40], [30, 28, 30]];
  const all = (c: RGB) => Array.from({ length: 200 }, () => c);
  const mixed = [...all(red).slice(60), ...all(black).slice(140)];
  assert.equal(apartInPhotos(discs, [all(red), all(black)]), true);
  assert.equal(apartInPhotos(discs, [mixed, mixed]), false);
  assert.equal(apartInPhotos(discs, [all(red)]), null, "solo se ve uno: falta el otro");
  assert.equal(apartInPhotos(discs, [all(red), all(red), all(red), all(red)]), false, "las cuatro caras, iguales");
  assert.equal(apartInPhotos(discs, [all([60, 200, 90])]), null, "ninguno de los dos: es otra cosa");
  assert.equal(apartInPhotos(discs, []), null);
  // dos tonos parecidos: que todas las fotos tiren a uno no prueba nada
  const close = discsOf([{ text: "Yellow / Gold", size: 12, picture: false, qty: 2 }]);
  const gold = all([200, 150, 50]);
  assert.equal(apartInPhotos(close, [gold, gold, gold, gold]), null);
});
