import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { askForDisc } from "./ask";
import { askDisc, type Disc } from "./find";
import { prepareDisc, readyDisc } from "./ready";

/* Todo el camino, de la petición al disco, con el catálogo y las fotos de mentira. */

type Reply = () => Response | Promise<Response>;
let replies: Reply[] = [];
let asked: number[] = [];
/** lo que hace cada miniatura al cargarse; sin apuntar, carga */
let thumbs: Record<string, "cuelga" | "falla"> = {};
let loads: string[] = [];
let now = 0;

const g = globalThis as Record<string, unknown>;
g.fetch = async () => {
  asked.push(now);
  return (replies.shift() ?? (() => assert.fail("petición de más")))();
};
g.Image = class {
  src = "";
  naturalWidth = 150;
  naturalHeight = 150;
  decode() {
    const name = this.src.split("&")[0];
    loads.push(name);
    if (thumbs[name] === "cuelga") return new Promise(() => {});
    return thumbs[name] === "falla" ? Promise.reject(new Error("no")) : Promise.resolve();
  }
};
// una galleta amarilla con renglones, casi a sangre: la que reconoce label.test
const label = new Uint8ClampedArray(150 * 150 * 4);
for (let i = 0; i < 150 * 150; i++) {
  const [x, y] = [((i % 150) + 0.5) / 150 - 0.5, (Math.floor(i / 150) + 0.5) / 150 - 0.5];
  const r = Math.hypot(x, y);
  const line = Math.abs(x) < 0.25 && Math.floor(y * 40) % 4 === 0;
  label.set([...(r < 0.033 || r > 0.47 ? [18, 18, 20] : line ? [60, 40, 20] : [226, 190, 60]), 255], i * 4);
}
g.document = {
  createElement: () => ({
    getContext: () => ({ drawImage() {}, getImageData: () => ({ data: label, width: 150, height: 150 }) }),
  }),
};

const facts = (text = "Red", photos = ["a", "b"], picture = false) => ({
  pressings: [{ text, size: 12, picture }],
  photos: photos.map((p, n) => ({ thumb: p, full: `${p}-grande`, n })),
  label: null,
  catno: null,
  year: null,
  tracks: [],
});
const ok = (disc: unknown): Reply => () => Response.json({ disc });
const limit = (seconds: number): Reply => () => new Response("{}", { status: 429, headers: { "Retry-After": String(seconds) } });

const settle = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
};
/** deja pasar el tiempo a trozos, para que lo que espera a algo siga su curso */
async function pass(ms: number) {
  for (const end = now + ms; now < end; ) {
    now += 100;
    mock.timers.tick(100);
    await settle();
  }
}

let id = 1000;
function open(edition = ++id) {
  const seen: { at: number; disc: Disc }[] = [];
  const close = askForDisc(() => askDisc(edition), (disc) => seen.push({ at: now, disc }));
  return { seen, close, edition };
}

mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
beforeEach(async () => {
  // que no quede en pie la espera de la prueba de antes
  mock.timers.tick(200_000);
  await settle();
  [replies, asked, thumbs, loads, now] = [[], [], {}, [], 0];
});

test("sin fallos, a la primera y con una sola petición", async () => {
  replies = [ok(facts())];
  const { seen } = open();
  await pass(60_000);
  assert.deepEqual([seen.length, seen[0].at, asked.length], [1, 100, 1]);
  assert.equal(seen[0].disc.labels[0]?.src, "a-grande");
});

test("una respuesta que no es JSON o la red caída: vuelve a probar y sale", async () => {
  for (const bad of [() => new Response("<html>"), () => Promise.reject(new Error("red")), () => new Response("", { status: 502 })]) {
    [asked, now] = [[], 0];
    replies = [bad, ok(facts())];
    const { seen } = open();
    await pass(30_000);
    assert.deepEqual([seen.length, asked], [1, [100, 2100]]);
  }
});

test("si no deja de fallar, pocas veces y espaciadas", async () => {
  replies = Array.from({ length: 4 }, () => () => new Response("", { status: 500 }));
  const { seen } = open();
  await pass(600_000);
  assert.deepEqual([seen.length, asked], [0, [100, 2100, 8100, 28100]]);
});

test("una petición colgada también cuenta como fallo", async () => {
  replies = [() => new Promise(() => {}), ok(facts())];
  const { seen } = open();
  await pass(30_000);
  assert.equal(seen.length, 1);
  assert.equal(asked.length, 2);
});

test("con un 429 se espera lo que pide, y ningún otro disco pregunta mientras", async () => {
  replies = [limit(12), ok(facts()), ok(facts())];
  const first = open();
  await pass(1_000);
  const second = open();
  await pass(11_000);
  assert.deepEqual(asked, [100]);
  await pass(60_000);
  assert.equal(asked.length, 3);
  assert.ok(asked[1] >= 12_000, `a los ${asked[1]}`);
  assert.deepEqual([first.seen.length, second.seen.length], [1, 1]);
});

test("al pasar a otro disco se deja de preguntar", async () => {
  replies = [() => new Response("", { status: 500 })];
  const { close } = open();
  await pass(1_000);
  close();
  await pass(60_000);
  assert.equal(asked.length, 1);
});

test("lo que no es un vinilo, lleva un dibujo o no existe, no se repite ni se inventa", async () => {
  const none: Reply[] = [ok(null), ok({ ...facts(), pressings: [] }), ok(facts("", ["a"], true)), () => new Response("", { status: 404 })];
  for (const reply of none) {
    [asked, now] = [[], 0];
    await pass(1_000);
    [asked, now] = [[], 0];
    replies = [reply];
    const { seen } = open();
    await pass(120_000);
    assert.deepEqual([seen.length, asked.length], [0, 1]);
  }
});

test("una miniatura colgada no para a las demás", async () => {
  replies = [ok(facts("Red", ["e", "f"]))];
  thumbs = { e: "cuelga" };
  const { seen } = open();
  await pass(10_000);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].at <= 5_000, `a los ${seen[0].at}`);
  assert.equal(seen[0].disc.labels[0]?.src, "f-grande");
});

test("sin ninguna foto sale igual, y al volver a abrirlo se miran otra vez", async () => {
  replies = [ok(facts("Red", ["c", "d"]))];
  thumbs = { c: "cuelga", d: "falla" };
  const first = open();
  await pass(10_000);
  assert.equal(first.seen.length, 1);
  assert.equal(first.seen[0].disc.labels[0], null);
  first.close();
  thumbs = {};
  const again = open(first.edition);
  await pass(10_000);
  assert.equal(again.seen[0].disc.labels[0]?.src, "c-grande");
  assert.equal(asked.length, 1);
});

test("con todas las fotos colgadas no se espera por cada tanda", async () => {
  const many = Array.from({ length: 24 }, (_, i) => `m${i}`);
  replies = [ok(facts("Red", many))];
  thumbs = Object.fromEntries(many.map((m) => [m, "cuelga"]));
  const { seen } = open();
  await pass(30_000);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].at <= 9_000, `a los ${seen[0].at}`);
  assert.equal(loads.length, 8);
});

test("uno detrás de otro, solo se pregunta por aquel en el que se queda", async () => {
  replies = [ok(facts("Red", ["g"]))];
  open().close();
  for (let i = 0; i < 5; i++) {
    await pass(200);
    open().close();
  }
  await pass(200);
  const { seen } = open();
  await pass(5_000);
  assert.deepEqual([seen.length, asked.length], [1, 1]);
});

test("preparado de antemano, está listo sin volver a pedir nada", async () => {
  replies = [ok(facts("Red", ["i"]))];
  await Promise.all([prepareDisc(++id), prepareDisc(id)]);
  assert.equal(readyDisc(id)?.photos.length, 1);
  const before = loads.length;
  const again = await prepareDisc(id);
  assert.ok("disc" in again && again.disc === readyDisc(id));
  assert.deepEqual([asked.length, loads.length], [1, before]);
});

test("si la foto grande no llega, no se da por preparado", async () => {
  replies = [ok(facts("Red", ["j"]))];
  thumbs = { "j-grande": "falla" };
  const first = await prepareDisc(++id);
  assert.deepEqual("disc" in first && first.disc?.photos, [null]);
  assert.equal(readyDisc(id), null);
  thumbs = {};
  await prepareDisc(id);
  assert.ok(readyDisc(id)?.photos[0]);
});
