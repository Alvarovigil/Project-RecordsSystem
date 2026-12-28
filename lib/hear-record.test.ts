import assert from "node:assert/strict";
import { test } from "node:test";
import { bareAlbum, byThem, hearRecord, playable, type Found } from "./hear-record";

type Record_ = [artist: string, album: string, songs: string[]];
/** una tienda de mentira: encuentra lo que lleve todas las palabras que se piden */
function shop(here: Record_[], spain: Record_[] = []) {
  const asked: string[] = [];
  const ask = async (path: string): Promise<Found[]> => {
    asked.push(path);
    const q = new URL(`https://x.test/${path}`).searchParams;
    const all = q.get("country") === "ES" ? [...here, ...spain] : here;
    const rows = all.map(([artistName, collectionName, songs], collectionId) => ({ artistName, collectionName, songs, collectionId: collectionId + 1 }));
    const tracks = (r: (typeof rows)[number]) =>
      r.songs.map((trackName) => ({ ...r, wrapperType: "track", trackName, previewUrl: `${r.collectionName}/${trackName}` }));
    if (path.startsWith("lookup")) return rows.filter((r) => r.collectionId === Number(q.get("id"))).flatMap(tracks);
    const flat = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const has = (text: string) => flat(q.get("term")!).split(" ").every((w) => flat(text).includes(w));
    return q.get("entity") === "album"
      ? rows.filter((r) => has(`${r.artistName} ${r.collectionName}`))
      : rows.flatMap(tracks).filter((t) => has(`${t.artistName} ${t.collectionName} ${t.trackName}`));
  };
  return { ask, asked };
}
const urls = async (s: ReturnType<typeof shop>, artist: string, album: string, songs: string[] = []) =>
  playable(await hearRecord(s.ask, artist, album), album, songs);

test("el apellido de una edición no cambia el disco; otra grabación, sí", () => {
  for (const [a, b] of [
    ["LUX (Deluxe)", "LUX"],
    ["Rumours (Super Deluxe Edition)", "Rumours"],
    ["Rumours - 2004 Remaster", "Rumours"],
    ["Pink Moon ((Remastered))", "Pink Moon"],
    ["Lux Deluxe", "Lux"],
    ["Rumours (Live)", "Rumours (Live)"],
    ["Weezer (Green Album)", "Weezer (Green Album)"],
    ["(Deluxe)", "(Deluxe)"],
  ])
    assert.equal(bareAlbum(a), b);
});

test("una edición deluxe suena con el disco, venga el apellido de donde venga", async () => {
  const s = shop([["ROSALÍA", "LUX", ["Reliquia", "Berghain"]]]);
  assert.equal((await urls(s, "Rosalía", "LUX (Deluxe)")).length, 2);
  assert.ok(!s.asked[0].includes("eluxe"));
  assert.equal((await urls(shop([["ROSALÍA", "LUX (Deluxe)", ["Reliquia"]]]), "Rosalía", "Lux")).length, 1);
});

test("nunca otro disco: ni el directo, ni las remezclas, ni la segunda parte, ni otro artista", async () => {
  for (const other of ["Lux (Live)", "Lux (Remixes)", "Lux II", "Lux Vol. 2", "Luxury"])
    assert.deepEqual(await urls(shop([["Rosalía", other, ["Otra"]]]), "Rosalía", "Lux", ["Reliquia"]), [], other);
  assert.deepEqual(await urls(shop([["Rosaliana", "Lux", ["Reliquia"]]]), "Rosalía", "Lux", ["Reliquia"]), []);
});

test("sin el disco, las canciones sueltas de su lista y de su artista", async () => {
  const s = shop([
    ["Kraftwerk", "The Man-Machine", ["The Model", "The Model Two"]],
    ["Señor Coconut", "The Model Kraftwerk", ["The Model"]],
  ]);
  assert.deepEqual(await urls(s, "Kraftwerk", "The Model / Computer Love", ["Computer Love", "The Model"]), [
    "The Man-Machine/The Model",
  ]);
  assert.deepEqual(await urls(s, "Kraftwerk", "The Model / Computer Love"), []);
});

test("un disco que solo está en la tienda de aquí", async () => {
  assert.equal((await urls(shop([], [["Derby", "Hilo Negro", ["Gitana"]]]), "Derby", "Hilo Negro")).length, 1);
});

test("de lo que solo se parece en el nombre, lo que esté en la lista", async () => {
  const s = shop([["King Crimson", "In the Court of the Crimson King Revisited", ["Epitaph", "Otra"]]]);
  assert.equal((await urls(s, "King Crimson", "In The Court Of The Crimson King", ["Epitaph"])).length, 1);
});

test("el corte que da nombre al disco va primero", () => {
  const tracks = { uno: "1", lux: "2", tres: "3" };
  assert.deepEqual(playable({ tracks, whole: true }, "LUX (Deluxe)", []), ["2", "1", "3"]);
});

test("un fallo de la tienda no es «no hay»", async () => {
  await assert.rejects(hearRecord(async () => Promise.reject(new Error("429")), "Rosalía", "Lux"));
});

test("quién es quién, por palabras enteras", () => {
  assert.ok(byThem("ROSALÍA & Björk", "Rosalía"));
  assert.ok(byThem("Beatles", "The Beatles"));
  assert.ok(byThem("Nirvana", "Nirvana (2)"));
  assert.ok(byThem("坂本龍一", "坂本龍一"));
  assert.ok(!byThem("Fire", "Earth, Wind & Fire"));
  assert.ok(!byThem("Airbourne", "Air"));
  assert.ok(!byThem("坂本龍一", "細野晴臣"));
});
