import test from "node:test";
import assert from "node:assert/strict";
import { lineIdeas, nextTask, NO_SAVES, picksFor, progress, wanting, type Saves, type StartItem } from "./plan";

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

test("hasta tres discos, los favoritos son esos; con más, los elegidos que sigan estando", () => {
  assert.deepEqual(picksFor(["r1", "r2"], []), ["r1", "r2"]);
  assert.deepEqual(picksFor(["r1", "r2", "r3", "r4"], ["r9", "r4"]), ["r4"]);
});

test("las frases salen de lo elegido, y sin nada hay una", () => {
  assert.deepEqual(lineIdeas([], [], []), ["Aquí van mis discos."]);
  assert.equal(lineIdeas(["jazz", "soul"], [], [])[0], "Sobre todo, jazz y soul.");
});
