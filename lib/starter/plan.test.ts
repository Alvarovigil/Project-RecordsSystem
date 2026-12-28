import test from "node:test";
import assert from "node:assert/strict";
import { nextTask, NO_SAVES, progress, wanting, type Saves, type StartItem } from "./plan";

const rec = (id: number, title = `T${id}`): StartItem => ({ id, title, artist: `A${id}`, cover: null, genre: "Jazz" });

/** cumple todo lo pendiente, como si el servidor dijera siempre que sí */
function drain(s: Saves) {
  const did: string[] = [];
  for (let t = nextTask(s); t; t = nextTask(s)) {
    if (t.kind === "picks") {
      did.push(`picks ${t.slugs}`);
      s = { ...s, picksSaved: true };
      continue;
    }
    did.push(`${t.kind} ${t.key} ${t.shelf}`);
    const { [t.key]: _, ...saved } = s.saved;
    s = { ...s, saved: t.kind === "remove" ? saved : { ...saved, [t.key]: { slug: `s${t.key}`, shelf: t.shelf } } };
    assert.ok(did.length < 50, "no termina");
  }
  return { s, did };
}

test("guarda lo elegido, y al final los favoritos en su orden", () => {
  const s = { ...wanting(NO_SAVES, [rec(1), rec(2)], [rec(3)]), picks: ["r2", "r1"] };
  const { s: end, did } = drain(s);
  assert.deepEqual(did.slice(-1), ["picks sr2,sr1"]);
  assert.equal(did.length, 4);
  assert.deepEqual(progress(end), { total: 3, done: 3 });
});

test("volver atrás y desmarcar quita lo que ya estaba guardado", () => {
  const { s } = drain(wanting(NO_SAVES, [rec(1), rec(2)], []));
  assert.deepEqual(drain(wanting(s, [rec(2)], [])).did, ["remove r1 own"]);
});

test("cambiar un disco de lado lo mueve, sin volver a pedirlo", () => {
  const { s } = drain(wanting(NO_SAVES, [], [rec(1)]));
  const t = nextTask(wanting(s, [rec(1)], []));
  assert.ok(t?.kind === "add" && t.slug === "sr1" && t.shelf === "own");
});

test("lo que no es vinilo ni se reintenta ni cuenta, y no bloquea los favoritos", () => {
  const s = { ...wanting(NO_SAVES, [rec(1), rec(2)], []), dropped: ["r1"], picks: ["r1", "r2"] };
  const { s: end, did } = drain(s);
  assert.deepEqual(did, ["add r2 own", "picks sr2"]);
  assert.deepEqual(progress(end), { total: 1, done: 1 });
});

test("un favorito que se queda sin disco no deja la cola dando vueltas", () => {
  assert.equal(nextTask({ ...NO_SAVES, picks: ["r9"] }), null);
});

test("un favorito puede ser uno que no se tiene: se guarda sin meterlo en ningún sitio", () => {
  const s = { ...wanting(NO_SAVES, [rec(1)], [], [rec(9), rec(1)]), picks: ["r9", "r1"] };
  const { did } = drain(s);
  assert.ok(did.includes("add r9 pick"));
  assert.ok(did.includes("add r1 own"));
  assert.equal(did.at(-1), "picks sr9,sr1");
  // y si se quitan todos, se quitan también del perfil
  assert.deepEqual(nextTask({ ...NO_SAVES, picks: [] }), { kind: "picks", slugs: [] });
});

test("se sigue por lo último, se dejara en este aparato o en otro", async () => {
  const { markOf, newest } = await import("./plan");
  const here = { step: "gustos" as string | null, tastes: ["jazz"], at: 100, own: [1] };
  assert.equal(newest(here, null), here);
  assert.equal(newest(here, { step: "nombre", tastes: [], at: 50 }).step, "gustos");
  assert.deepEqual(newest(here, { step: "gente", tastes: ["pop"], at: 200 }), { step: "gente", tastes: ["pop"], at: 200, own: [1] });
  assert.equal(newest({ ...here, step: null, at: 0 }, { step: "gente", tastes: [], at: 5 }).step, "gente");
  assert.equal(markOf({ step: 3, at: 1 }), null);
  assert.equal(markOf(undefined), null);
  assert.deepEqual(markOf({ step: "gente", at: 1, tastes: ["a", 2] }), { step: "gente", at: 1, tastes: ["a"] });
});
