"use client";

import RetryImg from "@/components/ui/RetryImg";
import { COVERS, src } from "./Device";
import { Face, FollowButton, WhoHasIt } from "./Screens";
import { LightSheet, SheetCard, SheetPill, SheetPills } from "./Sheet";

/**
 * R5 · Comparte, the second light sheet (108's «Motion templates.»).
 *
 * Collections as decks of sleeves that fan open, two collectors with the button the
 * app puts beside them, and «Quién lo tiene». Sample people, sample racks:
 * every card says so in its corner, where 108 says NEW.
 */
type Card =
  | { kind: "rack"; title: string; detail: string; covers: string[] }
  | { kind: "person"; title: string; detail: string; initials: string; note: string }
  | { kind: "who"; title: string; detail: string };

const CARDS: Card[] = [
  {
    kind: "rack",
    title: "Cara B",
    detail: "Luci Arroyo · 17 discos",
    covers: [COVERS.rumours, COVERS.etta, COVERS.zeppelin, COVERS.arms],
  },
  { kind: "person", title: "Luci Arroyo", detail: "Coleccionista", initials: "LA", note: "Cara B · Domingo por la mañana" },
  {
    kind: "rack",
    title: "Sonido de sótano",
    detail: "Inés Camarena · 13 discos",
    covers: [COVERS.pulp, COVERS.sunday, COVERS.demon, COVERS.estopa],
  },
  { kind: "who", title: "Quién lo tiene", detail: "Bruno Sáez y la colección Cara B" },
  {
    kind: "rack",
    title: "Rarezas de mercadillo",
    detail: "Bruno Sáez · 21 discos",
    covers: [COVERS.vandalist, COVERS.currents, COVERS.lux, COVERS.billie],
  },
  { kind: "person", title: "Inés Camarena", detail: "Coleccionista", initials: "IC", note: "Sonido de sótano · Bandas sonoras" },
  {
    kind: "rack",
    title: "Bandas sonoras",
    detail: "Inés Camarena · 9 discos",
    covers: [COVERS.dune, "maurice-jarre-original-soundtrack-recording-lawrence-of-arabia-18754147", COVERS.pulp, "various-guardians-of-the-galaxy-awesome-mix-vol-1-6149924"],
  },
  {
    kind: "rack",
    title: "Domingo por la mañana",
    detail: "Luci Arroyo · 11 discos",
    covers: [COVERS.etta, COVERS.motomami, "eagles-hotel-california-1571555", "elton-john-diamonds-13731060"],
  },
];

/** what pressing each kind of card shows, for whoever cannot see it */
const LABEL: Record<Card["kind"], (title: string) => string> = {
  rack: (t) => `${t}: abrir el mazo de discos`,
  person: (t) => `${t}: ver el botón Siguiendo`,
  who: () => "Quién lo tiene: ver quién tiene At Last!",
};

export default function PeopleSheet() {
  return (
    <LightSheet
      id="comparte"
      meta={["La gente", "Amigos · Coleccionistas · Colecciones", "Datos de ejemplo"]}
      title={["Sigue a tus amigos.", "Y a otros coleccionistas."]}
    >
      <div className="grid grid-flow-row-dense grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-5 md:gap-y-12 lg:grid-cols-4">
        {CARDS.map((card, i) => (
          <div
            key={card.title}
            // on a phone «Quién lo tiene» needs the whole row to be read
            className={i === 7 ? "max-md:hidden" : card.kind === "who" ? "max-md:col-span-2" : ""}
          >
            <SheetCard
              title={card.title}
              detail={card.detail}
              badge="Ejemplo"
              label={LABEL[card.kind](card.title)}
              mediaClassName={`${card.kind === "who" ? "aspect-[2/1] md:aspect-[3/4]" : "aspect-[3/4]"} bg-ink text-paper`}
              media={(on) => (
                <div className="flex h-full items-center justify-center p-[8%]">
                  {card.kind === "rack" && <Deck covers={card.covers} open={on} />}
                  {card.kind === "person" && (
                    <div className="flex flex-col items-center gap-3 pt-8 text-center md:pt-0">
                      <Face initials={card.initials} size="lg" />
                      <span className="mt-1 text-body text-paper">{card.title}</span>
                      <span className="-mt-2 text-sub text-content-muted max-md:hidden">{card.note}</span>
                      <FollowButton following={on} />
                    </div>
                  )}
                  {card.kind === "who" && (
                    <>
                      {/* on a phone, one line: who has it, and the record */}
                      <div
                        className={`flex w-full items-center gap-2.5 rounded-control p-2 ring-1 ring-paper/[0.08] transition-colors duration-base motion-reduce:transition-none md:hidden ${
                          on ? "bg-paper/20" : "bg-paper/12"
                        }`}
                      >
                        <Face initials="BS" />
                        <span className="min-w-0 flex-1 text-body text-paper">Bruno Sáez lo tiene</span>
                        <RetryImg src={src(COVERS.etta)} alt="" className="h-12 w-12 shrink-0 rounded-sleeve object-cover" />
                      </div>
                      <div className="w-full max-w-[260px] space-y-3 max-md:hidden">
                        <RetryImg
                          src={src(COVERS.etta)}
                          alt=""
                          className="mx-auto aspect-square w-[46%] rounded-sleeve object-cover shadow-popover"
                        />
                        <div className={`transition-opacity duration-base motion-reduce:transition-none ${on ? "opacity-100" : "opacity-80"}`}>
                          <WhoHasIt />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            />
          </div>
        ))}
      </div>
      {/* after eight samples, a real one: Rackr's own account, never a member's */}
      <SheetPills>
        <SheetPill href="/u/rackrclub/portadas-que-justifican-el-formato">Abrir una de verdad</SheetPill>
        <SheetPill href="/explorar">Ver colecciones de otros</SheetPill>
      </SheetPills>
    </LightSheet>
  );
}

/**
 * A rack as a deck of sleeves (108's `dk-` deck): four covers stacked with a
 * little fan; open, they spread so every one shows. Under reduced motion
 * they simply sit open.
 */
function Deck({ covers, open }: { covers: string[]; open: boolean }) {
  return (
    <div className="relative aspect-square w-[54%]">
      {covers.map((c, i) => {
        // the first sleeve on top, the rest peeking out behind it
        const k = i - (covers.length - 1) / 2;
        const vars = {
          "--closed": `translate3d(${i * 5}%, ${-i * 2}%, 0) rotate(${i * 3}deg)`,
          "--spread": `translate3d(${k * 24}%, ${Math.abs(k) * 5}%, 0) rotate(${k * 8}deg)`,
          zIndex: covers.length - i,
        } as React.CSSProperties;
        return (
          <span
            key={`${c}-${i}`}
            style={vars}
            className={`absolute inset-0 transition-transform duration-[600ms] ease-[var(--ease-smooth)] motion-reduce:transition-none motion-reduce:[transform:var(--spread)] ${
              open ? "[transform:var(--spread)]" : "[transform:var(--closed)]"
            }`}
          >
            <RetryImg
              src={src(c)}
              alt=""
              className="h-full w-full rounded-sleeve object-cover shadow-toast"
            />
          </span>
        );
      })}
    </div>
  );
}
