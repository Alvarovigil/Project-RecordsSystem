import assert from "node:assert/strict";
import { test } from "node:test";
import { Scene } from "./sonando-scene";
import type { Vinyl } from "./types";

const record = (id: string) =>
  ({
    id,
    title: id,
    artist: "Alguien",
    tracklist: ["A1", "A2", "A3", "B1"].map((position) => ({ position, title: `${id} ${position}`, duration: "4:00" })),
  }) as Vinyl;
const [one, two] = [record("uno"), record("dos")];
/** deja pasar el tiempo, y dice cuándo cambia lo que se ve */
const pass = (scene: Scene, from: number, to: number) => {
  const seen: [number, string][] = [];
  const say = () => {
    const { phase, now, dim } = scene.shown;
    return now ? `${now.vinyl.id} ${now.vague ? "?" : now.at}${dim ? " tenue" : ""}` : phase;
  };
  let was = say();
  for (let t = from; t <= to + 1e-9; t += 0.1) {
    scene.tick(t);
    if (say() !== was) seen.push([Math.round(t * 10) / 10, (was = say())]);
  }
  return seen;
};
const playing = (vinyl = one, at = 0) => {
  const scene = new Scene();
  scene.sound(true, 0);
  scene.heard({ vinyl, at, inClip: 5, left: null }, 0);
  return scene;
};

test("en silencio espera lo que haga falta, y a la primera nota escucha", () => {
  const scene = new Scene();
  assert.deepEqual(pass(scene, 0, 1200), []);
  scene.sound(true, 1200);
  assert.equal(scene.shown.phase, "listening");
  assert.deepEqual(pass(scene, 1200, 1500), []);
});

test("un hueco de dos segundos atenúa, y la siguiente entra sin vaciar la pantalla", () => {
  const scene = playing();
  scene.sound(false, 20);
  assert.deepEqual(pass(scene, 20, 22), [[21, "uno 0 tenue"]]);
  scene.sound(true, 22);
  scene.heard({ vinyl: one, at: 1, inClip: 0, left: 200 }, 28.5);
  assert.deepEqual(scene.shown, { phase: "known", now: { vinyl: one, at: 1, vague: false }, dim: false });
});

test("si nadie lo confirma, el nombre viejo se va a los diez segundos de la sospecha", () => {
  const scene = playing();
  scene.sound(false, 20);
  pass(scene, 20, 24);
  scene.sound(true, 24);
  assert.deepEqual(pass(scene, 24, 60), [[31, "listening"]]);
});

test("cinco segundos callado, y a la espera; al volver, escucha", () => {
  const scene = playing();
  scene.sound(false, 20);
  assert.deepEqual(pass(scene, 20, 40), [[21, "uno 0 tenue"], [25, "waiting"]]);
  scene.sound(true, 40);
  assert.equal(scene.shown.phase, "listening");
});

test("un cambio en seco atenúa y cuenta ocho; una falsa alarma vuelve", () => {
  const scene = playing();
  scene.doubt(10);
  assert.ok(scene.shown.dim);
  scene.heard({ vinyl: one, at: 0, inClip: 15, left: null }, 15);
  assert.equal(scene.shown.dim, false);
  scene.doubt(20);
  assert.deepEqual(pass(scene, 20, 40), [[28, "listening"]]);
});

test("otra canción reconocida entra directa, aunque se dudara", () => {
  const scene = playing();
  scene.doubt(10);
  scene.heard({ vinyl: two, at: 2, inClip: 8, left: null }, 14);
  assert.equal(scene.shown.now?.vinyl.id, "dos");
  assert.equal(scene.shown.dim, false);
});

test("con dos seguidas en su orden, se queda el disco y se va solo el título", () => {
  const scene = playing();
  scene.heard({ vinyl: one, at: 1, inClip: 5, left: null }, 240);
  scene.sound(false, 300);
  pass(scene, 300, 302);
  scene.sound(true, 302);
  assert.deepEqual(pass(scene, 302, 320), [[310, "uno ?"]]);
  // y la última de la cara no: ahí hay que levantarse
  const end = playing(one, 1);
  end.heard({ vinyl: one, at: 2, inClip: 5, left: null }, 240);
  end.doubt(300);
  assert.deepEqual(pass(end, 300, 320), [[308, "listening"]]);
});

test("de la que se sabe entera, el nombre dura hasta el final", () => {
  const scene = playing();
  scene.heard({ vinyl: one, at: 0, inClip: 0, left: 180 }, 60);
  assert.deepEqual(pass(scene, 60, 245), [[242.1, "uno ?"]]);
});

test("un disco puesto desde el principio: en el hueco que toca entra la siguiente, sin que nadie la diga", () => {
  const scene = new Scene();
  scene.ready(0);
  scene.sound(true, 8);
  scene.heard({ vinyl: one, at: 0, inClip: 15, left: null }, 23);
  scene.sound(false, 249);
  pass(scene, 249, 251);
  assert.ok(scene.shown.dim);
  scene.sound(true, 251);
  assert.deepEqual([scene.shown.now?.at, scene.shown.dim], [1, false]);
  // otra más, y después de la última de la cara, ya no se supone nada
  scene.sound(false, 491);
  pass(scene, 491, 493);
  scene.sound(true, 493);
  assert.equal(scene.shown.now?.at, 2);
  scene.sound(false, 733);
  pass(scene, 733, 735);
  scene.sound(true, 735);
  assert.ok(scene.shown.dim);
});

test("el hueco que no cae donde toca no es el final: nada se supone", () => {
  const scene = new Scene();
  scene.ready(0);
  scene.sound(true, 8);
  scene.heard({ vinyl: one, at: 0, inClip: 15, left: null }, 23);
  scene.sound(false, 120);
  pass(scene, 120, 122);
  scene.sound(true, 122);
  assert.deepEqual([scene.shown.now?.at, scene.shown.dim], [0, true]);
});
