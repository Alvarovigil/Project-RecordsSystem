/** Subir lo guardado sin cuenta: si se corta, repetir lo termina. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { LibraryRepository } from "./data/types";
import { migrateLocalLibrary } from "./migrate";

const box = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
  },
});

test("una subida cortada a medias se termina al repetirla, sin racks repetidos", async () => {
  const disc = (n: number) => ({ id: `d-${n}`, title: `D${n}`, artist: "A", palette: ["#000"], tracklist: [] });
  box.set("vinilos.releases.v1", JSON.stringify([disc(1), disc(2)]));
  const { loadCollections, saveCollections } = await import("./collections");
  const base = loadCollections(["d-1", "d-2"]);
  const rack = (id: string, name: string, vinylIds: string[]) => ({ ...base[0], id, name, vinylIds });
  saveCollections([...base, rack("r1", "Jazz", ["d-1", "d-2"]), rack("r2", "Jazz!", ["d-2"])]);

  const lists = [
    { id: "col", kind: "collection", title: "Mi Colección" },
    { id: "des", kind: "wishlist", title: "Deseos" },
  ];
  const items: Record<string, Set<string>> = { col: new Set(), des: new Set() };
  let cut = true;
  const target = {
    upsertRelease: async (v: unknown) => v,
    listLists: async () => [...lists],
    createList: async ({ title }: { title: string }) => {
      const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
      if (items[id]) throw new Error("23505");
      items[id] = new Set();
      const l = { id, kind: "custom", title };
      lists.push(l);
      return l;
    },
    addToList: async (l: string, v: string) => {
      if (cut && l === "jazz" && v === "d-2") throw new TypeError("Failed to fetch");
      items[l].add(v);
    },
    setCopy: async () => {},
  } as unknown as LibraryRepository;

  const seen: string[] = [];
  await assert.rejects(migrateLocalLibrary(target));
  cut = false;
  assert.ok(await migrateLocalLibrary(target, (a, b) => seen.push(`${a}/${b}`)));
  assert.deepEqual(seen, ["1/2", "2/2"]);
  const custom = lists.filter((l) => l.kind === "custom");
  assert.equal(custom.length, 2);
  assert.deepEqual(custom.map((l) => [...items[l.id]]), [["d-1", "d-2"], ["d-2"]]);
});

test("lo que no querías enseñar sube sin enseñarse", async () => {
  box.clear();
  const disc = { id: "d-1", title: "D1", artist: "A", palette: ["#000"], tracklist: [] };
  box.set("vinilos.releases.v1", JSON.stringify([disc]));
  const { createLocalRepository } = await import("./data/local");
  const here = createLocalRepository();
  const secret = await here.createList({ title: "Secreto", visibility: "private" });
  assert.equal(secret.visibility, "private");
  const own = (await here.listLists()).find((l) => l.kind === "collection")!;
  await here.setListVisibility(own.id, "private");

  const log: string[] = [];
  const target = {
    upsertRelease: async (v: unknown) => v,
    listLists: async () => [
      { id: "col", kind: "collection", title: "Mi Colección", visibility: "public" },
      { id: "des", kind: "wishlist", title: "Deseos", visibility: "private" },
    ],
    createList: async (l: { title: string; visibility?: string }) => {
      log.push(`crear ${l.title} ${l.visibility}`);
      return { id: l.title, kind: "custom", ...l };
    },
    setListVisibility: async (id: string, v: string) => void log.push(`${id} ${v}`),
    addToList: async (id: string) => void log.push(`meter en ${id}`),
    setCopy: async () => {},
  } as unknown as LibraryRepository;
  await migrateLocalLibrary(target);
  assert.ok(log.includes("crear Secreto private"));
  assert.ok(log.indexOf("col private") >= 0 && log.indexOf("col private") < log.indexOf("meter en col"));
  assert.ok(!log.some((l) => l.startsWith("des ")));
});
