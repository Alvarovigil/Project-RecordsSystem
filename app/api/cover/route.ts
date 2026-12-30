import { NextRequest } from "next/server";
import { permittedCover, pullCover } from "@/lib/cover-source";
import { readCut, type LabelCut } from "@/lib/vinyl/found";
import { cutPhoto } from "@/lib/vinyl/pixels-server";

// covers never change: cache hard, at the edge and in the browser
const FOREVER = "public, max-age=31536000, immutable";

/**
 * Streams a Discogs cover through our own origin.
 *
 * On a read-only filesystem (Vercel) we can't keep a local copy, and Discogs
 * blocks hotlinking from other sites — so the image has to come from here.
 */
/**
 * Never nothing.
 *
 * A cover now comes from Apple where the album could be matched and from
 * Discogs otherwise — see the release route. That choice is made once, at
 * import, and stored; if the URL it picked ever stops answering, the record
 * would draw an empty square for the rest of its life.
 *
 * So the caller can pass the other one as `alt`, and this tries them in order.
 * It costs nothing when the first works, which is almost always, and it means
 * the only way to end up with no picture is for both hosts to be down at once
 * — at which point `coverFor` still draws the sleeve from the record's own
 * palette, and there is still no empty square.
 */
export async function GET(req: NextRequest) {
  const asked = req.nextUrl.searchParams;
  const target = permittedCover(asked.get("url"));
  if (!target) return new Response("bad url", { status: 400 });

  // solo la galleta, a la medida a la que se pinta (lib/vinyl/found, `cutLabel`)
  const label = asked.get("label");
  if (label !== null) {
    const cut = readCut(label);
    return cut ? labelPhoto(target, cut) : new Response("bad label", { status: 400 });
  }

  const alt = permittedCover(asked.get("alt"));

  const upstream = (await pullCover(target.toString())) ?? (alt ? await pullCover(alt.toString()) : null);
  if (!upstream) return new Response("upstream error", { status: 502 });

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": FOREVER,
    },
  });
}

async function labelPhoto(target: URL, cut: LabelCut) {
  const upstream = await pullCover(target.toString());
  if (!upstream) return new Response("upstream error", { status: 502 });
  try {
    const body = await cutPhoto(Buffer.from(await upstream.arrayBuffer()), cut);
    return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/webp", "Cache-Control": FOREVER } });
  } catch {
    return new Response("not an image", { status: 502 });
  }
}
