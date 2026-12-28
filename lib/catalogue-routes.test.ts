/**
 * Las rutas que preguntan al catálogo, contra una red de mentira.
 *
 * Tres reglas: nadie gasta más de lo suyo, lo guardado lleva la fecha de hoy y
 * lo que se guarda para todos no depende de lo que mande quien llama.
 *
 * El entorno se pone antes de cargar nada: estas pruebas no pueden hablar con
 * la base de datos de verdad aunque la terminal tenga sus claves.
 */
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.DISCOGS_TOKEN = "token";
process.env.VERCEL = "1"; // sin escribir en disco

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

type Saved = { query: string; results: any; created_at?: string };
let saved: Saved[] = [];
let stored: Record<string, Saved> = {};
let asked: string[] = [];
/** la tienda de música, caída */
let shopDown = false;

const RELEASE = {
  title: "Rumours",
  artists: [{ name: "Fleetwood Mac" }],
  formats: [{ name: "Vinyl", descriptions: ["LP"] }],
  images: [{ type: "primary", uri: "https://i.test/a.jpg" }],
  master_id: 7,
};

globalThis.fetch = (async (input: any, init?: RequestInit) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? String(input)));
  const json = (body: unknown) => Response.json(body);
  if (url.host === "db.test") {
    if ((init?.method ?? "GET") === "POST") {
      saved.push(JSON.parse(String(init!.body)));
      return new Response(null, { status: 201 });
    }
    const hit = stored[(url.searchParams.get("query") ?? "").replace(/^eq\./, "")];
    return json(hit ? [hit] : []);
  }
  if (url.host === "api.discogs.com") {
    asked.push(url.pathname + (url.searchParams.get("artist") ? `?${url.searchParams.get("artist")}` : ""));
    if (url.pathname.endsWith("/versions"))
      return json({ versions: [{ id: 1, major_formats: ["Vinyl"], thumb: "https://i.test/v.jpg" }] });
    if (url.pathname === "/database/search") return json({ results: [{ id: 1, title: "A - B" }] });
    if (url.pathname.startsWith("/artists/404")) return new Response(null, { status: 404 });
    if (url.pathname.endsWith("/releases")) return json({ releases: [] });
    if (url.pathname.startsWith("/artists/")) return json({ name: "Quien sea" });
    if (url.pathname.startsWith("/masters/")) return json({ main_release: 99 });
    return json(RELEASE);
  }
  if (url.host === "itunes.apple.com") {
    asked.push(`itunes:${url.searchParams.get("term")}`);
    if (shopDown) return new Response(null, { status: 403 });
    if (url.pathname === "/lookup")
      return json({ results: [{ wrapperType: "track", trackName: "Dreams", previewUrl: "https://p.test/1" }] });
    return json({
      results: [{ collectionId: 5, collectionName: "Rumours", artistName: "Fleetwood Mac", artworkUrl100: "https://a.test/100x100bb.jpg" },
        { collectionId: 6, collectionName: "Tusk", artistName: "Fleetwood Mac", artworkUrl100: "https://a.test/tusk/100x100bb.jpg" },
        { collectionId: 7, collectionName: "Rumours", artistName: "Piano Tribute", artworkUrl100: "https://a.test/tributo/100x100bb.jpg" }],
    });
  }
  throw new Error(`la prueba no debía llamar a ${url.host}`);
}) as typeof fetch;

const budget = import("./discogs-budget");
const routes = {
  release: import("../app/api/discogs/release/route"),
  editions: import("../app/api/discogs/editions/route"),
  covers: import("../app/api/discogs/covers/route"),
  specs: import("../app/api/discogs/specs/route"),
  trending: import("../app/api/discogs/trending/route"),
  album: import("../app/api/preview/album/route"),
  artist: import("../app/api/discogs/artist/route"),
  search: import("../app/api/discogs/search/route"),
};

const get = async (route: Exclude<keyof typeof routes, "release">, query: string, who = "1.1.1.1") =>
  (await routes[route]).GET(
    new NextRequest(`http://localhost/x?${query}`, { headers: { "x-real-ip": who } }),
  );
const importRelease = async (body: unknown, who = "1.1.1.1") =>
  (await routes.release).POST(
    new NextRequest("http://localhost/x", {
      method: "POST",
      headers: { "x-real-ip": who },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(async () => {
  (await budget).__resetCatalogueBudget();
  saved = [];
  stored = {};
  asked = [];
  shopDown = false;
});

const cases = [
  ["editions", (n: number) => `id=${n}`],
  ["covers", (n: number) => `id=${n}`],
  ["specs", (n: number) => `id=${n}`],
  ["trending", () => "genre=Jazz"],
] as const;

for (const [route, query] of cases) {
  test(`${route}: una persona llega a su tope y a las demás no les afecta`, async () => {
    let last = 200;
    for (let n = 1; n <= 40 && last !== 429; n++) last = (await get(route, query(n))).status;
    assert.equal(last, 429, "nunca le dicen que espere");
    const res = await get(route, query(1000));
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get("retry-after")) > 0);
    assert.match((await res.json()).message, /El catálogo pide un respiro/);
    assert.equal((await get(route, query(1001), "2.2.2.2")).status, 200);
  });

  test(`${route}: lo que se guarda lleva la fecha de hoy`, async () => {
    await get(route, query(1));
    assert.ok(saved.length > 0);
    for (const row of saved) assert.ok(Date.now() - Date.parse(row.created_at ?? "") < 60_000);
  });

  test(`${route}: lo que ya se sabe no gasta nada`, async () => {
    await get(route, query(1));
    for (const row of saved) stored[row.query] = row;
    asked = [];
    for (let n = 0; n < 50; n++) assert.equal((await get(route, query(1))).status, 200);
    assert.deepEqual(asked, []);
  });
}

test("traer discos: caben veinte seguidos, y no una lista sin fin", async () => {
  for (let n = 1; n <= 20; n++) assert.equal((await importRelease({ releaseId: n })).status, 200);
  let last = 200;
  for (let n = 21; n <= 60 && last === 200; n++) last = (await importRelease({ releaseId: n })).status;
  assert.equal(last, 429);
  assert.equal((await importRelease({ releaseId: 1 }, "2.2.2.2")).status, 200);
});

test("traer discos: sigue funcionando aunque se hayan gastado las consultas", async () => {
  for (let n = 1; n <= 10; n++) await get("editions", `id=${n}`);
  assert.equal((await importRelease({ releaseId: 1 })).status, 200);
});

test("traer un master trae su edición principal", async () => {
  const { vinyl } = await (await importRelease({ releaseId: 7, isMaster: true })).json();
  assert.equal(vinyl.discogsId, 99);
  assert.deepEqual(asked.slice(0, 2), ["/masters/7", "/releases/99"]);
});

test("lo que no es un número no sale hacia el catálogo", async () => {
  for (const bad of ["../users/x", "1/../../x", "", "1?x=1", null, -4, 1.5, {}]) {
    assert.equal((await importRelease({ releaseId: bad })).status, 400);
  }
  assert.equal((await importRelease("esto no es json")).status, 400);
  assert.equal((await get("specs", "id=1/../../x")).status, 400);
  assert.equal((await get("covers", "id=x&artist=a&album=b")).status, 400);
  assert.deepEqual(asked, []);
});

test("tendencias: un género, un sonido o un año inventados no gastan ni se guardan", async () => {
  for (const q of ["genre=loquesea", "style=loquesea", "year=1812"])
    assert.deepEqual(await (await get("trending", q)).json(), { results: [] });
  assert.deepEqual([asked, saved], [[], []]);
});

test("portadas: con id, el nombre lo pone el catálogo y no quien llama", async () => {
  await get("covers", "id=1&artist=Otro&album=Cosa");
  assert.ok(asked.includes("itunes:Fleetwood Mac Rumours"));
  assert.ok(!asked.some((a) => a.includes("Otro")));
});

test("portadas: la digital, solo si es de este disco", async () => {
  const { covers } = await (await get("covers", "id=1")).json();
  const digital = covers.filter((c: { label: string }) => c.label === "Carátula digital");
  assert.deepEqual(digital.map((c: { url: string }) => c.url), ["https://a.test/1000x1000bb.jpg"]);
});

test("canciones: el id que mande quien llama no decide dónde se guardan", async () => {
  await get("album", "id=1&artist=Fleetwood+Mac&album=Rumours");
  await get("album", "id=2&artist=Fleetwood+Mac&album=Rumours");
  assert.equal(saved.length, 2);
  assert.equal(saved[0].query, saved[1].query);
  assert.ok(saved[0].query.includes("fleetwood mac") && saved[0].query.includes("rumours"));
  assert.ok(saved[0].created_at);
});

test("escuchar un disco: suena, no hay, o ahora no; y lo que no se sabe no se guarda", async () => {
  const listen = (album: string, n = 0) => get("album", `listen=1&artist=Fleetwood+Mac&album=${album}&n=${n}`);
  const yes = await listen("Rumours+(Deluxe)");
  assert.equal(yes.status, 307);
  assert.match(yes.headers.get("location")!, /^\/api\/preview\?url=https%3A%2F%2Fp\.test/);
  assert.equal((await listen("Rumours", 1)).status, 404);
  assert.equal((await listen("Inventado")).status, 404);
  assert.ok(saved.some((s) => s.query.startsWith("none:")));
  saved = [];
  shopDown = true;
  const later = await listen("Tusk");
  assert.equal(later.status, 503);
  assert.deepEqual(saved, []);
});

test("artista: sin su ficha del catálogo no se guarda con el nombre que llega", async () => {
  await get("artist", "id=404&q=Inventado");
  await get("artist", "id=42&q=Inventado");
  assert.ok(!asked.some((a) => a.includes("Inventado")));
  assert.equal((await get("artist", "id=../x")).status, 400);
  assert.ok(!saved.some((s) => JSON.stringify(s.results).includes("Inventado")));
});

test("artista: buscar un nombre que es un número no pisa la ficha de ese número", async () => {
  await get("search", "artist=311");
  await get("artist", "id=311");
  const keys = saved.map((s) => s.query).filter((k) => k.endsWith(":311"));
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.length >= 1);
});
