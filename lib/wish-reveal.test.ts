import assert from "node:assert/strict";
import { test } from "node:test";
import { nameLines, nameWidth, revealScript } from "./wish-reveal";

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
