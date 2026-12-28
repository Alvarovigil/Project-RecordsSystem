import WishesNotice from "@/components/wishes/WishesNotice";

/** Dejó de compartirse o nunca existió: no se dice cuál, a propósito. */
export default function WishesGone() {
  return (
    <WishesNotice
      title="Este enlace ya no está disponible"
      body="Si te lo ha mandado alguien, pídele que te lo pase otra vez."
    />
  );
}
