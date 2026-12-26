import assert from "node:assert/strict";
import { test } from "node:test";
import { DAILY, PART, Ration } from "./ration";

const shelf = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};
const day = (d: number, h = 12) => () => new Date(2026, 11, d, h);

test("en teléfono sin wifi, cincuenta megas al día y ni uno más", () => {
  const r = new Ration(shelf, day(26));
  let clips = 0;
  while (r.allows("careful", clips < 11)) {
    r.spend(PART);
    clips++;
  }
  assert.ok(r.spent <= DAILY && r.spent > DAILY - PART);
  assert.equal(clips, 71);
  assert.ok(!r.allows("careful", true), "tampoco el que está delante");
});

test("sigue contando al cerrar y volver, y mañana empieza de cero", () => {
  const store = shelf();
  new Ration(() => store, day(26)).spend(DAILY);
  assert.ok(!new Ration(() => store, day(26, 23)).allows("careful", true));
  const next = new Ration(() => store, day(27, 0));
  assert.equal(next.spent, 0);
  assert.ok(next.allows("careful", false));
});

test("dos pestañas suman", () => {
  const store = shelf();
  const [a, b] = [new Ration(() => store, day(26)), new Ration(() => store, day(26))];
  a.spend(30);
  b.spend(20);
  a.spend(1);
  assert.equal(b.spent, 51);
});

test("con ahorro de datos, solo el disco que está delante", () => {
  const r = new Ration(shelf, day(26));
  assert.ok(r.allows("least", true));
  assert.ok(!r.allows("least", false));
});

test("sin límite, da igual lo que se lleve", () => {
  const store = shelf();
  const r = new Ration(() => store, day(26));
  r.spend(DAILY * 8);
  assert.ok(r.allows("free", false));
});

test("si no se puede guardar, o lo guardado está roto, cuenta en esta visita", () => {
  const none = new Ration(() => {
    throw new Error("privado");
  }, day(26));
  none.spend(DAILY);
  assert.ok(!none.allows("careful", true));
  const broken = shelf();
  broken.setItem("rackr:sonando:datos", "{");
  const r = new Ration(() => broken, day(26));
  r.spend(5);
  assert.equal(r.spent, 5);
});
