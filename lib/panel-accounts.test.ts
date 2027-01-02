import assert from "node:assert/strict";
import { test } from "node:test";
import { isOfficial, OFFICIAL_ID } from "./official";
import { opensPanel, PANEL_ACCOUNTS } from "./panel-accounts";

test("la entrada al panel sale a dos cuentas y a nadie más", () => {
  assert.equal(PANEL_ACCOUNTS.length, 2);
  assert.ok(PANEL_ACCOUNTS.every(opensPanel));
  for (const id of [null, undefined, "", "local", "11111111-2222-4333-8444-555555555555"]) assert.equal(opensPanel(id), false);
});

test("abrir el panel no hace oficial a nadie", () => {
  assert.deepEqual(PANEL_ACCOUNTS.filter(isOfficial), [OFFICIAL_ID]);
});
