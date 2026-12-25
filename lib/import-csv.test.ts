import { test } from "node:test";
import assert from "node:assert/strict";
import { IMPORT_MAX, parseCollectionCsv, readCollectionFile } from "./import-csv";

const HEAD =
  "Catalog#,Artist,Title,Label,Format,Rating,Released,release_id,CollectionFolder,Date Added,Collection Media Condition,Collection Notes";
const row = (id: string, format = '"LP, Album"', title = "Disco") =>
  `X-1,Alguien,${title},Sello,${format},5,1977,${id},Uncategorized,2020-01-01,Near Mint (NM or M-),"nota, privada"`;

test("de una colección salen los números, sin repetir y en orden", () => {
  const r = parseCollectionCsv([HEAD, row("30"), row("10"), row("30"), ""].join("\n"));
  assert.deepEqual(r, { ok: true, target: "collection", ids: [30, 10], notVinyl: 0, skipped: 1 });
});

test("ni notas ni precios salen del archivo", () => {
  assert.ok(!JSON.stringify(parseCollectionCsv([HEAD, row("1")].join("\n"))).includes("privada"));
});

test("los que no son vinilos se cuentan y no se traen", () => {
  const r = parseCollectionCsv(
    [HEAD, row("1", '"CD, Album"'), row("2", '"7"", Single"'), row("3", "2xLP"), row("4", "Cass"), row("5", "")].join("\n"),
  );
  assert.ok(r.ok);
  assert.deepEqual(r.ids, [2, 3, 5]);
  assert.equal(r.notVinyl, 2);
});

test("unos deseos no se confunden con una colección: se pregunta", () => {
  const r = parseCollectionCsv("Catalog#,Artist,Title,Label,Format,Rating,Released,release_id,Notes\nX,A,B,S,LP,,1999,7,");
  assert.ok(r.ok);
  assert.equal(r.target, null);
});

test("vuelto a guardar en Excel: punto y coma, BOM, saltos dentro de comillas", () => {
  const r = parseCollectionCsv('\uFEFFArtist;Title;release_id;Notes\r\nA;"Uno; dos";5;"a\r\nb"\r\nB;C;6;\r\n');
  assert.ok(r.ok);
  assert.deepEqual(r.ids, [5, 6]);
});

test("un archivo que no es, vacío o demasiado grande lo dice", () => {
  assert.ok(!parseCollectionCsv("").ok);
  assert.ok(!parseCollectionCsv("Artista;Título\nA;B").ok);
  assert.ok(!parseCollectionCsv(HEAD).ok);
  const r = parseCollectionCsv(["release_id", ...Array.from({ length: IMPORT_MAX + 1 }, (_, i) => i + 1)].join("\n"));
  assert.ok(!r.ok && r.error.includes("Pártelo"));
});

test("números que no lo son no pasan", () => {
  const r = parseCollectionCsv("release_id\n1\n-2\n3.5\n4e3\nx\n99999999999999");
  assert.ok(r.ok);
  assert.deepEqual(r.ids, [1]);
  assert.equal(r.skipped, 5);
});

test("un archivo que no está en UTF-8 también se lee", async () => {
  const bytes = Buffer.from("Artist,release_id\nMaría,9\n", "latin1");
  const r = await readCollectionFile(new Blob([bytes]));
  assert.ok(r.ok);
  assert.deepEqual(r.ids, [9]);
});

test("unas comillas sin cerrar no se tragan el resto del archivo", () => {
  const lines = Array.from({ length: 100 }, (_, i) => row(String(i + 1)));
  lines[2] = 'X-1,Alguien,"Disco,Sello,LP,5,1977,3,Uncategorized,2020-01-01,,';
  const r = parseCollectionCsv([HEAD, ...lines].join("\n"));
  assert.ok(r.ok);
  assert.equal(r.ids.length, 99);
  assert.equal(r.skipped, 1);
});

test("«sep=», líneas en blanco delante y UTF-16", async () => {
  for (const start of ["sep=;\r\n", "\n\n", "\uFEFFsep=;\n"]) {
    const r = parseCollectionCsv(`${start}Artist;release_id\nA;5\n`);
    assert.ok(r.ok, JSON.stringify(start));
    assert.deepEqual(r.ids, [5]);
  }
  for (const bom of ["", "\uFEFF"]) {
    const r = await readCollectionFile(new Blob([Buffer.from(`${bom}Artist\trelease_id\nA\t5\n`, "utf16le")]));
    assert.ok(r.ok);
    assert.deepEqual(r.ids, [5]);
  }
});

test("un formato que no se sabe pasa: lo dirá su ficha", () => {
  const r = parseCollectionCsv([HEAD, row("1", "EP"), row("2", '"Box, Comp"'), row("3", '"11"", Lathe"'), row("4", '"2xCD, EP"')].join("\n"));
  assert.ok(r.ok);
  assert.deepEqual(r.ids, [1, 2, 3]);
});
