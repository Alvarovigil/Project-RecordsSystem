import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SharedWishes from "@/components/wishes/SharedWishes";
import { loadSharedWishes, sharedWishesMetadata } from "@/lib/wish-link-server";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return sharedWishesMetadata((await params).code);
}

/**
 * La lista de deseos de alguien, para quien recibe el enlace por un chat.
 *
 * Fuera de `(app)`: no hay barra, ni sesión, ni nada que tocar que no sea un
 * disco. Sin `loading.tsx` a propósito: con él, un enlace que ya no abre
 * contestaría 200 en vez de 404.
 */
export default async function WishesPage({ params }: Props) {
  const wishes = await loadSharedWishes((await params).code);
  if (!wishes) notFound();
  return <SharedWishes wishes={wishes} />;
}
