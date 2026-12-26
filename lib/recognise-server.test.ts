import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, CLIP_RATE, recognise, recogniseAvailable, RecogniseError, wavOf } from "./recognise";
import { charged, clipSeconds, identify, readResult, readTicket, untilTomorrow } from "./recognise-server";

const clip = (s: number, rate = CLIP_RATE) => wavOf(new Float32Array(Math.round(s * rate)).fill(0.1), rate);

test("solo pasa el sonido que manda la app", () => {
  assert.equal(clipSeconds(clip(9)) > 0, true);
  assert.equal(clipSeconds(clip(12)) > 0, true);
  assert.equal(clipSeconds(clip(12, 48_000)) > 0, true);
  assert.equal(clipSeconds(clip(1)), 0, "corto");
  assert.equal(clipSeconds(clip(30)), 30);
  assert.equal(clipSeconds(clip(32)), 0, "largo");
  assert.equal(clipSeconds(new ArrayBuffer(0)), 0);
  assert.equal(clipSeconds(new TextEncoder().encode("<html>".repeat(100)).buffer as ArrayBuffer), 0);
  const more = new Uint8Array(clip(9).byteLength + 10);
  more.set(new Uint8Array(clip(9)));
  assert.equal(clipSeconds(more.buffer), 0, "con algo pegado detrás");
  const stereo = clip(9);
  new DataView(stereo).setUint16(22, 2, true);
  assert.equal(clipSeconds(stereo), 0, "estéreo");
  const still = clip(9);
  new DataView(still).setUint32(24, 0, true);
  assert.equal(clipSeconds(still), 0, "sin velocidad");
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

test("el resultado: aún no, no la conoce o cuál es", () => {
  assert.equal(readResult({ success: true, result: "wait" }), "wait");
  assert.equal(readResult({ success: true, result: "not found" }), null);
  assert.equal(readResult({ success: true, result: "Not_Found", data: [] }), null);
  assert.deepEqual(readResult(found(heard([queen]))), { title: "Bohemian Rhapsody", artist: "Queen", sure: 9 });
  assert.deepEqual(readResult(found(heard([null, ["Solo título"], ["A", " B ", null, "1970"]], "mucha"))), {
    title: "A",
    artist: "B",
    sure: 0,
  });
  const two = readResult(found(heard([queen], 3), heard([["Otra", "X", "Y", 1990]], "7"), heard([], 99)));
  assert.deepEqual(two, { title: "Otra", artist: "X", sure: 7 }, "la más segura de las que se entienden");
});

test("sin artista de verdad no es un acierto", () => {
  const read = (...rows: unknown[][]) => readResult(found(heard(rows)));
  for (const nobody of ["VA", "V.A.", "V/A", "va", "Various", "Various Artists", "Varios Artistas", "Unknown", "Unknown Artist", "<unknown>", "Desconocido", "N/A", "-", " ", null])
    assert.equal(read(["dreams", nobody, "x", 1977]), null, String(nobody));
  for (const someone of ["Vangelis", "Van Halen", "Various Cruelties", "Nas", "Nada Surf", "Unknown Mortal Orchestra", "!!!", "李雷", "Ñ"])
    assert.equal((read(["A", someone]) as { artist: string }).artist, someone);
  assert.deepEqual(read(["dreams", "VA"], ["Dreams", "Fleetwood Mac"]), { title: "Dreams", artist: "Fleetwood Mac", sure: 9 });
  const two = readResult(found(heard([["dreams", "VA"]], 9), heard([["Dreams", "Fleetwood Mac"]], 4)));
  assert.deepEqual(two, { title: "Dreams", artist: "Fleetwood Mac", sure: 4 }, "o en la siguiente");
});

test("el título, sin lo que añade cada copia", () => {
  for (const [said, title] of [
    ["Feel Good Inc [single Edit]", "Feel Good Inc"],
    ["Feel Good Inc. (Radio Edit)", "Feel Good Inc."],
    ["Walk of Life - Single Version", "Walk of Life"],
    ["Dreams [2004 Remaster] (Official Audio)", "Dreams"],
    ["Blue (Da Ba Dee)", "Blue (Da Ba Dee)"],
    ["Layla (Acoustic Live)", "Layla (Acoustic Live)"],
    ["Red (Taylor's Version)", "Red (Taylor's Version)"],
    ["Video Killed the Radio Star", "Video Killed the Radio Star"],
    ["Explicit", "Explicit"],
    ["(Edit)", "(Edit)"],
  ])
    assert.equal((readResult(found(heard([[said, "X"]]))) as { title: string }).title, title);
});

test("se apunta de quince en quince segundos", () => {
  assert.deepEqual([3, 12, 12.4, 15, 15.3, 20, 30, 30.4].map(charged), [15, 15, 15, 15, 15, 30, 30, 30]);
});

test("lo que no se entiende es un error, no un «no la conozco»", () => {
  assert.throws(() => readResult({ success: false, error: "bad token" }), /bad token/);
  assert.throws(() => readResult({ success: true, result: "busy" }), /busy/);
  for (const odd of [null, [], { success: true }, found(), { success: true, result: "found" }])
    assert.throws(() => readResult(odd));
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
    assert.equal((await identify(clip(9), "clave", quick))?.title, "Bohemian Rhapsody");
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
    await assert.rejects(identify(clip(9), "clave", { ...quick, patience: 40 }), /tarda demasiado: \d+ veces «espera» y 0 sin respuesta/);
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

/** un navegador de mentira: graba muestras seguidas y contesta lo que se le diga */
async function browser(
  replies: (() => Response | Promise<Response>)[],
  run: (stream: MediaStream, sent: number[]) => Promise<void>,
) {
  const g = globalThis as Record<string, any>;
  const real = { ...Object.fromEntries(["fetch", "MediaRecorder", "MediaStream", "OfflineAudioContext", "setTimeout"].map((k) => [k, g[k]])) };
  const track = { readyState: "live" };
  const sent: number[] = [];
  let seconds = 0;
  g.MediaStream = class {
    constructor(readonly tracks: unknown[]) {}
  };
  g.MediaRecorder = class {
    state = "recording";
    mimeType = "audio/x";
    onstop = () => {};
    start() {}
    stop() {
      this.state = "inactive";
      queueMicrotask(this.onstop);
    }
  };
  g.setTimeout = (f: () => void, ms: number) => {
    if (ms >= 1000) seconds = ms / 1000;
    return real.setTimeout(f, ms / 1000);
  };
  g.OfflineAudioContext = class {
    async decodeAudioData() {
      return {
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(CLIP_RATE * (seconds + 0.2)).fill(0.1),
      };
    }
  };
  g.fetch = async (_: string, init: RequestInit) => {
    sent.push(clipSeconds(await ((init.body as FormData).get("file") as File).arrayBuffer()));
    return replies[Math.min(sent.length, replies.length) - 1]();
  };
  try {
    await run({ getAudioTracks: () => [track] } as unknown as MediaStream, sent);
  } finally {
    Object.assign(g, real);
  }
}
const none = () => Response.json({ kind: "none" });
const hit = () => Response.json({ kind: "match", song: { title: "A" } });
const stuck = () => Response.json({ message: "Atasco" }, { status: 502 });
const spent = () => Response.json({ message: "Tope" }, { status: 429 });

test("si a la primera no sale, sigue escuchando y manda treinta segundos", async () => {
  for (const [replies, expected, clips, steps] of [
    [[hit], "A", [12], []],
    [[none, hit], "A", [12, 30], ["again", "asking"]],
    [[none, none], undefined, [12, 30], ["again", "asking"]],
    [[stuck, hit], "A", [12, 30], ["again", "asking"]],
    [[none, spent], undefined, [12, 30], ["again", "asking"]],
    [[none, stuck], undefined, [12, 30], ["again", "asking"]],
  ] as const)
    await browser([...replies], async (stream, sent) => {
      const seen: string[] = [];
      const song = await recognise(stream, { onStep: (s) => seen.push(s) });
      assert.deepEqual([song?.title, sent, seen], [expected, clips, steps]);
    });
  await browser([stuck, stuck], async (stream, sent) => {
    await assert.rejects(recognise(stream, { onStep: () => {} }), { reason: "failed", message: "Atasco" });
    assert.equal(sent.length, 2);
  });
});

test("«Sonando» manda lo que ya ha oído, y lo dice", async () => {
  await browser([none], async (stream, sent) => {
    const g = globalThis as Record<string, any>;
    const { fetch } = g;
    const asked: string[] = [];
    g.fetch = (url: string, init: RequestInit) => (asked.push(url), fetch(url, init));
    assert.equal(await ask(new Float32Array(CLIP_RATE * 8).fill(0.1), undefined, "sonando"), null);
    await recognise(stream);
    assert.deepEqual(asked, ["/api/reconocer?desde=sonando", "/api/reconocer"]);
    assert.deepEqual(sent, [8, 12]);
  });
});

test("la segunda grabación empieza antes de abrir la primera", async () => {
  await browser([none, hit], async (stream) => {
    const g = globalThis as Record<string, any>;
    const order: string[] = [];
    const { decodeAudioData } = g.OfflineAudioContext.prototype;
    g.MediaRecorder.prototype.start = () => order.push("graba");
    g.OfflineAudioContext.prototype.decodeAudioData = () => (order.push("abre"), decodeAudioData());
    await recognise(stream, { onStep: () => {} });
    assert.deepEqual(order, ["graba", "graba", "abre", "abre"]);
  });
});

test("lo que no se arregla insistiendo no se repite, y sin `onStep` hay una sola escucha", async () => {
  const cut = () => Promise.reject(new TypeError("corte"));
  for (const [reply, reason] of [[spent, "limit"], [cut, "failed"]] as const)
    await browser([reply], async (stream, sent) => {
      await assert.rejects(recognise(stream, { onStep: () => {} }), { reason });
      assert.equal(sent.length, 1);
    });
  await browser([none], async (stream, sent) => {
    assert.equal(await recognise(stream), null);
    assert.deepEqual(sent, [12]);
  });
  for (const reply of [none, stuck])
    await browser([reply], async (stream, sent) => {
      // sueltan el micro en cuanto se acaba la primera
      const tracks = stream.getAudioTracks() as unknown as { readyState: string }[];
      const g = globalThis as Record<string, any>;
      const { fetch } = g;
      g.fetch = (...a: unknown[]) => ((tracks[0].readyState = "ended"), fetch(...a));
      g.OfflineAudioContext.prototype.decodeAudioData = async () => ({
        numberOfChannels: 1,
        getChannelData: () => new Float32Array(CLIP_RATE * (sent.length ? 1 : 12)).fill(0.1),
      });
      const asked = recognise(stream, { onStep: () => {} });
      if (reply === none) assert.equal(await asked, null);
      else await assert.rejects(asked, { reason: "failed" });
      assert.deepEqual(sent.length, 1);
    });
  await browser([none], async (stream, sent) => {
    const abort = new AbortController();
    const asked = recognise(stream, { signal: abort.signal, onStep: () => abort.abort() });
    await assert.rejects(asked, { name: "AbortError" });
    assert.equal(sent.length, 1);
  });
});
