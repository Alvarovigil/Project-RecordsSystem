/**
 * Deja mirados los discos que ya están en las colecciones.
 *
 *   npx tsx --env-file=.env.local scripts/mirar-discos.ts            cuántos faltan
 *   npx tsx --env-file=.env.local scripts/mirar-discos.ts --lanzar   los mira
 *
 * No escribe en la base de datos ni necesita su clave: abre cada disco que falta
 * como lo abriría una persona, y es el servidor quien lo mira y lo guarda, con
 * sus topes de siempre. Va a ocho por minuto, de los cuarenta y cinco que hay
 * para todos. Se puede cortar y volver a lanzar: sigue por donde iba.
 */
const SITE = process.env.SITE ?? "https://rackr.club";
const EVERY_MS = 7_500;
const LOT = 60;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function editions(): Promise<number[]> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) throw new Error("faltan las claves públicas: usa --env-file=.env.local");
  const ids: number[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${base}/rest/v1/releases?select=discogs_id&discogs_id=not.is.null&order=discogs_id&limit=1000&offset=${from}`, { headers: { apikey: key } });
    if (!r.ok) throw new Error(`no se han podido leer los discos: ${r.status}`);
    const page = (await r.json()) as { discogs_id: number }[];
    ids.push(...page.map((p) => p.discogs_id));
    if (page.length < 1000) return ids;
  }
}

async function missing(ids: number[]): Promise<number[]> {
  const left: number[] = [];
  for (let i = 0; i < ids.length; i += LOT) {
    const lot = ids.slice(i, i + LOT);
    const r = await fetch(`${SITE}/api/vinyl/discs?ids=${lot.join(",")}`);
    if (!r.ok) throw new Error(`la estantería no contesta: ${r.status}`);
    const { discs } = (await r.json()) as { discs: Record<string, unknown> };
    left.push(...lot.filter((id) => !(id in discs)));
  }
  return left;
}

async function main() {
  const all = [...new Set(await editions())];
  const left = await missing(all);
  console.log(`${all.length} ediciones, faltan ${left.length}: unos ${Math.ceil((left.length * EVERY_MS) / 60_000)} minutos`);
  if (!process.argv.includes("--lanzar")) return;
  let done = 0;
  const failed: number[] = [];
  for (const id of left) {
    for (let tries = 0; ; tries++) {
      const r = await fetch(`${SITE}/api/discogs/specs?id=${id}&disc=1`).catch(() => null);
      if (r?.status === 429 && tries < 5) {
        await nap((Number(r.headers.get("retry-after")) || 60) * 1000);
        continue;
      }
      // sin `found`: ha tardado y se guarda por detrás, o le ha faltado una foto
      if (r?.ok && "found" in (await r.json())) done++;
      else failed.push(id);
      break;
    }
    await nap(EVERY_MS);
  }
  console.log(`mirados ${done}; para otra pasada: ${failed.join(", ") || "ninguno"}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
