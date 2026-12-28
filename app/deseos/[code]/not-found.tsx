import WishesNotice from "@/components/wishes/WishesNotice";

/** Dejó de compartirse o nunca existió: no se dice cuál, a propósito. */
export default function WishesGone() {
  return (
    <WishesNotice
      title="Este enlace ya no está disponible"
      body="Pide uno nuevo a quien te lo mandó."
    />
  );
}
