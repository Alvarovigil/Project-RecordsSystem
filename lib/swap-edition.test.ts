/** Cambiar de edición no pierde nada, falle lo que falle por el camino. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Copy } from "./copy";
import type { Vinyl } from "./types";
import { swapEdition, undoSwapEdition, type Swap, type SwapRepo } from "./swap-edition";

const disc = (id: string) => ({ id, title: id }) as Vinyl;
const NOTE: Copy = { note: "Regalo de mi padre", media: "NM", sleeve: "VG", paid: 25 };

function shelf(over: { copies?: Record<string, Copy>; racks?: Record<string, string[]> } = {}) {
  const racks: Record<string, string[]> = over.racks ?? { col: ["vieja", "otro"], jazz: ["vieja"] };
  const copies: Record<string, Copy> = over.copies ?? { vieja: NOTE };
  let fails: (call: string) => boolean = () => false;
  const step = (call: string) => {
    if (fails(call)) throw new TypeError("Failed to fetch");
  };
  const repo: SwapRepo = {
    upsertRelease: async (v) => (step(`upsert ${v.id}`), v),
    addToList: async (l, id) => {
      step(`add ${l} ${id}`);
      if (!racks[l].includes(id)) racks[l].push(id);
    },
    removeFromList: async (l, id) => {
      step(`remove ${l} ${id}`);
      racks[l] = racks[l].filter((x) => x !== id);
    },
    deleteRelease: async (id) => {
      step(`delete ${id}`);
      for (const l of Object.keys(racks)) racks[l] = racks[l].filter((x) => x !== id);
    },
    listLists: async () =>
      Object.keys(racks).map((id) => ({ id, kind: id === "col" ? "collection" : "custom" })) as never,
    itemsOfLists: async () => structuredClone(racks),
    copyOf: async (id) => (step(`read ${id}`), copies[id] ?? null),
    setCopy: async (id, c) => {
      step(`copy ${id}`);
      if (c) copies[id] = c;
      else delete copies[id];
    },
  };
  return { repo, racks, copies, failOn: (f: (call: string) => boolean) => (fails = f) };
}

const swap: Swap = {
  old: disc("vieja"),
  next: disc("nueva"),
  targets: ["col", "jazz"],
  oldBefore: { inLibrary: true, lists: ["col", "jazz"] },
  nextBefore: { inLibrary: false, lists: [] },
};

test("la nueva ocupa el sitio de la vieja y se lleva tu copia", async () => {
  const s = shelf();
  await swapEdition(s.repo, swap);
  assert.deepEqual(s.racks, { col: ["otro", "nueva"], jazz: ["nueva"] });
  assert.deepEqual(s.copies, { nueva: NOTE });
});

for (const broken of [
  "read vieja",
  "upsert nueva",
  "add col nueva",
  "add jazz nueva",
  "read nueva",
  "copy nueva",
  "delete vieja",
]) {
  test(`si falla «${broken}», todo sigue como estaba y se avisa`, async () => {
    const s = shelf();
    let once = true;
    s.failOn((c) => c === broken && once && !(once = false));
    await assert.rejects(swapEdition(s.repo, swap));
    assert.deepEqual(s.racks, { col: ["vieja", "otro"], jazz: ["vieja"] });
    assert.deepEqual(s.copies, { vieja: NOTE });
  });
}

test("si se cae la red del todo, la vieja y su nota siguen ahí, y reintentar lo termina", async () => {
  const s = shelf();
  let down = false;
  s.failOn((c) => (down ||= c === "delete vieja"));
  await assert.rejects(swapEdition(s.repo, swap));
  assert.ok(s.racks.col.includes("vieja") && s.racks.jazz.includes("vieja"));
  assert.deepEqual(s.copies.vieja, NOTE);
  s.failOn(() => false);
  await swapEdition(s.repo, swap);
  assert.deepEqual(s.racks, { col: ["otro", "nueva"], jazz: ["nueva"] });
  // la de la vieja puede quedarse guardada: lo que no puede es faltar la nueva
  assert.deepEqual(s.copies.nueva, NOTE);
});

test("si la nueva ya tenía su nota, no se pierde ninguna de las dos", async () => {
  const mine = { ...NOTE, note: "La que compré en Berlín" };
  const s = shelf({ copies: { vieja: NOTE, nueva: mine }, racks: { col: ["vieja", "nueva"], jazz: ["vieja"] } });
  const both: Swap = { ...swap, nextBefore: { inLibrary: true, lists: ["col"] } };
  const done = await swapEdition(s.repo, both);
  assert.deepEqual(s.copies, { vieja: NOTE, nueva: mine });
  await undoSwapEdition(s.repo, both, done);
  assert.deepEqual(s.copies, { vieja: NOTE, nueva: mine });
  assert.deepEqual([...s.racks.col].sort(), ["nueva", "vieja"]);
  assert.deepEqual(s.racks.jazz, ["vieja"]);
});

test("deshacer lo deja todo como estaba", async () => {
  const s = shelf();
  const done = await swapEdition(s.repo, swap);
  await undoSwapEdition(s.repo, swap, done);
  assert.deepEqual([...s.racks.col].sort(), ["otro", "vieja"]);
  assert.deepEqual(s.racks.jazz, ["vieja"]);
  assert.deepEqual(s.copies, { vieja: NOTE });
});

test("si deshacer no puede devolver tu nota, la nueva no se borra", async () => {
  const s = shelf();
  const done = await swapEdition(s.repo, swap);
  s.failOn((c) => c === "copy vieja");
  await assert.rejects(undoSwapEdition(s.repo, swap, done));
  assert.ok(s.racks.jazz.includes("nueva"));
  assert.deepEqual(s.copies, { nueva: NOTE });
});

test("si se borra pero no llega la respuesta, el cambio está hecho y no faltan las dos", async () => {
  const s = shelf();
  const real = s.repo.deleteRelease;
  s.repo.deleteRelease = async (id) => {
    await real(id);
    throw new TypeError("Failed to fetch");
  };
  const done = await swapEdition(s.repo, swap);
  assert.deepEqual(done.movedCopy, NOTE);
  assert.deepEqual(s.racks, { col: ["otro", "nueva"], jazz: ["nueva"] });
  assert.deepEqual(s.copies, { nueva: NOTE });
});

test("si se borra y la red se va del todo, la nueva no se toca", async () => {
  const s = shelf();
  const real = s.repo.deleteRelease;
  s.repo.deleteRelease = async (id) => {
    await real(id);
    s.repo.itemsOfLists = async () => {
      throw new TypeError("Failed to fetch");
    };
    throw new TypeError("Failed to fetch");
  };
  await assert.rejects(swapEdition(s.repo, swap));
  assert.deepEqual(s.racks, { col: ["otro", "nueva"], jazz: ["nueva"] });
  assert.deepEqual(s.copies.nueva, NOTE);
});

test("si la nueva ya tenía su nota, se dice que la otra se ha quedado atrás", async () => {
  const mine: Copy = { ...NOTE, note: "La buena" };
  const s = shelf({ copies: { vieja: NOTE, nueva: mine } });
  assert.deepEqual(await swapEdition(s.repo, swap), { movedCopy: null, keptCopy: true });
  assert.deepEqual(s.copies, { vieja: NOTE, nueva: mine });
});

test("dos copias iguales: al fallar o al deshacer, cada edición conserva la suya", async () => {
  const both = () =>
    shelf({
      copies: { vieja: NOTE, nueva: { ...NOTE } },
      racks: { col: ["vieja", "nueva"], jazz: ["vieja"] },
    });
  const having = { ...swap, nextBefore: { inLibrary: true, lists: ["col"] } };

  const undone = both();
  await undoSwapEdition(undone.repo, having, await swapEdition(undone.repo, having));
  assert.deepEqual(undone.copies, { vieja: NOTE, nueva: NOTE });

  const broken = both();
  broken.failOn((c) => c === "delete vieja");
  await assert.rejects(swapEdition(broken.repo, having));
  assert.deepEqual(broken.copies, { vieja: NOTE, nueva: NOTE });
});
