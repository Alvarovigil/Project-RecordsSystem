import assert from "node:assert/strict";
import { test } from "node:test";
import { isRecord, onVinyl } from "./on-vinyl";

const file = { formats: [{ name: "File", descriptions: ["MP3"] }], master_id: 7 };
const lp = { formats: [{ name: "Vinyl", descriptions: ["LP"] }], master_id: 7 };
const catalogue = (answers: Record<string, any>) => ({
  asked: [] as string[],
  async get(path: string) {
    this.asked.push(path);
    const key = Object.keys(answers).find((k) => path.startsWith(k));
    return key ? answers[key] : { kind: "failed", status: 404 };
  },
});

test("un vinilo es un vinilo, y un archivo no", () => {
  assert.equal(isRecord(lp), true);
  assert.equal(isRecord(file), false);
  assert.equal(isRecord({}), true);
});

test("el álbum cuya edición principal es digital se cambia por la suya en vinilo", async () => {
  const c = catalogue({
    "/masters/7/versions": { kind: "ok", data: { versions: [{ id: 22 }] } },
    "/releases/22": { kind: "ok", data: lp },
  });
  assert.deepEqual(await onVinyl(c as any, 1, file), { id: 22, release: lp });
});

test("si ya es un vinilo no se pregunta nada", async () => {
  const c = catalogue({});
  assert.equal((await onVinyl(c as any, 1, lp)).id, 1);
  assert.equal(c.asked.length, 0);
});

test("sin edición en vinilo se queda la que había; sin poder mirar, se dice", async () => {
  const none = catalogue({ "/masters/7/versions": { kind: "ok", data: { versions: [] } } });
  assert.deepEqual(await onVinyl(none as any, 1, file), { id: 1, release: file });
  const busy = catalogue({ "/masters/7/versions": { kind: "rate_limited", retryAfter: 9 } });
  assert.equal((await onVinyl(busy as any, 1, file)).failed?.kind, "rate_limited");
});
