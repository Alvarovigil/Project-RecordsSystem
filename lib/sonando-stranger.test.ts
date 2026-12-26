import assert from "node:assert/strict";
import { test } from "node:test";
import { isStranger, placeIn, strangerOf } from "./sonando-stranger";
import { songsOf } from "./sonando";

const heard = (title: string) => ({ title, artist: "New Order", album: "Brotherhood", cover: null, length: 262.4 });

test("una canción de fuera es un disco con esa canción", () => {
  const one = strangerOf(heard("Paradise - 2015 Remaster"));
  assert.ok(isStranger(one));
  assert.deepEqual(songsOf(one).map((s) => [s.title, s.length]), [["Paradise", 262]]);
  assert.equal(one.id, strangerOf(heard("Weirdo")).id);
  assert.equal(placeIn(one, "Paradise"), 0);
  assert.equal(placeIn(one, "Weirdo"), -1);
  assert.equal(strangerOf({ ...heard("Paradise"), album: "" }).title, "Paradise");
});
