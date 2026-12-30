import { test } from "node:test";
import assert from "node:assert/strict";
import { afterSharing, alsoGoneFor, namesOf } from "./shared-collection";
import { rackCaption, rackOfCollection } from "./rack";

const [marta, teo, ines] = ["Marta", "Teo", "Inés"].map((displayName) => ({ displayName }));

test("con quién se comparte, dicho igual con una persona que con varias", () => {
  assert.equal(namesOf([]), "");
  assert.equal(namesOf([marta]), "Marta");
  assert.equal(namesOf([marta, teo]), "Marta y Teo");
  assert.equal(namesOf([marta, teo, ines]), "Marta y 2 más");
});

test("quitar un disco avisa solo si la colección se comparte", () => {
  assert.equal(alsoGoneFor(undefined), "");
  assert.equal(alsoGoneFor([]), "");
  assert.match(alsoGoneFor([marta]), /también se quita para Marta\.$/);
});

test("al dejar de compartir, cada uno se queda con los suyos", () => {
  assert.match(afterSharing([marta]), /Marta se queda con los suyos/);
  assert.match(afterSharing([marta, teo]), /Marta y Teo siguen con la suya/);
});

test("la fila de la colección dice con quién; la de un rack ajeno, de quién", () => {
  const base = { id: "a", name: "Mi Colección", vinylIds: ["x"] };
  const who = { id: "m", username: "marta", displayName: "Marta" };
  assert.equal(rackCaption(rackOfCollection({ ...base, kind: "collection" })), "1 disco");
  assert.equal(
    rackCaption(rackOfCollection({ ...base, kind: "collection", sharedWith: [{ ...who, avatarUrl: null }] })),
    "con Marta · 1 disco",
  );
  assert.equal(rackCaption(rackOfCollection({ ...base, sharedBy: who })), "de Marta y tú · 1 disco");
});
