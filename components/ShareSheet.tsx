"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import RecommendSheet from "@/components/recommend/RecommendSheet";
import { useSocial } from "@/hooks/useSocial";
import type { RecommendThing } from "@/lib/recommend-text";
import { useDevice } from "@/hooks/useDevice";
import { useToast } from "@/components/ui/Toast";
import { canShareNatively, copy as copyText, saveFile, share as shareNative } from "@/lib/platform";

/**
 * Handing something to someone else.
 *
 * The thing being handed over is a picture, not a link. A link to a collection
 * app asks the person on the other end to leave the app they are in, load a
 * page and meet a login; a 9:16 card is native to where sharing actually
 * happens, works inside Instagram or WhatsApp without going anywhere, and
 * carries the address at the bottom for anybody who does want the page.
 *
 * Built for a phone, because that is where this is used — a story is composed
 * on a phone, always. On a desktop the same sheet appears with the copy and
 * download rows doing the work, since there is no share target to hand a file
 * to.
 *
 * The image is generated on the server the moment this opens, which takes
 * about a second. That wait is why the preview exists: it shows what is about
 * to be shared, so the second is spent looking at something rather than at a
 * spinner over a button that has not done anything yet.
 */
export default function ShareSheet({
  open,
  onClose,
  image,
  note,
  link,
  title,
  filename,
  thing,
}: {
  open: boolean;
  onClose: () => void;
  /**
   * The 9:16 card, generated on demand. Sin ella solo se comparte el enlace:
   * un rack que no es público no tiene imagen.
   */
  image?: string;
  /** a quién le abre el enlace, cuando no es a cualquiera */
  note?: string;
  /** where the card points, for the copy row */
  link: string;
  /** what is being shared, said in the share dialog */
  title: string;
  filename: string;
  /**
   * Qué disco o rack es, para mandárselo a alguien de Rackr. Sin él, sin
   * cuenta, o si el servidor no lo sabe hacer todavía, la opción no está.
   */
  thing?: RecommendThing;
}) {
  const toast = useToast();
  const { isPhone, isTablet } = useDevice();
  const [file, setFile] = useState<File | null>(null);
  const { features } = useSocial();
  const [recommending, setRecommending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const asked = useRef<string | null>(null);

  /**
   * Fetch the card as a file, not just as an `<img src>`.
   *
   * The preview and the share need the same bytes, and asking the server twice
   * would render the image twice. Holding the blob also means the share
   * happens instantly when pressed — inside the user gesture, which is the
   * only place iOS will open a share sheet at all.
   */
  useEffect(() => {
    if (!open || !image || asked.current === image) return;
    asked.current = image;
    setFailed(false);
    // la de otro disco no puede quedarse puesta mientras llega esta
    setFile(null);
    let alive = true;
    let settled = false;
    // sin respuesta no hay ni imagen ni «Reintentar»: a los 20 s se da por perdida
    fetch(image, { signal: AbortSignal.timeout(20_000) })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const blob = await r.blob();
        if (!alive) return;
        settled = true;
        setFile(new File([blob], filename, { type: "image/png" }));
      })
      .catch(() => {
        if (!alive) return;
        asked.current = null;
        setFailed(true);
      });
    return () => {
      alive = false;
      // cerrada a medias: al reabrir se vuelve a pedir
      if (!settled) asked.current = null;
    };
  }, [open, image, filename, tries]);

  const previewUrl = useObjectUrl(file);
  // en un ordenador sin hoja del sistema, «compartir» la imagen es bajársela:
  // un botón que lo dice, y no dos que hacen lo mismo
  const native = open && canShareNatively();

  const share = async () => {
    if (image && !file) return;
    setBusy(true);
    try {
      // sin hoja del sistema (escritorio), la imagen se descarga: es lo que
      // se quería llevarse
      if (!canShareNatively()) return download();
      // con imagen si el sistema la acepta; si no, el enlace (lib/platform)
      const result = await shareNative(
        file ? { title, url: link, text: `${title} · ${link}`, files: [file] } : { title, url: link },
      );
      if (result === "copied") toast.show("Enlace copiado");
    } finally {
      setBusy(false);
    }
  };

  // guardar la imagen pasa por lib/platform: en la app nativa irá a Fotos o Archivos
  const download = () => {
    if (file) saveFile(filename, file);
  };

  const copy = async () => {
    toast.show((await copyText(link)) ? "Enlace copiado" : "No hemos podido copiar el enlace");
  };

  return (
    <>
    <Sheet open={open} onClose={onClose} title="Compartir" size={image ? "tall" : "auto"}>
      <div className="scroll-y min-h-0 flex-1 overflow-y-auto px-5 pb-8">
        {/**
         * The card itself, at the shape it will be shared in.
         *
         * Showing a 9:16 preview rather than a square thumbnail is the whole
         * reassurance: people want to know what is about to appear on their
         * story before it appears on their story.
         */}
        {!image ? (
          note && <p className="mx-auto mt-4 w-full max-w-[340px] text-sub text-content-secondary">{note}</p>
        ) : failed ? (
          <div className="mx-auto mt-2 flex w-full max-w-[340px] items-center justify-between gap-4 rounded-capsule bg-fill-subtle py-2 pl-4 pr-2">
            <p role="alert" className="text-sub text-content-secondary">No se ha podido crear la imagen</p>
            <Button size="sm" variant="ghost" onClick={() => setTries((n) => n + 1)}>
              Reintentar
            </Button>
          </div>
        ) : (
        <div className="mx-auto mt-2 w-full max-w-[260px] overflow-hidden sm:max-w-[170px] rounded-[10px] bg-fill-subtle">
          <div className="relative aspect-[9/16] w-full">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <span className="text-caption text-content-faint">
                  Creando la imagen…
                </span>
              </div>
            )}
          </div>
        </div>
        )}

        <div className="mx-auto mt-6 w-full max-w-[340px] space-y-2.5">
          {thing && features?.recommendations && (
            <button
              onClick={() => setRecommending(true)}
              className="pressable flex h-12 w-full items-center justify-center rounded-full border border-line-strong text-body text-paper transition-colors hover:border-line-focus"
            >
              A alguien de Rackr
            </button>
          )}
          {(image || native) && (
          <button
            onClick={share}
            disabled={(image && !file) || busy}
            className="pressable flex h-12 w-full items-center justify-center gap-2 rounded-full bg-paper text-body font-medium text-ink disabled:opacity-35"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path
                d="M8 11V2.5 M4.8 5.4 L8 2.2 L11.2 5.4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M3 9.5v3.2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            {!image ? "Compartir enlace" : native ? "Compartir imagen" : "Descargar imagen"}
          </button>
          )}

          {image && native && (
            <button
              onClick={download}
              disabled={!file}
              className="pressable flex h-12 w-full items-center justify-center rounded-full border border-line-strong text-body text-paper disabled:opacity-35"
            >
              {isPhone || isTablet ? "Guardar en el carrete" : "Descargar imagen"}
            </button>
          )}

          <button
            onClick={copy}
            className={
              image || native
                ? "pressable flex h-12 w-full items-center justify-center rounded-full text-body text-content-secondary transition-colors hover:text-paper"
                : "pressable flex h-12 w-full items-center justify-center rounded-full bg-paper text-body font-medium text-ink"
            }
          >
            Copiar enlace
          </button>
        </div>
      </div>
    </Sheet>
      {thing && (
        <RecommendSheet
          open={open && recommending}
          onClose={() => setRecommending(false)}
          onSent={onClose}
          thing={thing}
          link={link}
        />
      )}
    </>
  );
}

/** A blob URL that is revoked when the blob changes or the sheet goes away. */
function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
