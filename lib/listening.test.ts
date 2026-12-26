import assert from "node:assert/strict";
import { test } from "node:test";
import { answered, failed, START, started, told, wants, type Plan } from "./listening";

const on = { playing: true, hidden: false };
const song = (at: number, length: number | null, title = "Dreams") => ({ title, artist: "Fleetwood Mac", at, length });

test("pregunta al empezar a sonar, y no antes", () => {
  assert.equal(wants(START, 100, on), false);
  const plan = started(START, 100);
  assert.equal(wants(plan, 101, on), false);
  assert.equal(wants(plan, 102, on), true);
});

test("ni en silencio ni con la pestaña escondida", () => {
  const plan = started(START, 100);
  assert.equal(wants(plan, 200, { playing: false, hidden: false }), false);
  assert.equal(wants(plan, 200, { playing: true, hidden: true }), false);
});

test("reconocida, vuelve cuando debería haber acabado; sin duración, a los dos minutos", () => {
  assert.equal(answered(started(START, 0), 10, song(60, 250)).due, 10 + 190 + 6);
  assert.equal(answered(started(START, 0), 10, song(60, null)).due, 130);
});

test("si no la conoce, cada vez espera más, y otra canción que empieza no se lo salta", () => {
  let plan: Plan = started(START, 0);
  const waits: number[] = [];
  for (let now = 0, i = 0; i < 8; i++) {
    plan = answered(plan, now, null);
    waits.push(plan.due! - now);
    now = plan.due!;
  }
  assert.deepEqual(waits, [20, 45, 90, 180, 300, 600, 600, 600]);
  const fresh = answered(started(START, 0), 10, null);
  assert.equal(wants(started(fresh, 12), 15, on), false);
  assert.equal(wants(started(fresh, 12), 31, on), true);
});

test("la misma canción que dice estar acabando no se pregunta sin parar", () => {
  let plan = answered(started(START, 0), 0, song(249, 250));
  assert.equal(plan.due, 15);
  plan = answered(plan, 15, song(250, 250));
  assert.equal(plan.due, 15 + 60);
  plan = answered(plan, 75, song(250, 250));
  assert.equal(plan.due, 75 + 120);
  assert.equal(answered(plan, 200, song(10, 200, "The Chain")).due, 200 + 196);
});

test("al llegar al tope, espera lo que digan", () => {
  assert.equal(failed(started(START, 0), 5, 3600).due, 3605);
  assert.equal(failed(started(START, 0), 5).due, 25);
});

test("una hora de música son pocas preguntas", () => {
  let plan = started(START, 0);
  let asked = 0;
  for (let now = 0; now < 3600; now++)
    if (wants(plan, now, on)) {
      asked++;
      plan = answered(plan, now, song(12, 240, `canción ${asked}`));
    }
  assert.ok(asked <= 16, String(asked));
});

test("si alguien elige el disco, se le cree hasta que acabe la canción", () => {
  const plan = told(started(START, 0), 10, 200);
  assert.equal(wants(plan, 100, on), false);
  assert.equal(wants(plan, 210, on), true);
  // pero si para y vuelve a sonar otra cosa, se vuelve a escuchar
  assert.equal(wants(started(plan, 90), 93, on), true);
});

test("tras un rato en silencio se olvida lo fallado, pero no el tope", () => {
  let plan: Plan = started(START, 0);
  for (let i = 0; i < 8; i++) plan = answered(plan, 1000, null);
  assert.equal(started(plan, 1100, 10).due, 1600);
  const later = started(plan, 1100, 90);
  assert.equal(later.due, 1120);
  assert.equal(answered(later, 1120, null).due, 1210);
  const barred = failed(plan, 1000, 3600);
  assert.equal(wants(started(barred, 2000, 900), 2100, on), false);
  assert.equal(wants(told(barred, 2000, 60), 2100, on), false);
  assert.equal(wants(started(barred, 4700, 900), 4730, on), true);
});
