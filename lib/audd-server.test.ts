import assert from "node:assert/strict";
import { test } from "node:test";
import { GET, POST } from "@/app/api/reconocer/route";
import { auddOn, readAudd } from "./audd-server";
import { isLiveRecord } from "./original-album";
import { CLIP_RATE, recognise, wavOf, whereToAsk } from "./recognise";

test("publicado no se usa sin su variable, aunque esté la clave", () => {
  const AUDD_API_TOKEN = " clave ";
  const on = (env: Record<string, string>) => auddOn({ AUDD_API_TOKEN, ...env });
  assert.deepEqual(on({ NODE_ENV: "development" }), { token: "clave", trial: true });
  assert.equal(on({ NODE_ENV: "production" }), null);
  assert.equal(on({ NODE_ENV: "production", AUDD_PAID_PLAN: "" }), null);
  assert.equal(on({ NODE_ENV: "production", AUDD_PAID_PLAN: "0" }), null);
  assert.equal(on({ NODE_ENV: "development", VERCEL: "1" }), null);
  assert.equal(on({}), null);
  assert.deepEqual(on({ NODE_ENV: "production", AUDD_PAID_PLAN: "1" }), { token: "clave", trial: false });
  assert.equal(auddOn({ NODE_ENV: "production", AUDD_PAID_PLAN: "1" }), null, "sin clave");
  assert.equal(auddOn({ NODE_ENV: "development", AUDD_API_TOKEN: " " }), null);
});

const hit = {
  title: "Dreams [single Edit]",
  artist: "Fleetwood Mac",
  album: "Rumours",
  timecode: "00:54",
  apple_music: { durationInMillis: 257_800, isrc: "USWB10400050", albumName: "Rumours", artwork: { url: "https://x/{w}x{h}bb.jpg" } },
};
const yes = (more: object = {}) => ({ status: "success", result: { ...hit, ...more } });

test("lo que contesta: la canción, por dónde iba y lo que dura", () => {
  const dreams = { title: "Dreams", artist: "Fleetwood Mac", sure: 0, at: 42, length: 258, isrc: "USWB10400050", live: null };
  assert.deepEqual(readAudd(yes(), 12), dreams);
  // el minuto que dice es el del final de lo que ha escuchado, que son doce segundos como mucho
  assert.equal(readAudd(yes(), 30)!.at, 42);
  assert.equal(readAudd(yes({ timecode: "00:48" }), 6)!.at, 42);
  assert.equal(readAudd(yes({ timecode: "00:11" }), 12)!.at, 0);
  assert.equal(readAudd(yes({ timecode: "1:02:12" }), 12)!.at, 3720);
  for (const odd of ["", null, "54", "a:b"]) assert.equal(readAudd(yes({ timecode: odd }), 12)!.at, null);
  const bare = readAudd(yes({ apple_music: undefined, spotify: { duration_ms: 1500 } }), 12)!;
  assert.deepEqual([bare.length, bare.isrc], [2, null]);
  assert.equal(readAudd(yes({ apple_music: null }), 12)!.length, null);
});

test("no la conoce, o el número del error", () => {
  assert.equal(readAudd({ status: "success", result: null }, 12), null);
  assert.equal(readAudd(yes({ artist: "Various Artists" }), 12), null);
  assert.equal(readAudd({ status: "error", error: { error_code: 300, error_message: "x" } }, 12), null);
  const refused = { status: "error", error: { error_code: 900, error_message: "wrong token: secreto" } };
  assert.throws(() => readAudd(refused, 12), { message: "código 900" });
  for (const odd of [null, "x", {}]) assert.throws(() => readAudd(odd, 12), { message: "código desconocido" });
});

test("de un directo se dice ese disco, y la portada solo si es la suya", () => {
  const live = "MTV Unplugged In New York";
  const { apple_music: apple } = hit;
  assert.deepEqual(readAudd(yes({ album: live }), 12)!.live, { album: live, cover: null });
  const its = readAudd(yes({ album: live, apple_music: { ...apple, albumName: live } }), 12)!.live;
  assert.match(its!.cover!, /600x600bb/);
  for (const name of ["Live at Leeds", "En directo", "Peel Sessions"]) assert.equal(isLiveRecord(name), true, name);
  for (const name of ["Alive", "Live Through This", "Greatest Hits Live at Home", ""]) assert.equal(isLiveRecord(name), false, name);
});

/** la ruta de verdad, con la red cambiada: a quién llama y qué contesta */
async function inside<T>(env: Record<string, string>, reply: unknown, run: () => Promise<T>) {
  const before = { ...process.env };
  const { fetch, console: out } = globalThis;
  const called: { host: string; token: unknown }[] = [];
  const logs: string[] = [];
  const write = (line: string) => void logs.push(line);
  globalThis.console = { ...out, info: write, error: write };
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const { host } = new URL(String(url));
    called.push({ host, token: init?.body instanceof FormData ? init.body.get("api_token") : null });
    return Response.json(host === "api.audd.io" ? reply : { results: [] });
  }) as typeof globalThis.fetch;
  for (const name of ["AUDIOTAG_API_KEY", "AUDD_API_TOKEN", "AUDD_PAID_PLAN", "VERCEL", "SUPABASE_SERVICE_ROLE_KEY"]) delete process.env[name];
  Object.assign(process.env, env);
  delete (globalThis as { sonandoToday?: unknown }).sonandoToday;
  try {
    return { got: await run(), called, logs: logs.join("\n") };
  } finally {
    process.env = before;
    globalThis.fetch = fetch;
    globalThis.console = out;
  }
}
const post = async (query = "") => {
  const body = new FormData();
  body.append("file", new Blob([wavOf(new Float32Array(CLIP_RATE * 12).fill(0.1), CLIP_RATE)]), "clip.wav");
  const r = await POST(new Request(`http://localhost/api/reconocer${query}`, { method: "POST", body }));
  return { status: r.status, reply: await r.json() };
};
const dev = { NODE_ENV: "development", AUDD_API_TOKEN: "secreto" };

test("en desarrollo pregunta sin sesión; publicada, no llama a nadie", async () => {
  const { got, called } = await inside(dev, yes(), () => post());
  assert.equal(got.status, 200);
  const { title, at, length } = got.reply.song;
  assert.deepEqual([title, at, length], ["Dreams", 42, 258]);
  assert.deepEqual(called[0], { host: "api.audd.io", token: "secreto" });

  for (const env of [{}, { AUDIOTAG_API_KEY: "x" }, { AUDD_PAID_PLAN: "1" }] as Record<string, string>[])
    for (const query of ["", "?desde=sonando"]) {
      const live = await inside({ ...dev, NODE_ENV: "production", ...env }, yes(), () => post(query));
      assert.equal(live.got.status, 503, "sin base de datos no hay cuenta, y sin cuenta no se pregunta");
      assert.deepEqual(live.called, []);
    }
});

test("la clave no sale ni en el registro ni en la respuesta", async () => {
  const bad = { status: "error", error: { error_code: 900, error_message: "secreto" } };
  const { got, logs } = await inside(dev, bad, () => post());
  assert.equal(got.status, 502);
  assert.match(logs, /código 900/);
  assert.doesNotMatch(logs + JSON.stringify(got.reply), /secreto/);
});

test("«Sonando» tiene su tope en desarrollo, y no le quita sitio al buscador", async () => {
  const { got } = await inside(dev, { status: "success", result: null }, async () => {
    const said: number[] = [];
    for (let i = 0; i < 41; i++) said.push((await post("?desde=sonando")).status);
    return { said, where: await (await GET()).json(), search: (await post()).status };
  });
  assert.deepEqual(got.said, [...Array(40).fill(200), 429]);
  assert.deepEqual(got.where, { on: true, sonando: false });
  assert.equal(got.search, 200);
});

test("la app sabe dónde puede preguntar, y si no se sabe es que no", async () => {
  const { fetch } = globalThis;
  const answer = (r: () => Response) => void (globalThis.fetch = (async () => r()) as typeof globalThis.fetch);
  try {
    answer(() => Response.json({ on: true, sonando: false }));
    assert.deepEqual(await whereToAsk(), { search: true, sonando: false });
    answer(() => Response.json({ on: true }));
    assert.deepEqual(await whereToAsk(), { search: true, sonando: false }, "con la ruta de antes");
    answer(() => Response.json({}, { status: 500 }));
    assert.deepEqual(await whereToAsk(), { search: false, sonando: false });
    answer(() => {
      throw new Error();
    });
    assert.deepEqual(await whereToAsk(), { search: false, sonando: false });
  } finally {
    globalThis.fetch = fetch;
  }
  // `onStep` y «Sonando» no van juntos: lo dice el tipo
  // @ts-expect-error
  void (() => recognise({} as MediaStream, { from: "sonando", onStep: () => {} }));
});
