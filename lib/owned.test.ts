import { test } from "node:test";
import assert from "node:assert/strict";
import { addsSomething, alreadyIn, asksFirst, seenFrom, findOwned, indexOwned, ownedLine, ownedTitle, type Candidate } from "./owned";
import type { Collection } from "./collections";
import type { Vinyl } from "./types";

let n = 0;
const mine = (artist: string, title: string, extra: Partial<Vinyl> = {}): Vinyl =>
  ({ id: `v${++n}`, artist, title, year: 1977, country: "Spain", discogsId: 1000 + n, tracklist: [], ...extra }) as unknown as Vinyl;
const list = (kind: Collection["kind"], vs: Vinyl[], extra: Partial<Collection> = {}): Collection => ({
  id: `l-${kind}`,
  name: kind === "collection" ? "Mi Colección" : kind === "wishlist" ? "Lista de deseos" : "Verano",
  kind,
  vinylIds: vs.map((v) => v.id),
  ...extra,
});
const ask = (v: Vinyl, title: string, extra: Partial<Candidate> = {}) =>
  findOwned({ id: 1, title, ...extra }, indexOwned([list("collection", [v])], [v]));
const level = (v: Vinyl, title: string, extra?: Partial<Candidate>) => ask(v, title, extra)?.level ?? null;

test("la misma edición, y otra edición del mismo disco", () => {
  const v = mine("Fleetwood Mac", "Rumours");
  assert.equal(level(v, "Fleetwood Mac - Rumours", { id: v.discogsId! }), "same");
  const m = ask(v, "Fleetwood Mac - Rumours")!;
  assert.equal(m.level, "edition");
  assert.equal(ownedLine(m), "Tienes otra edición: 1977, España");
});

test("lo que solo dice qué edición es no cuenta", () => {
  const v = mine("Fleetwood Mac", "Rumours");
  for (const t of [
    "Rumours (Remastered)",
    "Rumours (2011 Remaster)",
    "Rumours (35th Anniversary Edition)",
    "Rumours (Super Deluxe Edition)",
    "Rumours - Deluxe Edition",
    "Rumours Deluxe Edition",
    "Rumours [180g Vinyl]",
  ])
    assert.equal(level(v, `Fleetwood Mac - ${t}`), "edition", t);
  assert.equal(level(mine("Fleetwood Mac", "Rumours (Remastered)"), "Fleetwood Mac - Rumours"), "edition");
});

test("acentos, mayúsculas, apóstrofos, «the» y los números del catálogo", () => {
  assert.equal(level(mine("Rosalía", "El Mal Querer"), "ROSALIA - El mal querer"), "edition");
  assert.equal(level(mine("Bad Bunny", "Debí Tirar Más Fotos"), "Bad Bunny - DeBÍ TiRAR MáS FOToS"), "edition");
  assert.equal(level(mine("The Beatles", "Sgt. Pepper's Lonely Hearts Club Band"), "Beatles, The - Sgt Peppers Lonely Hearts Club Band"), "edition");
  assert.equal(level(mine("Nirvana", "Nevermind"), "Nirvana (2) - Nevermind"), "edition");
  assert.equal(level(mine("Prince", "Purple Rain"), "Prince* - Purple Rain"), "edition");
  assert.equal(level(mine("Simon & Garfunkel", "Bookends"), "Simon And Garfunkel - Bookends"), "edition");
});

test("un directo no es el de estudio, ni al revés", () => {
  const studio = mine("Fleetwood Mac", "Rumours");
  assert.equal(level(studio, "Fleetwood Mac - Rumours Live"), null);
  assert.equal(level(studio, "Fleetwood Mac - Rumours (Live)"), null);
  assert.equal(level(mine("Héroes Del Silencio", "Senda 91 (En Directo)"), "Héroes Del Silencio - Senda 91"), null);
  assert.equal(level(mine("Guru Josh", "Infinity (The Remix)"), "Guru Josh - Infinity"), null);
  // y el mismo directo sí es el mismo
  assert.equal(level(mine("Extremoduro", "Iros Todos A Tomar Por Culo (En Directo)"), "Extremoduro - Iros todos a tomar por culo (en directo)"), "edition");
});

test("recopilatorios: del mismo artista, puede; de otro, no", () => {
  const v = mine("Queen", "Greatest Hits");
  assert.equal(level(v, "Queen - Greatest Hits"), "maybe");
  assert.equal(ownedLine(ask(v, "Queen - Greatest Hits")!), "Puede que ya lo tengas: 1977, España");
  assert.equal(level(v, "ABBA - Greatest Hits"), null);
  assert.equal(level(v, "Queen - Greatest Hits II"), null);
  assert.equal(level(mine("Billie Eilish", "Live"), "Hans Zimmer - Live"), null);
  assert.equal(level(mine("Various", "Greatest Hits"), "Queen - Greatest Hits"), null);
});

test("los volúmenes son discos distintos", () => {
  const v = mine("Various", "Guardians Of The Galaxy Awesome Mix Vol. 1");
  assert.equal(level(v, "Various - Guardians Of The Galaxy Awesome Mix Vol. 2"), null);
  assert.equal(level(v, "Various - Guardians Of The Galaxy Awesome Mix Vol. 1"), "edition");
  assert.equal(level(mine("Hans Zimmer", "Dune: Part Two (Original Motion Picture Soundtrack)"), "Hans Zimmer - Dune (Original Motion Picture Soundtrack)"), null);
});

test("bandas sonoras: el paréntesis no cambia el disco, otra firma lo deja en duda", () => {
  const v = mine("Various", "Pulp Fiction (Music From The Motion Picture)");
  assert.equal(level(v, "Various - Pulp Fiction: Music From The Motion Picture"), "edition");
  assert.equal(level(mine("John Williams", "Jaws (Original Soundtrack)"), "Various - Jaws"), "maybe");
});

test("homónimo de su artista, single de un LP y artista a medias: puede", () => {
  assert.equal(level(mine("Fleetwood Mac", "Fleetwood Mac"), "Fleetwood Mac - Fleetwood Mac"), "maybe");
  const lp = mine("Eagles", "Hotel California", { tracklist: Array(9).fill({ position: "", title: "x", duration: "" }) });
  assert.equal(level(lp, "Eagles - Hotel California", { format: ["Vinyl", '7"', "Single"] }), "maybe");
  assert.equal(level(lp, "Eagles - Hotel California", { format: ["Vinyl", "LP", "Album"] }), "edition");
  assert.equal(level(mine("Bob Marley", "Exodus"), "Bob Marley & The Wailers - Exodus"), "maybe");
});

test("otro artista con el mismo título no es nada", () => {
  assert.equal(level(mine("Elton John", "Diamonds"), "Rihanna - Diamonds"), null);
});

test("un paréntesis distinto en cada uno son dos discos", () => {
  assert.equal(level(mine("Weezer", "Weezer (Blue Album)"), "Weezer - Weezer (Green Album)"), null);
});

test("otros alfabetos y títulos sin letras", () => {
  assert.equal(level(mine("坂本龍一", "音楽図鑑"), "坂本龍一 - 千のナイフ"), null);
  assert.equal(level(mine("坂本龍一", "音楽図鑑"), "坂本龍一 - 音楽図鑑"), "edition");
  assert.equal(level(mine("Sigur Rós", "( )"), "Sigur Rós - ( )"), "edition");
  assert.equal(level(mine("Sigur Rós", "( )"), "Sigur Rós - ?"), null);
  assert.equal(level(mine("Ryuichi Sakamoto", "Illustrated Musical Encyclopedia"), "Ryuichi Sakamoto - 音楽図鑑 = Illustrated Musical Encyclopedia"), "edition");
});

test("colección, rack y deseos se distinguen, y tenerlo manda", () => {
  const a = mine("Dire Straits", "Brothers In Arms");
  const b = mine("Dire Straits", "Brothers In Arms", { year: 1985 });
  const c = { id: 1, title: "Dire Straits - Brothers In Arms" };
  const wish = findOwned(c, indexOwned([list("wishlist", [a])], [a, b]))!;
  assert.equal(wish.place, "wishlist");
  assert.equal(ownedLine(wish), "Otra edición en tus deseos: 1977, España");
  const both = findOwned({ ...c, id: a.discogsId! }, indexOwned([list("wishlist", [a]), list("collection", [b])], [a, b]))!;
  assert.equal(both.place, "collection");
  assert.equal(both.vinyl.year, 1985);
  const rack = findOwned(c, indexOwned([list("custom", [a])], [a]))!;
  assert.equal(ownedLine(rack), "Otra edición en Verano: 1977, España");
});

test("el rack de otra persona no es tuyo, ni un disco que no está en ninguna lista", () => {
  const v = mine("Etta James", "At Last!");
  const c = { id: 1, title: "Etta James - At Last!" };
  const theirs = list("custom", [v], { sharedBy: { id: "x", username: "x", displayName: "X" } });
  assert.equal(findOwned(c, indexOwned([theirs], [v])), null);
  assert.equal(findOwned(c, indexOwned([list("collection", [])], [v])), null);
});

test("la obra entera no se confunde con una edición por el número", () => {
  const v = mine("Gorillaz", "Demon Days");
  const other = mine("Gorillaz", "Plastic Beach");
  assert.equal(level(other, "Gorillaz - Demon Days", { id: other.discogsId!, isMaster: true }), null);
  const m = ask(v, "Gorillaz - Demon Days", { isMaster: true })!;
  assert.equal(ownedLine(m, true), "Ya lo tienes: 1977, España");
});

test("sin año ni país, la frase no deja dos puntos colgando", () => {
  const v = mine("Eagles", "Desperado", { year: 0, country: "" });
  assert.equal(ownedLine(ask(v, "Eagles - Desperado")!), "Tienes otra edición");
});

test("el artista escrito de otra forma en la funda, siglas y dos grafías", () => {
  assert.equal(level(mine("Camarón De La Isla", "La Leyenda Del Tiempo"), "Camarón* - La Leyenda Del Tiempo"), "maybe");
  assert.equal(level(mine("Ella Fitzgerald", "Ella And Louis"), "Ella* And Louis* - Ella And Louis"), "maybe");
  assert.equal(level(mine("Bob Dylan", "Desire"), "Dylan* - Desire"), "maybe");
  assert.equal(level(mine("PJ Harvey", "Dry"), "P.J. Harvey* - Dry"), "edition");
  assert.equal(level(mine("Pink Floyd", "The Wall"), "Pink Floyd = ピンク・フロイド* - The Wall = ザ・ウォール"), "edition");
  assert.equal(level(mine("X", "Los Angeles"), "X - Los Angeles"), "edition");
  // la misma palabra corta, o un título que lleva cualquiera, no bastan
  assert.equal(level(mine("The Beatles", "Desire"), "Dylan* - Desire"), null);
  assert.equal(level(mine("Elton John", "Friends"), "John Williams* - Friends"), null);
  assert.equal(level(mine("Black Sabbath", "Paranoid"), "Black Uhuru* - Paranoid"), null);
  assert.equal(level(mine("Ludwig van Beethoven", "Symphony No. 9"), "Beethoven* - Symphony No. 9"), "maybe");
  assert.equal(level(mine("The Jimi Hendrix Experience", "Axis: Bold As Love"), "Jimi Hendrix - Axis: Bold As Love"), "maybe");
});

test("el mismo título escrito de otra manera", () => {
  assert.equal(level(mine("Pink Floyd", "The Dark Side Of The Moon"), "Pink Floyd - Dark Side Of The Moon"), "edition");
  assert.equal(level(mine("Queen", "A Night At The Opera"), "Queen - Night At The Opera"), "edition");
  assert.equal(level(mine("Traveling Wilburys", "Vol. 1"), "Traveling Wilburys - Volume One"), "edition");
  assert.equal(level(mine("Traveling Wilburys", "Vol. 1"), "Traveling Wilburys - Vol. 3"), null);
  assert.equal(level(mine("Bruce Springsteen", "Born In The U.S.A."), "Bruce Springsteen - Born In The USA"), "edition");
  assert.equal(level(mine("John Lennon", "Rock 'N' Roll"), "John Lennon - Rock And Roll"), "edition");
  assert.equal(level(mine("Hans Zimmer", "Dune: Part Two"), "Hans Zimmer - Dune: Part 2"), "edition");
});

test("títulos que llevan muchos discos distintos: solo «puede»", () => {
  assert.equal(level(mine("Wolfgang Amadeus Mozart", "Requiem"), "Wolfgang Amadeus Mozart - Requiem"), "maybe");
  assert.equal(level(mine("Ludwig van Beethoven", "Symphony No. 9"), "Ludwig van Beethoven - Symphony No. 9"), "maybe");
  assert.equal(level(mine("Nino Bravo", "Lo Mejor De Nino Bravo"), "Nino Bravo - Lo Mejor De Nino Bravo"), "maybe");
  assert.equal(level(mine("Raphael", "20 Grandes Éxitos"), "Raphael - 20 Grandes Éxitos"), "maybe");
  assert.equal(level(mine("Various", "Boleros"), "Various - Boleros"), "maybe");
  assert.equal(level(mine("Various", "Canciones De Navidad"), "Various - Canciones De Navidad"), "maybe");
  assert.equal(level(mine("The Cult", "The Cult"), "The Cult - The Cult"), "maybe");
  assert.equal(level(mine("Eagles", "Hotel California"), "Eagles - Hotel California", { format: ['7"', "Single"] }), "maybe");
});

test("cuándo se pregunta, y cuándo no hay nada que añadir", () => {
  const v = mine("Fleetwood Mac", "Rumours");
  const collection = list("collection", [v]);
  const wishes = list("wishlist", []);
  const rack = list("custom", []);
  const same = findOwned({ id: v.discogsId!, title: "Fleetwood Mac - Rumours" }, indexOwned([collection], [v]));
  const other = findOwned({ id: 1, title: "Fleetwood Mac - Rumours" }, indexOwned([collection], [v]))!;
  assert.ok(asksFirst(same, wishes.id));
  // a deseos, la misma edición saldría de la colección
  assert.equal(addsSomething(same, wishes), false);
  assert.equal(addsSomething(same, collection), false);
  assert.equal(addsSomething(same, rack), true);
  assert.equal(addsSomething(other, wishes), true);

  const wished = findOwned({ id: 1, title: "Fleetwood Mac - Rumours" }, indexOwned([list("wishlist", [v])], [v]));
  assert.equal(asksFirst(wished, collection.id), false);
  assert.ok(asksFirst(wished, "l-wishlist"));
  assert.equal(ownedTitle(wished), "Otra edición en tus deseos");
  assert.equal(asksFirst(null, collection.id), false);
});

test("un país desconocido no se dice", () => {
  const v = mine("Eagles", "Desperado", { year: 0, country: "Unknown" });
  assert.equal(ownedLine(ask(v, "Eagles - Desperado")!), "Tienes otra edición");
});

test("ya con el disco delante: ni repetirlo, ni sacarlo de la colección", () => {
  const v = mine("Fleetwood Mac", "Rumours");
  const collection = list("collection", [v]);
  const wishes = list("wishlist", []);
  const rack = list("custom", []);
  const all = [collection, wishes, rack];
  assert.equal(alreadyIn(v.id, wishes.id, all), collection);
  assert.equal(alreadyIn(v.id, collection.id, all), collection);
  assert.equal(alreadyIn(v.id, rack.id, all), null);
  assert.equal(alreadyIn("otro", wishes.id, all), null);
  // de deseos a la colección es lo normal: lo has comprado
  assert.equal(alreadyIn(v.id, collection.id, [list("collection", []), list("wishlist", [v])]), null);
});

test("si ya está en el rack de destino, se nombra ese", () => {
  const v = mine("Fleetwood Mac", "Rumours");
  const rack = list("custom", [v]);
  const m = findOwned({ id: v.discogsId!, title: "Fleetwood Mac - Rumours" }, indexOwned([list("collection", [v]), rack], [v]));
  assert.equal(ownedLine(m!), "Ya está en Mi Colección");
  assert.equal(ownedLine(seenFrom(m, rack)!), "Ya está en Verano");
});
