import { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { pullCover } from "@/lib/og/card";
import { ogFonts } from "@/lib/og/font";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Un perfil, como imagen para una historia.
 *
 * El mismo dibujo que la tarjeta de un rack: cuatro portadas y de quién son.
 * Primero sus discos favoritos, que los ha elegido para presentarse, y luego
 * lo último de su colección. Solo sale lo que está en algo público: un
 * favorito que solo vive en un rack privado se queda fuera.
 */

export const runtime = "nodejs";
const size = { width: 1080, height: 1920 };

const INK = "#0a0a0a";
const PAPER = "#f5f3ef";

type Item = { release_id: string; releases: { cover_url: string | null } | null };

export async function GET(req: NextRequest) {
  const username = req.nextUrl.searchParams.get("user");
  if (!username) return new Response("user required", { status: 400 });

  const supabase = await getSupabaseServerClient();
  if (!supabase) return new Response("not available", { status: 503 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, username")
    .eq("username", username)
    .maybeSingle();
  if (!profile) return new Response("not found", { status: 404 });

  // con la sesión de quien mira también vendrían los suyos privados: se pide
  // público a las claras
  const { data: lists } = await supabase
    .from("lists")
    .select("id, kind, item_count")
    .eq("owner_id", profile.id)
    .eq("visibility", "public");
  const open = (lists ?? []).filter((l) => l.kind !== "wishlist");
  const home = open.find((l) => l.kind === "collection");
  const ids = open.map((l) => l.id);

  const { data: picks } = await supabase
    .from("profile_picks")
    .select("release_id")
    .eq("user_id", profile.id)
    .order("position");
  const picked = (picks ?? []).map((p) => p.release_id as string);

  const inPublic = () =>
    supabase.from("list_items").select("release_id, releases(cover_url)").in("list_id", ids);
  const [favourites, latest] = ids.length
    ? await Promise.all([
        picked.length ? inPublic().in("release_id", picked) : { data: [] },
        // de sobra: el mismo disco puede estar en varios racks
        inPublic().order("added_at", { ascending: false }).limit(24),
      ])
    : [{ data: [] }, { data: [] }];

  const cover = new Map<string, string>();
  const chosen = (favourites.data ?? []) as unknown as Item[];
  for (const id of picked) {
    const url = chosen.find((i) => i.release_id === id)?.releases?.cover_url;
    if (url) cover.set(id, url);
  }
  for (const i of (latest.data ?? []) as unknown as Item[])
    if (i.releases?.cover_url && !cover.has(i.release_id)) cover.set(i.release_id, i.releases.cover_url);

  // seis por si alguna no contesta; con menos de cuatro, una entera
  const got = (await Promise.all([...cover.values()].slice(0, 6).map((c) => pullCover(c, req.nextUrl.origin)))).filter(
    (c): c is string => Boolean(c),
  );
  const art = got.length >= 4 ? got.slice(0, 4) : got.slice(0, 1);
  const side = art.length === 4 ? 450 : 900;

  const name = profile.display_name || `@${profile.username}`;
  const count = home?.item_count ?? 0;
  const racks = open.filter((l) => l.kind !== "collection").length;
  const facts = [
    count > 0 && `${count} ${count === 1 ? "disco" : "discos"}`,
    racks > 0 && `${racks} ${racks === 1 ? "rack" : "racks"}`,
  ].filter(Boolean);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          background: INK,
          color: PAPER,
          padding: "120px 90px 100px",
          fontFamily: "sans-serif",
        }}
      >
        <span style={{ fontSize: 24, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.4 }}>
          Rackr Club
        </span>

        {art.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", width: 900, boxShadow: "0 60px 120px rgba(0,0,0,0.65)" }}>
            {art.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt="" width={side} height={side} style={{ objectFit: "cover" }} />
            ))}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
          <span
            style={{
              fontSize: name.length > 24 ? 64 : 84,
              lineHeight: 1.05,
              letterSpacing: -2,
              textAlign: "center",
              maxWidth: 880,
            }}
          >
            {name}
          </span>
          {facts.length > 0 && <span style={{ fontSize: 40, opacity: 0.55 }}>{facts.join(" y ")}</span>}
        </div>

        <span style={{ fontSize: 30, opacity: 0.45, letterSpacing: 2 }}>rackr.club/u/{profile.username}</span>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
