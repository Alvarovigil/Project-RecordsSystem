"use client";

import RetryImg from "@/components/ui/RetryImg";
import ShareIcon from "@/components/ui/ShareIcon";
import Tooltip from "@/components/ui/Tooltip";
import { coverFor } from "@/lib/cover";
import { usePlaybackContext } from "@/lib/playback-context";
import type { Vinyl } from "@/lib/types";

/**
 * Los mandos de la estantería de escritorio: el botón grande es el de lo que
 * suena, y el pequeño, que sale al alejarse de ese disco, pone el de delante.
 *
 * Todo se mueve con transforms de CSS a propósito: la estantería en 3D ocupa el
 * hilo principal, y lo animado desde JavaScript iba a tirones.
 */
export default function Transport({
  left = "50%",
  idle = false,
  playing,
  disabled,
  onToggle,
  onPrev,
  onNext,
  elsewhere,
  front,
  onPlayFront,
  share,
}: {
  /** el centro: con la ficha fuera se va con el disco a la mitad libre */
  left?: string;
  idle?: boolean;
  playing: boolean;
  disabled: boolean;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** suena uno que no es el de delante */
  elsewhere: boolean;
  front: Vinyl | null;
  onPlayFront: () => void;
  /** compartir lo que se ve; va aparte, a la derecha, para no mover el centro */
  share?: { label: string; onClick: () => void } | null;
}) {
  const { canPlay } = usePlaybackContext();
  return (
      <div
        style={{ left }}
        className="pointer-events-none absolute bottom-0 z-20 -translate-x-1/2 py-7 transition-[left] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
      >
        <div
          className={`relative transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            elsewhere ? "-translate-x-[29px]" : "translate-x-0"
          }`}
        >
          <div
            inert={idle}
            className={`relative flex items-center gap-10 transition-opacity duration-300 ${
              idle ? "opacity-0" : "pointer-events-auto"
            }`}
          >
            <button
              onClick={onPrev}
              className="hit -m-3 p-3 text-paper/70 hover:text-paper transition"
              aria-label="Anterior"
            >
              <Skip dir="prev" />
            </button>

            {/* play / pause of what sounds */}
            <button
              onClick={onToggle}
              disabled={disabled}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-paper/30 text-paper hover:border-paper/80 transition disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label={playing ? "Pausar" : "Reproducir"}
            >
              {playing ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <rect x="3" y="2" width="3" height="10" fill="currentColor" />
                  <rect x="8" y="2" width="3" height="10" fill="currentColor" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M3 2 L12 7 L3 12 Z" fill="currentColor" />
                </svg>
              )}
            </button>

            {/* play THIS record. Always mounted so its cover is decoded long
                before it shows — mounting it on demand made the artwork pop in. */}
            {/* the wrapper must never take clicks: it overlaps the Next arrow,
                and while the button was hidden it silently ate them */}
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 ml-[34px] -translate-y-1/2"
              aria-hidden={!elsewhere}
            >
              <Tooltip label="Reproducir este disco" side="top">
                <button
                  onClick={onPlayFront}
                  disabled={!front || !canPlay(front) || !elsewhere}
                  tabIndex={elsewhere ? 0 : -1}
                  aria-label="Reproducir este disco"
                  className={`relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-paper/25 bg-ink text-paper transition-[opacity,transform,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-paper/70 ${
                    elsewhere
                      ? "pointer-events-auto scale-100 opacity-100"
                      : "pointer-events-none scale-75 opacity-0"
                  }`}
                >
                  {front && (
                    <>
                      <RetryImg
                        src={coverFor(front)}
                        alt=""
                        className="absolute inset-0 h-full w-full rounded-full object-cover"
                      />
                      <span className="absolute inset-0 rounded-full bg-ink/40" />
                      <svg
                        className="relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
                        width="13"
                        height="13"
                        viewBox="0 0 14 14"
                        fill="none"
                      >
                        <path
                          d="M3 2 L12 7 L3 12 Z"
                          fill="#fff"
                          stroke="#fff"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </>
                  )}
                </button>
              </Tooltip>
            </div>

            {/* the next arrow steps aside to make room for the satellite */}
            <button
              onClick={onNext}
              className={`hit -m-3 p-3 text-paper/70 hover:text-paper transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                elsewhere ? "translate-x-[36px]" : "translate-x-0"
              }`}
              aria-label="Siguiente"
            >
              <Skip dir="next" />
            </button>
          </div>
          {share && (
            <Tooltip label={share.label} side="top">
              <button
                onClick={share.onClick}
                aria-label={share.label}
                // un paso más allá de «Siguiente»
                className={`appear hit pointer-events-auto absolute left-full top-1/2 ml-7 -translate-y-1/2 p-3 text-paper/70 transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-paper ${
                  elsewhere ? "translate-x-[36px]" : "translate-x-0"
                }`}
              >
                <ShareIcon size={16} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>
  );
}

function Skip({ dir }: { dir: "prev" | "next" }) {
  const flip = dir === "prev" ? "scale(-1, 1)" : undefined;
  return (
    <svg width="22" height="14" viewBox="0 0 22 14" fill="none" style={{ transform: flip }}>
      <path d="M2 2 L11 7 L2 12 Z" fill="currentColor" />
      <rect x="13" y="2" width="2" height="10" fill="currentColor" />
    </svg>
  );
}
