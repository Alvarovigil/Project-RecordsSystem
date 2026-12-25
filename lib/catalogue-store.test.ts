/**
 * El catálogo es de todos y lo escribe el servidor.
 *
 * El mismo código tiene que servir antes y después de la migración que lo
 * cierra (0024): estas pruebas son los dos lados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSupabaseRepository } from "./data/supabase";
import { storeRelease } from "./catalogue-store";
import { fakeSupabase, uuid } from "./testing/fake-supabase";
import { CatalogueBusyError } from "./catalogue-busy";
import { patiently } from "./migrate";
import type { Vinyl } from "./types";

const ME = uuid(1);
const vinyl = (n: number, over: Partial<Vinyl> = {}): Vinyl => ({
  id: `fleetwood-mac-rumours-${n}`,
  discogsId: n,
  title: "Rumours",
  artist: "Fleetwood Mac",
  year: 1977,
  genre: "Rock",
  label: "",
  country: "",
  cover: null,
  previewUrl: null,
  palette: ["#000"],
  tracklist: [],
  ...over,
});
const row = (n: number) => ({ id: uuid(100 + n), slug: vinyl(n).id, discogs_id: n });

/** el servidor de la app, apuntando lo que se le pide */
async function withServer<T>(answer: (id: number) => Response | Promise<Response>, run: (asked: number[]) => Promise<T>) {
  const real = globalThis.fetch;
  const asked: number[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/discogs/release");
    const { releaseId } = JSON.parse(String(init.body));
    asked.push(releaseId);
    return answer(releaseId);
  }) as typeof fetch;
  try {
    return await run(asked);
  } finally {
    globalThis.fetch = real;
  }
}

test("antes de la migración: la app lo añade y no molesta al servidor", async () => {
  const db = fakeSupabase(ME, { releases: [] });
  await withServer(() => Response.error(), async (asked) => {
    await createSupabaseRepository(db.client).upsertRelease(vinyl(1));
    assert.deepEqual(asked, []);
    assert.equal(db.rows("releases").length, 1);
  });
});

test("después: si la base no deja, lo guarda el servidor", async () => {
  const db = fakeSupabase(ME, { releases: [] });
  db.readOnly.add("releases");
  await withServer(
    (n) => (db.rows("releases").push(row(n)), Response.json({ vinyl: vinyl(n) })),
    async (asked) => {
      await createSupabaseRepository(db.client).upsertRelease(vinyl(1));
      assert.deepEqual(asked, [1]);
    },
  );
});

test("después: si el servidor no lo guarda, se sabe", async () => {
  const db = fakeSupabase(ME, { releases: [] });
  db.readOnly.add("releases");
  const repo = createSupabaseRepository(db.client);
  await withServer(
    () => Response.json({ message: "El catálogo pide un respiro" }, { status: 429 }),
    () => assert.rejects(repo.upsertRelease(vinyl(1)), /respiro/),
  );
  await withServer(
    () => Response.json({ vinyl: vinyl(1) }),
    () => assert.rejects(repo.upsertRelease(vinyl(1)), /no está en el catálogo/),
  );
});

test("un disco que ya está no se vuelve a pedir, aunque le hayan cambiado el nombre", async () => {
  const db = fakeSupabase(ME, { releases: [row(1)] });
  await withServer(() => Response.error(), async (asked) => {
    await createSupabaseRepository(db.client).upsertRelease(vinyl(1, { id: "fleetwood-mac-rumours-remaster-1" }));
    assert.deepEqual(asked, []);
    assert.equal(db.rows("releases").length, 1);
  });
});

test("el servidor: guarda el nuevo, y del que ya está devuelve su dirección", async () => {
  const db = fakeSupabase(ME, { releases: [row(1)] });
  assert.equal((await storeRelease(db.client, ME, vinyl(1, { id: "otro-nombre-1" }))).id, vinyl(1).id);
  assert.equal(db.rows("releases").length, 1);
  await storeRelease(db.client, ME, vinyl(2));
  assert.equal(db.rows("releases")[1].created_by, ME);
});

test("el servidor: si no puede guardar, la ficha llega igual", async () => {
  const db = fakeSupabase(ME, { releases: [] });
  db.failOn((t, op) => t === "releases" && op === "insert");
  assert.deepEqual(await storeRelease(db.client, ME, vinyl(3)), vinyl(3));
});

test("subir una estantería grande: si el catálogo pide esperar, espera y sigue", async () => {
  const waits: number[] = [];
  let n = 0;
  const wait = async (s: number) => waits.push(s);
  const busy = async () => {
    if (++n < 3) throw new CatalogueBusyError("respiro", 20);
    return "subido";
  };
  assert.equal(await patiently(busy, wait), "subido");
  assert.deepEqual(waits, [21, 21]);
  await assert.rejects(patiently(async () => Promise.reject(new Error("otro")), wait), /otro/);
  assert.equal(waits.length, 2);
});
