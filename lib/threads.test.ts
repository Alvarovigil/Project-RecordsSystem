import assert from "node:assert/strict";
import test from "node:test";
import { albumKey, weave, type HeldRack } from "./threads";
import type { Vinyl } from "./types";

const v = (artist: string, title: string, id = `${artist}-${title}`): Vinyl => ({
  id, title, artist, year: 2000, genre: "", label: "", country: "", palette: [], discogsId: null,
  cover: null, previewUrl: null, tracklist: [],
});
const rack = (id: string, ownerId: string, kind: HeldRack["kind"], records: Vinyl[], saves = 0): HeldRack => ({
  id, ownerId, kind, records, saves, likes: 0,
  title: id, slug: id, description: "", visibility: "public", sortBy: "custom",
  position: 0, itemCount: records.length, updatedAt: "2026-01-01",
  owner: { id: ownerId, username: ownerId, displayName: ownerId, avatarUrl: null },
});
const blonde = v("Frank Ocean", "Blonde");

test("dos ediciones del mismo álbum son el mismo disco", () => {
  assert.equal(albumKey(v("Tycho (2)", "Dive")), albumKey(v("Tycho", "DIVE")));
  assert.equal(albumKey(v("Beyoncé", "Cowboy Carter")), albumKey(v("Beyonce", "Cowboy  Carter")));
  assert.notEqual(albumKey(v("村八分", "ライブ")), albumKey(v("村八分", "草臥れて")));
});

test("la gente que sigues va delante y lo tuyo no cuenta", () => {
  const t = weave(
    blonde,
    [rack("a", "ana", "custom", [blonde], 90), rack("b", "bea", "custom", [blonde]), rack("m", "yo", "custom", [blonde])],
    new Set(["bea"]),
    "yo",
  );
  assert.deepEqual(t.racks.map((r) => r.id), ["b", "a"]);
  assert.deepEqual(t.people.map((p) => p.id), ["bea", "ana"]);
});

test("una persona sale una vez, y desearlo no es tenerlo", () => {
  const t = weave(
    blonde,
    [rack("d", "ana", "wishlist", [blonde]), rack("c", "ana", "collection", [blonde]), rack("w", "leo", "wishlist", [blonde])],
    new Set(),
  );
  assert.deepEqual(t.people.map((p) => p.id), ["ana"]);
  assert.deepEqual(t.racks, []);
});

test("una colección dice quién lo tiene, pero no es un rack", () => {
  const t = weave(
    blonde,
    [rack("c", "ana", "collection", [blonde], 90), rack("r", "ana", "custom", [blonde]), rack("k", "leo", "collection", [blonde])],
    new Set(),
  );
  assert.deepEqual(t.racks.map((r) => r.id), ["r"]);
  assert.deepEqual(t.people.map((p) => p.id), ["ana", "leo"]);
});
