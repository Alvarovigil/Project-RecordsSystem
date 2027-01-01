"use client";

import { genreLabel } from "@/lib/doors";
import Link from "@/components/ui/LayerLink";
import { artistSlug, cleanArtist } from "@/lib/artist";
import { decades, distribution, topArtists } from "@/lib/collection-portrait";
import { labelText } from "@/lib/record-text";
import type { Vinyl } from "@/lib/types";
import Ruled, { RuledRow } from "./Ruled";
import Tooltip from "@/components/ui/Tooltip";

/** las mismas filas en las tres listas, para que los cuatro bloques acaben a la vez */
const ROWS = 5;

/**
 * El retrato de una estantería, dibujado.
 *
 * Antes eran cuatro tarjetas con una palabra dentro: «Sobre todo — Rock —
 * 35%». Correcto y plano: un dato suelto es una etiqueta, y cuatro etiquetas
 * puestas en cuadrícula son una ficha de base de datos con esquinas
 * redondeadas.
 *
 * El reparto entero, en cambio, es una **forma**. De un vistazo se ve si
 * alguien es monotemático o tiene tres mundos, si compra reediciones o si su
 * estantería es un agujero negro de los setenta con dos discos modernos de
 * cortesía. Eso no cabe en una frase, y en dos barras se lee sin leer.
 *
 * Nada de librería de gráficos: son divs con un ancho en porcentaje. Una
 * dependencia de 40 kB para pintar seis rectángulos es exactamente el tipo de
 * cosa que hace que una aplicación tarde en abrir.
 */
export default function ProfileCharts({ records }: { records: Vinyl[] }) {
  const genres = distribution(records.map((r) => genreLabel(r.genre)), ROWS);
  const dec = decades(records);
  const labels = distribution(records.map((r) => labelText(r.label)), ROWS);
  /* si repite a alguien, la lista se completa con los demás: una sola fila
     parecía que no tuviera más. Si no repite a nadie, no hay lista que hacer */
  const every = topArtists(records.map((r) => ({ artist: cleanArtist(r.artist) })), ROWS, 1);
  const artists = every[0]?.count > 1 ? every : [];

  if (records.length < 5) return null;

  const peak = Math.max(...dec.map((d) => d.count), 1);

  return (
    <div className="grid gap-x-6 gap-y-10 pb-12 pt-8 sm:grid-cols-2 lg:grid-cols-4">
      {genres.length > 0 && (
        <Ruled title="Géneros principales">
          <ul>
            {genres.map((g) => (
              <li key={g.name}>
                <RuledRow label={g.name} value={`${g.share}%`} share={g.share} />
              </li>
            ))}
          </ul>
        </Ruled>
      )}

      {dec.length > 1 && (
        <Ruled title="Discos por década" className="flex flex-col">
          {/* Un histograma con sus huecos: sin las décadas vacías esto sería
              un ranking, y el agujero de los ochenta dice tanto como el pico
              de los setenta. */}
          <ul className="mt-4 flex min-h-[8.5rem] flex-1 gap-1">
            {dec.map((d) => (
              <li key={d.decade} className="flex flex-1 flex-col gap-1.5">
                <Tooltip label={`${d.count} ${d.count === 1 ? "disco" : "discos"}`} side="top">
                  <span className="relative flex-1">
                    <span
                      className={`absolute inset-x-0 bottom-0 ${d.count === peak ? "bg-paper" : "bg-paper/25"}`}
                      style={{ height: `${Math.max((d.count / peak) * 100, 1)}%` }}
                    />
                    <span className="sr-only">
                      {d.decade}: {d.count}
                    </span>
                  </span>
                </Tooltip>
                <span aria-hidden className="text-center text-micro tabular-nums leading-none text-content-muted">
                  {String(d.decade).slice(2)}
                </span>
              </li>
            ))}
          </ul>
        </Ruled>
      )}

      {artists.length > 0 && (
        <Ruled title="Artistas con más discos">
          <ul>
            {artists.map((a) => (
              <li key={a.name}>
                <Link href={`/artista/${artistSlug(a.name)}`} known={{ name: a.name }} className="block transition-opacity hover:opacity-70">
                  <RuledRow label={a.name} value={a.count} />
                </Link>
              </li>
            ))}
          </ul>
        </Ruled>
      )}

      {labels.length > 0 && (
        <Ruled title="Sellos con más discos">
          <ul>
            {labels.map((l) => (
              <li key={l.name}>
                <RuledRow label={l.name} value={l.count} share={l.share} />
              </li>
            ))}
          </ul>
        </Ruled>
      )}
    </div>
  );
}
