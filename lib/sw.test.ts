import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const SITE = "https://rackr.test";

/** `public/sw.js` de verdad, con la caché y la red de mentira */
function worker(saved: string[] = []) {
  const on: Record<string, (e: unknown) => void> = {};
  const store = new Map([["rackr-pages-v1", new Map(saved.map((p) => [SITE + p, "guardada"]))]]);
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const c = store.get(name)!;
    return {
      keys: async () => [...c.keys()].map((url) => ({ url })),
      match: async (r: { url: string }) => c.get(r.url),
      put: async (r: { url: string }) => void c.set(r.url, "guardada"),
      delete: async (r: { url: string }) => c.delete(r.url),
    };
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    caches: { open, keys: async () => [...store.keys()], delete: async (k: string) => store.delete(k) },
    fetch: async () => ({ status: 200, type: "basic", clone: () => "guardada" }),
    self: {
      location: new URL(SITE),
      clients: { claim: async () => {} },
      skipWaiting: () => {},
      addEventListener: (type: string, fn: (e: unknown) => void) => (on[type] = fn),
    },
  });
  return {
    /** si el worker se encarga, o lo deja en manos del navegador */
    visit: async (path: string) => {
      let reply: Promise<unknown> | null = null;
      const request = { method: "GET", url: SITE + path, mode: "navigate" };
      on.fetch({ request, respondWith: (r: Promise<unknown>) => (reply = r) });
      await reply;
      return reply !== null;
    },
    activate: async () => {
      let work: Promise<unknown> | undefined;
      on.activate({ waitUntil: (w: Promise<unknown>) => (work = w) });
      await work;
    },
    saved: () => [...store.values()].flatMap((c) => [...c.keys()]).map((u) => u.slice(SITE.length)),
  };
}

test("el panel va siempre a la red y no se guarda", async () => {
  const sw = worker();
  for (const p of ["/admin", "/admin/", "/admin?x=1", "/admin/mensajes", "/admin/u/vera", "/%61dmin/mensajes", "/admin/foto.png"])
    assert.equal(await sw.visit(p), false, p);
  assert.deepEqual(sw.saved(), []);
});

test("lo que solo se le parece se guarda como siempre", async () => {
  const sw = worker();
  const pages = ["/coleccion", "/administrar", "/u/admin", "/admin-2"];
  for (const p of pages) assert.equal(await sw.visit(p), true, p);
  assert.deepEqual(sw.saved(), pages);
});

test("al activarse borra lo guardado del panel y deja lo demás", async () => {
  const sw = worker(["/admin", "/admin/mensajes?p=2", "/coleccion", "/u/admin"]);
  await sw.activate();
  assert.deepEqual(sw.saved(), ["/coleccion", "/u/admin"]);
});
