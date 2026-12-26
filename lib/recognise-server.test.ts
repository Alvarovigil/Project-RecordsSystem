import assert from "node:assert/strict";
import { test } from "node:test";
import { CLIP_RATE, recognise, recogniseAvailable, RecogniseError, wavOf } from "./recognise";
import { type Appearance, identify, isClip, pickAppearance, readResult, readTicket, toSong, untilTomorrow } from "./recognise-server";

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

const found = (...data: unknown[]) => ({ success: true, result: "found", data });
const heard = (tracks: unknown, confidence: unknown = 9) => ({ time: "0 - 12", confidence, tracks });
const queen = ["Bohemian Rhapsody", "Queen", "Greatest Hits", 1981];

test("el resguardo, o por qué no lo hay", () => {
  assert.equal(readTicket({ success: true, job_status: "wait", token: "7c0e", start_time: 0, time_len: 12 }), "7c0e");
  assert.equal(readTicket({ token: 12 }), "12");
  assert.throws(() => readTicket({ success: false, error: "no credits" }), /no credits/);
  assert.throws(() => readTicket({ success: true, error: { code: 3 } }), /"code":3/);
  for (const odd of [null, "x", {}, { success: true, token: "" }]) assert.throws(() => readTicket(odd));
});

test("el resultado: aún no, no la conoce o dónde sale", () => {
  assert.equal(readResult({ success: true, result: "wait" }), "wait");
  assert.equal(readResult({ success: true, result: "not found" }), null);
  assert.equal(readResult({ success: true, result: "Not_Found", data: [] }), null);
  assert.deepEqual(readResult(found(heard([queen]))), [
    { title: "Bohemian Rhapsody", artist: "Queen", album: "Greatest Hits", year: 1981 },
  ]);
  const odd = readResult(found(heard([null, ["Solo título"], ["A", " B ", null, "1970"], ["C", "D", "E", 0]])));
  assert.deepEqual(odd, [
    { title: "A", artist: "B", album: "", year: 1970 },
    { title: "C", artist: "D", album: "E", year: null },
  ]);
  const two = readResult(found(heard([queen], 3), heard([["Otra", "X", "Y", 1990]], "7"), heard([], 99)));
  assert.equal(Array.isArray(two) && two[0].title, "Otra", "la más segura de las que se entienden");
});

test("lo que no se entiende es un error, no un «no la conozco»", () => {
  assert.throws(() => readResult({ success: false, error: "bad token" }), /bad token/);
  assert.throws(() => readResult({ success: true, result: "busy" }), /busy/);
  for (const odd of [null, [], { success: true }, found(), { success: true, result: "found" }])
    assert.throws(() => readResult(odd));
});

const on = (title: string, artist: string, ...albums: [string, number | null][]): Appearance[] =>
  albums.map(([album, year]) => ({ title, artist, album, year }));

test("de todos los discos, el original", () => {
  const pick = (all: Appearance[], owned?: { artist: string; title: string }[]) => pickAppearance(all, owned).album;
  const rhapsody = on(
    "Bohemian Rhapsody",
    "Queen",
    ["Greatest Hits", 1981],
    ["Bohemian Rhapsody", 1975],
    ["Live at Wembley '86", 1970],
    ["The Platinum Collection", 1960],
    ["A Night at the Opera (2011 Remaster)", 2011],
    ["A Night at the Opera", 1975],
  );
  assert.equal(pick(rhapsody), "A Night at the Opera", "ni el single, ni el directo, ni el recopilatorio");
  assert.equal(pick(rhapsody, [{ artist: "Queen", title: "Greatest Hits" }]), "Greatest Hits", "el que ya tienes");
  assert.equal(pick(rhapsody, [{ artist: "Otros", title: "Greatest Hits" }]), "A Night at the Opera");
  assert.equal(
    pick(on("Let It Be", "The Beatles", ["1", 2000], ["Let It Be... Naked", 2003], ["Let It Be", 1970])),
    "Let It Be",
    "el álbum que se llama como la canción",
  );
  assert.equal(pick(on("X", "Y", ["Grandes éxitos", 1999])), "Grandes éxitos", "si no hay otro, el que hay");
  assert.equal(pick(on("X", "Y", ["", 1960], ["Disco", null])), "Disco");
  assert.equal(pick(on("X", "Y", ["White Hits", 1990], ["Whitsun", 1995])), "Whitsun");
});

test("no se inventa ni el minuto ni la portada", () => {
  const song = toSong(on("A", "B", ["C", 1970])[0]);
  assert.deepEqual(song, { title: "A", artist: "B", album: "C", at: 0, length: null, cover: null, isrc: null });
});

/** el servicio, contestando lo que se le diga y por orden */
async function serving(replies: (() => Response | Promise<Response>)[], run: (sent: FormData[]) => Promise<void>) {
  const real = globalThis.fetch;
  const sent: FormData[] = [];
  globalThis.fetch = async (_, init) => {
    init?.signal?.throwIfAborted();
    sent.push(init?.body as FormData);
    return replies[Math.min(sent.length, replies.length) - 1]();
  };
  try {
    await run(sent);
  } finally {
    globalThis.fetch = real;
  }
}
const ticket = () => Response.json({ success: true, job_status: "wait", token: "t1" });
const waiting = () => Response.json({ success: true, result: "wait" });
const quick = { pause: () => 1 };

test("envía una vez y pregunta hasta que contesta, aunque algo falle por el camino", async () => {
  const cut = () => Promise.reject(new TypeError("corte"));
  const broken = () => new Response("<html>", { status: 502 });
  const busy = () => Response.json({ success: false }, { status: 429 });
  const yes = () => Response.json(found(heard([queen])));
  await serving([ticket, waiting, cut, broken, busy, yes], async (sent) => {
    assert.equal((await identify(clip(9), "clave", quick))?.[0].title, "Bohemian Rhapsody");
    assert.deepEqual(sent.map((b) => b.get("action")), ["identify", ...Array(5).fill("get_result")]);
    assert.ok(sent.every((b) => b.get("apikey") === "clave"));
    assert.equal((sent[0].get("file") as File).size, clip(9).byteLength);
    assert.equal(sent[1].get("token"), "t1");
  });
  await serving([ticket, () => Response.json({ success: true, result: "not found" })], async () => {
    assert.equal(await identify(clip(9), "clave", quick), null);
  });
});

test("no espera para siempre, y si no acepta el envío no pregunta", async () => {
  await serving([ticket, waiting], async () => {
    await assert.rejects(identify(clip(9), "clave", { ...quick, patience: 40 }), /tarda demasiado/);
  });
  for (const no of [() => new Response("caído", { status: 503 }), () => Response.json({ success: false, error: "limit" })])
    await serving([no], async (sent) => {
      await assert.rejects(identify(clip(9), "clave", quick), /503|limit/);
      assert.equal(sent.length, 1);
    });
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
