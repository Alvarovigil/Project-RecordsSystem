import assert from "node:assert/strict";
import { test } from "node:test";
import { gridOf } from "./dots";

test("la rejilla llena la pantalla, con el mismo aire en los cuatro lados", () => {
  const sizes = [[1440, 900], [2880, 1800], [1920, 1080], [820, 1180], [1640, 2360], [1180, 820], [390, 844], [1170, 2532], [780, 900], [3440, 1440]];
  for (const [w, h] of sizes) {
    const dpr = w > 2500 || (w > 1100 && h > 2300) ? 2 : 1;
    const g = gridOf(w, h, Math.max(18, Math.min(26, w / dpr / 84)) * dpr);
    const name = `${w}×${h}: ${JSON.stringify(g)}`;
    // ningún punto cortado, ni sitio para otra fila
    assert.ok(g.x >= g.step / 2 && g.x <= g.step && g.y >= g.step / 2 && g.y <= g.step, name);
    assert.ok(Math.abs(g.x - g.y) <= 2.5 * dpr, name);
  }
});
