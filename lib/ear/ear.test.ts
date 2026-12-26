import assert from "node:assert/strict";
import { test } from "node:test";
import { Hush } from "./hush";
import { downsampler, RATE } from "./print";

/** azar que siempre sale igual */
function dice(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
/** algo parecido a música: notas sueltas, con sus armónicos, sin repetirse */
function tune(seed: number, secs: number): Float32Array {
  const next = dice(seed);
  const x = new Float32Array(secs * RATE);
  for (let at = 0; at < x.length; at += Math.round((0.08 + next() * 0.12) * RATE)) {
    const pitch = 90 * 2 ** (next() * 4.5);
    const long = Math.round((0.15 + next() * 0.4) * RATE);
    for (let i = 0; i < long && at + i < x.length; i++)
      for (let k = 1; k <= 3; k++)
        x[at + i] += ((Math.sin((2 * Math.PI * pitch * k * i) / RATE) / k) * Math.exp((-4 * i) / long)) / 6;
  }
  return x;
}
/** la sala y la aguja, que nunca se callan del todo */
const hiss = dice(7);
const room = (secs: number, much = 0.003) => Float32Array.from({ length: secs * RATE }, () => (hiss() - 0.5) * much);
const join = (...parts: Float32Array[]) => {
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all.map((v) => v + (hiss() - 0.5) * 0.003);
};

test("el ruido de la sala no es música, ni al abrir ni entre dos canciones", () => {
  const hush = new Hush();
  // se oye de sobra, pero no tiene forma
  hush.push(room(5, 0.012));
  assert.equal(hush.music, 0);
  hush.push(join(tune(3, 10)));
  assert.ok(hush.music > 8, String(hush.music));
  hush.push(room(2));
  assert.ok(hush.quiet > 1, String(hush.quiet));
});

test("hablar es voz; con una base debajo, o notas que se quedan, es música", () => {
  const next = dice(11);
  /** sílabas: un zumbido con sus armónicos que no para de cambiar de tono y de fuerza */
  const speech = (secs: number) => {
    const x = new Float32Array(secs * RATE);
    for (let at = 0; at < x.length; ) {
      const long = Math.round((0.08 + next() * 0.22) * RATE);
      const [from, to, loud, vowel] = [90 + next() * 120, 90 + next() * 120, 0.2 + next(), 300 + next() * 1800];
      let turn = 0;
      for (let i = 0; i < long && at + i < x.length; i++) {
        const pitch = from + ((to - from) * i) / long;
        turn += (2 * Math.PI * pitch) / RATE;
        for (let k = 1; k <= 20; k++)
          x[at + i] += 0.05 * loud * Math.sin(turn * k) * Math.sin((Math.PI * i) / long) * Math.exp(-(((k * pitch - vowel) / 500) ** 2));
      }
      at += long + Math.round(next() * (next() < 0.15 ? 0.5 : 0.06) * RATE);
    }
    return x;
  };
  /** bombo y caja a noventa por minuto */
  const beat = (secs: number) => {
    const x = new Float32Array(secs * RATE);
    const step = Math.round((60 / 90) * RATE);
    for (let n = 0; n * step < x.length; n++)
      for (let i = 0; i < 0.18 * RATE && n * step + i < x.length; i++)
        x[n * step + i] +=
          n % 2 ? (next() - 0.5) * 0.5 * Math.exp(-i / 400) : 0.5 * Math.sin((2 * Math.PI * 70 * i) / RATE) * Math.exp(-i / 700);
    return x;
  };
  const says = (x: Float32Array) => {
    const hush = new Hush();
    hush.push(x.slice(0, 9 * RATE));
    assert.equal(hush.talk, null);
    hush.push(x.slice(9 * RATE));
    return hush.talk;
  };
  assert.equal(says(join(speech(20))), true);
  const base = beat(20);
  assert.equal(says(join(speech(20).map((v, i) => v * 0.7 + base[i]))), false);
  // y sin compás, notas que se quedan
  const slow = Float32Array.from({ length: 20 * RATE }, (_, i) => {
    const chord = Math.floor(i / RATE / 2.7);
    return [1, 1.25, 1.5].reduce((sum, up) => sum + 0.08 * Math.sin((2 * Math.PI * 220 * up * 2 ** ((chord * 5) / 12 % 1) * i) / RATE), 0);
  });
  assert.equal(says(join(slow)), false);
});

test("de la frecuencia del micro a la del oído, a pedazos y sin tonos falsos", () => {
  const from = 48_000;
  const wave = (hz: number) => Float32Array.from({ length: from }, (_, i) => Math.sin((2 * Math.PI * hz * i) / from));
  const through = (x: Float32Array) => {
    const down = downsampler(from, RATE);
    const out: number[] = [];
    for (let i = 0; i < x.length; i += 4096) out.push(...down(x.slice(i, i + 4096)));
    return out;
  };
  const loud = (x: number[]) => Math.sqrt(x.slice(100, -100).reduce((a, v) => a + v * v, 0) / (x.length - 200));
  const kept = through(wave(1000));
  assert.ok(Math.abs(kept.length - RATE) < 20, String(kept.length));
  assert.ok(Math.abs(loud(kept) - Math.SQRT1_2) < 0.02, String(loud(kept)));
  assert.ok(loud(through(wave(9000))) < 0.02);
});
