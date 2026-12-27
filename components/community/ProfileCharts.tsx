"use client";

import { genreLabel } from "@/lib/doors";
import Link from "next/link";
import { artistSlug, cleanArtist } from "@/lib/artist";
import { decades, distribution, topArtists } from "@/lib/collection-portrait";
import type { Vinyl } from "@/lib/types";
import Ruled, { RuledRow } from "./Ruled";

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
  const genres = distribution(records.map((r) => genreLabel(r.genre)));
  const dec = decades(records);
  const labels = distribution(records.map((r) => r.label), 3);
  const artists = topArtists(records.map((r) => ({ artist: cleanArtist(r.artist) })));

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
        <Ruled title="Discos por década">
          {/* Un histograma con sus huecos: sin las décadas vacías esto sería
              un ranking, y el agujero de los ochenta dice tanto como el pico
              de los setenta. */}
          <ul className="mt-4 flex h-[8.5rem] items-end gap-1">
            {dec.map((d) => (
              <li key={d.decade} className="flex h-full flex-1 flex-col justify-end gap-1.5">
                <span
                  className={`w-full ${d.count === peak ? "bg-paper" : "bg-paper/25"}`}
                  style={{ height: `${Math.max((d.count / peak) * 100, 1)}%` }}
                  title={`${d.decade}: ${d.count}`}
                />
                <span className="text-center text-micro tabular-nums text-content-muted">{String(d.decade).slice(2)}</span>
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
                <Link href={`/artista/${artistSlug(a.name)}`} className="block transition-opacity hover:opacity-70">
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
