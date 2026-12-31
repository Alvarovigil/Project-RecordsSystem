/** Rackr Club está para todos: no se sigue, no se deja de seguir y no cuenta como persona. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSupabaseRepository } from "./data/supabase";
import { OFFICIAL_ID, isOfficial } from "./official";
import { DEMO_FRIENDS, DEMO_PROFILE } from "./demo";
import { fakeSupabase, uuid } from "./testing/fake-supabase";

const ME = uuid(1);
const MARTA = uuid(2);

/** la base de antes de la 0038: la sigo como a una más */
const before = () =>
  fakeSupabase(ME, {
    profiles: [],
    lists: [],
    list_follows: [],
    blocks: [],
    releases: [{ id: uuid(40), slug: "disco-1", discogs_id: 1 }],
    follows: [
      { follower_id: ME, following_id: OFFICIAL_ID },
      { follower_id: ME, following_id: MARTA },
      { follower_id: MARTA, following_id: OFFICIAL_ID },
    ],
  });

test("se reconoce por su id, el mismo que en la base de datos", () => {
  const sql = readFileSync("supabase/migrations/0038_cuenta_oficial.sql", "utf8");
  assert.ok(sql.includes(`'${OFFICIAL_ID}'::uuid`));
  assert.equal(isOfficial(OFFICIAL_ID), true);
  for (const id of [ME, DEMO_PROFILE.id, ...DEMO_FRIENDS, "", null, undefined]) assert.equal(isOfficial(id), false);
});

test("aunque la fila siga ahí, no suma ni sale entre los que sigues", async () => {
  const repo = createSupabaseRepository(before().client);
  assert.deepEqual((await repo.following()).profiles, [MARTA]);
  assert.equal((await repo.profileStats(ME)).following, 1);
  assert.equal((await repo.profileStats(OFFICIAL_ID)).followers, 0);
  assert.deepEqual(await repo.followersOf(OFFICIAL_ID), []);
  assert.deepEqual(await repo.relationship(OFFICIAL_ID), { following: false, followsYou: false, isYou: false });
});

test("seguirla o dejarla no hace nada, y bloquearla se dice que no", async () => {
  const db = before();
  const repo = createSupabaseRepository(db.client);
  await repo.follow("profile", OFFICIAL_ID);
  await repo.unfollow("profile", OFFICIAL_ID);
  assert.equal(db.rows("follows").length, 3);
  await assert.rejects(repo.blockProfile(OFFICIAL_ID), /bloquear/);
});

test("ni sugerida, ni entre quienes sigues que tienen el disco", async () => {
  const db = before();
  const row = (id: string) => ({ id, user_id: id, username: "x", display_name: "X", list_id: uuid(9), list_title: "Y" });
  db.rpcs.people_for_me = () => [row(OFFICIAL_ID), row(MARTA)];
  db.rpcs.friends_with_release = () => [row(OFFICIAL_ID), row(MARTA)];
  const repo = createSupabaseRepository(db.client);
  assert.deepEqual((await repo.suggestedProfiles()).map((p) => p.id), [MARTA]);
  assert.deepEqual((await repo.friendsWithRelease("disco-1")).map((f) => f.user.id), [MARTA]);
});
