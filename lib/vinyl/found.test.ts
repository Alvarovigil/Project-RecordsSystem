/**
 * El disco mirado una vez y guardado para todos, contra una red de mentira.
 *
 * El entorno va antes de cargar nada: estas pruebas no pueden hablar con la base
 * de datos de verdad aunque la terminal tenga sus claves.
 */
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.DISCOGS_TOKEN = "token";
process.env.VERCEL = "1";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { cutLabel, cutSquare, readCut, type LabelShot } from "./found";

/** una galleta amarilla con renglones, casi a sangre: la que reconoce label.test */
async function labelPhoto(side: number, middle = 0.5) {
  const data = Buffer.alloc(side * side * 3);
  for (let i = 0; i < side * side; i++) {
    const [x, y] = [((i % side) + 0.5) / side - middle, (Math.floor(i / side) + 0.5) / side - 0.5];
    const r = Math.hypot(x, y);
    const line = Math.abs(x) < 0.25 && Math.floor(y * 40) % 4 === 0;
    data.set(r < 0.033 || r > 0.47 ? [18, 18, 20] : line ? [60, 40, 20] : [226, 190, 60], i * 3);
  }
  return sharp(data, { raw: { width: side, height: side, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
}

type Row = { query: string; results: any; created_at: string };
let rows: Record<string, Row> = {};
let asked: string[] = [];
let purged: URLSearchParams[] = [];
let photos: Record<string, Buffer | "falla"> = {};
let release: Record<string, unknown> = {};
const image = (name: string, type = "secondary") => ({ type, uri: `https://i.discogs.com/${name}`, uri150: `https://i.discogs.com/${name}-150`, width: 600, height: 600 });

globalThis.fetch = (async (input: any, init?: RequestInit) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? String(input)));
  if (url.host === "db.test") {
    if (init?.method === "DELETE") {
      purged.push(url.searchParams);
      return new Response(null, { status: 204 });
    }
    if ((init?.method ?? "GET") === "POST") {
      const row = JSON.parse(String(init!.body)) as Row;
      rows[row.query] = JSON.parse(JSON.stringify(row));
      return new Response(null, { status: 201 });
    }
    const q = url.searchParams.get("query") ?? "";
    if (q.startsWith("eq.")) return Response.json(rows[q.slice(3)] ? [rows[q.slice(3)]] : []);
    const keys = q.slice(4, -1).split(",").map((k) => k.replace(/"/g, ""));
    return Response.json(
      keys.flatMap((k) => (rows[k] ? [{ query: k, facts: rows[k].results.facts, disc: rows[k].results.disc }] : [])),
    );
  }
  asked.push(url.host + url.pathname);
  if (url.host === "itunes.apple.com") return Response.json({ results: [] });
  if (url.host === "api.discogs.com") return Response.json(release);
  if (url.host === "i.discogs.com") {
    const photo = photos[url.pathname.slice(1).replace("-150", "")];
    return !photo || photo === "falla" ? new Response(null, { status: 500 }) : new Response(new Uint8Array(photo));
  }
  throw new Error(`la prueba no debía llamar a ${url.host}`);
}) as typeof fetch;

const budget = import("@/lib/discogs-budget");
const specs = import("@/app/api/discogs/specs/route");
const discs = import("@/app/api/vinyl/discs/route");
const cover = import("@/app/api/cover/route");
const req = (path: string) => new NextRequest(`http://localhost${path}`, { headers: { "x-real-ip": "1.1.1.1" } });
const open = async (id: number, more = "&disc=1") => (await (await specs).GET(req(`/x?id=${id}${more}`))).json();
const shelf = async (ids: string) => (await discs).GET(req(`/x?ids=${ids}`));

beforeEach(async () => {
  (await budget).__resetCatalogueBudget();
  [rows, asked] = [{}, []];
  photos = { galleta: await labelPhoto(150), funda: await sharp({ create: { width: 150, height: 150, channels: 3, background: "#777" } }).jpeg().toBuffer() };
  release = { formats: [{ name: "Vinyl", qty: "1", text: "Red", descriptions: ["LP"] }], images: [image("funda", "primary"), image("galleta")], labels: [{ name: "Sello (2)", catno: "S-1" }] };
});

test("la primera vez se mira y se guarda; la segunda no se pide nada a nadie", async () => {
  const first = await open(1);
  assert.equal(first.found.discs[0].look.colors[0].name, "rojo");
  assert.match(first.found.labels[0].src, /galleta$/);
  assert.equal(first.disc.label, "Sello");
  assert.ok(rows["found:v1:1"]);
  asked = [];
  const again = await open(1);
  assert.deepEqual([again.found, again.disc], [first.found, first.disc]);
  assert.deepEqual(asked, []);
});

test("si una foto que hacía falta no llega, no se guarda ni se dice que se sabe", async () => {
  photos.galleta = "falla";
  const answer = await open(2);
  assert.equal(answer.found, undefined);
  assert.equal(answer.disc.pressings[0].text, "Red");
  assert.equal(rows["found:v1:2"], undefined);
  photos.galleta = await labelPhoto(150);
  asked = [];
  assert.ok((await open(2)).found.labels[0]);
  assert.ok(!asked.some((a) => a.startsWith("api.")), "la ficha ya se tenía");
});

test("un disco con dibujo impreso y lo que no es un vinilo se guardan como que no hay disco", async () => {
  release = { formats: [{ name: "Vinyl", descriptions: ["LP", "Picture Disc"] }], images: [] };
  assert.equal((await open(3)).found, null);
  release = { formats: [{ name: "CD" }], images: [image("galleta")] };
  assert.equal((await open(4)).found, null);
  const { discs } = await (await shelf("3,4,5")).json();
  assert.deepEqual(discs, { 3: null, 4: null });
});

test("la ficha entera no espera a las fotos, pero deja el disco mirado", async () => {
  const { specs } = await open(6, "");
  assert.equal(specs.label, "Sello");
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(rows["found:v1:6"].results.disc);
  assert.ok((await open(6, "")).found.labels[0]);
});

test("la estantería: solo lo guardado, sin fotos y sin gastar nada", async () => {
  await open(7);
  asked = [];
  const some = await shelf("7,8");
  const { discs } = await some.json();
  assert.deepEqual(Object.keys(discs), ["7"]);
  assert.deepEqual([discs[7].facts.photos, discs[7].facts.catno], [[], "S-1"]);
  assert.match(some.headers.get("cache-control")!, /max-age=60,/);
  assert.match((await shelf("7")).headers.get("cache-control")!, /s-maxage=604800/);
  assert.deepEqual(asked, []);
});

test("la estantería: ni otra cosa que números, ni más de los que caben", async () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => i + 1).join(",");
  assert.equal((await shelf(many(60))).status, 200);
  for (const bad of ["", "a", "1,", "0", "-1", "1;2", "1,2:album", "1234567890123", many(61)]) assert.equal((await shelf(bad)).status, 400, bad);
});

test("al añadir un disco queda mirado, sin otra consulta al catálogo", async () => {
  const { POST } = await import("@/app/api/discogs/release/route");
  Object.assign(release, { title: "Disco", artists: [{ name: "Alguien" }] });
  const r = await POST(new NextRequest("http://localhost/x", { method: "POST", body: JSON.stringify({ releaseId: 9 }), headers: { "x-real-ip": "1.1.1.1" } }));
  assert.equal(r.status, 200);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(rows["found:v1:9"].results.disc.labels.length, 1);
  assert.equal(asked.filter((a) => a.startsWith("api.")).length, 1);
});

test("la limpieza de cada día no se lleva los discos mirados hasta el medio año", async () => {
  purged = [];
  await (await import("@/app/api/keepalive/route")).GET();
  const days = (q: URLSearchParams) => Math.round((Date.now() - Date.parse(q.get("created_at")!.replace("lt.", ""))) / 864e5);
  assert.deepEqual(purged.map((q) => [days(q), q.getAll("query")]), [
    [30, ["not.like.artist:%", "not.like.found:%"]],
    [180, ["like.found:%"]],
  ]);
});

const shot = (x: number, y: number, r: number): LabelShot => ({ src: "/api/cover?url=https%3A%2F%2Fi.discogs.com%2Fgrande", at: { kind: "label", x, y, r, score: 1 } });

test("el recorte de la galleta: cuadrado, centrado, a su medida y sin agrandar", async () => {
  for (const [side, want] of [[600, 400], [240, 230]]) {
    photos.grande = await labelPhoto(side);
    const cut = cutLabel(shot(0.5, 0.5, 0.47));
    const r = await (await cover).GET(req(cut.src));
    assert.equal(r.headers.get("content-type"), "image/webp");
    assert.match(r.headers.get("cache-control")!, /immutable/);
    const { data, info } = await sharp(Buffer.from(await r.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [want, want]);
    const at = (x: number, y: number) => [...data.subarray((Math.round(y * want) * want + Math.round(x * want)) * 4).subarray(0, 3)];
    assert.ok(at(0.5, 0.5)[0] < 60, "el agujero, en medio");
    assert.ok(at(0.5 + cut.at.r * 0.95, 0.5)[0] > 190, "papel hasta el borde");
    assert.equal(cut.whole!.at.r, 0.47);
  }
});

test("una galleta que se sale de la foto se completa sin color", async () => {
  photos.grande = await labelPhoto(600, 0.56);
  const r = await (await cover).GET(req(cutLabel(shot(0.56, 0.5, 0.47)).src));
  const { data, info } = await sharp(Buffer.from(await r.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const row = 200 * info.width * 4;
  assert.deepEqual([info.width, data[row + 399 * 4 + 3], data[row + 100 * 4 + 3]], [400, 0, 255]);
});

test("solo se recorta lo que pide la app", async () => {
  for (const bad of ["", "1,1,1", "0.5000,0.5000,0.0100", "0.1000,0.5000,0.4000", "0.5,0.5,0.4", "0.5000,0.5000,0.4000,0.1"]) {
    assert.equal(readCut(bad), null, bad);
    assert.equal((await (await cover).GET(req(`${shot(0.5, 0.5, 0.4).src}&label=${bad}`))).status, 400);
  }
  assert.equal((await (await cover).GET(req("/x?url=https%3A%2F%2Fotro.test%2Fa&label=0.5000,0.5000,0.4000"))).status, 400);
  assert.deepEqual(cutSquare({ x: 0.5, y: 0.5, r: 0.25 }, 200, 100), { left: 75, top: 25, side: 51 });
});
