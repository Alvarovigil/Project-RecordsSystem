import Link from "@/components/ui/LayerLink";
import Avatar from "@/components/ui/Avatar";
import Crate from "@/components/ui/Crate";
import Verified from "@/components/ui/Verified";
import { isOfficial } from "@/lib/official";
import type { ShallowProfile } from "@/lib/data/types";
import { FACTS } from "./Facts";

/**
 * La cabecera de un rack en pantalla ancha: la misma de una persona.
 *
 * Arriba, en una línea, de quién es y sus cifras, con lo que se hace a la
 * derecha en una sola pastilla. Debajo, el nombre con la voz de la frase del
 * perfil (Facts). El cajón va delante, pequeño: es su retrato, como la
 * foto lo es de una persona, y no lo que decide cuánto mide la cabecera.
 */
export default function RackHero({
  title,
  description,
  owner,
  back,
  facts,
  covers,
  note,
  primary,
}: {
  title: string;
  description?: string;
  owner?: ShallowProfile;
  back?: React.ReactNode;
  /** cuántos discos, me gusta, guardados y con quién */
  facts: React.ReactNode;
  /** `undefined` mientras se leen; vacío, sin cajón */
  covers?: string[];
  note?: string | null;
  primary?: React.ReactNode;
}) {
  return (
    <div className="relative hidden pb-2 pt-3 md:block">
      <div className="flex items-center gap-3">
        {back}
        {owner && (
          <Link href={`/u/${owner.username}`} known={{ profile: owner }} aria-hidden tabIndex={-1} className="pressable shrink-0">
            <Avatar name={owner.displayName} handle={owner.username} src={owner.avatarUrl} size="md" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          {owner && (
            <Link
              href={`/u/${owner.username}`}
              known={{ profile: owner }}
              className="flex w-fit max-w-full items-center gap-1.5 text-body font-medium leading-tight text-paper transition-opacity hover:opacity-70"
            >
              <span className="truncate">{owner.displayName}</span>
              {isOfficial(owner.id) && <Verified size={14} className="text-accent" />}
            </Link>
          )}
          <div className="flex h-5 items-center gap-x-3 text-sub text-content-muted">{facts}</div>
        </div>
        {/* el alto de la pastilla, también antes de saber cuál toca */}
        <div className="flex h-11 shrink-0 items-center">{primary}</div>
      </div>

      <div className="mt-6 flex items-start gap-5 lg:gap-6">
        {(!covers || covers.length > 0) && (
          <div className="w-24 shrink-0">{covers ? <Crate covers={covers} /> : <div className="aspect-square" />}</div>
        )}
        {/* a media altura del cajón; si el texto es más alto, los dos desde arriba */}
        <div className="flex min-w-0 max-w-[60rem] flex-col justify-center" style={{ minHeight: covers?.length === 0 ? undefined : "6rem" }}>
          <h1 className={`${FACTS} break-words !text-paper lg:text-display`}>{title}</h1>
          {description && (
            <p className="mt-2 max-w-[64ch] text-pretty text-body leading-relaxed text-content-muted">{description}</p>
          )}
          {note && <p className="mt-2 text-sub text-content-muted">{note}</p>}
        </div>
      </div>
    </div>
  );
}
