import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { copy } from "@/lib/platform";

/** Un navegador de mentira, con lo justo: qué hay en el portapapeles y qué deja hacer. */
function browser(clipboard: unknown, classic: "copia" | "se niega" | "dice que sí y no copia") {
  let held = "";
  let listener: ((e: unknown) => void) | null = null;
  const nodes: object[] = [];
  const selected: object[] = [{ antes: true }];
  class Field {}
  const body = { appendChild: (n: object) => nodes.push(n) };
  const doc = {
    body,
    activeElement: null,
    getSelection: () => ({
      get rangeCount() {
        return selected.length;
      },
      getRangeAt: (i: number) => selected[i],
      removeAllRanges: () => selected.splice(0),
      addRange: (r: object) => selected.push(r),
    }),
    createElement: () => {
      const n = { style: {}, textContent: "", setAttribute() {}, remove: () => nodes.splice(nodes.indexOf(n), 1) };
      return n;
    },
    createRange: () => ({ selectNodeContents() {} }),
    addEventListener: (_: string, fn: (e: unknown) => void) => (listener = fn),
    removeEventListener: () => (listener = null),
    execCommand: () => {
      if (classic === "se niega") return false;
      if (classic === "copia")
        listener?.({
          clipboardData: { setData: (_: string, t: string) => (held = t) },
          preventDefault() {},
          stopImmediatePropagation() {},
        });
      return true;
    },
  };
  for (const [k, value] of Object.entries({
    navigator: { clipboard },
    document: doc,
    HTMLInputElement: Field,
    HTMLTextAreaElement: Field,
  }))
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  return { held: () => held, clean: () => nodes.length === 0 && listener === null && selected.length === 1 };
}

const real = Object.getOwnPropertyDescriptor(globalThis, "navigator");
afterEach(() => {
  for (const k of ["document", "HTMLInputElement", "HTMLTextAreaElement"]) Reflect.deleteProperty(globalThis, k);
  if (real) Object.defineProperty(globalThis, "navigator", real);
});

const denied = { writeText: () => Promise.reject(new Error("NotAllowedError")) };

test("con portapapeles no hace falta más", async () => {
  let held = "";
  const b = browser({ writeText: async (t: string) => void (held = t) }, "se niega");
  assert.equal(await copy("a"), true);
  assert.equal(held, "a");
  assert.equal(b.held(), "");
});

for (const [name, clipboard] of [
  ["lo niega", denied],
  ["no existe", undefined],
  ["no contesta", { writeText: () => new Promise(() => {}) }],
] as const)
  test(`si el portapapeles ${name}, se copia a la antigua y no queda rastro`, async () => {
    const b = browser(clipboard, "copia");
    assert.equal(await copy("https://rackr.club"), true);
    assert.equal(b.held(), "https://rackr.club");
    assert.ok(b.clean());
  });

test("si nada funciona, lo dice y lo deja como estaba", async () => {
  const b = browser(denied, "se niega");
  assert.equal(await copy("a"), false);
  assert.ok(b.clean());
});

test("un «sí» sin copia no cuenta", async () => {
  browser(denied, "dice que sí y no copia");
  assert.equal(await copy("a"), false);
});
