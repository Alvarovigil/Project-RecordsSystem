import { test } from "node:test";
import assert from "node:assert/strict";
import { shareOfRack } from "./share-rack";

const rack = { slug: "domingos largos", owner: { username: "vera" } };

test("solo un rack público tiene imagen que compartir", () => {
  assert.deepEqual(shareOfRack({ ...rack, visibility: "public" }), {
    image: "/api/share/list?user=vera&list=domingos%20largos",
  });
  for (const visibility of ["private", "unlisted"] as const) {
    const said = shareOfRack({ ...rack, visibility });
    assert.equal(said.image, undefined);
    assert.ok(said.note);
  }
});
