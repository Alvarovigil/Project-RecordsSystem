import assert from "node:assert/strict";
import { test } from "node:test";
import { albumFor, type Mine, originalAlbum, pickOriginal, takesOf } from "./original-album";

const album = (collectionName: string, releaseDate: string, trackCount = 12, artistName = "Queen") => ({
  collectionName,
  releaseDate,
  trackCount,
  artistName,
  artworkUrl100: "https://is1-ssl.mzstatic.com/a/100x100bb.jpg",
});
const take = (trackName: string, artistName: string, collectionId = 1, releaseDate = "1975-10-31") => ({
  trackName,
  artistName,
  collectionId,
  releaseDate,
});
const pick = (rows: ReturnType<typeof album>[], born = "1975-10-31") =>
  pickOriginal("X", "Queen", [take("X", "Queen", 1, born)], rows)?.album;

test("el original: del artista, de cuando salió la canción y sin añadidos", () => {
  assert.equal(
    pick([
      album("Bohemian Rhapsody - Single", "1975-10-31", 2),
      album("A Night At The Opera (Deluxe Edition)", "1975-11-21", 18),
      album("A Night At The Opera", "1975-11-21"),
      album("Live Killers", "1979-06-22"),
      album("Greatest Hits", "1976-10-26"),
      album("Otros", "1970-01-01", 12, "Otros"),
    ]),
    "A Night At The Opera",
  );
  assert.equal(pick([album("Rumours (2001 Remaster)", "1977-02-04")], "1977-02-04"), "Rumours", "con el nombre de la funda");
  assert.equal(pick([album("X", "1975-01-02", 9), album("Disco", "1975-04-20")]), "Disco", "un single con nombre de disco");
  assert.equal(pick([album("X", "1975-01-02"), album("X... Naked", "2003-04-20")]), "X", "el disco que se llama como la canción");
  assert.equal(pick([album("Live Through This", "1975-11-01")]), "Live Through This", "se llama así, no es un directo");
});

test("si no está claro, ninguno", () => {
  assert.equal(pick([album("X (2020 Digital Master)", "1975-10-31", 2)]), undefined, "un single suelto");
  assert.equal(pick([]), undefined);
  assert.equal(pick([album("Creep - EP", "1975-10-31"), album("The Best of Queen", "1975-12-01")]), undefined);
  assert.equal(pick([album("Spot Now", "2009-01-01")]), undefined, "salió años después");
  assert.equal(pick([album("Sin fecha", "")]), undefined);
});

test("una fecha disparatada no lo estropea", () => {
  const takes = ["1920-01-01", "1975-10-31", "1975-10-31"].map((d) => take("X", "Queen", 1, d));
  assert.equal(pickOriginal("X", "Queen", takes, [album("Disco", "1975-11-21")])?.album, "Disco");
});

test("la misma canción, con las coletillas de las tiendas, y no otra toma", () => {
  const rows = [
    take("Walk Of Life (Remastered 1996)", "Dire Straits", 1),
    take("Walk of Life (feat. Alguien)", "Dire Straits & Otro", 2),
    take("Walk Of Life (Live)", "Dire Straits", 3),
    take("Walk of Life", "Dire Strats", 4),
    take("Walk of Life (Karaoke Version)", "Dire Straits", 5),
    take("WALK OF LIFE (Cap.1: Augurio)", "Dire Straits", 6),
  ];
  assert.deepEqual(takesOf("Walk of Life", "Dire Straits", rows).map((r) => r.collectionId), [1, 2, 6]);
});

test("manda el que ya tienes; el recopilatorio que dicen, nunca", () => {
  const song = { title: "Help!", artist: "The Beatles" };
  const mine = (title: string, ...songs: string[]) =>
    ({ artist: "Beatles, The", title, tracklist: songs.map((t, i) => ({ position: `A${i + 1}`, title: t, duration: "" })) }) as Mine;
  const original = { album: "Help!", cover: "/c" };
  assert.deepEqual(albumFor(song, original, []), original);
  assert.deepEqual(albumFor(song, original, [mine("1", "Help!")]), { album: "1", cover: null });
  assert.deepEqual(albumFor(song, original, [mine("1", "Help!"), mine("Help! (Mono)", "Help!")]), original);
  assert.deepEqual(albumFor(song, original, [mine("Abbey Road", "Something")]), original);
  assert.deepEqual(albumFor(song, null, []), { album: "", cover: null });
});

test("si Apple falla, sin disco", async () => {
  const real = globalThis.fetch;
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const reply of [async () => new Response("", { status: 403 }), async () => Promise.reject(new Error("corte"))]) {
      globalThis.fetch = reply;
      assert.equal(await originalAlbum("A", "B"), null);
    }
  } finally {
    globalThis.fetch = real;
    console.error = quiet;
  }
});
