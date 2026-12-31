import test from "node:test";
import assert from "node:assert/strict";
import { communityToday, isYours, nameOf, onePlacePerRecord, rowsForToday, sectionsToday, wholeRows, type CommunityInput, type SectionsInput } from "./explore-day";
import { bandOf, pick, type Candidate } from "./explore-pick";
import { EXPLORE_KEY, forgetExplore, settled } from "./explore-memory";
import { COUNTRY_SECTIONS, DECADE_SECTIONS, LABEL_SECTIONS, SOUND_SECTIONS, openSections } from "./catalogue-sections";
import { OFFICIAL_ID } from "./official";
import { NO_TASTE, affinity, buildTaste } from "./taste";
import type { SuggestedProfile } from "./data/types";
import type { HeldRack } from "./threads";
import type { Vinyl } from "./types";

type ExploreInput = CommunityInput & SectionsInput;
const exploreDay = (i: ExploreInput) => ({ ...communityToday(i), sections: sectionsToday(i) });

const GENRES = ["Jazz", "Rock", "Electronic", "Pop"];
const disc = (id: string, genre: string, year = 1965, artist = `artista ${id}`): Vinyl => ({
  id, title: `disco ${id}`, artist, year, genre, label: "", country: "US", palette: [], discogsId: null,
  cover: "/x.jpg", previewUrl: null, tracklist: [],
});
const some = (n: number, genre: string, from = 0) => Array.from({ length: n }, (_, i) => disc(`${genre}-${from + i}`, genre));
const jazz = buildTaste([{ source: "owned", records: some(40, "Jazz", 1000) }]);

const list = (id: string, ownerId: string, records: Vinyl[], kind = "custom") =>
  ({ id, ownerId, kind, records, itemCount: records.length, saves: 0, likes: 0 }) as unknown as HeldRack;
const world = (over: Partial<ExploreInput> = {}): ExploreInput => ({
  person: "ana",
  day: 20_815,
  now: new Date(2026, 11, 28),
  taste: jazz,
  racks: Array.from({ length: 16 }, (_, i) => list(`r${i}`, `p${i % 5}`, some(10, GENRES[i % 4], i * 10))),
  collections: [list("c1", "p9", some(40, "Jazz", 500), "collection")],
  people: Array.from({ length: 14 }, (_, i) => ({ id: `p${i}`, shared: i % 3, mutuals: 0, followers: 0, covers: ["x"] }) as unknown as SuggestedProfile),
  known: new Set(),
  knownNames: new Set(),
  saved: new Set(),
  ...over,
});
/** lo elegido, sin los objetos */
const flat = (e: ReturnType<typeof exploreDay>) => ({
  today: e.today.ids, racks: e.racks.ids, finds: e.finds.ids, people: e.people.ids, sections: e.sections.map((s) => s.id),
});

test("gusto: veinte discos de un artista no se comen el perfil", () => {
  const taste = buildTaste([
    { source: "owned", records: [...Array.from({ length: 20 }, (_, i) => disc(`b${i}`, "Rock", 1968, "The Beatles")), ...some(6, "Jazz")] },
  ]);
  assert.ok(taste.genre.get("Rock")! < taste.genre.get("Jazz")!);
  assert.ok(taste.genre.get("Rock")! > 0.3);
});

test("gusto: la confianza sube con cada disco, sin escalones", () => {
  const at = (n: number) => buildTaste([{ source: "owned", records: some(n, "Jazz") }]).confidence;
  assert.equal(at(0), 0);
  for (let n = 1; n < 60; n++) {
    assert.ok(at(n) > at(n - 1));
    assert.ok(at(n) - at(n - 1) < 0.1);
  }
  assert.ok(at(3) < 0.3 && at(60) > 0.8);
});

test("gusto: tener pesa más que querer, querer más que guardar, y lo último más que lo primero", () => {
  const share = (source: "owned" | "wished" | "saved" | "followed") =>
    buildTaste([{ source, records: some(4, "Jazz") }, { source: "owned", records: some(8, "Rock") }]).genre.get("Jazz")!;
  assert.ok(share("owned") > share("wished") && share("wished") > share("saved") && share("saved") > share("followed"));
  const late = buildTaste([{ source: "owned", records: [...some(5, "Rock"), ...some(5, "Jazz")] }]);
  assert.ok(late.genre.get("Jazz")! > late.genre.get("Rock")!);
});

test("gusto: el mismo disco en tu colección y en un rack tuyo es un disco", () => {
  const records = some(5, "Jazz");
  const twice = buildTaste([{ source: "owned", records }, { source: "racked", records }]);
  assert.equal(twice.owns.get("Jazz"), 5);
  assert.ok(twice.confidence < buildTaste([{ source: "owned", records: some(10, "Jazz") }]).confidence);
});

test("gusto: vecino queda en medio, y sin datos todo da igual", () => {
  const of = (genre: string) => affinity(jazz, { genre, year: 1965 });
  assert.ok(of("Jazz") > of("Funk / Soul") && of("Funk / Soul") > of("Electronic"));
  assert.equal(bandOf(affinity(jazz, { genre: "Jazz" })), "near");
  assert.equal(affinity(NO_TASTE, { genre: "Jazz", year: 1965 }), 0);
  assert.equal(affinity(jazz, {}), 0);
});

test("ritmo: el mismo día es lo mismo, venga como venga ordenado", () => {
  const w = world();
  assert.deepEqual(flat(exploreDay(w)), flat(exploreDay({ ...w, racks: [...w.racks].reverse(), collections: [...w.collections].reverse(), people: [...w.people].reverse() })));
});

test("ritmo: de un día a otro cambian los discos y el rack; los racks y la gente, por turnos", () => {
  let racks = 0, people = 0, both = 0;
  for (let d = 0; d < 30; d++) {
    const a = flat(exploreDay(world({ day: 20_815 + d })));
    const b = flat(exploreDay(world({ day: 20_816 + d })));
    assert.notDeepEqual(a.finds, b.finds);
    assert.notDeepEqual(a.today, b.today);
    const r = a.racks.join() !== b.racks.join(), p = a.people.join() !== b.people.join();
    racks += Number(r);
    people += Number(p);
    both += Number(r && p);
  }
  assert.deepEqual([racks, people, both], [10, 10, 0]);
});

test("ritmo: dos personas no ven lo mismo", () => {
  assert.notDeepEqual(flat(exploreDay(world())), flat(exploreDay(world({ person: "luis" }))));
});

test("selección: ni lo que tienes, ni otra edición de lo que tienes", () => {
  const w = world();
  const known = new Set(w.collections[0].records.slice(0, 30).map((r) => r.id));
  const knownNames = new Set(["artista-jazz-0|disco jazz 0"]);
  for (let d = 0; d < 10; d++) {
    const { finds } = exploreDay({ ...w, day: w.day + d, known, knownNames });
    assert.ok(finds.ids.every((id) => !known.has(id) && id !== "Jazz-0"));
    assert.equal(new Set(finds.ids).size, finds.ids.length);
  }
});

test("selección: tope por artista, por rack y por persona", () => {
  const { finds } = exploreDay(world());
  const count = (of: (id: string) => string) => {
    const m = new Map<string, number>();
    for (const id of finds.ids) m.set(of(id), (m.get(of(id)) ?? 0) + 1);
    return Math.max(...m.values());
  };
  assert.equal(finds.ids.length, 24);
  assert.ok(count((id) => finds.from.get(id)!.id) <= 3);
  assert.ok(count((id) => finds.from.get(id)!.ownerId) <= 8);
});

test("selección: si solo hay una persona, se salta el tope antes que dejar huecos", () => {
  const w = world({ racks: [list("r1", "p1", some(10, "Jazz"))], collections: [list("c1", "p1", some(40, "Rock"), "collection")] });
  assert.ok(exploreDay(w).finds.ids.length >= 12);
});

test("selección: con más gusto, más cerca; siempre queda algo de fuera", () => {
  const near = (confidence: number) => {
    let near = 0, far = 0;
    for (let d = 0; d < 30; d++)
      for (const id of exploreDay(world({ day: 20_815 + d, taste: { ...jazz, confidence } })).finds.ids)
        if (id.startsWith("Jazz")) near++;
        else far++;
    return near / (near + far);
  };
  assert.ok(near(0.9) > near(0.4) && near(0.4) > near(0));
  assert.ok(near(0.9) < 0.9);
});

test("selección: lo de ayer baja, y con sitio de sobra no vuelve enseguida", () => {
  const all: Candidate<string>[] = Array.from({ length: 60 }, (_, i) => ({ id: `x${i}`, item: `x${i}`, affinity: 1, general: 1 }));
  const at = (turn: number) => pick(all, { count: 10, confidence: 1, seed: "s", turn });
  for (let t = 40; t < 50; t++) assert.equal(at(t).filter((id) => at(t + 1).includes(id)).length, 0);
  // «baja», no «desaparece»: si no hay más, vuelve
  assert.equal(pick(all.slice(0, 5), { count: 5, confidence: 1, seed: "s", turn: 3 }).length, 5);
});

test("rack de hoy: de los que llenan su sitio, y ninguno si no hay", () => {
  assert.deepEqual(exploreDay(world({ racks: [list("r", "p", some(4, "Jazz"))] })).today.ids, []);
  const empty = exploreDay(world({ racks: [], collections: [], people: [] }));
  assert.deepEqual([empty.today.ids, empty.racks.ids, empty.finds.ids, empty.people.ids], [[], [], [], []]);
  assert.equal(empty.sections.length, 4);
});

test("Rackr Club: sus racks van aparte, y los de la gente se quedan solos", () => {
  const ours = Array.from({ length: 14 }, (_, i) => list(`casa${i}`, OFFICIAL_ID, some(10, GENRES[i % 4], 900 + i * 10)));
  const racks = [...world().racks, ...ours, list("casa-corto", OFFICIAL_ID, some(3, "Jazz", 2000))];
  const days = [0, 1, 2, 3].map((d) => communityToday(world({ racks, day: 20_815 + d })));
  for (const e of days) {
    assert.ok(e.racks.ids.length > 0 && e.racks.ids.every((id) => !id.startsWith("casa")));
    assert.equal(e.house.ids.length, 7);
    assert.ok(e.house.ids.every((id) => id.startsWith("casa") && id !== "casa-corto"));
  }
  assert.ok(new Set(days.map((e) => [...e.house.ids].sort().join())).size > 1, "van cambiando");
  assert.deepEqual(communityToday(world()).house.ids, []);
});

test("Rackr Club: se enseñan filas enteras de tres", () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 7].map((n) => wholeRows(Array(n).fill(0)).length), [0, 1, 2, 3, 3, 6, 6]);
});

test("secciones: cuatro distintas, y «porque tienes» solo si es verdad", () => {
  let said = 0;
  for (let d = 0; d < 60; d++)
    for (const taste of [jazz, NO_TASTE]) {
      const { sections } = exploreDay(world({ day: 20_815 + d, taste }));
      assert.equal(new Set(sections.map((s) => s.id)).size, 4);
      for (const s of sections.filter((x) => /^Porque/.test(x.note))) {
        assert.equal(s.note, "Porque tienes discos de jazz.");
        assert.deepEqual([s.genres, taste === jazz], [["Jazz"], true]);
        said++;
      }
    }
  assert.ok(said > 0);
  // querer discos de jazz no es tenerlos
  const wants = buildTaste([{ source: "wished", records: some(40, "Jazz") }]);
  for (let d = 0; d < 60; d++)
    assert.ok(exploreDay(world({ day: d, taste: wants })).sections.every((s) => !/^Porque/.test(s.note)));
});

test("secciones: con bastantes discos, todos los días hay una de lo tuyo", () => {
  for (let d = 0; d < 60; d++) assert.ok(sectionsToday(world({ day: 20_815 + d })).some((x) => isYours(jazz, x)));
});

test("secciones: cambian todas cada día, y ninguna repite la de ayer", () => {
  for (const person of ["ana", "luis", "visitante"])
    for (const taste of [jazz, NO_TASTE]) {
      let before: string[] = [];
      for (let d = 20_815; d < 20_815 + 120; d++) {
        const ids = sectionsToday(world({ person, taste, day: d })).map((s) => s.id);
        assert.ok(ids.every((id) => !before.includes(id)), `${person} ${d}`);
        before = ids;
      }
    }
});

test("ritmo: con mucha comunidad, los racks y la gente cambian a diario", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => list(`r${i}`, `p${i}`, some(6, GENRES[i % 4], i * 6)));
  const at = (n: number, day: number) => communityToday(world({ racks: many(n), day })).racks.ids.join();
  const changes = (n: number) => Array.from({ length: 12 }, (_, d) => at(n, 20_815 + d) !== at(n, 20_816 + d)).filter(Boolean).length;
  assert.equal(changes(48), 12);
  assert.equal(changes(16), 4);
});

test("secciones: cada una tiene su nombre y su consulta", () => {
  const all = [...SOUND_SECTIONS, ...DECADE_SECTIONS, ...LABEL_SECTIONS, ...COUNTRY_SECTIONS, ...openSections(new Date(2026, 0, 1))];
  for (const k of ["id", "query", "title"] as const) assert.equal(new Set(all.map((s) => s[k])).size, all.length);
  assert.equal(DECADE_SECTIONS.find((s) => s.id === "decada:Folk, World, & Country:1970")!.title, "Folk y country de los 70");
  assert.equal(COUNTRY_SECTIONS[0].title, "Vinilos editados en España");
});

test("filas del catálogo: sin lo que tienes, uno por artista y en su orden", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ id: i, title: `Grupo ${i % 30} - Disco ${i}`, year: 1960 + i }));
  const [section] = exploreDay(world()).sections;
  const got = rowsForToday(rows, { taste: jazz, person: "ana", section, has: (r) => r.id < 5 });
  assert.equal(got.length, 12);
  assert.ok(got.every((r) => r.id >= 5));
  assert.equal(new Set(got.map((r) => r.id % 30)).size, 12);
  assert.deepEqual(got.map((r) => r.id), got.map((r) => r.id).sort((a, b) => a - b));
  assert.deepEqual(rowsForToday(rows, { taste: jazz, person: "ana", section, has: (r) => r.id < 5 }), got);
});

test("filas del catálogo: un disco sale en una sola sección, y la otra pone el siguiente", () => {
  const name = (r: { title: string }) => nameOf({ artist: r.title.split(" - ")[0], title: r.title.split(" - ")[1] });
  const same = "Donna Summer - I Feel Love";
  assert.equal(name({ title: `${same} (Special New Version) (15 Min Remix)` }), name({ title: same }));
  assert.notEqual(nameOf({ artist: "X", title: "(1)" }), nameOf({ artist: "X", title: "(2)" }));

  const rows = (from: number, extra: string) => [
    { id: from, title: extra },
    ...Array.from({ length: 20 }, (_, i) => ({ id: from + 1 + i, title: `Grupo ${from % 7}${i} - Disco ${i}` })),
    { id: from + 50, title: "New Order - Blue Monday" },
  ];
  const sections = exploreDay(world()).sections.slice(0, 2);
  const lists = [rows(100, same), rows(201, `${same} (Special New Version)`)];
  // conteste primero la que conteste
  for (const order of [[0, 1], [1, 0]]) {
    const seen = onePlacePerRecord();
    seen.put("rack", ["Blue Monday"].map((title) => nameOf({ artist: "New Order", title })));
    const places = ["rack", ...sections.map((s) => s.id)];
    const out: string[] = [];
    for (const i of order) {
      const has = (r: { title: string }) => seen.elsewhere(sections[i].id, places, name(r));
      const got = rowsForToday(lists[i], { taste: NO_TASTE, person: "ana", section: sections[i], has });
      assert.equal(got.length, 12);
      seen.put(sections[i].id, got.map(name));
      out.push(...got.map(name));
      // volver a pedir la misma sección no se quita a sí misma
      assert.deepEqual(rowsForToday(lists[i], { taste: NO_TASTE, person: "ana", section: sections[i], has }), got);
    }
    assert.equal(new Set(out).size, 24);
    assert.ok(!out.includes(name({ title: "New Order - Blue Monday" })));
  }
});

test("memoria: guardar un disco no baraja lo que ya se veía", () => {
  const box = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k),
  } as unknown as Storage;
  forgetExplore();
  const slot = { name: "discos", turn: 7 };
  const any = () => true;
  assert.deepEqual(settled("ana", slot, ["a", "b", "c"], any), ["a", "b", "c"]);
  assert.deepEqual(settled("ana", slot, ["c", "d", "a"], any), ["a", "b", "c"]);
  // «b» ya lo tiene: se va y entra uno nuevo al final
  assert.deepEqual(settled("ana", slot, ["c", "d", "a"], (id) => id !== "b"), ["a", "c", "d"]);
  assert.deepEqual(settled("ana", { ...slot, turn: 8 }, ["d", "e"], any), ["d", "e"]);
  // otra persona en el mismo aparato empieza de cero, y salir lo borra
  assert.deepEqual(settled("luis", slot, ["z"], any), ["z"]);
  assert.ok(box.has(EXPLORE_KEY));
  forgetExplore();
  assert.ok(!box.has(EXPLORE_KEY));
});
