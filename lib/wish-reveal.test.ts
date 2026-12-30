import assert from "node:assert/strict";
import { test } from "node:test";
import { flight, nameLines, nameWidth, poses, revealScript } from "./wish-reveal";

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

test("un nombre se parte en líneas parejas y sin dejar un «de» colgando", () => {
  assert.deepEqual(nameLines("Marta Ferrán"), ["Marta Ferrán"]);
  assert.deepEqual(nameLines("Maximilianosebastianísimo"), ["Maximilianosebastianísimo"]);
  assert.deepEqual(nameLines("Francisco Javier de la Fuente Ruiz"), ["Francisco Javier", "de la Fuente Ruiz"]);
  assert.equal(nameLines("María de las Mercedes Fernández-Villaverde y Montes de Oca").length, 3);
  assert.deepEqual(nameLines(""), [""]);
});

test("cuanto más larga la línea, más pequeña la letra", () => {
  assert.ok(nameWidth(["Maximilianosebastianísimo"]) > nameWidth(["Marta Ferrán"]));
});

test("el código no puede cerrar el guion", () => {
  assert.ok(!revealScript("</script>").includes("</script>"));
});
