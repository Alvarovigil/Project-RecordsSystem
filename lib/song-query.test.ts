import test from "node:test";
import assert from "node:assert/strict";
import { mainArtist, songQuery } from "./song-query";

const q = (artist: string, album: string | null, title = "Canción") =>
  songQuery({ artist, album, title } as Parameters<typeof songQuery>[0]);

test("artista y álbum, como los titula el catálogo", () => {
  assert.equal(q("Fleetwood Mac", "Rumours"), "Fleetwood Mac Rumours");
});

test("fuera lo que solo dicen las tiendas digitales", () => {
  assert.equal(q("Fleetwood Mac", "Rumours (2004 Remaster)"), "Fleetwood Mac Rumours");
  assert.equal(q("Nirvana", "Nevermind (30th Anniversary Super Deluxe)"), "Nirvana Nevermind");
  assert.equal(q("Pink Floyd", "The Wall [Remastered]"), "Pink Floyd The Wall");
  assert.equal(q("ROSALÍA", "DESPECHÁ - Single"), "ROSALÍA DESPECHÁ");
  assert.equal(q("Queen", "Jazz - 2011 Remaster"), "Queen Jazz");
  assert.equal(q("Fleetwood Mac", "Rumours - Super Deluxe - 2013 Remaster"), "Fleetwood Mac Rumours");
  assert.equal(q("The Cure", "Disintegration (Deluxe Edition [Remastered])"), "The Cure Disintegration");
  assert.equal(q("The Beatles", "Abbey Road (2019 Mix)"), "The Beatles Abbey Road");
});

test("lo que es del título se queda", () => {
  assert.equal(q("Oasis", "(What's the Story) Morning Glory?"), "Oasis (What's the Story) Morning Glory?");
  assert.equal(q("Weezer", "Weezer (Blue Album)"), "Weezer Weezer (Blue Album)");
  assert.equal(q("Taylor Swift", "Red (Taylor's Version)"), "Taylor Swift Red (Taylor's Version)");
  assert.equal(q("Taylor Swift", "1989 (Taylor’s Version) [Deluxe]"), "Taylor Swift 1989 (Taylor’s Version)");
  assert.equal(q("Jay-Z", "The Blueprint"), "Jay-Z The Blueprint");
});

test("sin álbum, la canción", () => {
  assert.equal(q("Los Bravos", null, "Black Is Black - Mono"), "Los Bravos Black Is Black");
  assert.equal(q("Los Bravos", "", "Black Is Black"), "Los Bravos Black Is Black");
});

test("el artista, sin invitados", () => {
  assert.equal(mainArtist("Dua Lipa feat. DaBaby"), "Dua Lipa");
  assert.equal(mainArtist("Santana (feat. Rob Thomas)"), "Santana");
  assert.equal(mainArtist("Simon & Garfunkel"), "Simon & Garfunkel");
  assert.equal(mainArtist("Earth, Wind & Fire"), "Earth, Wind & Fire");
});
