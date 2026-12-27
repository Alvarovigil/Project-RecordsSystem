import test from "node:test";
import assert from "node:assert/strict";
import { plain, tell, tellArtist, tellPerson, together, voice, type ArtistSaid, type PersonFacts } from "./telling";

const person: PersonFacts = {
  mine: false,
  records: 15,
  racks: 2,
  genres: ["Rock"],
  artists: [{ name: "Rosalía", count: 2 }],
  shared: { title: "Where Do We Go?", count: 1 },
};
const artist: ArtistSaid = {
  visitor: false,
  styles: ["rock psicodélico"],
  mostHad: { title: "Currents", year: 2015, have: 104321 },
  mostWanted: null,
  alsoHad: { title: "Lonerism", year: 2012 },
  albums: { count: 5, first: { title: "Innerspeaker", year: 2010 }, last: { title: "Deadbeat", year: 2025 } },
  owned: 2,
  total: 39,
  cut: false,
};
const days = Array.from({ length: 60 }, (_, i) => 20_000 + i);

test("la misma persona, el mismo día, se cuenta igual; otro día, de otra manera", () => {
  const on = (d: number) => plain(tellPerson(person, voice("vera", d)));
  assert.equal(on(1), on(1));
  assert.notEqual(on(1), on(2));
});

test("cambia la forma y no la información de una persona", () => {
  for (const d of days) {
    const s = plain(tellPerson(person, voice("vera", d)));
    for (const fact of ["15 discos", "2 racks", "rock", "Rosalía", "2 discos", "Where Do We Go?"]) assert.ok(s.includes(fact), s);
  }
});

test("de un artista cambia también lo que se cuenta", () => {
  const all = days.map((d) => plain(tellArtist(artist, voice("tame impala", d)))).join("\n");
  for (const fact of ["Innerspeaker", "Lonerism", "más de 100.000", "de 2015"]) assert.ok(all.includes(fact), fact);
});

test("ninguna frase se queda con huecos ni con la puntuación rota", () => {
  const people = [
    person,
    { ...person, mine: true, shared: null },
    { ...person, records: 0, racks: 0, genres: [], artists: [], shared: null },
    { ...person, genres: ["Rock", "Funk y soul"], artists: [{ name: "A", count: 3 }, { name: "B", count: 3 }], shared: { title: "Ok", count: 4 } },
  ];
  const artists: ArtistSaid[] = [
    artist,
    { ...artist, owned: 0 },
    { ...artist, owned: 0, visitor: true, cut: true, mostWanted: { title: "What's Going On?", year: 1971 } },
    { ...artist, styles: [], mostHad: null, alsoHad: null, albums: null, owned: 1, total: 1 },
    { ...artist, owned: 38 },
  ];
  for (const d of days) {
    const said = [
      ...people.map((p) => plain(tellPerson(p, voice("x", d)))),
      ...artists.map((a) => plain(tellArtist(a, voice("x", d)))),
    ];
    for (const s of said) {
      assert.ok(s.length > 0);
      assert.doesNotMatch(s, /[{}]|undefined|null|NaN|\s{2}|\?\.|\.\.|\s[.,;:]/, s);
      assert.match(s, /[.?!…]$/, s);
    }
  }
});

test("las uniones suenan a castellano", () => {
  assert.equal(together(["rock", "jazz"]), "rock y jazz");
  assert.equal(together(["pop", "indie rock"]), "pop e indie rock");
  assert.equal(together(["jazz", "hip hop"]), "jazz y hip hop");
  assert.equal(together(["rock", "funk y soul"]), "rock, funk y soul");
  assert.equal(plain(tell("Coincidís en {a}.", { a: "Help!" })), "Coincidís en Help!");
});
