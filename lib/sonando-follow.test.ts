import assert from "node:assert/strict";
import { test } from "node:test";
import { Follow } from "./sonando-follow";

/* Ratos enteros de escucha con un «fuera» de mentira: qué se ve y cuántas veces se pregunta. */

type Piece = { from: number; to: number; song?: string | null; talk?: boolean };
type Room = {
  pieces: Piece[];
  until: number;
  /** cuándo pulsan «Analizar canción» */
  presses?: number[];
  /** del mismo disco */
  record?: boolean;
  follow?: Follow;
};
const LENGTH = 240;

function play({ pieces, until, presses = [], record = false, follow = new Follow(8) }: Room) {
  const asked: number[] = [];
  const seen: [number, string][] = [];
  let flying: { at: number; piece?: Piece; from: number } | null = null;
  for (let i = 0; i <= until * 4; i++) {
    const t = i / 4;
    if (presses.includes(t)) follow.press(t);
    const now = pieces.find((p) => t >= p.from && t < p.to);
    if (flying && t >= flying.at) {
      const { piece, from } = flying;
      flying = null;
      const key = piece?.song;
      follow.answer(key ? { key, at: from - follow.clip - piece!.from, length: LENGTH, follows: record && follow.song !== null } : null, t);
    }
    // si es gente hablando no se sabe hasta los diez segundos
    if (follow.hear(t, Boolean(now), now && t - now.from > 10 ? Boolean(now.talk) : null)) {
      asked.push(t);
      flying = { at: t + 2, piece: now, from: t };
    }
    const what = follow.song ? follow.song + (follow.dim ? "?" : "") : follow.phase;
    if (seen.at(-1)?.[1] !== what) seen.push([t, what]);
  }
  return { asked, seen, names: seen.map(([, what]) => what) };
}
const song = (from: number, name: string | null, long = LENGTH): Piece => ({ from, to: from + long, song: name });

test("suena una canción: se analiza, sale en trece segundos y se comprueba una vez", () => {
  const { asked, seen } = play({ pieces: [song(2, "A")], until: 239 });
  assert.deepEqual(seen, [[0, "quiet"], [2, "asking"], [14.25, "A"]]);
  assert.equal(asked.length, 2);
});

test("una cara entera: una pregunta por canción y la comprobación de la primera", () => {
  const pieces = ["A", "B", "C", "D", "E"].map((name, i) => song(1 + i * 243, name));
  const { asked, names } = play({ pieces, until: 1210, record: true });
  assert.equal(asked.length, 6);
  assert.deepEqual(names, ["quiet", "asking", "A", "A?", "B", "B?", "C", "C?", "D", "D?", "E"]);
});

test("si se pasa a otra sin hueco, se nota al acabar la que se creía", () => {
  const { seen } = play({ pieces: [song(0, "A"), song(240, "B")], until: 300 });
  assert.equal(seen.at(-1)![1], "B");
  assert.ok(seen.at(-1)![0] < 255, String(seen.at(-1)));
});

test("la saltan recién puesta, sin hueco: se nota en un minuto", () => {
  const { seen } = play({ pieces: [song(0, "A", 40), song(40, "B")], until: 100 });
  assert.equal(seen.at(-1)![1], "B");
});

test("se quita el disco y se pone otro", () => {
  const { seen, names } = play({ pieces: [song(0, "A", 100), song(130, "B")], until: 200 });
  assert.deepEqual(names, ["asking", "A", "A?", "quiet", "asking", "B"]);
  assert.equal(seen[3][0], 105);
});

test("la que nadie conoce: dos veces, se dice, y no se insiste", () => {
  const { asked, names } = play({ pieces: [song(0, null)], until: 170 });
  assert.equal(asked.length, 2);
  assert.deepEqual(names, ["asking", "lost"]);
});

test("tras una pausa suena otra que no conocen: el nombre viejo se va", () => {
  const { names } = play({ pieces: [song(0, "A", 100), song(102, null)], until: 170 });
  assert.deepEqual(names, ["asking", "A", "A?", "lost"]);
});

test("una hora de conversación, o de silencio: ninguna", () => {
  const { asked, names } = play({ pieces: [{ from: 0, to: 3600, talk: true }], until: 3600 });
  assert.equal(asked.length, 0);
  assert.equal(names.at(-1), "quiet");
  assert.equal(play({ pieces: [], until: 3600 }).asked.length, 0);
});

test("«Analizar canción» pregunta ya, aunque parezca que hablan; y si no sale, lo dice", () => {
  const talk = { from: 0, to: 60, talk: true };
  const found = play({ pieces: [{ ...talk, song: "A" }], until: 40, presses: [20] });
  assert.deepEqual(found.asked, [20]);
  assert.deepEqual(found.names, ["asking", "quiet", "asking", "A"]);
  assert.equal(play({ pieces: [talk], until: 40, presses: [20] }).names.at(-1), "lost");
});

test("al pulsar con un nombre puesto se escucha de nuevo; si no la encuentran, se queda", () => {
  const { asked } = play({ pieces: [song(0, "A", 30), song(30, "B")], until: 45, presses: [32] });
  assert.equal(asked[1], 40);
  const follow = new Follow(8);
  play({ pieces: [song(0, "A", 30), song(30, null)], until: 45, presses: [32], follow });
  assert.equal(follow.song, "A");
  assert.equal(follow.busy, false);
});

test("al pulsar en silencio se espera un rato a que suene, y se deja", () => {
  const { asked, seen } = play({ pieces: [], until: 60, presses: [5] });
  assert.equal(asked.length, 0);
  assert.deepEqual(seen.map(([, w]) => w), ["quiet", "asking", "quiet"]);
});

test("la respuesta de la canción de antes no se enseña con la de ahora", () => {
  const follow = new Follow(8);
  for (let t = 0; t <= 11; t += 0.5) if (follow.hear(t, true, false)) break;
  follow.hear(9, false, false);
  follow.hear(11, true, false);
  assert.equal(follow.answer({ key: "A", at: 0, length: 200 }, 11.5), false);
  assert.equal(follow.song, null);
});
