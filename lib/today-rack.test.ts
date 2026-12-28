import test from "node:test";
import assert from "node:assert/strict";
import { dayNumber } from "./today-rack";

test("el día es el del calendario de quien mira, y sube de uno en uno", () => {
  const day = dayNumber(new Date(2026, 11, 27, 9));
  assert.equal(dayNumber(new Date(2026, 11, 27, 23, 59)), day);
  assert.equal(dayNumber(new Date(2026, 11, 28)), day + 1);
});
