import { test } from "node:test";
import assert from "node:assert/strict";
import { noticeHref, noticeText } from "./notice-text";
import { isWishCode, readSharedWishes, wishWords } from "./wish-link";

const rest = { slug: "currents-1", discogs_id: 1, genre: "Rock", preview: "https://audio.test/a.m4a" };
const disc = { title: "Currents", artist: "Tame Impala", year: 0, label: "", country: "Europe", cover: "https://sitio.test/a.jpg" };

test("lo que se ve con el enlace, y nada de más aunque llegue", () => {
  const seen = readSharedWishes({ name: "Ana", avatar: "https://foto.test/a", id: "x", username: "ana", mine: true, records: [{ ...disc, ...rest, note: "privada", id: "y" }] });
  assert.deepEqual(seen, {
    name: "Ana",
    avatar: "https://foto.test/a",
    username: "ana",
    mine: true,
    records: [
      { slug: "currents-1", discogsId: 1, genre: "Rock", previewUrl: "https://audio.test/a.m4a", title: "Currents", artist: "Tame Impala", year: null, label: null, country: "Europe", cover: "/api/cover?url=https%3A%2F%2Fsitio.test%2Fa.jpg" },
    ],
  });
});

test("sin 0036 se abre igual: sin sonido, sin ficha y sin perfil", () => {
  const { username, mine, records } = readSharedWishes({ name: "Ana", avatar: null, records: [disc] })!;
  const { slug, discogsId, genre, previewUrl, title } = records[0];
  assert.deepEqual([username, mine, slug, discogsId, genre, previewUrl, title], [null, false, null, null, null, null, "Currents"]);
});

test("un enlace que no abre nada es null; una lista vacía, no", () => {
  assert.equal(readSharedWishes(null), null);
  const empty = readSharedWishes({ name: "Ana", avatar: null, records: [] })!;
  assert.deepEqual(empty.records, []);
  assert.match(wishWords(empty).description, /no tiene discos/);
  assert.match(wishWords({ ...empty, records: [{ ...disc, slug: null, discogsId: null, genre: null, previewUrl: null }] }).description, /^1 vinilo /);
});

test("solo se promete escucharlos si alguno suena", () => {
  const said = (records: object[]) => wishWords(readSharedWishes({ name: "Ana", avatar: null, records })!).description;
  assert.equal(said([{ ...disc, ...rest }]), "1 vinilo que le haría ilusión tener. Ábrela y escúchalo.");
  assert.equal(said([{ ...disc, ...rest }, disc]), "2 vinilos que le haría ilusión tener. Ábrela y escúchalos.");
  assert.equal(said([disc, disc]), "2 vinilos que le haría ilusión tener.");
});

test("una dirección que no es una imagen no llega a la pantalla", () => {
  for (const bad of ["javascript:alert(1)", "http://sitio.test/a", "//sitio.test/a", 7])
    assert.deepEqual(
      [readSharedWishes({ name: "A", avatar: bad, records: [{ ...disc, cover: bad }] })].map((w) => [w!.avatar, w!.records[0].cover])[0],
      [null, null],
    );
  assert.equal(readSharedWishes({ name: "A", records: [{ ...disc, preview: "javascript:alert(1)" }] })!.records[0].previewUrl, null);
});

test("solo se pregunta por lo que puede ser un código", () => {
  assert.ok(isWishCode("aB3dE5fG7hI9jK1l"));
  for (const bad of ["", "ana", "aB3dE5fG7hI9jK1", "aB3dE5fG7hI9jK1l2", "aB3dE5fG7hI9jK1%"]) assert.ok(!isWishCode(bad));
});

test("el aviso abre ese mismo enlace", () => {
  const n = { kind: "shared-wishlist" as const, actor: { username: "ana" }, wishCode: "aB3dE5fG7hI9jK1l" };
  assert.equal(noticeHref(n), "/deseos/aB3dE5fG7hI9jK1l");
  assert.match(noticeText(n), /lista de deseos/);
});
