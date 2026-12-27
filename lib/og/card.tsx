import { ImageResponse } from "next/og";
import sharp from "sharp";
import { ogFonts } from "@/lib/og/font";
import { SITE_URL } from "@/lib/site";

/**
 * La tarjeta que sale al pegar un enlace de Rackr en un chat.
 *
 * Una sola para el perfil, el rack y el disco: el texto a la izquierda y las
 * portadas a sangre a la derecha, que es lo que alguien reconoce antes de
 * leer nada. Con cuatro portadas o más, cuatro; con menos, una entera; sin
 * ninguna, solo el texto.
 */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/jpeg";

/**
 * Las portadas, ya descargadas.
 *
 * Si se le pasa la dirección a ImageResponse y una portada no contesta, se
 * cae la tarjeta entera. Aquí la que falla o tarda se descarta y las demás
 * salen. Solo se piden a nuestro propio origen: las de fuera pasan por
 * /api/cover, que ya tiene su lista de sitios permitidos.
 */
export async function pullCover(raw: string, origin = SITE_URL): Promise<string | null> {
  const path = raw.startsWith("http") ? `/api/cover?url=${encodeURIComponent(raw)}` : raw;
  if (!path.startsWith("/covers/") && !path.startsWith("/api/cover?")) return null;
  try {
    const r = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(4000) });
    const type = r.headers.get("content-type")?.split(";")[0] ?? "";
    // lo que ImageResponse sabe dibujar; un webp la haría fallar
    if (!r.ok || !["image/jpeg", "image/png"].includes(type)) return null;
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function ogCard({
  title,
  subtitle,
  note,
  foot,
  covers = [],
  missing = false,
}: {
  title: string;
  subtitle?: string | null;
  note?: string | null;
  foot?: string | null;
  covers?: (string | null | undefined)[];
  /** no se encontró de qué es la tarjeta: que no se quede guardada */
  missing?: boolean;
}) {
  const wanted = covers.filter((c): c is string => Boolean(c)).slice(0, 4);
  const got = (await Promise.all(wanted.map((c) => pullCover(c)))).filter((c): c is string => Boolean(c));
  const art = got.length >= 4 ? got : got.slice(0, 1);
  const side = art.length === 4 ? OG_SIZE.height / 2 : OG_SIZE.height;
  const titleSize = title.length > 40 ? 44 : title.length > 20 ? 54 : 68;

  const png = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0a0a0a",
          color: "#f5f3ef",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: art.length ? OG_SIZE.width - OG_SIZE.height : OG_SIZE.width,
            height: "100%",
            padding: art.length ? "56px 40px 56px 56px" : 72,
          }}
        >
          <span style={{ fontSize: 26, opacity: 0.6 }}>Rackr Club</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <span
              style={{
                display: "block",
                fontSize: titleSize,
                lineHeight: 1.15,
                letterSpacing: -1.5,
                lineClamp: 4,
              }}
            >
              {title}
            </span>
            {subtitle ? (
              <span style={{ display: "block", fontSize: 32, opacity: 0.7, lineClamp: 2 }}>{subtitle}</span>
            ) : null}
            {note ? (
              <span style={{ display: "block", fontSize: 26, lineHeight: 1.35, opacity: 0.6, lineClamp: 3 }}>
                {note}
              </span>
            ) : null}
          </div>
          <span style={{ display: "block", fontSize: 26, opacity: 0.6, lineClamp: 1 }}>{foot ?? ""}</span>
        </div>
        {art.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", width: OG_SIZE.height, height: OG_SIZE.height }}>
            {art.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt="" width={side} height={side} style={{ objectFit: "cover" }} />
            ))}
          </div>
        ) : null}
      </div>
    ),
    { ...OG_SIZE, fonts: await ogFonts() },
  );

  // ImageResponse solo sabe hacer PNG, y con cuatro fotos pasa de los 600 KB:
  // demasiado para que un chat se moleste en enseñarla
  const jpeg = await sharp(Buffer.from(await png.arrayBuffer())).jpeg({ quality: 84 }).toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": OG_TYPE,
      // una hora: la colección crece, y un rack que pasa a privado tiene que
      // dejar de enseñarse. A medias (sin datos o sin alguna portada), un minuto
      "Cache-Control":
        missing || got.length < wanted.length
          ? "public, max-age=60"
          : "public, max-age=3600, s-maxage=3600",
    },
  });
}
