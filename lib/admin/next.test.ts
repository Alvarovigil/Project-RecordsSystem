process.env.ADMIN_PASSWORD = "clave-de-prueba";

import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { adminLoginHref, adminNext } from "./next";

const GOOD = ["/admin", "/admin?q=vera", "/admin/mensajes", "/admin/mensajes?tipo=idea&pagina=2", "/admin/u/abc?done=verificado"];
const BAD = [
  undefined, null, "", 3, ["/admin/mensajes"],
  "//otra.com", "//otra.com/admin", "///otra.com", "/\\otra.com", "/admin\\..\\..\\otra", "\\\\otra.com",
  "https://otra.com/admin", "http://rackr.invalid/admin/mensajes", "javascript:alert(1)", "admin/mensajes", " /admin/mensajes",
  "/", "/coleccion", "/administrar", "/api/admin/login", "/admin/../coleccion", "/admin/%2e%2e/coleccion",
  "/admin/..//otra.com", "/\t/otra.com", "/admin/../\n/otra.com",
  "/admin/login", "/admin/login/", "/admin/login?next=/admin/login", "/admin/u/../login", "/admin//login",
];

test("solo se vuelve a páginas del panel", () => {
  for (const ok of GOOD) assert.equal(adminNext(ok), ok);
  for (const bad of BAD) assert.equal(adminNext(bad), "/admin", String(bad));
});

test("la puerta recuerda el destino, y calla si es la entrada", () => {
  assert.equal(adminLoginHref("/admin"), "/admin/login");
  assert.equal(adminLoginHref("//otra.com", true), "/admin/login?error=1");
  const q = new URL(adminLoginHref("/admin/mensajes?tipo=idea&pagina=2"), "http://x").searchParams;
  assert.equal(q.get("next"), "/admin/mensajes?tipo=idea&pagina=2");
});

const enter = async (password: string, next?: string) => {
  const { POST } = await import("@/app/api/admin/login/route");
  const body = new FormData();
  body.set("password", password);
  if (next !== undefined) body.set("next", next);
  const res = await POST(new NextRequest("http://panel.test/api/admin/login", { method: "POST", body }));
  return { to: res.headers.get("location")!, cookie: res.cookies.get("rackr_admin")?.value };
};

test("si la contraseña falla no se entra, y el reintento acaba donde se iba", async () => {
  const first = await enter("no es esta", "/admin/mensajes?estado=open");
  assert.equal(first.cookie, undefined);
  const door = new URL(first.to);
  assert.equal(door.pathname, "/admin/login");
  assert.equal(door.searchParams.get("error"), "1");
  const again = await enter("clave-de-prueba", door.searchParams.get("next")!);
  assert.ok(again.cookie);
  assert.equal(again.to, "http://panel.test/admin/mensajes?estado=open");
});

test("un destino malo en el formulario acaba en el panel, se acierte o no", async () => {
  for (const bad of [undefined, "", ...BAD.filter((b) => typeof b === "string")] as (string | undefined)[]) {
    assert.equal((await enter("clave-de-prueba", bad)).to, "http://panel.test/admin", String(bad));
    assert.equal((await enter("no es esta", bad)).to, "http://panel.test/admin/login?error=1", String(bad));
  }
});
