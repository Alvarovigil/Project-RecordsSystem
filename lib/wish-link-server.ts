import type { Metadata } from "next";
import { cache } from "react";
import { shareCard } from "@/lib/site";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isWishCode, NO_WISHES, readSharedWishes, SAMPLE_WISHES, type SharedWishes, wishPath, wishWords } from "@/lib/wish-link";

/**
 * Lo que se ve al abrir `/deseos/<código>`, con sesión o sin ella. Null si el
 * enlace no existe o ya no se comparte: no se distingue, a propósito. Lanza si
 * no se ha podido preguntar. En una misma visita se pregunta una vez.
 */
export const loadSharedWishes = cache(async (code: string): Promise<SharedWishes | null> => {
  if (process.env.NODE_ENV === "development" && (code === SAMPLE_WISHES || code === NO_WISHES)) return sample(code);
  const sb = isWishCode(code) ? await getSupabaseServerClient() : null;
  if (!sb) return null;
  const { data, error } = await sb.rpc("wishlist_by_code", { code });
  // sin 0035 todavía no hay enlaces que abrir
  if (error && !["PGRST202", "42883"].includes(error.code)) throw new Error(error.message);
  return error ? null : readSharedWishes(data);
});

async function sample(code: string) {
  const { default: records } = await import("@/data/vinilos.json");
  return readSharedWishes({
    name: "Marta Ferrán",
    avatar: null,
    username: "marta",
    mine: false,
    records:
      code === NO_WISHES
        ? []
        : records.slice(0, 14).map((v) => ({ ...v, slug: v.id, discogs_id: v.discogsId, preview: v.previewUrl })),
  });
}

/** el `generateMetadata` de esa página: fuera de buscadores, y su texto al pegarlo */
export async function sharedWishesMetadata(code: string): Promise<Metadata> {
  const robots = { index: false, follow: false };
  // si falla, ya lo dice la página
  const wishes = await loadSharedWishes(code).catch(() => null);
  if (!wishes) return { title: "Lista de deseos", robots };
  const { title, description } = wishWords(wishes);
  return { title, description, robots, ...shareCard(wishPath(code), title, description) };
}
