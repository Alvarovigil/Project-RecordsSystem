import assert from "node:assert/strict";
import { test } from "node:test";
import { CLIP_RATE, recognise, recogniseAvailable, RecogniseError, wavOf } from "./recognise";
import { isClip, readReply, untilTomorrow } from "./recognise-server";

const clip = (s: number, rate = CLIP_RATE) => wavOf(new Float32Array(Math.round(s * rate)).fill(0.1), rate);

test("solo pasa el sonido que manda la app", () => {
  assert.equal(isClip(clip(9)), true);
  assert.equal(isClip(clip(12)), true);
  assert.equal(isClip(clip(12, 48_000)), true);
  assert.equal(isClip(clip(1)), false, "corto");
  assert.equal(isClip(clip(14)), false, "largo");
  assert.equal(isClip(new ArrayBuffer(0)), false);
  assert.equal(isClip(new TextEncoder().encode("<html>".repeat(100)).buffer as ArrayBuffer), false);
  const more = new Uint8Array(clip(9).byteLength + 10);
  more.set(new Uint8Array(clip(9)));
  assert.equal(isClip(more.buffer), false, "con algo pegado detrás");
  const stereo = clip(9);
  new DataView(stereo).setUint16(22, 2, true);
  assert.equal(isClip(stereo), false, "estéreo");
  const still = clip(9);
  new DataView(still).setUint32(24, 0, true);
  assert.equal(isClip(still), false, "sin velocidad");
});

const hit = {
  artist: "Tears For Fears",
  title: "Everybody Wants To Rule The World",
  album: "Songs From The Big Chair",
  timecode: "00:57",
};

test("un acierto, con lo que venga", () => {
  const apple_music = {
    durationInMillis: 261013,
    isrc: "GBUM71403885",
    artwork: { url: "https://is1-ssl.mzstatic.com/image/thumb/a.jpg/{w}x{h}bb.jpg" },
  };
  assert.deepEqual(readReply({ status: "success", result: { ...hit, apple_music } }), {
    title: hit.title,
    artist: hit.artist,
    album: hit.album,
    at: 57,
    length: 261,
    cover: `/api/cover?url=${encodeURIComponent("https://is1-ssl.mzstatic.com/image/thumb/a.jpg/600x600bb.jpg")}`,
    isrc: "GBUM71403885",
  });
  const spotify = { duration_ms: 1000, external_ids: { isrc: "X" }, album: { images: [{ url: "https://i.scdn.co/image/a" }] } };
  const other = readReply({ status: "success", result: { ...hit, spotify } });
  assert.deepEqual([other?.length, other?.isrc, other?.cover], [1, "X", "/api/cover?url=https%3A%2F%2Fi.scdn.co%2Fimage%2Fa"]);
  const bare = readReply({ status: "success", result: { title: "A", artist: "B" } });
  assert.deepEqual([bare?.at, bare?.length, bare?.isrc, bare?.cover, bare?.album], [0, null, null, null, ""]);
});

test("sin acierto es null, y un error lanza sin contar más que su número", () => {
  assert.equal(readReply({ status: "success", result: null }), null);
  assert.equal(readReply({ status: "success", result: [] }), null);
  assert.equal(readReply({ status: "error", error: { error_code: 300 } }), null, "solo ruido");
  assert.throws(
    () => readReply({ status: "error", error: { error_code: 900, error_message: "clave abc" } }),
    (e: Error) => e.message === "código 900",
  );
  assert.throws(() => readReply(null));
});

test("la espera del tope llega hasta el día siguiente", () => {
  assert.equal(untilTomorrow(Date.parse("2026-12-26T23:59:00Z")), 60);
  assert.equal(untilTomorrow(Date.parse("2026-12-26T00:00:00Z")), 86_400);
});

test("si no se puede preguntar, no está disponible", async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => Promise.reject(new Error("sin red"));
    assert.equal(await recogniseAvailable(), false);
    globalThis.fetch = async () => Response.json({ on: true });
    assert.equal(await recogniseAvailable(), true);
  } finally {
    globalThis.fetch = real;
  }
});

test("cancelado antes de empezar, o con el micro cerrado, no graba", async () => {
  const closed = { getAudioTracks: () => [] } as unknown as MediaStream;
  await assert.rejects(recognise(closed, { signal: AbortSignal.abort() }), { name: "AbortError" });
  await assert.rejects(recognise(closed), (e) => e instanceof RecogniseError && e.reason === "failed");
});
