import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { OG_SIZE, OG_TYPE, pullCover } from "@/lib/og/card";
import { discsWord, type SharedWishes } from "@/lib/wish-link";
import { nameLines, nameWidth } from "@/lib/wish-reveal";

/**
 * La miniatura de una lista de deseos: la misma tarjeta que se ve al abrirla,
 * con sus fundas alrededor. En el centro, porque algunos chats la
 * recortan a un cuadrado.
 */
const CARD = 490;
const PAD = 40;
const LEFT = (OG_SIZE.width - CARD) / 2;
const TOP = (OG_SIZE.height - CARD) / 2;

/**
 * Las fundas flotan a los lados, sueltas: ni se pisan, ni tocan la tarjeta ni se
 * cortan en el borde. Las dos pequeñas, solo si hay discos para no repetir. En
 * este orden, con dos o tres no sale el mismo dos veces en un lado.
 */
const FLOATING = [
  { x: 926, y: 84, side: 212 },
  { x: 1012, y: 392, side: 140 },
  { x: 78, y: 336, side: 196 },
  { x: 58, y: 96, side: 128 },
  { x: 894, y: 372, side: 76 },
  { x: 246, y: 196, side: 84 },
];
/** debajo de la tarjeta, sin verse: le dan color al cristal */
const UNDER = [
  { x: 385, y: 100, side: 250 },
  { x: 565, y: 280, side: 250 },
];

/** el color de quien no tiene foto, como en Avatar */
const hueOf = (seed: string) => [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);

/**
 * La foto de perfil es la de la cuenta de Google. La dirección la puede escribir
 * cada uno: se pide solo si es de ahí, y sin seguir desvíos.
 */
async function pullFace(raw: string): Promise<string | null> {
  if (!/^https:\/\/lh\d\.googleusercontent\.com\//.test(raw)) return pullCover(raw);
  try {
    const r = await fetch(raw, { signal: AbortSignal.timeout(4000), redirect: "error" });
    const type = r.headers.get("content-type")?.split(";")[0] ?? "";
    if (!r.ok || !["image/jpeg", "image/png"].includes(type)) return null;
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

const paint = async (body: React.ReactElement) =>
  Buffer.from(await new ImageResponse(body, OG_SIZE).arrayBuffer());

export async function wishesCard(wishes: SharedWishes): Promise<Response> {
  const { name, avatar, records } = wishes;
  const wanted = records.flatMap((r) => r.cover ?? []).slice(0, FLOATING.length);
  const [logo, face, ...pulled] = await Promise.all([
    readFile(join(process.cwd(), "public/logo.svg"), "base64"),
    avatar ? pullFace(avatar) : null,
    ...wanted.map((c) => pullCover(c)),
  ]);
  const covers = pulled.filter((c): c is string => Boolean(c));
  const sleeves = [...FLOATING.slice(0, Math.max(4, covers.length)), ...UNDER];
  const lines = nameLines(name);
  const initials = name.split(" ").map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase();
  const hue = hueOf(name || "?");

  const behind = await paint(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#0a0a0a" }}>
      {covers.length > 0 &&
        sleeves.map(({ x, y, side }, i) => (
          <div key={i} style={{ display: "flex", position: "absolute", left: x, top: y, width: side, height: side }}>
            {/* con menos discos que sitios, se repiten, como en la página */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={covers[i % covers.length]} alt="" width={side} height={side} style={{ objectFit: "cover" }} />
          </div>
        ))}
    </div>,
  );
  const card = await paint(
    <div style={{ display: "flex", width: "100%", height: "100%", color: "#f5f3ef" }}>
      <div
        style={{
          position: "absolute",
          left: LEFT,
          top: TOP,
          width: CARD,
          height: CARD,
          padding: PAD,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "rgba(10,10,10,0.62)",
          border: "1px solid rgba(245,243,239,0.16)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/svg+xml;base64,${logo}`} alt="" width={158} height={40} />
          {records.length > 0 && <span style={{ fontSize: 26, opacity: 0.7 }}>{discsWord(records.length)}</span>}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 92,
              height: 92,
              borderRadius: 46,
              overflow: "hidden",
              fontSize: 36,
              background: `hsl(${hue}, 24%, 26%)`,
              color: `hsl(${hue}, 45%, 84%)`,
            }}
          >
            {face ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={face} alt="" width={92} height={92} style={{ objectFit: "cover" }} />
            ) : (
              initials || "?"
            )}
          </div>
          <span style={{ marginTop: 26, fontSize: 28, opacity: 0.7 }}>Lista de deseos de</span>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 6,
              fontSize: Math.min(60, (CARD - 2 * PAD) / nameWidth(lines)),
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              whiteSpace: "nowrap",
            }}
          >
            {lines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
        </div>
      </div>
    </div>,
  );

  // el cristal: lo que queda bajo la tarjeta, desenfocado
  const area = { left: LEFT, top: TOP, width: CARD, height: CARD };
  const glass = await sharp(behind).extract(area).blur(36).toBuffer();
  const jpeg = await sharp(behind)
    .composite([{ input: glass, left: LEFT, top: TOP }, { input: card }])
    .jpeg({ quality: 86 })
    .toBuffer();
  const whole = covers.length === wanted.length && Boolean(face) === Boolean(avatar);
  return new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": OG_TYPE,
      // cinco minutos: al dejar de compartirla, también se va. A medias, uno
      "Cache-Control": `public, max-age=${whole ? 300 : 60}`,
    },
  });
}
