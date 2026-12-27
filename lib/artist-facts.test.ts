import assert from "node:assert/strict";
import test from "node:test";
import { artistFacts, styleLabel } from "./artist-facts";

const m = (title: string, have: number, want: number, style: string[] = ["Alt-Pop"]) => ({
  title,
  year: "2020",
  style,
  community: { have, want },
});

test("el número del catálogo separa a los homónimos", () => {
  const f = artistFacts({ name: "Rosalía (3)" }, [
    m("Rosalía - Copla", 90000, 90000, ["Copla"]),
    m("Rosalía (3) - Motomami", 26341, 100),
    m("Rosalía (3) - Lux", 25892, 6000),
  ]);
  assert.equal(f.mostHad?.title, "Motomami");
  assert.equal(f.mostWanted?.title, "Lux");
  assert.deepEqual(f.styles, ["alt-pop"]);
});

test("el más buscado se calla si es el mismo, y con pocos datos no hay «el más»", () => {
  assert.equal(artistFacts({ name: "A" }, [m("A - Uno", 100, 100), m("A - Dos", 60, 60)]).mostWanted, null);
  assert.equal(artistFacts({ name: "A" }, [m("A - Uno", 9, 9), m("A - Dos", 6, 6)]).mostHad, null);
  assert.equal(artistFacts({}, [m("A - Uno", 100, 100)]).mostHad, null);
});

test("los miembros: los que siguen, o todos; con número, sin página", () => {
  const members = [{ name: "Damon Albarn", active: true }, { name: "Mike Smith (3)", active: true }, { name: "Ex", active: false }];
  assert.deepEqual(artistFacts({ name: "G", members }, []).members, [
    { name: "Damon Albarn", page: true },
    { name: "Mike Smith", page: false },
  ]);
  assert.equal(artistFacts({ name: "G", members: [{ name: "Ex", active: false }] }, []).members.length, 1);
});

test("los estilos, en castellano cuando lo tienen", () => {
  assert.equal(styleLabel("Alternative Rock"), "rock alternativo");
  assert.equal(styleLabel("UK Garage"), "UK garage");
});

test("del primer álbum al último, solo con todo delante", () => {
  const a = (title: string, year: string, format: string[]) => ({ ...m(`A - ${title}`, 100, 1), year, format });
  const rows = [a("Dos", "2015", ["Vinyl", "LP", "Album"]), a("Uno", "2010", ["Vinyl", "LP", "Album"]), a("Suelto", "2008", ["Vinyl", '7"', "Single"])];
  assert.deepEqual(artistFacts({ name: "A" }, rows, true).albums, {
    count: 2,
    first: { title: "Uno", year: 2010 },
    last: { title: "Dos", year: 2015 },
  });
  assert.equal(artistFacts({ name: "A" }, rows).albums, null);
  assert.equal(artistFacts({ name: "A" }, [...rows, a("Raro", "2001", [])], true).albums, null);
});
