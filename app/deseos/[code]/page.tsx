import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SharedWishes from "@/components/wishes/SharedWishes";
import { hasSessionCookie } from "@/lib/session-cookie";
import { loadSharedWishes, sharedWishesMetadata } from "@/lib/wish-link-server";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return sharedWishesMetadata((await params).code);
}

/**
 * La lista de deseos de alguien, para quien recibe el enlace por un chat.
 *
 * Fuera de `(app)`: se abre sin cuenta, y la navegación solo sale con sesión
 * (ver el layout). Sin `loading.tsx` a propósito: con él, un enlace que ya no
 * abre contestaría 200 en vez de 404.
 */
export default async function WishesPage({ params }: Props) {
  const { code } = await params;
  const wishes = await loadSharedWishes(code);
  if (!wishes) notFound();
  return <SharedWishes code={code} wishes={wishes} member={await hasSessionCookie()} />;
}
