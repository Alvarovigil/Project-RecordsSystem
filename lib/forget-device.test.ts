import assert from "node:assert/strict";
import { test } from "node:test";
import { forgetDevice } from "@/lib/forget-device";

const store = (items: Record<string, string>) => {
  const m = new Map(Object.entries(items));
  return {
    m,
    api: {
      get length() {
        return m.size;
      },
      key: (i: number) => [...m.keys()][i] ?? null,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    },
  };
};

test("al salir se borran páginas, búsquedas y camino, y se queda lo del aparato", async () => {
  const local = store({ "vinilos.recent-searches.v1": '["nick drake"]', "rackr.view": "grid" });
  const session = store({ "rackr.nav.v1": '["/coleccion"]' });
  const cached = new Set(["rackr-pages-v1", "rackr-covers-v1"]);
  const g = globalThis as Record<string, unknown>;
  Object.assign(g, {
    window: g,
    localStorage: local.api,
    sessionStorage: session.api,
    caches: { keys: async () => [...cached], delete: async (k: string) => cached.delete(k) },
  });

  await forgetDevice();

  assert.deepEqual([...local.m.keys()], ["rackr.view"]);
  assert.equal(session.m.size, 0);
  assert.deepEqual([...cached], ["rackr-covers-v1"]);
});

test("sin caché de páginas, salir no falla", async () => {
  delete (globalThis as Record<string, unknown>).caches;
  await forgetDevice();
});
