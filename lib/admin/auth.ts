import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { OFFICIAL_ID } from "@/lib/official";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Admin access: one shared password, checked on the server.
 *
 * The cookie carries a signed stamp rather than the password itself, so a
 * stolen cookie can't be replayed once the password changes, and nothing
 * secret is ever readable from the browser.
 */
export const ADMIN_COOKIE = "rackr_admin";
const MAX_AGE_SECONDS = 60 * 60 * 8; // a working session, then back to the door

function secret() {
  return process.env.ADMIN_PASSWORD ?? "";
}

export function adminConfigured() {
  return secret().length >= 8;
}

function sign(issuedAt: number) {
  return createHmac("sha256", secret()).update(String(issuedAt)).digest("hex");
}

export function issueToken() {
  const issuedAt = Date.now();
  return `${issuedAt}.${sign(issuedAt)}`;
}

export function verifyToken(token: string | undefined): boolean {
  if (!token || !adminConfigured()) return false;
  const [issuedAt, signature] = token.split(".");
  if (!issuedAt || !signature) return false;
  if (Date.now() - Number(issuedAt) > MAX_AGE_SECONDS * 1000) return false;
  const expected = sign(Number(issuedAt));
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function passwordMatches(candidate: string) {
  const expected = secret();
  if (!expected) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when the current request carries a valid admin password session. */
export async function isAdminRequest() {
  return verifyToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

/** @alvaro. Abre el panel y nada más: para el resto de Rackr es una cuenta cualquiera. */
const ALVARO_ID = "41febf9a-0555-4c6c-b920-3fcf67ef5d8f";

/**
 * The accounts that open the panel without a password, by id. These two and
 * nobody else.
 *
 * It used to be a handle, and a handle is something its owner can give up and
 * anyone else can then take: renaming @rackrclub would have handed the panel —
 * which reads everything with the service key — to whoever registered the
 * name next. An id never changes hands, and neither of these is a secret (an
 * account's id is in its public links).
 *
 * `ADMIN_USER_ID` replaces the first one, the owner, as it always has: it never
 * adds a third. The second does not depend on it.
 *
 * Read at request time rather than at module load — the same lesson the
 * Discogs token taught in production, where a value captured once was captured
 * as undefined and stayed that way.
 */
function panelAccounts(): string[] {
  return [process.env.ADMIN_USER_ID ?? OFFICIAL_ID, ALVARO_ID];
}

/**
 * Whether this session is one of those accounts. The id is the one Supabase
 * vouches for (`getUser` asks its server, it does not trust the cookie on its
 * own); if it cannot be asked, the answer is no.
 */
export async function sessionOpensPanel(sb: Pick<SupabaseClient, "auth">): Promise<boolean> {
  const { data, error } = await sb.auth.getUser();
  return !error && Boolean(data.user?.id) && panelAccounts().includes(data.user.id);
}

/**
 * Admin access, by session or by password.
 *
 * Being signed in as one of the panel's accounts is the requirement — asking
 * that person for a second password protects nothing they have not already
 * accepted: whoever holds the session, or the unlocked phone, is in.
 * The password door stays for the case the session cannot cover: getting in
 * when the account itself is locked out, or from a machine that is not signed
 * in.
 */
export async function isAdmin() {
  if (await isAdminRequest()) return true;
  const sb = await getSupabaseServerClient();
  return sb !== null && (await sessionOpensPanel(sb));
}

export const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE_SECONDS,
};
