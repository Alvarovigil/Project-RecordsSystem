"use client";

import { useEffect, useRef, useState } from "react";
import { cleanArtist } from "@/lib/artist";
import { largeCover, realCover } from "@/lib/cover";
import { loadImage as load, sharperCover } from "@/lib/cover-sharper";
import type { Vinyl } from "@/lib/types";
import { discFor, labelsOf } from "@/lib/vinyl/find";
import { labelCanvas, paperInks } from "@/lib/vinyl/paper";
import { seedOf, tintOf } from "@/lib/vinyl/paint";
import { loadLabel } from "@/lib/vinyl/ready";
import { faceAt, facesOf, printOf } from "@/lib/vinyl/print";
import { inksFrom, NEUTRAL } from "@/lib/visuals/color";
import { CUT } from "@/lib/visuals/label";
import type { OnStage } from "@/lib/visuals/types";

/** lo que mide en pantalla, en píxeles de verdad */
const across = () => Math.round(Math.min(1400, Math.min(innerWidth, innerHeight) * CUT * 1.1 * Math.min(2, devicePixelRatio || 1)));

/** sin saber qué suena: negro, y el logotipo en medio */
async function blankLabel(): Promise<HTMLCanvasElement> {
  const logo = await load("/logo.svg");
  const canvas = document.createElement("canvas");
  const px = (canvas.width = canvas.height = across());
  canvas.dataset.still = "";
  const g = canvas.getContext("2d")!;
  g.fillStyle = "rgb(13 13 13)";
  g.fillRect(0, 0, px, px);
  if (!logo) return canvas;
  const w = px * 0.5;
  const h = (w * logo.naturalHeight) / logo.naturalWidth;
  g.globalAlpha = 0.92;
  g.drawImage(logo, (px - w) / 2, (px - h) / 2, w, h);
  return canvas;
}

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

  const faces = vinyl ? facesOf(vinyl.tracklist ?? []) : [];
  const face = faceAt(faces, song);
  // la canción importa solo si no hay lista: es lo único que se imprime
  const key = vinyl ? `${vinyl.id}:${face}:${faces.length > 1 ? "" : vinyl.tracklist?.[0]?.title ?? ""}` : "";
  const latest = useRef({ vinyl, faces, face });
  latest.current = { vinyl, faces, face };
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
      // a pantalla completa, una de seiscientos píxeles se ve blanda
      const need = Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1);
      const { vinyl } = latest.current;
      if (!img || !vinyl || img.naturalWidth >= Math.min(1400, need)) return;
      const sharp = await sharperCover(src, img, cleanArtist(vinyl.artist), vinyl.title);
      if (alive && sharp) setCover(sharp);
    })();
    return () => {
      alive = false;
    };
  }, [src, on]);

  useEffect(() => {
    if (!on) return void (away.current.label = true);
    const { vinyl, faces, face } = latest.current;
    if (away.current.label && shown.current !== (vinyl?.id ?? null)) setLabel(null);
    away.current.label = false;
    let alive = true;
    if (!vinyl) {
      shown.current = null;
      void blankLabel().then((canvas) => alive && setLabel(canvas));
      return () => {
        alive = false;
      };
    }
    const show = (canvas: HTMLCanvasElement) => {
      if (!alive) return;
      shown.current = vinyl.id;
      setLabel(canvas);
    };
    void (async () => {
      const front = realCover(vinyl);
      const inks = front ? await inksFrom(front) : NEUTRAL;
      const who = { title: vinyl.title, artist: cleanArtist(vinyl.artist) };
      // la del aro en el borde, aquí no: tras el hueco parece que no llega a llenarlo
      const drawn = seedOf(String(vinyl.discogsId ?? vinyl.id));
      const seed = drawn % 3 === 1 ? drawn + 1 : drawn;
      const own = { label: vinyl.label, catno: null, year: String(vinyl.year || ""), tracks: vinyl.tracklist ?? [] };
      const quick = () => labelCanvas(across(), { print: printOf(who, own, face), inks: paperInks(inks, null), seed });
      // al dar la vuelta al mismo disco se espera a la otra cara, sin pasar por esta
      if (alive && shown.current !== vinyl.id) show(quick());
      const disc = vinyl.discogsId ? await discFor(vinyl.discogsId) : null;
      if (!alive) return;
      // sin saber el color del vinilo no hay disco que dibujar, pero sí galleta
      const several = (disc?.discs.length ?? 0) > 1;
      // dos caras por disco: la C y la D son del segundo
      const nth = several && faces.length === disc!.discs.length * 2 ? face >> 1 : 0;
      const all =
        vinyl.discogsId && (!disc || ((several || disc.labels[0]?.at.kind === "label") && faces.length > 1))
          ? await labelsOf(vinyl.discogsId)
          : [];
      // tantas fotos como caras: van en orden. Si no cuadran, la primera
      const shot = all.length === faces.length ? all[face] : disc ? disc.labels[nth] : all[0];
      const photo = shot ? await loadLabel(shot.whole ?? shot, 200) : null;
      if (!alive) return;
      if (!disc && !photo) return show(quick());
      const print = printOf(who, own, face);
      if (disc) Object.assign(print, { catno: disc.facts.catno, label: disc.facts.label ?? own.label });
      show(labelCanvas(across(), { photo, print, inks: paperInks(inks, disc && tintOf(disc.discs[nth].look)), seed }));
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
