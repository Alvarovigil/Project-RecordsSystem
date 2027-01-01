import test from "node:test";
import assert from "node:assert/strict";
import { forget, known, learn, NOTHING, readOnce } from "./known";
import type { LibraryRepository } from "./types";

/** un repositorio por cuenta: aquí solo importa que sean objetos distintos */
const account = () => ({}) as LibraryRepository;
const ana = { id: "1", username: "ana", displayName: "Ana", avatarUrl: null };

test("lo que se sabe con una cuenta no existe para otra", () => {
  const one = account();
  learn(one, "/u/ana", { profile: ana });
  assert.equal(known(one, "/u/ana").profile, ana);
  assert.equal(known(account(), "/u/ana"), NOTHING);
});

test("la misma pantalla, se escriba como se escriba su dirección", () => {
  const repo = account();
  learn(repo, "/artista/Ros%C3%A1lia?x=1#discos", { name: "Rosália" });
  assert.equal(known(repo, "/artista/rosália").name, "Rosália");
});

test("lo nuevo se suma, y lo que no se sabe no borra", () => {
  const repo = account();
  learn(repo, "/u/ana", { profile: ana });
  learn(repo, "/u/ana", { profile: undefined, picks: ["a"] });
  assert.deepEqual(known(repo, "/u/ana"), { profile: ana, picks: ["a"] });
  forget(repo, "/u/ana");
  assert.equal(known(repo, "/u/ana"), NOTHING);
});

test("no crece sin fin: se cae lo que hace más que no se usa", () => {
  const repo = account();
  for (let i = 0; i < 70; i++) learn(repo, `/u/p${i}`, { name: String(i) });
  assert.equal(known(repo, "/u/p0"), NOTHING);
  assert.equal(known(repo, "/u/p69").name, "69");
});

test("la pantalla recoge la lectura que adelantó su esqueleto, una vez y solo de su cuenta", async () => {
  const repo = account();
  let asked = 0;
  const read = async () => ++asked;
  const early = readOnce(repo, "/u/ana", true, read);
  assert.equal(await readOnce(repo, "/u/ana", false, read), await early);
  assert.equal(await readOnce(repo, "/u/ana", false, read), 2);
  void readOnce(repo, "/u/ana", true, read);
  assert.equal(await readOnce(account(), "/u/ana", false, read), 4);
});

test("una lectura adelantada que falla no se queda guardada", async () => {
  const repo = account();
  await assert.rejects(readOnce(repo, "/u/ana", true, () => Promise.reject(new Error("sin red"))));
  assert.equal(await readOnce(repo, "/u/ana", false, async () => "bien"), "bien");
});
