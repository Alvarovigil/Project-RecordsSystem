/** de dónde se dejan traer fotos: de estos sitios y de ninguno más */
const CATALOGUE_HOSTS = ["i.discogs.com", "img.discogs.com", "st.discogs.com"];

/**
 * Apple's artwork host, which is five numbered mirrors rather than one name.
 *
 * Album covers now come from iTunes where they can be matched — see the
 * release route — and they arrive from whichever of is1…is5 Apple happens to
 * hand out. They are not hotlink-protected the way Discogs is, but they come
 * through here anyway: it is what gives them the same year-long cache, the
 * same service-worker entry, and — the part that matters — the same origin, so
 * a canvas can read their pixels for the colours this app lights its screens
 * with.
 */
const MZSTATIC = /^is\d+-ssl\.mzstatic\.com$/;

export function permittedCover(raw: string | null): URL | null {
  if (!raw) return null;
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  const allowed = CATALOGUE_HOSTS.includes(target.hostname) || MZSTATIC.test(target.hostname);
  return target.protocol === "https:" && allowed ? target : null;
}

export async function pullCover(url: string, signal?: AbortSignal): Promise<Response | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "RackrClub/1.0 +https://rackr.club" }, signal });
    return r.ok ? r : null;
  } catch {
    return null;
  }
}
