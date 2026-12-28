import Link from "next/link";
import { SITE_NAME } from "@/lib/site";

/** La única invitación de la página, al final y en voz baja. */
export function MakeYours() {
  return (
    <footer
      className="page-measure flex flex-col items-center gap-1 pt-6 text-center"
      style={{ paddingBottom: "calc(var(--safe-bottom) + 1.75rem)" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt={SITE_NAME} className="h-4 w-auto opacity-70" />
      <Link
        href="/"
        className="pressable hit-y inline-flex items-center py-1 text-caption text-content-muted underline-offset-4 transition-colors hover:text-paper hover:underline"
      >
        Haz tu propia lista de deseos
      </Link>
    </footer>
  );
}
