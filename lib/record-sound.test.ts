import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogueSound } from "./catalogue-sound";
import { playFirst, sourcesOf, type Source, type Why } from "./record-sound";
import { trackSound } from "./track-sound";
import type { Vinyl } from "./types";

const lux = { id: "rosalia-lux-1", title: "Lux", artist: "Rosalía", discogsId: 1, previewUrl: null, tracklist: [] } as unknown as Vinyl;

test("de dónde suena un disco: lo guardado primero, y detrás sus canciones", () => {
  const none = sourcesOf(lux).map((s) => s.src);
  assert.equal(none.length, 3);
  assert.match(none[0], /^\/api\/preview\/album\?artist=Rosal%C3%ADa&album=Lux&listen=1&id=1$/);
  assert.match(none[1], /&n=1$/);
  const kept = sourcesOf({ ...lux, previewUrl: "https://a.test/1.m4a" });
  assert.deepEqual([kept.length, kept[0].searched, kept[1].searched], [4, false, true]);
  assert.equal(sourcesOf(catalogueSound({ id: 9, title: "Rosalía - Lux" }, "Rosalía", "Lux")).length, 3);
});

test("una canción pulsada es esa o ninguna", () => {
  assert.equal(sourcesOf(trackSound(lux, 2, "Reliquia", "https://a.test/2.m4a")).length, 1);
});

/** un <audio> de mentira: suena lo que esté en `good` */
function stage(good: string[], answers: Record<string, "yes" | Why> = {}) {
  const heard: Record<string, ((e?: unknown) => void)[]> = {};
  const tried: string[] = [];
  const log: string[] = [];
  const audio = {
    src: "",
    addEventListener: (type: string, fn: () => void) => void (heard[type] ??= []).push(fn),
    play() {
      tried.push(audio.src);
      if (good.includes(audio.src)) return Promise.resolve();
      queueMicrotask(() => fire("error"));
      return Promise.reject(Object.assign(new Error(), { name: "NotSupportedError" }));
    },
  };
  const fire = (type: string) => heard[type]?.forEach((fn) => fn());
  const on = { playing: () => log.push("suena"), blocked: () => log.push("otro toque"), failed: (w: Why) => log.push(w) };
  const run = (sources: Source[]) => playFirst(audio as never, sources, on, async (src) => answers[src] ?? "yes");
  return { audio, tried, log, fire, run };
}
const from = (...srcs: string[]): Source[] => srcs.map((src) => ({ src, searched: !src.startsWith("guardado") }));
const settle = () => new Promise((r) => setTimeout(r, 5));

test("si una no carga, suena la siguiente, y ahí se queda", async () => {
  const s = stage(["b"]);
  s.run(from("guardado", "a", "b", "c"));
  await settle();
  assert.deepEqual([s.tried, s.log], [["guardado", "a", "b"], ["suena"]]);
});

test("ninguna carga: se rinde una vez, sin dar vueltas, y no dice que no hay", async () => {
  const s = stage([]);
  s.run(from("guardado", "a", "b", "c"));
  await settle();
  assert.deepEqual([s.tried.length, s.log], [4, ["later"]]);
});

test("«no hay» es solo cuando no hay; un límite o un corte es «ahora no»", async () => {
  for (const [answer, sources, end] of [
    ["none", from("a", "b"), "none"],
    ["later", from("a", "b"), "later"],
    ["none", from("guardado", "a"), "later"],
  ] as const) {
    const s = stage([], { a: answer });
    s.run(sources);
    await settle();
    assert.deepEqual(s.log, [end]);
    assert.ok(!s.tried.includes("b"));
  }
});

test("lo que se ha soltado ya no toca nada, aunque su error llegue tarde", async () => {
  const s = stage([]);
  const drop = s.run(from("a", "b"));
  drop();
  await settle();
  s.fire("error");
  await settle();
  assert.deepEqual([s.tried, s.log], [["a"], []]);
});

test("un corte a media canción no salta a otra", async () => {
  const s = stage(["a", "b"]);
  s.run(from("a", "b"));
  await settle();
  s.fire("error");
  await settle();
  assert.deepEqual([s.tried, s.log], [["a"], ["suena", "later"]]);
});
