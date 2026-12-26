import assert from "node:assert/strict";
import { test } from "node:test";
import { Scene } from "./sonando-scene";
import { isStranger, placeIn, strangerOf, wholeOf, withSong } from "./sonando-stranger";
import { songsOf } from "./sonando";

const heard = (title: string) => ({ title, artist: "New Order", album: "Brotherhood", cover: null, length: 262.4 });

test("una canción de fuera es un disco con esa canción, y otra del mismo se le añade", () => {
  const one = strangerOf(heard("Paradise - 2015 Remaster"));
  assert.ok(isStranger(one));
  assert.deepEqual(songsOf(one).map((s) => [s.title, s.length]), [["Paradise", 262]]);
  const two = withSong(one, heard("Weirdo"));
  assert.equal(two.id, strangerOf(heard("Weirdo")).id);
  assert.equal(placeIn(two, "Weirdo"), 1);
  assert.equal(withSong(two, heard("Paradise")), two);
  assert.equal(strangerOf({ ...heard("Paradise"), album: "" }).title, "Paradise");
});

test("el disco entero solo vale si trae lo que ya se ha oído", async () => {
  const real = globalThis.fetch;
  const songs = [{ title: "Paradise", seconds: 230 }, { title: "Weirdo", seconds: 232 }];
  globalThis.fetch = async () => Response.json({ songs });
  try {
    const whole = await wholeOf(strangerOf(heard("Weirdo")));
    assert.deepEqual(songsOf(whole).map((s) => s.title), ["Paradise", "Weirdo"]);
    const other = strangerOf(heard("Blue Monday"));
    assert.equal(await wholeOf(other), other);
  } finally {
    globalThis.fetch = real;
  }
});

test("al saberse el disco entero, lo que se ve cambia de puesto y no de canción", () => {
  const scene = new Scene();
  const one = strangerOf(heard("Weirdo"));
  scene.sound(true, 0);
  scene.heard({ vinyl: one, at: 0, inClip: 15, left: 100, alone: true }, 14);
  const whole = { ...one, tracklist: ["Paradise", "Weirdo"].map((title) => ({ position: "", title, duration: "" })) };
  scene.widen(whole, (title) => placeIn(whole, title));
  assert.equal(scene.shown.now?.at, 1);
  // suelta: al acabar se deja de saber qué suena, sin enseñar el disco de antes
  assert.equal(scene.tick(110).phase, "known");
  assert.deepEqual(scene.tick(118), { phase: "listening", now: null, dim: false });
});
