import assert from "node:assert/strict";
import { test } from "node:test";
import { flight, nameSize, poses, revealScript } from "./wish-reveal";

test("el montón lleva los discos que la estantería tiene a los lados", () => {
  assert.deepEqual(poses(1, 0), [{ k: 0, i: 0 }]);
  assert.deepEqual(poses(2, 0), [{ k: 0, i: 0 }, { k: 1, i: 1 }]);
  assert.deepEqual(poses(5, 2).map((p) => p.i), [0, 1, 2, 3, 4]);
  // con muchos da la vuelta
  assert.deepEqual(poses(40, 0).map((p) => p.i), [35, 36, 37, 38, 39, 0, 1, 2, 3, 4, 5]);
});

test("una caja vuela encima de otra", () => {
  const box = { left: 100, top: 50, width: 200, height: 40 };
  assert.equal(flight(box, { left: 10, top: 20, width: 100, height: 20 }), "translate(-90px, -30px) scale(0.5)");
});

test("una palabra muy larga cabe en el teléfono", () => {
  assert.equal(nameSize("Marta Ferrán"), "clamp(1.5rem, 11.5vw, 4.5rem)");
  assert.equal(nameSize("Maximilianosebastianísimo"), "clamp(1.5rem, 6.0vw, 3.5rem)");
});

test("el código no puede cerrar el guion", () => {
  assert.ok(!revealScript("</script>").includes("</script>"));
});
