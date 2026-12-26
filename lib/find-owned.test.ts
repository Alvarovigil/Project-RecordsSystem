import assert from "node:assert/strict";
import { test } from "node:test";
import { findOwned } from "./find-owned";
import type { Vinyl } from "./types";

const disc = (id: string, artist: string, title: string, songs: (string | [string, string])[]) =>
  ({
    id,
    artist,
    title,
    tracklist: songs.map((s, i) => {
      const [t, duration] = Array.isArray(s) ? s : [s, ""];
      return { position: `A${i + 1}`, title: t, duration };
    }),
  }) as Vinyl;

const help = disc("help", "The Beatles", "Help!", ["Help!", "The Night Before"]);
const hits = disc("hits", "The Beatles", "1", ["Love Me Do", "Help!"]);
const mine = [hits, help];
const at = (song: Parameters<typeof findOwned>[0], all = mine) => {
  const o = findOwned(song, all);
  return o && `${o.vinyl.id}:${o.index}`;
};

test("prefiere el mismo álbum, y si no, cualquiera que la tenga", () => {
  assert.equal(at({ title: "Help!", artist: "The Beatles", album: "Help! (Remastered)" }), "help:0");
  assert.equal(at({ title: "Help!", artist: "The Beatles", album: "1 (Remastered)" }), "hits:1");
  assert.equal(at({ title: "Help!", artist: "The Beatles", album: "Otro" }), "hits:1");
});

test("las coletillas de la versión no cuentan", () => {
  for (const title of [
    "Help! - Remastered 2009",
    "Help! - 2009 Remaster",
    "Help! (Remastered 2009)",
    "Help! - Live at Shea - Mono Version",
    "Help! feat. Alguien",
    "HELP",
  ])
    assert.equal(at({ title, artist: "Beatles", album: "Help!" }), "help:0", title);
});

test("un guion que sí es del título se queda", () => {
  const d = disc("d", "X", "Y", ["Anti-Hero", "Uno - Dos"]);
  assert.equal(at({ title: "Uno - Dos", artist: "X" }, [d]), "d:1");
  assert.equal(at({ title: "Uno", artist: "X" }, [d]), null);
});

test("el artista, escrito de otra manera o con invitados", () => {
  const d = disc("d", "Beatles, The", "Help!", ["Help!"]);
  assert.equal(at({ title: "Help!", artist: "The Beatles" }, [d]), "d:0");
  const n = disc("n", "Nirvana (2)", "Bleach", ["Blew"]);
  assert.equal(at({ title: "Blew", artist: "Nirvana" }, [n]), "n:0");
  const r = disc("r", "Rosalía", "Motomami", ["La Fama"]);
  assert.equal(at({ title: "LA FAMA (feat. The Weeknd)", artist: "ROSALIA & The Weeknd" }, [r]), "r:0");
});

test("el mismo título de otro artista no es", () => {
  assert.equal(at({ title: "Help!", artist: "Bananarama" }), null);
  assert.equal(at({ title: "No está", artist: "The Beatles" }), null);
});

test("dos partes de la misma canción: manda el paréntesis y luego la duración", () => {
  const d = disc("w", "Pink Floyd", "Wish You Were Here", [
    ["Shine On You Crazy Diamond (Parts 1-5)", "13:30"],
    ["Shine On You Crazy Diamond (Parts 6-9)", "12:29"],
  ]);
  const song = { artist: "Pink Floyd", album: "Wish You Were Here" };
  assert.equal(at({ ...song, title: "Shine On You Crazy Diamond (Pts. 6-9)" }, [d]), "w:1");
  assert.equal(at({ ...song, title: "Shine On You Crazy Diamond", length: 750 }, [d]), "w:1");
});

test("un recopilatorio necesita el álbum o la duración", () => {
  const d = disc("v", "Various", "Pulp Fiction", [["Misirlou", "2:27"]]);
  const song = { title: "Misirlou", artist: "Dick Dale" };
  assert.equal(at({ ...song, album: "Pulp Fiction" }, [d]), "v:0");
  assert.equal(at({ ...song, album: "Surfers' Choice", length: 148 }, [d]), "v:0");
  assert.equal(at({ ...song, album: "Surfers' Choice" }, [d]), null);
});

test("dos canciones en un corte, y «&» como «and»", () => {
  const d = disc("d", "Queen", "News", ["We Will Rock You / We Are The Champions", "Rock & Roll"]);
  assert.equal(at({ title: "We Are the Champions - Remastered", artist: "Queen" }, [d]), "d:0");
  assert.equal(at({ title: "Rock and Roll", artist: "Queen" }, [d]), "d:1");
});

test("otros alfabetos no se confunden entre sí", () => {
  const d = disc("d", "宇多田ヒカル", "First Love", ["甘いワナ 2", "時間 2"]);
  assert.equal(at({ title: "時間 2", artist: "宇多田ヒカル" }, [d]), "d:1");
  assert.equal(at({ title: "別 2", artist: "宇多田ヒカル" }, [d]), null);
});

test("el índice cuenta como «Sonando»: los títulos de sección no son canciones", () => {
  const d = disc("d", "X", "Y", []);
  d.tracklist = [
    { position: "", title: "Primera parte", duration: "" },
    { position: "A1", title: "Uno", duration: "" },
  ];
  assert.equal(at({ title: "Uno", artist: "X" }, [d]), "d:0");
  assert.equal(at({ title: "Uno", artist: "X" }, []), null);
});
