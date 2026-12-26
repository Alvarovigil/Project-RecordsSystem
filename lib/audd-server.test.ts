import assert from "node:assert/strict";
import { test } from "node:test";
import { GET, POST } from "@/app/api/reconocer/route";
import { auddToken, readAudd } from "./audd-server";
import { CLIP_RATE, wavOf } from "./recognise";

test("publicado no se usa, aunque esté la clave", () => {
  const AUDD_API_TOKEN = "clave";
  assert.equal(auddToken({ NODE_ENV: "development", AUDD_API_TOKEN }), "clave");
  assert.equal(auddToken({ NODE_ENV: "production", AUDD_API_TOKEN }), null);
  assert.equal(auddToken({ NODE_ENV: "test", AUDD_API_TOKEN }), null);
  assert.equal(auddToken({ AUDD_API_TOKEN }), null);
  assert.equal(auddToken({ NODE_ENV: "development", VERCEL: "1", AUDD_API_TOKEN }), null);
  assert.equal(auddToken({ NODE_ENV: "development", AUDD_API_TOKEN: " " }), null);
  assert.equal(auddToken({ NODE_ENV: "development" }), null);
});

test("lo que contesta: la canción, que no la conoce o el número del error", () => {
  const hit = { title: " Dreams ", artist: "Fleetwood Mac", album: "Rumours", timecode: "00:56" };
  assert.deepEqual(readAudd({ status: "success", result: hit }), { title: "Dreams", artist: "Fleetwood Mac", sure: 0 });
  assert.equal(readAudd({ status: "success", result: null }), null);
  assert.equal(readAudd({ status: "error", error: { error_code: 300, error_message: "x" } }), null);
  const refused = { status: "error", error: { error_code: 900, error_message: "wrong token: secreto" } };
  assert.throws(() => readAudd(refused), { message: "código 900" });
  for (const odd of [null, "x", {}]) assert.throws(() => readAudd(odd), { message: "código desconocido" });
});

/** la ruta de verdad, con la red cambiada: a quién llama y qué contesta */
async function route(env: Record<string, string>, reply: unknown) {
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
  for (const name of ["AUDIOTAG_API_KEY", "AUDD_API_TOKEN", "VERCEL"]) delete process.env[name];
  Object.assign(process.env, env);
  try {
    const body = new FormData();
    body.append("file", new Blob([wavOf(new Float32Array(CLIP_RATE * 12).fill(0.1), CLIP_RATE)]), "clip.wav");
    const r = await POST(new Request("http://localhost/api/reconocer", { method: "POST", body }));
    return { status: r.status, reply: await r.json(), called, logs: logs.join("\n") };
  } finally {
    process.env = before;
    globalThis.fetch = fetch;
    globalThis.console = out;
  }
}

test("la ruta: en desarrollo pregunta sin sesión; publicada, no llama a nadie", async () => {
  const AUDD_API_TOKEN = "secreto";
  const hit = { status: "success", result: { title: "Dreams", artist: "Fleetwood Mac" } };
  const dev = await route({ NODE_ENV: "development", AUDD_API_TOKEN }, hit);
  assert.equal(dev.status, 200);
  assert.equal(dev.reply.song.title, "Dreams");
  assert.deepEqual(dev.called[0], { host: "api.audd.io", token: "secreto" });

  const live = await route({ NODE_ENV: "production", AUDD_API_TOKEN }, hit);
  assert.equal(live.status, 503);
  assert.deepEqual(live.called, []);

  const bad = await route(
    { NODE_ENV: "development", AUDD_API_TOKEN },
    { status: "error", error: { error_code: 900, error_message: "secreto" } },
  );
  assert.equal(bad.status, 502);
  assert.match(bad.logs, /código 900/);
  assert.doesNotMatch(bad.logs + JSON.stringify(bad.reply), /secreto/);
});

test("el micro del buscador se ofrece en desarrollo con la clave puesta", async () => {
  const before = { ...process.env };
  Object.assign(process.env, { NODE_ENV: "development", AUDD_API_TOKEN: "x" });
  delete process.env.VERCEL;
  try {
    assert.deepEqual(await (await GET()).json(), { on: true });
  } finally {
    process.env = before;
  }
});
