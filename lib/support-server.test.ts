import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPath, readAgent, readContext, readTicket } from "./support-server";

test("el mensaje: de uno a dos mil caracteres, y de un tipo que existe", () => {
  const read = (message: unknown, kind: unknown = "idea") => readTicket({ kind, message });
  assert.deepEqual(read("  hola\0 \n"), { kind: "idea", message: "hola" });
  // cada emoji es uno, como en la base de datos
  assert.ok("message" in read("🎧".repeat(2000)));
  for (const bad of [read(""), read(" \n "), read("a".repeat(2001)), read(3), read("x", "spam"), readTicket(null), readTicket("x")])
    assert.ok("error" in bad);
});

test("la ruta nunca lleva claves, parámetros ni el nombre de un rack", () => {
  const paths: [unknown, string | undefined][] = [
    ["/", "/"],
    ["/coleccion?token=secreto#access_token=otro", "/coleccion"],
    ["/disco/tusk-123", "/disco/tusk-123"],
    ["/u/ana", "/u/ana"],
    ["/u/ana/regalo-para-beto", "/u/ana/…"],
    ["/deseos/AbCdEf0123456789", "/deseos/…"],
    ["//deseos//AbCdEf0123456789/", "/deseos/…"],
    ["/enlace-nuevo/clave", "/enlace-nuevo/…"],
    ["/AbCdEf0123456789", undefined],
    ["/deseos%2FAbCdEf0123456789", undefined],
    ["https://rackr.club/deseos/x", undefined],
    [`/disco/${"a".repeat(500)}`, "/disco/…"],
    [null, undefined],
  ];
  for (const [given, kept] of paths) assert.equal(cleanPath(given), kept, String(given));
});

test("el navegador y el sistema, en dos palabras", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
  const edge = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
  const chrome = "Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
  assert.deepEqual(readAgent(safari), { browser: "Safari 18", system: "iOS 18.6" });
  assert.deepEqual(readAgent(edge), { browser: "Edge 140", system: "Windows" });
  assert.deepEqual(readAgent(chrome), { browser: "Chrome 140", system: "Android 15" });
});

test("del contexto solo se guarda lo que se conoce", () => {
  assert.deepEqual(readContext({ context: { path: "/inicio", viewport: "390x844", email: "a@b.c" } }, null), {
    path: "/inicio",
    viewport: "390x844",
  });
  assert.deepEqual(readContext({ context: "x" }, null), {});
  assert.deepEqual(readContext(null, null), {});
  assert.deepEqual(readContext({ context: { viewport: "<b>" } }, "x".repeat(9000)), {});
});
