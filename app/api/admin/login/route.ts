import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, COOKIE_OPTIONS, issueToken, passwordMatches } from "@/lib/admin/auth";
import { adminLoginHref, adminNext } from "@/lib/admin/next";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  if (form.get("logout")) return signOut(req);
  const password = String(form.get("password") ?? "");

  // se vuelve a comprobar: el formulario lo puede mandar cualquiera
  const next = form.get("next");

  if (!passwordMatches(password)) {
    return NextResponse.redirect(new URL(adminLoginHref(next, true), req.nextUrl.origin), 303);
  }
  const res = NextResponse.redirect(new URL(adminNext(next), req.nextUrl.origin), 303);
  res.cookies.set(ADMIN_COOKIE, issueToken(), COOKIE_OPTIONS);
  return res;
}

/**
 * Sign out, from the panel's "Salir" form.
 *
 * A POST and not a link: a link to a GET that signs you out is followed by
 * anything that fetches links — the router prefetching it the moment the
 * panel renders, or another site embedding it in an image.
 */
function signOut(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/admin/login", req.nextUrl.origin), 303);
  res.cookies.set(ADMIN_COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
  return res;
}
