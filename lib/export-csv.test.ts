import { test } from "node:test";
import assert from "node:assert/strict";
import { collectionCsv } from "./export-csv";
import type { Vinyl } from "./types";

const v = (o: Partial<Vinyl>) => ({ id: "x", title: "", artist: "", year: 2000, genre: "", ...o }) as Vinyl;

test("ordena por artista y escapa lo que hace falta", () => {
  const csv = collectionCsv(
    [v({ id: "b", artist: "Zoé", title: "Reptilectric" }), v({ id: "a", artist: "Ángel", title: 'Uno; "dos"' })],
    (id) => (id === "a" ? ["Jazz", "Domingo"] : []),
    (id) => `https://rackr.club/disco/${id}`,
    (id) => id === "b",
  );
  assert.ok(csv.startsWith("﻿Artista;Título;Año"));
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[1], 'Ángel;"Uno; ""dos""";2000;;;;Colección;Jazz, Domingo;;;;;https://rackr.club/disco/a');
  assert.ok(lines[2].startsWith("Zoé;Reptilectric;2000;;;;Deseos;;"));
});

test("el número del catálogo sale del sello", () => {
  const csv = collectionCsv([v({ id: "a", artist: "A", label: "Darkroom (4)" })], () => [], () => "");
  assert.ok(csv.includes(";Darkroom;"));
});

test("tu copia va incluida, y el precio se puede sumar", () => {
  const csv = collectionCsv([v({ id: "a", artist: "A" }), v({ id: "b", artist: "B" })], () => [], () => "url", () => false, {
    a: { note: "firmado;\nen 1987", media: "NM", sleeve: "VG", paid: 25.5 },
  });
  assert.ok(csv.includes(';Casi nuevo;Bueno;25,50;"firmado;\nen 1987";url'));
  assert.ok(csv.includes("B;;2000;;;;Colección;;;;;;url"));
});
