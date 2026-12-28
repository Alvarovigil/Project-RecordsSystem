import assert from "node:assert/strict";
import { test } from "node:test";
import { readLabelPhoto, type Pixels } from "./label";

type RGB = [number, number, number];
/** una foto de mentira de 150×150: qué color hay a cada distancia del centro */
function photo(at: (r: number, x: number, y: number) => RGB): Pixels {
  const n = 150;
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const [dx, dy] = [(x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5];
      data.set([...at(Math.hypot(dx, dy), dx, dy), 255], (y * n + x) * 4);
    }
  return { data, width: n, height: n };
}
const BLACK: RGB = [18, 18, 20];
const YELLOW: RGB = [226, 190, 60];
const WHITE: RGB = [250, 250, 250];
const RED: RGB = [200, 30, 40];
/** renglones, como los de una galleta de verdad */
const printed = (paper: RGB, y: number, x: number): RGB => (Math.abs(x) < 0.25 && Math.floor(y * 40) % 4 === 0 ? [60, 40, 20] : paper);

test("la galleta sola, casi a sangre", () => {
  const found = readLabelPhoto(photo((r, x, y) => (r < 0.0165 * 2 ? BLACK : r < 0.47 ? printed(YELLOW, y, x) : BLACK)));
  assert.equal(found?.kind, "label");
  assert.ok(Math.abs(found!.r - 0.47) < 0.02, `radio ${found!.r}`);
  assert.ok(Math.abs(found!.x - 0.5) < 0.02 && Math.abs(found!.y - 0.5) < 0.02);
});

test("el disco entero: su galleta, a un tercio, y el color del vinilo", () => {
  const found = readLabelPhoto(photo((r) => (r < 0.011 ? BLACK : r < 0.48 * 0.332 ? YELLOW : r < 0.48 ? RED : WHITE)));
  assert.equal(found?.kind, "disc");
  assert.ok(Math.abs(found!.r - 0.48 * 0.332) < 0.02, `radio ${found!.r}`);
  assert.ok(found!.vinyl![0] > 150 && found!.vinyl![1] < 80, `color ${found!.vinyl}`);
});

test("lo redondo sin agujero no es una galleta: una medalla, una pegatina", () => {
  assert.equal(readLabelPhoto(photo((r, x, y) => (r < 0.47 ? printed(YELLOW, y, x) : BLACK))), null);
});

test("ni una portada, ni una foto lisa", () => {
  assert.equal(readLabelPhoto(photo((_, x, y) => (x + y > 0 ? RED : YELLOW))), null);
  assert.equal(readLabelPhoto(photo(() => WHITE)), null);
});

test("el disco se sale de la foto por un lado: el centro lo pone la galleta", () => {
  const [ox, oy] = [0.03, -0.02];
  const found = readLabelPhoto(
    photo((_, x, y) => {
      const r = Math.hypot(x - ox, y - oy);
      return r < 0.012 ? BLACK : r < 0.5 * 0.332 ? YELLOW : r < 0.5 ? RED : WHITE;
    }),
  );
  assert.equal(found?.kind, "disc");
  assert.ok(Math.abs(found!.x - 0.5 - ox) < 0.008 && Math.abs(found!.y - 0.5 - oy) < 0.008, `centro ${found!.x}, ${found!.y}`);
});

test("un dibujo claro en medio de la galleta no es el agujero: sigue siendo el disco entero", () => {
  const BLUE: RGB = [20, 60, 175];
  const PAPER: RGB = [62, 60, 64];
  // como «El Baifo»: galleta oscura con una cabra blanca algo torcida, y plato alrededor
  const goat = (x: number, y: number) => Math.abs(x) < 0.05 + y * 0.12 && Math.abs(y) < 0.045;
  const found = readLabelPhoto(
    photo((r, x, y) => (goat(x, y) ? WHITE : r < 0.46 * 0.332 ? PAPER : r < 0.46 ? BLUE : BLACK)),
  );
  assert.notEqual(found?.kind, "label");
  if (found) assert.ok(found.vinyl![2] > 120 && found.vinyl![0] < 80, `color ${found.vinyl}`);
});

test("una galleta con un círculo a un tercio y su agujero nítido sigue siendo una galleta", () => {
  const found = readLabelPhoto(
    photo((r, x, y) => (r < 0.034 ? BLACK : r < 0.16 ? [205, 200, 188] : r < 0.48 ? printed([240, 238, 228], y, x) : BLACK)),
  );
  assert.equal(found?.kind, "label");
});
