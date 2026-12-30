"use client";

import RetryImg from "@/components/ui/RetryImg";
import { src } from "./Device";
import { RECORDS, type RecordId } from "./sample";
import { Face, FollowButton } from "./Screens";
import { LightSheet, SheetCard, SheetPill, SheetPills } from "./Sheet";

/**
 * R5 · Comparte, the second light sheet: what other people's collections do
 * for yours.
 *
 * Four cards, one thing each, each a thing the app does: who has your same
 * records, what they have and you don't, the racks worth keeping, and passing
 * a record on. Sample people: every card says so in its corner.
 */
const CARDS: { title: string; detail: string; label: string; media: (on: boolean) => React.ReactNode }[] = [
  {
    title: "Gente como tú",
    detail: "Mira qué discos tenéis en común.",
    label: "Gente como tú: seguir a Inés Camarena",
    media: (on) => (
      <div className="flex w-full flex-col items-center gap-4 text-center">
        <span className="max-[359px]:hidden">
          <Face initials="IC" size="lg" />
        </span>
        <span className="text-body leading-tight text-paper">
          Inés Camarena
          <span className="mt-1 block text-sub text-content-muted">4 discos en común</span>
        </span>
        <Row ids={["demon", "sunday", "currents", "zeppelin"]} />
        <FollowButton following={on} />
      </div>
    ),
  },
  {
    title: "Lo que no tienes",
    detail: "Entra en su colección y sal con ideas.",
    label: "Lo que no tienes: guardar un disco en deseos",
    media: (on) => (
      <div className="flex w-[72%] flex-col items-center gap-5 md:w-[64%]">
        <RetryImg
          src={src(RECORDS.guardians.cover)}
          alt=""
          className="aspect-square w-full rounded-sleeve object-cover shadow-popover"
        />
        <span
          className={`flex h-11 w-full items-center justify-center whitespace-nowrap rounded-full px-3 text-sub font-medium transition-colors duration-base ${
            on ? "bg-fill-strong text-paper" : "bg-paper text-ink"
          }`}
        >
          {on ? "En tus deseos" : "Lo quiero"}
        </span>
      </div>
    ),
  },
  {
    title: "Racks que guardar",
    detail: "Selecciones de discos hechas por alguien, para cada momento.",
    label: "Racks: abrir el mazo de discos",
    media: (on) => (
      <div className="flex w-full flex-col items-center gap-8 text-center md:gap-12">
        <Deck ids={["hotel", "arms", "guardians", "fotos"]} open={on} />
        <span className="text-body leading-tight text-paper">
          Viajes en coche
          <span className="mt-1 block text-sub text-content-muted">Bruno Sáez</span>
        </span>
      </div>
    ),
  },
  {
    title: "«Tienes que oír este»",
    detail: "Recomienda un disco y le llega a su Actividad.",
    label: "Recomendar un disco: enviarlo",
    media: (on) => (
      <div className="relative w-[72%] md:w-[64%]">
        <RetryImg
          src={src(RECORDS.etta.cover)}
          alt=""
          className={`aspect-square w-full rounded-sleeve object-cover shadow-popover transition-transform duration-[600ms] ease-[var(--ease-smooth)] motion-reduce:transition-none ${
            on ? "-translate-y-[6%]" : ""
          }`}
        />
        <span className="mt-5 flex items-center justify-center gap-2.5 text-left">
          <Face initials="TV" />
          <span className="min-w-0 text-sub leading-tight text-paper">
            Teo
            <span className="mt-0.5 block text-content-muted">{on ? "Enviado" : "Enviárselo"}</span>
          </span>
        </span>
      </div>
    ),
  },
];

export default function PeopleSheet() {
  return (
    <LightSheet
      id="comparte"
      meta={["La gente", "Sigue · Descubre · Recomienda", "Datos de ejemplo"]}
      title={["Alguien tiene tus mismos discos.", "Y otros que todavía no conoces."]}
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:gap-x-5 lg:grid-cols-4">
        {CARDS.map(({ media, ...card }) => (
          <SheetCard
            key={card.title}
            {...card}
            badge="Ejemplo"
            mediaClassName="aspect-[4/7] sm:aspect-[3/4] lg:aspect-[3/5] xl:aspect-[3/4] bg-ink text-paper"
            media={(on) => <div className="flex h-full items-center justify-center p-[8%] pt-12">{media(on)}</div>}
          />
        ))}
      </div>
      {/* after four samples, a real one: Rackr's own account, never a member's */}
      <SheetPills>
        <SheetPill href="/u/rackrclub/portadas-que-justifican-el-formato">Abrir un rack de verdad</SheetPill>
        <SheetPill href="/explorar">Explorar otras colecciones</SheetPill>
      </SheetPills>
    </LightSheet>
  );
}

function Row({ ids }: { ids: RecordId[] }) {
  return (
    <span className="grid w-full max-w-[15rem] max-[359px]:hidden grid-cols-4 gap-1.5">
      {ids.map((id) => (
        <RetryImg key={id} src={src(RECORDS[id].cover)} alt="" className="aspect-square w-full rounded-sleeve object-cover" />
      ))}
    </span>
  );
}

/**
 * A rack as a deck of sleeves: four covers stacked with a little fan; open,
 * they spread so every one shows. Under reduced motion they simply sit open.
 */
function Deck({ ids, open }: { ids: RecordId[]; open: boolean }) {
  return (
    <div className="relative aspect-square w-[54%]">
      {ids.map((id, i) => {
        // the first sleeve on top, the rest peeking out behind it
        const k = i - (ids.length - 1) / 2;
        const vars = {
          "--closed": `translate3d(${i * 5}%, ${-i * 2}%, 0) rotate(${i * 3}deg)`,
          "--spread": `translate3d(${k * 24}%, ${Math.abs(k) * 5}%, 0) rotate(${k * 8}deg)`,
          zIndex: ids.length - i,
        } as React.CSSProperties;
        return (
          <span
            key={id}
            style={vars}
            className={`absolute inset-0 transition-transform duration-[600ms] ease-[var(--ease-smooth)] motion-reduce:transition-none motion-reduce:[transform:var(--spread)] ${
              open ? "[transform:var(--spread)]" : "[transform:var(--closed)]"
            }`}
          >
            <RetryImg src={src(RECORDS[id].cover)} alt="" className="h-full w-full rounded-sleeve object-cover shadow-toast" />
          </span>
        );
      })}
    </div>
  );
}
