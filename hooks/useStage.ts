"use client";

import { useEffect, useRef, useState } from "react";
import { loadLabel } from "@/hooks/useDisc";
import { cleanArtist } from "@/lib/artist";
import { largeCover, realCover } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import { discFor, labelsOf } from "@/lib/vinyl/find";
import { labelCanvas, paperInks } from "@/lib/vinyl/paper";
import { seedOf, tintOf } from "@/lib/vinyl/paint";
import { faceAt, facesOf, printOf } from "@/lib/vinyl/print";
import { inksFrom, inksOf } from "@/lib/visuals/color";
import type { OnStage } from "@/lib/visuals/types";

async function load(src: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** lo que mide en pantalla, en píxeles de verdad */
const across = () => Math.round(Math.min(1400, Math.min(innerWidth, innerHeight) * 0.62 * Math.min(1.5, devicePixelRatio || 1)));

/** sin nada puesto, una de prueba: papel en blanco y el nombre de la casa */
const testPressing = () =>
  labelCanvas(across(), {
    print: { title: "", artist: "", label: "Rackr Club" },
    inks: [[232, 227, 214], inksOf([])[0]],
    seed: 1,
  });

/**
 * La portada en grande y la galleta de lo que suena, para el visual que las
 * enseña. La galleta compuesta sale enseguida; la de verdad, si la hay, ocupa su
 * sitio en cuanto se encuentra. Con una foto por cara, la de la cara que suena.
 */
export function useStage(vinyl: Vinyl | null, song: number, on: boolean): OnStage {
  const [cover, setCover] = useState<HTMLImageElement | null>(null);
  const [label, setLabel] = useState<HTMLCanvasElement | null>(null);
  /** de qué son las que hay; al volver a este visual, las de otro disco no valen */
  const shown = useRef<string | null>(null);
  const front = useRef<string | null>(null);
  const away = useRef({ cover: false, label: false });

  const src = vinyl && realCover(vinyl);
  useEffect(() => {
    if (!on) return void (away.current.cover = true);
    if (away.current.cover && front.current !== src) setCover(null);
    away.current.cover = false;
    if (!src) return setCover(null);
    let alive = true;
    void (async () => {
      const big = largeCover(src);
      const img = (big !== src && (await load(big))) || (await load(src));
      if (!alive) return;
      front.current = src;
      setCover(img);
    })();
    return () => {
      alive = false;
    };
  }, [src, on]);

  const faces = vinyl ? facesOf(vinyl.tracklist ?? []) : [];
  const face = faceAt(faces, song);
  // la canción importa solo si no hay lista: es lo único que se imprime
  const key = vinyl ? `${vinyl.id}:${face}:${faces.length > 1 ? "" : vinyl.tracklist?.[0]?.title ?? ""}` : "";
  const latest = useRef({ vinyl, faces, face });
  latest.current = { vinyl, faces, face };
  useEffect(() => {
    if (!on) return void (away.current.label = true);
    const { vinyl, faces, face } = latest.current;
    if (away.current.label && shown.current !== (vinyl?.id ?? null)) setLabel(null);
    away.current.label = false;
    if (!vinyl) {
      shown.current = null;
      return setLabel(testPressing());
    }
    let alive = true;
    const show = (canvas: HTMLCanvasElement) => {
      if (!alive) return;
      shown.current = vinyl.id;
      setLabel(canvas);
    };
    void (async () => {
      const front = realCover(vinyl);
      const inks = front ? await inksFrom(front) : inksOf([]);
      const who = { title: vinyl.title, artist: cleanArtist(vinyl.artist) };
      const seed = seedOf(String(vinyl.discogsId ?? vinyl.id));
      const own = { label: vinyl.label, catno: null, year: String(vinyl.year || ""), tracks: vinyl.tracklist ?? [] };
      const quick = () => labelCanvas(across(), { print: printOf(who, own, face), inks: paperInks(inks, null), seed });
      // al dar la vuelta al mismo disco se espera a la otra cara, sin pasar por esta
      if (alive && shown.current !== vinyl.id) show(quick());
      const disc = vinyl.discogsId ? await discFor(vinyl.discogsId) : null;
      if (!alive) return;
      // sin saber el color del vinilo no hay disco que dibujar, pero sí galleta
      const all =
        vinyl.discogsId && (!disc || (disc.label?.at.kind === "label" && faces.length > 1))
          ? await labelsOf(vinyl.discogsId)
          : [];
      // tantas fotos como caras: van en orden. Si no cuadran, la primera
      const shot = all.length === faces.length ? all[face] : disc?.label ?? all[0];
      const photo = shot ? await loadLabel(shot, 200) : null;
      if (!alive) return;
      if (!disc && !photo) return show(quick());
      const print = printOf(who, own, face);
      if (disc) Object.assign(print, { catno: disc.facts.catno, label: disc.facts.label ?? own.label });
      show(labelCanvas(across(), { photo, print, inks: paperInks(inks, disc && tintOf(disc.discs[0].look)), seed }));
    })();
    return () => {
      alive = false;
    };
  }, [key, on]);

  const [stage, setStage] = useState<OnStage>({ cover: null, label: null, known: false });
  const known = Boolean(vinyl);
  useEffect(() => setStage({ cover, label, known }), [cover, label, known]);
  return stage;
}
