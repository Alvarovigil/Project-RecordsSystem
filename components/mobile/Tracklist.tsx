"use client";

import { useEffect, useMemo, useState } from "react";
import Card from "@/components/ui/Card";
import { placeTracks, type PlacedTrack } from "@/lib/tracklist";
import { usePlaybackContext } from "@/lib/playback-context";
import { minutesOf, songKey, trackSound } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/**
 * The tracklist, as the object rather than as a table.
 *
 * A record is not a list of twelve songs. It is one or two or four discs, each
 * with two sides, and you play a side and then get up and turn it over. The
 * old list knew about sides and printed them all at once, which is the right
 * fact told in the wrong shape: a double LP came out as four headings in a
 * column, and nothing said there were two objects in the sleeve.
 *
 * So a disc at a time, with its two sides under it, and arrows to step between
 * them. The heading says which one you are holding — "Vinilo 1 de 2" — and
 * where there is only one disc it says nothing clever and goes back to
 * "Canciones".
 *
 * **And the titles play.** A record here has exactly one preview, found at
 * import, which is enough to answer "what does this sound like" and nothing at
 * all for a list of songs; a list of titles you cannot press was the most
 * database-like thing left on this screen. See /api/preview/album: one lookup
 * per record, cached forever, matched by title.
 */

/** the number a listener reads: "A1" → 1, "1B3" → 3, otherwise its order */
function trackNumber(position: string, fallback: number) {
  const m = position.match(/(\d+)\s*$/);
  return m ? m[1] : String(fallback);
}

export default function Tracklist({
  vinyl,
  spread = false,
}: {
  vinyl: Vinyl;
  /**
   * Todas las caras a la vista, en columnas, como una contraportada. Con sitio
   * de sobra no hace falta pasar de un vinilo a otro; en el móvil, sí.
   */
  spread?: boolean;
}) {
  const audio = usePlaybackContext();
  const { playing, loading } = audio;
  const nowPlayingId = audio.nowPlaying?.id;
  const parsed = useMemo(() => placeTracks(vinyl.tracklist ?? []), [vinyl.tracklist]);
  const discs = useMemo(
    () => Array.from(new Set(parsed.map((p) => p.disc))).sort((a, b) => a - b),
    [parsed],
  );
  const [at, setAt] = useState(0);
  useEffect(() => setAt(0), [vinyl.id]);

  /**
   * `null` mientras se buscan, `{}` cuando no hay ninguno.
   *
   * La diferencia importa en pantalla: mientras no se sabe, una canción no
   * puede parecer que no se puede escuchar — se enseña el hueco del botón y ya.
   * Dar por muerta una lista que todavía está cargando es la manera más rápida
   * de que nadie vuelva a intentarlo.
   */
  const [found, setFound] = useState<{ tracks: Record<string, string>; whole?: boolean; failed?: boolean } | null>(null);
  const previews = found && found.tracks;
  useEffect(() => {
    if (!vinyl.artist || !vinyl.title) return;
    let alive = true;
    setFound(null);
    const q = new URLSearchParams({ artist: vinyl.artist, album: vinyl.title });
    if (vinyl.discogsId) q.set("id", String(vinyl.discogsId));
    fetch(`/api/preview/album?${q}`)
      .then((r) => r.json())
      .then((d) => alive && setFound({ ...d, tracks: d.tracks ?? {}, failed: Boolean(d.failed || d.error) }))
      .catch(() => alive && setFound({ tracks: {}, failed: true }));
    return () => {
      alive = false;
    };
  }, [vinyl.id, vinyl.artist, vinyl.title, vinyl.discogsId]);

  // la lista y el botón grande dicen lo mismo: si no hay nada, no hay nada
  const { setMute } = audio;
  useEffect(() => {
    if (found && !found.failed && !found.whole && !parsed.some((p) => found.tracks[songKey(p.track.title)])) setMute(vinyl);
  }, [found, parsed, setMute, vinyl]);

  if (parsed.length === 0) return null;

  const disc = discs[Math.min(at, discs.length - 1)];
  const many = discs.length > 1;
  const onThisDisc = parsed.filter((p) => p.disc === disc);
  const sides = Array.from(new Set(onThisDisc.map((p) => p.side).filter(Boolean)));
  const playableCount = previews
    ? onThisDisc.filter((p) => !p.heading && previews[songKey(p.track.title)]).length
    : 0;

  const songsOf = (rows: PlacedTrack[]) => (
    <ol>
      {rows.map(({ track, index, heading }) => {
        if (heading)
          return (
            <li key={index} className="px-5 pb-1 pt-3 text-sub text-content-secondary">
              {track.title}
            </li>
          );
        const preview = previews?.[songKey(track.title)];
        const id = `${vinyl.id}#${index}`;
        const current = nowPlayingId === id;
        const playable = Boolean(preview);
        const press = () =>
          preview && audio.toggle(trackSound(vinyl, index, track.title, preview));

        return (
          <li key={index}>
            <button
              disabled={!playable}
              onClick={press}
              aria-label={
                current && playing ? `Pausar ${track.title}` : `Escuchar ${track.title}`
              }
              className={`group/track flex w-full items-center gap-3 px-5 ${spread ? "py-1.5" : "py-2.5"} text-left text-sub transition-colors ${
                current ? "bg-fill-subtle" : playable ? "pressable hover:bg-fill-subtle" : "cursor-default"
              }`}
            >
              {/* El número se convierte en el medidor mientras suena:
                  una columna, dos estados, y ningún control que
                  aparezca empujando el título de lado. */}
              <span className="mono flex w-5 shrink-0 justify-center text-caption text-content-faint">
                {current ? (
                  <span aria-hidden className="flex h-3 items-end gap-[2px]">
                    {[0, 1, 2].map((b) => (
                      <span
                        key={b}
                        className={`w-[2px] bg-accent ${playing ? "sound-bar" : ""}`}
                        style={{
                          animationDelay: `${b * 140}ms`,
                          height: playing ? undefined : "45%",
                        }}
                      />
                    ))}
                  </span>
                ) : (
                  trackNumber(track.position ?? "", index + 1)
                )}
              </span>

              <span
                /* dos líneas antes que cortar: con la letra al 130 % en
                   un teléfono estrecho, una sola dejaba ocho letras */
                className={`min-w-0 flex-1 line-clamp-2 break-words ${
                  current ? "text-accent" : playable ? "text-paper" : "text-content-muted"
                }`}
              >
                {track.title}
              </span>

              {track.duration && (
                <span className="mono shrink-0 text-caption text-content-faint">
                  {track.duration}
                </span>
              )}

              {/**
               * El play, visible.
               *
               * La fila entera se podía pulsar y nada lo decía: una
               * lista de títulos idéntica a la de cualquier ficha de
               * catálogo, en la que había que adivinar que ahí
               * pasaba algo. Un triángulo en un círculo lo dice sin
               * palabras, y ocupa su columna siempre — también en
               * las canciones sin fragmento y mientras se buscan —
               * para que ningún título se mueva de sitio cuando
               * aparece.
               *
               * En el ratón basta con que se encienda al pasar por
               * encima; con un dedo no hay «por encima», así que en
               * pantalla táctil está siempre puesto.
               */}
              <span
                aria-hidden
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                  current
                    ? "bg-paper text-ink"
                    : playable
                      ? spread
                        ? "text-paper/50 group-hover/track:bg-fill group-hover/track:text-paper"
                        : "bg-fill text-paper opacity-100 sm:opacity-0 sm:group-hover/track:opacity-100"
                      : "opacity-0"
                }`}
              >
                {current && loading ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" />
                ) : current && playing ? (
                  <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden>
                    <rect x="3" y="2" width="3" height="10" rx="0.6" fill="currentColor" />
                    <rect x="8" y="2" width="3" height="10" rx="0.6" fill="currentColor" />
                  </svg>
                ) : (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 14 14"
                    aria-hidden
                    className="translate-x-[1px]"
                  >
                    <path d="M3 1.8 L12 7 L3 12.2 Z" fill="currentColor" />
                  </svg>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );

  if (spread) {
    const songs = parsed.filter((p) => !p.heading);
    const total = minutesOf(songs.map((p) => p.track.duration));
    const faces = discs.flatMap((d) => {
      const own = parsed.filter((p) => p.disc === d);
      return Array.from(new Set(own.map((p) => p.side))).map((side) => ({
        key: `${d}${side}`,
        name: [many && `Disco ${d}`, side && `Cara ${side}`].filter(Boolean).join(" · "),
        rows: own.filter((p) => p.side === side),
      }));
    });
    return (
      <Card padded={false}>
        <header className="flex items-baseline justify-between gap-3 px-5">
          <h3 className="text-body font-medium text-paper">Canciones</h3>
          <span className="text-caption text-content-faint">
            {[String(songs.length), total]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </header>
        <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(280px,40%)),1fr))] gap-y-7">
          {faces.map((f) => {
            const time = minutesOf(f.rows.filter((p) => !p.heading).map((p) => p.track.duration));
            return (
              <section key={f.key} aria-label={f.name || "Canciones"} className="min-w-0">
                {f.name && (
                  <h4 className="label mx-5 flex items-baseline justify-between gap-3 border-b border-line pb-2.5 text-content-faint">
                    {f.name}
                    {time && faces.length > 1 && (
                      <span className="mono text-caption normal-case tracking-normal">{time}</span>
                    )}
                  </h4>
                )}
                <div className="mt-1.5">{songsOf(f.rows)}</div>
              </section>
            );
          })}
        </div>
        {previews !== null && !songs.some((p) => previews[songKey(p.track.title)]) && (
          <p className="mt-4 px-5 text-caption text-content-muted">
            No hay fragmentos de este disco para escuchar.
          </p>
        )}
      </Card>
    );
  }

  return (
    <Card padded={false}>
      <header className="flex items-center justify-between gap-3 px-5 pb-1">
        <div className="min-w-0">
          <h3 className="text-body font-medium text-paper">
            {many ? `Vinilo ${at + 1} de ${discs.length}` : "Canciones"}{" "}
            {playableCount > 0 && (
              <span className="ml-2 whitespace-nowrap text-caption font-normal text-content-faint">
                {playableCount} para escuchar
              </span>
            )}
          </h3>
          {/* Qué se puede escuchar aquí, dicho una vez. Sin esto, una lista sin
              fragmentos y una lista que todavía está cargando se ven igual: doce
              títulos que no responden. */}
          {previews !== null && playableCount === 0 && (
            <p className="mt-0.5 text-caption text-content-muted">
              {many ? "Sin fragmentos en este vinilo" : "Sin fragmentos para este disco"}
            </p>
          )}
        </div>
        {many && (
          // 8px between the two: their 44px hit layers meet without overlapping
          <div className="flex items-center gap-2">
            <Step dir="prev" disabled={at === 0} onClick={() => setAt((n) => n - 1)} />
            <Step
              dir="next"
              disabled={at >= discs.length - 1}
              onClick={() => setAt((n) => n + 1)}
            />
          </div>
        )}
      </header>

      <div className="mt-3">
        {(sides.length ? sides : [""]).map((side, si) => {
          const rows = onThisDisc.filter((p) => (side ? p.side === side : true));
          const songs = rows.filter((p) => !p.heading).length;
          return (
            <div key={side || si} className={si > 0 ? "mt-5" : ""}>
              {side && (
                <h4 className="px-5 pb-1.5 label text-content-faint">
                  {`Cara ${side} · ${songs === 1 ? "1 canción" : `${songs} canciones`}`}
                </h4>
              )}
              {songsOf(rows)}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** one step between discs: a 36px target for a 10px glyph */
function Step({
  dir,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "prev" ? "Vinilo anterior" : "Vinilo siguiente"}
      className="pressable hit flex h-9 w-9 items-center justify-center rounded-full text-content-secondary transition-colors hover:bg-fill hover:text-paper disabled:pointer-events-none disabled:opacity-25"
    >
      <svg width="9" height="14" viewBox="0 0 10 16" fill="none" aria-hidden>
        <path
          d={dir === "prev" ? "M6.8 1.5 L2 8 L6.8 14.5" : "M3.2 1.5 L8 8 L3.2 14.5"}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
