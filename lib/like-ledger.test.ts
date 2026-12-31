import test from "node:test";
import assert from "node:assert/strict";
import { countMove, forgetMoves, withoutMoves } from "./like-ledger";

test("un rack releído después de darle like no lo cuenta dos veces", () => {
  countMove("likes", "a", true);
  // el servidor dice 3 con el tuyo; la pantalla le vuelve a sumar uno a 2
  assert.equal(withoutMoves("likes", "a", 3), 2);
  assert.equal(withoutMoves("likes", "b", 3), 3);
  assert.equal(withoutMoves("saves", "a", 3), 3);
});

test("dar y quitar se anulan, y quitar uno de antes suma el que falta", () => {
  forgetMoves("likes");
  countMove("likes", "a", true);
  countMove("likes", "a", false);
  assert.equal(withoutMoves("likes", "a", 2), 2);
  countMove("likes", "b", false);
  assert.equal(withoutMoves("likes", "b", 0), 1);
  forgetMoves("likes");
  assert.equal(withoutMoves("likes", "b", 0), 0);
});
