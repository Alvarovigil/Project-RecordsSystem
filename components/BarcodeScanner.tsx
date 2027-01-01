"use client";

import type { SaySave } from "@/hooks/useLibrary";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import type { Vinyl } from "@/lib/types";
import { DEFAULT_ID, type Collection, RACK_NAME_MAX } from "@/lib/collections";
import Button from "@/components/ui/Button";
import { coverFor } from "@/lib/cover";
import RackMark from "./ui/RackMark";
import Sheet from "./ui/Sheet";
import CatalogueSheet from "./CatalogueSheet";
import { useToast } from "./ui/Toast";
import { useEntryGate, useIsVisitor, useWriteBlocked } from "@/hooks/useSession";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useFullLayer } from "@/hooks/useFullLayer";

import RetryImg from "@/components/ui/RetryImg";
import { RackAudienceLine } from "@/components/community/RackAudience";
import type { ListVisibility } from "@/lib/data/types";
import OwnedSheet from "@/components/OwnedSheet";
import { barcodeLength, cleanBarcode } from "@/lib/barcode";
import { countryLabel } from "@/lib/doors";
import {
  addsSomething,
  asksFirst,
  findOwned,
  indexOwned,
  ownedLine,
  seenFrom,
  type OwnedIndex,
  type OwnedMatch,
} from "@/lib/owned";
import { canUseCamera, haptic, openCamera } from "@/lib/platform";
import { useDevice } from "@/hooks/useDevice";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useOnce } from "@/hooks/useOnce";

type Match = {
  id: number;
  title: string;
  year?: number;
  country?: string;
  label?: string;
  thumb?: string;
  format?: string[];
};

/**
 * One pass of the camera over one sleeve.
 *
 * Note what is *not* here any more: a `saved` field. Reading a code no longer
 * writes anything, so there is nothing to undo and nothing to reverse — a scan
 * is a proposal sitting in the tray until you commit the run.
 */
type Scan = {
  key: string;
  code: string;
  /**
   * looking → asking the catalogue · ready → staged · known → ya lo
   * tienes, esta edición u otra: decides tú · busy → the catalogue asked us to wait (429) · unavailable → it
   * did not answer (503). Neither of the last two is «no encontrado».
   */
  status: "looking" | "ready" | "known" | "notfound" | "error" | "busy" | "unavailable";
  /** every edition the code could be; `pick` is the one the tray shows */
  results: Match[];
  pick: number;
  /** lo tuyo que coincide. Lo pone `judge`, nunca la respuesta del catálogo */
  owned?: OwnedMatch | null;
  /** «Añadir igualmente»: el disco tuyo sobre el que se decidió; `true`, ya se
      dio a «Añadir» y falló: no se vuelve a preguntar */
  accepted?: string | true;
};

type Props = {
  open: boolean;
  onClose: () => void;
  collections: Collection[];
  targetId: string;
  onTargetChange: (id: string) => void;
  onCreateList: (name: string, visibility?: ListVisibility) => Promise<string>;
  allVinilos: Vinyl[];
  /** resuelve a si se ha guardado de verdad, cuando quien lo da lo sabe */
  onSaveToList: (v: Vinyl, listId: string, say?: SaySave) => Promise<boolean> | void;
  /** «Deshacer» de un añadido: deja el disco donde estaba antes, sin alternar */
  onUndoAdd: (vinylId: string, listId: string, quiet?: boolean) => void;
  /** hand an unreadable code back to the text search, so the trail never ends */
  onSearchManually: (query: string) => void;
  /**
   * Skip the destination step. Set it when the camera is opened from inside a
   * rack you are already looking at — asking "where does this go" when the
   * answer is on screen behind the sheet is a question with one answer.
   */
  lockTarget?: boolean;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

/**
 * Whether this device can scan at all. Decided after mount: the camera only
 * exists on the client and only over https, and a button that leads nowhere is
 * worse than no button.
 */
export function useCanScan() {
  const [canScan, setCanScan] = useState(false);
  useEffect(() => {
    setCanScan(canUseCamera());
  }, []);
  return canScan;
}

/** The barcode mark, shared by every surface that offers the camera. */
export function BarcodeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M1 5.5V2.5A1.5 1.5 0 0 1 2.5 1h3M12.5 1h3A1.5 1.5 0 0 1 17 2.5v3M17 12.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M5.5 17h-3A1.5 1.5 0 0 1 1 15.5v-3"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path d="M4.6 5.4v7.2M7 5.4v7.2M9.6 5.4v7.2M13.4 5.4v7.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** "1969 · UK · LP" — whatever of it Discogs actually knows. */
function edition(m: Match) {
  const fmt = (m.format ?? []).find((f) => /LP|12"|10"|7"|Album/i.test(f));
  return [m.year, countryLabel(m.country), fmt].filter(Boolean).join(" · ");
}

/**
 * Adding records with the camera.
 *
 * The scanner exists for three errands, and they are not the same errand:
 * one record you just bought, the whole shelf you are registering for the
 * first time, and a sleeve you are holding in a shop that you want to
 * remember. What separates them is not the speed — it is **where the record
 * ends up**, and getting that wrong is not a small mistake: a run of scans in
 * a shop silently landing in your collection means the app now claims you own
 * records you held for ten seconds.
 *
 * So the flow has two beats instead of one.
 *
 * **First, the destination**, on its own screen, before the camera. It is one
 * tap, it is never inherited in silence from a session two weeks ago, and once
 * chosen it stays in the header as an opaque bar you cannot miss while
 * scanning. (`lockTarget` skips it when the answer is already on screen.)
 *
 * **Then, the tray.** Reading a code stages a proposal; it does not save. The
 * run is committed with one press at the end — one tap for one record and one
 * tap for eighty, so the shop and the shelf get the same rhythm without a mode
 * switch to explain. Two things fall out of that for free: swiping a card away
 * is now honestly a *discard* rather than the reversal-that-isn't-an-undo the
 * old notification stack had to keep apologising for, and there is a moment
 * where you can see what was matched before it is yours.
 *
 * That last part matters more than it sounds. A barcode is printed on a
 * sleeve, not on a release: the same digits list the reissue, the box set and
 * often the CD. The old scanner took the first result and said "Añadido", so
 * the wrong pressing entered your collection with no trace. The tray shows the
 * edition it chose and says how many others there were.
 */
export default function BarcodeScanner({
  open,
  onClose,
  collections,
  targetId,
  onTargetChange,
  onCreateList,
  allVinilos,
  onSaveToList,
  onUndoAdd,
  onSearchManually,
  lockTarget = false,
}: Props) {
  const toast = useToast();
  const gate = useEntryGate();
  /* Sin sesión no se pide la cámara: lo escaneado no se podría guardar en
     ningún sitio, y se perdía todo al llegar al «Añadir N». Se va a entrar
     antes de abrir nada; mientras se sabe si hay sesión, la cámara espera. */
  const blocked = useWriteBlocked();
  /* La primera vez, antes de que el sistema pida la cámara, se explica qué va
     a pasar y para qué la queremos. Un permiso que llega sin contexto se
     rechaza mucho más, y rechazado es difícil de recuperar. */
  const [primed, markPrimed] = useOnce("scanner-primer");
  /* «Prefiero escribir el código» es no a la cámara, no «ya lo he leído»: se
     quita la explicación por esta vez y no se le pide nada al sistema. */
  const [typeOnly, setTypeOnly] = useState(false);
  /** cada intento de abrir la cámara: subirlo la vuelve a pedir */
  const [cameraTry, setCameraTry] = useState(0);
  const { standalone } = useDevice();
  // el teclado se abre encima de la página: el campo sube con él
  const keyboard = useKeyboardInset(open);
  // a pantalla completa: el aviso no puede caer sobre «Teclea el código»
  useFullLayer(open);
  /* La bandeja y los mandos ocupan el fondo: el aviso va encima de ellos, no
     sobre «Añadir N a …» (un error con «Reintentar» tapaba justo el botón que
     reintenta). Se publica lo que miden en --layer-bottom-inset. */
  const trayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tray = trayRef.current;
    if (!open || !tray) return;
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty(
        "--layer-bottom-inset",
        `${Math.max(0, window.innerHeight - tray.getBoundingClientRect().top)}px`,
      );
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(tray);
    // con el borde: el teclado solo cambia el relleno de los mandos
    if (tray.nextElementSibling) ro.observe(tray.nextElementSibling, { box: "border-box" });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      root.style.removeProperty("--layer-bottom-inset");
    };
  }, [open]);
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stopFns = useRef<Array<() => void>>([]);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchable, setTorchable] = useState(false);
  const [typing, setTyping] = useState(false);
  /** lo que hay que decir de lo tecleado: corto, o ya en la bandeja */
  const [typeNote, setTypeNote] = useState<string | null>(null);
  const [tray, setScans] = useState<Scan[]>([]);
  const [flash, setFlash] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  /**
   * A scan opened to be read.
   *
   * The most common thing anybody does with a barcode in a shop is ask a
   * question about the record, not take it home — and until now the tray card
   * could only be swiped away or committed. The pressing details were the one
   * thing the scanner fetched and never showed.
   */
  const [looking, setLooking] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);
  const [leaving, setLeaving] = useState(false);
  /** el código que se va a buscar a mano al salir, si se sale por eso */
  const [byHand, setByHand] = useState<string | null>(null);
  /** el sistema está decidiendo si nos deja la cámara */
  const [opening, setOpening] = useState(false);
  /** lo último que ha pasado, para quien no ve la pantalla */
  const [said, setSaid] = useState({ text: "", n: 0 });
  // con número: dos fallos iguales seguidos son dos avisos, no uno
  const say = useCallback((text: string) => setSaid((x) => ({ text, n: x.n + 1 })), []);
  const [naming, setNaming] = useState(false);
  const [creating, setCreating] = useState(false);
  const [visibility, setVisibility] = useState<ListVisibility>("public");

  // The scan loop lives outside React's render cycle, so everything it needs to
  // decide must be readable synchronously from a ref.
  const seen = useRef<Map<string, number>>(new Map());
  /* Sin cuenta la estantería es de ejemplo: no hay nada «tuyo» que avisar.
     Mientras se guarda no cambia: cada disco guardado se avisaría a sí mismo. */
  const visitor = useIsVisitor();
  const live = useMemo(
    () => indexOwned(open && !visitor ? collections : [], allVinilos),
    [open, visitor, collections, allVinilos],
  );
  const ownedRef = useRef(live);
  if (!committingRef.current) ownedRef.current = live;
  const owned = ownedRef.current;
  const target = collections.find((c) => c.id === targetId) ?? collections[0];
  const targetRef = useRef(target);
  targetRef.current = target;
  const scans = useMemo(() => tray.map((s) => judge(s, owned, target)), [tray, owned, target]);
  const scansRef = useRef(scans);
  scansRef.current = scans;
  const collectionsRef = useRef(collections);
  collectionsRef.current = collections;
  const wantsCamera = useRef(false);
  const standaloneRef = useRef(standalone);
  standaloneRef.current = standalone;
  const targetChangeRef = useRef(onTargetChange);
  targetChangeRef.current = onTargetChange;

  const staged = useMemo(() => scans.filter((s) => s.status === "ready"), [scans]);

  const patch = useCallback(
    (key: string, next: Partial<Scan>) => {
      const before = scansRef.current.find((x) => x.key === key);
      if (before && next.status && next.status !== "looking") 
        say(spoken(judge({ ...before, ...next }, ownedRef.current, targetRef.current)));
      setScans((s) => s.map((x) => (x.key === key ? { ...x, ...next } : x)));
    },
    [say],
  );

  /** preguntar al catálogo por un código, y dejar la respuesta en su tarjeta */
  const lookup = useCallback(
    async (key: string, code: string) => {
      patch(key, { status: "looking" });
      try {
        const r = await fetch(`/api/discogs/barcode?code=${encodeURIComponent(code)}`);
        const data = await r.json().catch(() => ({}));
        // el límite del catálogo y su caída no son «no encontrado» (F5)
        if (r.status === 429 || data?.error === "rate_limited") return patch(key, { status: "busy" });
        if (r.status === 503 || data?.error === "unavailable")
          return patch(key, { status: "unavailable" });
        if (!r.ok) return patch(key, { status: "error" });
        const results: Match[] = data.results ?? [];
        if (results.length === 0) return patch(key, { status: "notfound" });

        /* ¿Ya lo tienes? Un código lo comparten varias ediciones: si una es
           justo la tuya, es esa la que tienes en la mano, no la primera. */
        const exact = results.findIndex((m) => {
          const held = ownedRef.current.byRelease.get(m.id);
          return held && held.place !== "wishlist";
        });
        patch(key, { status: "ready", results, pick: Math.max(0, exact) });
      } catch {
        // sin red: lo mismo que un catálogo que no contesta, y se reintenta igual
        patch(key, { status: "unavailable" });
      }
    },
    [patch],
  );

  const handleCode = useCallback(
    async (raw: string, typed = false) => {
      const code = cleanBarcode(raw);
      if (barcodeLength(code) !== "ok") return;
      // the camera reads the same sleeve 20 times a second; one scan per sleeve.
      // The clock restarts on every reading, so a sleeve held in front for ten
      // seconds is still one scan: it has to leave the frame to count again.
      const last = seen.current.get(code) ?? Number.NEGATIVE_INFINITY;
      const now = performance.now();
      seen.current.set(code, now);
      if (!typed && now - last < 4000) return;

      // ya está en la bandeja: no hay una segunda copia que guardar. Si no se
      // pudo consultar, volver a pasarlo es pedir que se intente otra vez.
      const staged = scansRef.current.find((s) => s.code === code);
      if (staged) {
        if (["busy", "unavailable", "error"].includes(staged.status)) {
          haptic("tick");
          await lookup(staged.key, code);
        } else if (typed) setTypeNote("Ese código ya está en la bandeja.");
        return;
      }

      haptic("tick");
      setFlash(true);
      setTimeout(() => setFlash(false), 260);

      const key = `${code}-${Math.round(now)}`;
      setScans((s) => [{ key, code, status: "looking", results: [], pick: 0 }, ...s]);
      await lookup(key, code);
    },
    [lookup],
  );

  /* Sin sesión, a entrar en cuanto se sepa. `gate` no se mueve mientras la
     sesión carga, y cambia cuando termina: por eso está en las dependencias.
     El escáner se cierra y la cámara no llega a pedirse. */
  useEffect(() => {
    if (!open || !blocked) return;
    // la ventana sale encima de la pantalla en la que se estaba, no del escáner
    if (gate("escanear tus discos")) onClose();
  }, [open, blocked, gate, onClose]);

  // camera + decoder
  useEffect(() => {
    if (!open || blocked || primed !== true) return;
    let dead = false;
    setError(null);
    setTorchOn(false);
    setTorchable(false);
    setOpening(true);
    // la cámara se ha ido con la pantalla a la vista: se dice y se puede reintentar
    const lost = () => {
      if (dead) return;
      stopFns.current.forEach((fn) => fn());
      stopFns.current = [];
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setTorchable(false);
      setTorchOn(false);
      setError("La cámara se ha parado. Prueba otra vez o escribe el código.");
      setTyping(true);
    };

    (async () => {
      let stream: MediaStream;
      try {
        stream = await openCamera({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        });
      } catch (e) {
        if (!dead) {
          setOpening(false);
          // dicho que no: decir dónde se cambia, no solo que ha fallado
          const denied = e instanceof DOMException && e.name === "NotAllowedError";
          setError(
            denied
              ? `La cámara está bloqueada. Dale permiso en los ajustes del ${
                  standaloneRef.current ? "móvil" : "navegador"
                } o escribe el código.`
              : "No hemos podido abrir la cámara. Puedes escribir el código.",
          );
          setTyping(true);
        }
        return;
      }
      if (dead) return stream.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      setOpening(false);
      // pidió la cámara desde el campo: ahora que está, el campo se quita
      if (wantsCamera.current) setTyping(false);
      wantsCamera.current = false;
      video.srcObject = stream;
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        // con la app escondida lo arregla la vuelta (ver `back`)
        if (document.visibilityState === "visible") lost();
      });
      await video.play().catch(() => {});
      // cerrado mientras arrancaba: lo que se monte ahora no lo para nadie
      if (dead) return;

      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      setTorchable(Boolean(caps?.torch));

      // Chrome and Android ship a native detector that is faster and lighter
      // than anything we could bundle; ZXing covers iOS Safari and Firefox.
      const Native = (window as any).BarcodeDetector;
      if (Native) {
        try {
          const detector = new Native({ formats: FORMATS });
          const timer = setInterval(async () => {
            if (dead || video.readyState < 2) return;
            try {
              const hits = await detector.detect(video);
              if (hits?.[0]?.rawValue) void handleCode(hits[0].rawValue);
            } catch {}
          }, 250);
          stopFns.current.push(() => clearInterval(timer));
          return;
        } catch {}
      }

      const { BrowserMultiFormatReader, BarcodeFormat } = await import("@zxing/browser");
      if (dead) return;
      /* Solo los códigos que lleva un disco. Sin decírselo, cada fotograma se
         probaba también contra QR, Aztec, PDF417…: más lento y con lecturas
         falsas. Y seis miradas por segundo en vez de dos. */
      const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 160 });
      reader.possibleFormats = [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
      ];
      const controls = await reader.decodeFromVideoElement(video, (result) => {
        if (result) void handleCode(result.getText());
      });
      // cerrado mientras arrancaba: nadie más lo va a parar
      if (dead) return controls.stop();
      stopFns.current.push(() => controls.stop());
    })().catch(lost); // sin lector no hay escáner: un visor mudo es peor que un aviso

    return () => {
      dead = true;
      setOpening(false);
      stopFns.current.forEach((fn) => {
        try {
          fn();
        } catch {}
      });
      stopFns.current = [];
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, blocked, primed, cameraTry, handleCode]);

  /* Al volver de otra app, el sistema puede haber cortado la cámara: el visor
     se quedaba en la última imagen, sin leer nada y sin decirlo. */
  useEffect(() => {
    if (!open) return;
    const back = () => {
      const track = streamRef.current?.getVideoTracks()[0];
      if (document.visibilityState !== "visible" || !track) return;
      if (track.readyState === "ended") setCameraTry((n) => n + 1);
      else void videoRef.current?.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [open]);

  /** de escribir a la cámara; si no llegó a abrirse, se pide (otra vez) */
  const toCamera = () => {
    setTypeNote(null);
    setTypeOnly(false);
    if (!primed || streamRef.current) return setTyping(false);
    wantsCamera.current = true;
    // con la pregunta del sistema aún en pantalla, no se hace otra
    if (!opening) setCameraTry((n) => n + 1);
  };

  /**
   * Every run starts with an empty tray, and starts pointed at your collection.
   *
   * The destination used to be inherited from whatever list you happened to be
   * looking at, which is wrong twice over: scanning is its own errand — you
   * arrive with a sleeve in your hand, not from the rack you were browsing —
   * and the overwhelmingly common answer is "this is mine now". Anything else
   * is one tap on the bubble, and the bubble is the loudest thing on screen.
   */
  useEffect(() => {
    if (!open) return;
    if (!lockTarget) {
      const mine = collectionsRef.current.find(
        (c) => c.kind === "collection" || c.id === DEFAULT_ID,
      );
      if (mine) targetChangeRef.current(mine.id);
    }
    setScans([]);
    setTyping(false);
    setTypeNote(null);
    setTypeOnly(false);
    setTorchOn(false);
    setEditing(null);
    setLooking(null);
    setLeaving(false);
    setByHand(null);
    say("");
    setNaming(false);
    setPicking(false);
    seen.current.clear();
  }, [open, lockTarget, say]);

  const exit = (manual: string | null) => {
    if (manual) onSearchManually(manual);
    onClose();
  };

  const askToLeave = (manual: string | null = null) => {
    /* A mitad de guardado no se sale: «Descartarlos» no descartaría nada y
       «Añadirlos» los guardaría dos veces. Dura segundos, y tiene tope. */
    if (committingRef.current) return say("Añadiendo los discos. Un momento.");
    setByHand(manual);
    // Never drop a run on the floor. Closing with a full tray is much more
    // often a mis-tap than a decision to throw away forty scans.
    if (scans.some(isPending)) setLeaving(true);
    else exit(manual);
  };
  // la respuesta llegó con la pregunta abierta, y ya no hay nada que perder
  const nothingLeft = !scans.some(isPending);
  useEffect(() => {
    if (nothingLeft) setLeaving(false);
  }, [nothingLeft]);
  const askRef = useRef(askToLeave);
  askRef.current = askToLeave;

  // «atrás» del sistema cierra la cámara, no la pantalla de debajo, y pregunta
  // lo mismo que la X si hay discos sin añadir
  useBackToClose(open, () => askRef.current());

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // con una hoja encima, las teclas son de la hoja
      if (document.body.dataset.sheetOpen) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        askRef.current();
      }
      if (e.key !== "Tab") return;
      const stops = [
        ...(rootRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input") ?? []),
        // el aviso («Reintentar») se pinta fuera, encima
        ...document.querySelectorAll<HTMLElement>("[aria-live] button"),
      ].filter((el) => el.offsetParent !== null && !el.closest("[inert]"));
      const at = document.activeElement as HTMLElement | null;
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (stops.length === 0 || (at !== edge && at && stops.includes(at))) return;
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  /* El foco entra con la pantalla y vuelve a donde estaba al cerrar. También
     al irse la explicación: el botón pulsado desaparece con ella. */
  const priming = primed === false && !typeOnly;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    const root = rootRef.current;
    if (open && root && !root.contains(document.activeElement)) root.focus({ preventScroll: true });
  }, [open, priming]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] as any });
      setTorchOn(next);
    } catch {}
  };

  /**
   * The one write in the whole screen.
   *
   * Everything staged goes to the destination at once, and the acknowledgement
   * carries a single undo for the whole run — because a run is what you did,
   * not eighty separate things you did.
   */
  const commit = async (manual: string | null = null) => {
    if (committingRef.current) return;
    const list = staged;
    if (list.length === 0) return askToLeave(manual);
    // sin cuenta, la bandeja no se guarda en ninguna parte: a entrar (ver
    // useEntryGate), y lo escaneado no se importa
    if (gate("guardar lo escaneado")) return;
    const listId = targetId;
    const listName = target?.name ?? "tu colección";
    committingRef.current = true;
    setCommitting(true);

    const done: Array<{ vinylId: string; key: string }> = [];
    const failed: string[] = [];
    /* el guardado ya ha dicho por qué no (con «Reintentar» si sirve); el
       aviso del escáner no puede taparlo con uno que no dice nada más */
    let saveFailed = false;
    for (const s of list) {
      const match = s.results[s.pick];
      let vinyl: Vinyl | null = null;
      try {
        const res = await fetch("/api/discogs/release", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ releaseId: match.id }),
          signal: AbortSignal.timeout?.(30_000),
        });
        const payload = await res.json();
        if (!payload.vinyl) throw new Error("no vinyl");
        vinyl = payload.vinyl as Vinyl;
      } catch {
        failed.push(match?.title ?? s.code);
        continue;
      }
      // uno detrás de otro y esperando cada guardado: solo cuenta lo guardado
      if ((await onSaveToList(vinyl, listId, { quiet: true })) === false) {
        saveFailed = true;
        failed.push(match?.title ?? s.code);
        continue;
      }
      done.push({ vinylId: vinyl.id, key: s.key });
    }

    committingRef.current = false;
    setCommitting(false);
    /* Lo que no se ha guardado no se pierde: el escáner sigue abierto con
       esas tarjetas en la bandeja, y «Añadir» otra vez es el reintento. Con
       veinte discos escaneados y el metro sin cobertura, cerrar era perder
       los veinte. */
    const saved = new Set(done.map((d) => d.key));
    /* Tampoco lo que ha llegado mientras se guardaba, o lo que aún se está
       buscando: se queda en la bandeja en vez de irse con la pantalla. */
    const left = scansRef.current.some((x) => !saved.has(x.key) && isPending(x));
    const tried = new Set(list.map((s) => s.key));
    if (left)
      setScans((l) =>
        l.filter((x) => !saved.has(x.key)).map((x) => (tried.has(x.key) ? { ...x, accepted: true as const } : x)),
      );
    else exit(manual);

    if (done.length === 0) {
      if (saveFailed) return;
      return toast.show("No se ha añadido ninguno. Vuelve a pulsar «Añadir».", { tone: "error" });
    }
    const what =
      done.length === 1 ? `Añadido a ${listName}` : `${done.length} discos añadidos a ${listName}`;
    toast.undo(
      failed.length ? `${what} · ${failed.length} sin añadir` : what,
      // cada disco vuelve a donde estaba antes (ver ShelfApp.handleUndoAdd),
      // con el id que devolvió el guardado, nunca alternando
      () => done.forEach((d, i) => onUndoAdd(d.vinylId, listId, i > 0)),
      { media: { src: list[0].results[list[0].pick]?.thumb } },
    );
  };

  /**
   * Dropping a card throws away a proposal, and that is all it does. The code
   * stays in `seen`, so the camera doesn't immediately re-read the sleeve that
   * is still sitting in front of it.
   */
  const drop = (key: string) => setScans((l) => l.filter((x) => x.key !== key));

  /** "already yours" is information, not a wall: a second copy is legitimate. */
  const [comparing, setComparing] = useState<string | null>(null);
  const stageAnyway = (s: Scan) => patch(s.key, { status: "ready", accepted: s.owned?.vinyl.id });

  if (!open) return null;

  const editingScan = scans.find((s) => s.key === editing) ?? null;
  const comparingScan = scans.find((s) => s.key === comparing) ?? null;
  const lookingScan = scans.find((s) => s.key === looking) ?? null;

  /**
   * The destination, as a bubble in the header.
   *
   * It used to be a step of its own before the camera, and that was one screen
   * too many: the camera has to come out fast, and a question you answer the
   * same way nine times out of ten is not worth a screen. So the answer is
   * simply *visible* instead — an opaque pill across the header, stating the
   * rack by name, rather than the hairline of underlined text it was before.
   * Tapping it picks another without leaving the viewfinder.
   */
  const primaries = collections.filter((c) => (c.kind ?? "custom") !== "custom");
  const customs = collections.filter((c) => (c.kind ?? "custom") === "custom");

  const choose = (id: string) => {
    onTargetChange(id);
    setPicking(false);
  };

  /** la última portada que entró, como en las demás listas de racks */
  const lastCover = (c: Collection) => {
    for (let i = c.vinylIds.length - 1; i >= 0; i--) {
      const v = allVinilos.find((x) => x.id === c.vinylIds[i]);
      if (v?.cover) return coverFor(v);
    }
    return null;
  };

  const DestRow = ({ c }: { c: Collection }) => (
    <button
      onClick={() => choose(c.id)}
      className="pressable flex w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-paper/[0.05]"
    >
      <span
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
          c.id === targetId ? "border-content" : "border-line-strong"
        }`}
      >
        {c.id === targetId && <span className="h-2 w-2 rounded-full bg-content" />}
      </span>
      <RackMark cover={lastCover(c)} count={c.vinylIds.length} size={36} />
      <span className="min-w-0 flex-1 truncate text-body text-content">{c.name}</span>
      <span className="shrink-0 text-caption text-content-faint">{c.vinylIds.length}</span>
    </button>
  );

  // -------------------------------------------------------------- the camera
  // Only the newest few stay open. A tray that never collapses is a list, and a
  // list over a viewfinder is a wall — the run's total lives in the button.
  // Con el teclado abierto solo cabe la última: las demás tapaban «Añadir».
  // Con un aviso arriba, dos: lleva sus botones y ocupa el doble.
  const OPEN = keyboard ? 1 : scans[0]?.status === "known" ? 2 : 3;
  const visible = scans.slice(0, OPEN);
  const unsure = scans.filter(undecided).length;
  const buried = Math.max(0, scans.length - OPEN);

  return (
    /**
     * A column, not a pile of absolutely-positioned pieces: the header takes
     * what it needs, the cards take what they need, and the viewfinder takes
     * what is left. Overlap stops being something to tune and becomes
     * impossible.
     */
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={priming ? "Añade discos con la cámara" : "Escáner de códigos de barras"}
      className="fixed inset-0 z-[70] flex flex-col bg-black outline-none"
    >
      {/* la cámara no se ve ni vibra para todo el mundo: lo leído, dicho */}
      <p className="sr-only" role="status">
        <span key={said.n}>{said.text}</span>
      </p>
      <video
        ref={videoRef}
        playsInline
        muted
        className="absolute inset-0 h-full w-full object-cover opacity-90"
      />
      <div className="absolute inset-0 bg-black/35" />

      {/* ------------------------------------------------------------ header */}
      <div
        inert={priming}
        className="relative z-10 flex shrink-0 items-center gap-2 bg-gradient-to-b from-black/85 to-transparent px-3 pb-10"
        style={{ paddingTop: "max(12px, var(--safe-top))" }}
      >
        <button
          onClick={() => askToLeave()}
          aria-label="Cerrar el escáner"
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-paper backdrop-blur-md"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        {/* The destination, in the same glass as the two round buttons beside
            it — one material across the header, so the row reads as three
            controls rather than a white slab with two buttons stuck to it. It
            gets the width because the rack's name is the one thing here you
            must not get wrong; X and the torch already say what they are with
            a glyph. */}
        <button
          onClick={() => !lockTarget && setPicking(true)}
          disabled={lockTarget}
          className="pressable flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 px-4 text-paper backdrop-blur-md disabled:opacity-100"
        >
          <span className="min-w-0 truncate text-sub font-medium">
            {target?.name ?? "Rack"}
          </span>
          {!lockTarget && (
            <svg width="9" height="9" viewBox="0 0 8 8" fill="none" aria-hidden className="shrink-0 text-paper/60">
              <path d="M1 2.5 L4 5.5 L7 2.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          )}
        </button>

        <button
          onClick={toggleTorch}
          aria-label="Linterna"
          aria-pressed={torchOn}
          className={`pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full backdrop-blur-md transition ${
            !torchable ? "invisible" : torchOn ? "bg-paper text-ink" : "bg-white/10 text-paper"
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M8 1 L3.5 9 H7.5 L6.5 15 L12.5 6.5 H8.5 Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" fill={torchOn ? "currentColor" : "none"} />
          </svg>
        </button>
      </div>

      {/* -------------------------------------------------------- viewfinder */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6">
        {/* sin cámara, o escribiendo, no hay nada que encuadrar */}
        <div
          className={`relative aspect-[9/5] max-h-full w-full max-w-[300px] ${error || typing ? "hidden" : ""} transition-colors duration-200 ${
            flash ? "bg-paper/15" : ""
          }`}
        >
          {(["-top-px -left-px border-t border-l", "-top-px -right-px border-t border-r",
             "-bottom-px -left-px border-b border-l", "-bottom-px -right-px border-b border-r"] as const).map(
            (pos) => (
              <span
                key={pos}
                className={`absolute h-6 w-6 border-paper/80 ${pos} ${flash ? "border-paper" : ""}`}
              />
            ),
          )}
          <span className="absolute inset-x-4 top-1/2 h-px bg-paper/50" />
        </div>
        {/* fondo propio: se lee también sobre una funda blanca. Sobra en
            cuanto hay una lectura, y se quita sin mover el marco */}
        <p
          role={error ? "alert" : undefined}
          className={`mt-5 rounded-xl bg-black/55 px-3 py-1.5 text-center text-sub text-paper ${
            !error && scans.length > 0 ? (typing ? "hidden" : "invisible") : ""
          }`}
        >
          {error ?? (typing ? "Escribe los números de debajo del código" : "Apunta al código de barras de la contraportada")}
        </p>
      </div>

      {/* --------------------------------------------------------- the tray */}
      {/* Newest on top, floating over the camera, never pushing the viewfinder.
          Capped at three because the fourth is already history. */}
      <div ref={trayRef} className="relative z-20 shrink-0 px-3">
        {buried > 0 && !keyboard && (
          <p className="mx-auto mb-2 w-fit rounded-full bg-black/75 px-3 py-1 text-caption text-paper">
            y {buried} antes
          </p>
        )}
        <AnimatePresence initial={false}>
          {visible.map((s, i) => (
            <ScanCard
              key={s.key}
              scan={s}
              depth={i}
              onDrop={() => drop(s.key)}
              onStageAnyway={s.owned && addsSomething(s.owned, target) ? () => stageAnyway(s) : undefined}
              onCompare={() => setComparing(s.key)}
              onOther={() => setEditing(s.key)}
              onOpen={() => setLooking(s.key)}
              onManual={() => askToLeave(s.code)}
              onRetry={() => void lookup(s.key, s.code)}
            />
          ))}
        </AnimatePresence>
      </div>

      {/* ----------------------------------------------------------- controls */}
      <div
        inert={priming}
        className={`relative z-10 shrink-0 bg-gradient-to-t from-black via-black/85 to-transparent px-3 ${keyboard ? "pt-3" : "pt-8"}`}
        style={{ paddingBottom: keyboard ? keyboard + 12 : "max(12px, var(--safe-bottom))" }}
      >
        {typing && typeNote && (
          <p id="scanner-type-note" role="alert" className="mb-2 px-1 text-sub text-paper/80">
            {typeNote}
          </p>
        )}
        {typing && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem("code") as HTMLInputElement);
              // no se borra lo escrito: falta un número, no todos
              const length = barcodeLength(input.value);
              if (length === "short") return setTypeNote("Faltan números: escribe todos los del código.");
              if (length === "long") return setTypeNote("Sobran números: escribe solo los del código.");
              setTypeNote(null);
              void handleCode(input.value, true);
              input.value = "";
            }}
            className="mb-3 flex items-center gap-2 rounded-control bg-white/10 px-3 backdrop-blur-md"
          >
            <input
              name="code"
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="search"
              aria-label="Código de barras"
              aria-describedby={typeNote ? "scanner-type-note" : undefined}
              onChange={() => typeNote && setTypeNote(null)}
              placeholder="Escribe el código de barras"
              className="h-12 flex-1 bg-transparent text-body text-paper outline-none placeholder:text-paper/60"
            />
            <button type="submit" className="pressable shrink-0 px-2 py-3 text-sub font-medium text-paper">
              Buscar
            </button>
          </form>
        )}

        <div className="flex items-center gap-2">
          <button
            onClick={() => (typing ? toCamera() : setTyping(true))}
            disabled={typing && opening && !typeOnly}
            className="pressable min-h-12 flex-1 px-2 leading-tight disabled:opacity-60 rounded-full bg-white/10 text-sub font-medium text-paper backdrop-blur-md"
          >
            {!typing
              ? staged.length
                ? "Escribir"
                : "Escribir el código"
              : opening
                ? "Abriendo…"
                : error
                  ? "Probar otra vez"
                  : staged.length
                    ? "Cámara"
                    : "Usar la cámara"}
          </button>
          {/* The commit. It says the number and the destination together,
              because those are exactly the two things you are agreeing to. */}
          <button
            onClick={() => void commit()}
            disabled={committing}
            className={`pressable min-h-12 rounded-full py-2 text-sub leading-tight disabled:opacity-60 ${
              staged.length === 0
                ? "flex-1 bg-white/10 font-medium text-paper backdrop-blur-md"
                : "flex-[1.6] bg-paper px-3 font-semibold text-ink"
            }`}
          >
            {/* el nombre del rack es lo que se confirma: dos líneas antes que cortarlo */}
            <span className="line-clamp-2 break-words">
              {committing
                ? "Añadiendo…"
                : staged.length === 0
                  ? "Listo"
                  : `Añadir ${staged.length} a ${target?.name ?? "tu rack"}`}
            </span>
          </button>
        </div>
      </div>

      {/* ------------------------------------------------- the first time */}
      {priming && (
        <ScannerPrimer
          onStart={markPrimed}
          onType={() => {
            setTypeOnly(true);
            setTyping(true);
          }}
          onClose={onClose}
        />
      )}

      {/* ----------------------------------------------------- the destination */}
      <Sheet
        open={picking}
        onClose={() => {
          setPicking(false);
          setNaming(false);
        }}
        title="¿Dónde van los discos?"
        subtitle="Todo lo que escanees se guarda aquí."
        size="tall"
      >
        <div className="pb-4">
          {primaries.map((c) => (
            <DestRow key={c.id} c={c} />
          ))}
          {primaries.length > 0 && customs.length > 0 && (
            <div className="my-1.5 h-px bg-line" />
          )}
          {customs.map((c) => (
            <DestRow key={c.id} c={c} />
          ))}
          {naming ? (
            <form
              className="px-4 pt-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const input = e.currentTarget.elements.namedItem("name") as HTMLInputElement;
                const name = input.value.trim();
                if (!name || creating) return;
                setCreating(true);
                try {
                  choose(await onCreateList(name, visibility));
                  setNaming(false);
                  setVisibility("public");
                } catch {
                  // ya se ha dicho por qué; el nombre sigue escrito para reintentarlo
                } finally {
                  setCreating(false);
                }
              }}
            >
              <input
                name="name"
                maxLength={RACK_NAME_MAX}
                autoFocus
                placeholder="Nombre del rack"
                aria-label="Nombre del rack"
                enterKeyHint="done"
                className="mb-3 h-12 w-full rounded-control bg-fill-subtle px-3 text-body text-content outline-none placeholder:text-content-faint"
              />
              <RackAudienceLine value={visibility} onChange={setVisibility} />
              <Button type="submit" variant="primary" block className="mt-3" disabled={creating}>
                {creating ? "Creando…" : "Crear rack"}
              </Button>
            </form>
          ) : (
            <button
              onClick={() => setNaming(true)}
              className="pressable flex w-full items-center gap-3 px-4 py-2 text-left text-body text-content-secondary transition hover:bg-paper/[0.05] hover:text-content"
            >
              {/* el hueco del círculo de elegir: la marca cae debajo de las demás */}
              <span className="w-[18px] shrink-0" />
              <RackMark fresh size={36} />
              Rack nuevo
            </button>
          )}
        </div>
      </Sheet>

      {/* ----------------------------------------------------------- the record */}
      {/**
       * Reading a scan without taking it.
       *
       * Nothing in here writes: the scan is already a proposal in the tray and
       * this is where you find out whether you want it. So the primary slot
       * does not say "guardar" — it says where the record is standing right
       * now, which is the honest answer — and the two things you might
       * actually want are underneath: correct the pressing, or drop it.
       */}
      <CatalogueSheet
        item={
          lookingScan?.results[lookingScan.pick]
            ? { ...lookingScan.results[lookingScan.pick], cover_image: undefined }
            : null
        }
        onClose={() => setLooking(null)}
        targetName={target?.name ?? "tu rack"}
        action={
          <div className="flex h-12 w-full items-center justify-center rounded-full bg-fill-subtle text-sub text-content-muted">
            En la bandeja · se añade al terminar
          </div>
        }
        extra={
          lookingScan && (
            <>
              {lookingScan.results.length > 1 && (
                <button
                  onClick={() => {
                    setEditing(lookingScan.key);
                    setLooking(null);
                  }}
                  className="pressable flex h-12 w-full items-center justify-center rounded-full border border-line-strong text-sub font-medium text-content"
                >
                  Otra edición · {lookingScan.results.length - 1} más
                </button>
              )}
              <button
                onClick={() => {
                  drop(lookingScan.key);
                  setLooking(null);
                }}
                className="pressable flex h-12 w-full items-center justify-center rounded-full text-sub text-content-muted transition hover:text-content"
              >
                Quitar de la bandeja
              </button>
            </>
          )
        }
      />

      {/* ------------------------------------------------- la tuya y esta */}
      <OwnedSheet
        match={comparingScan?.owned ?? null}
        item={comparingScan?.results[comparingScan.pick] ?? null}
        onClose={() => setComparing(null)}
        onAdd={
          comparingScan?.owned && addsSomething(comparingScan.owned, target)
            ? () => {
                stageAnyway(comparingScan);
                setComparing(null);
              }
            : undefined
        }
        onOther={
          comparingScan && comparingScan.results.length > 1
            ? () => {
                setEditing(comparingScan.key);
                setComparing(null);
              }
            : undefined
        }
        onSkip={() => {
          if (comparing) drop(comparing);
          setComparing(null);
        }}
      />

      {/* ------------------------------------------------------- the editions */}
      <Sheet
        open={Boolean(editingScan)}
        onClose={() => setEditing(null)}
        title="¿Cuál de estas tienes?"
        subtitle={editingScan?.code}
        size="tall"
      >
        <div className="pb-4">
          {editingScan?.results.map((m, i) => (
            <button
              key={m.id}
              onClick={() => {
                patch(editingScan.key, { status: "ready", pick: i, ...(i !== editingScan.pick && { accepted: undefined }) });
                setEditing(null);
              }}
              className="pressable flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-paper/[0.05]"
            >
              {m.thumb ? (
                <RetryImg src={m.thumb} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="h-11 w-11 shrink-0 rounded-md bg-paper/10" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sub text-content">{m.title}</span>
                <span className="mt-0.5 block truncate text-caption text-content-muted">
                  {edition(m) || m.label}
                </span>
              </span>
              {i === editingScan.pick && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-content" />
              )}
            </button>
          ))}
        </div>
      </Sheet>

      {/* --------------------------------------------------- leaving with a tray */}
      <Sheet
        open={leaving}
        onClose={() => setLeaving(false)}
        title={
          staged.length
            ? `Tienes ${staged.length} sin añadir`
            : scans.some((s) => s.status === "looking")
              ? "Aún hay un disco buscándose"
              : unsure
                ? unsure > 1 ? `Quedan ${unsure} por decidir` : "Queda 1 por decidir"
                : "Quedan códigos sin consultar"
        }
        subtitle={
          staged.length
            ? `Si sales ahora, no se ${staged.length > 1 ? "guardan" : "guarda"} en ${target?.name ?? "tu rack"}.${unsure ? ` Y ${unsure > 1 ? `quedan ${unsure}` : "queda 1"} por decidir.` : ""}`
            : unsure === 1
              ? "Si sales ahora, se queda sin añadir."
              : "Si sales ahora, se quedan sin añadir."
        }
        size="auto"
      >
        <div className="flex flex-col gap-2 px-4 pb-4">
          <button
            onClick={() => {
              setLeaving(false);
              if (staged.length) void commit(byHand);
            }}
            className="pressable h-12 w-full rounded-full bg-content text-body font-medium text-surface"
          >
            {!staged.length ? "Seguir aquí" : `${staged.length > 1 ? "Añadirlos" : "Añadirlo"}${unsure ? "" : byHand ? " y buscar a mano" : " y salir"}`}
          </button>
          <button
            onClick={() => exit(byHand)}
            className="pressable h-12 w-full rounded-control text-sub font-medium text-content-muted"
          >
            {!staged.length ? "Salir" : staged.length > 1 ? "Descartarlos" : "Descartarlo"}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/** todavía puede acabar en tu rack: irse ahora la pierde */
const isPending = (s: Scan) => ["ready", "looking", "busy", "unavailable"].includes(s.status) || undecided(s);

/** «Tienes otra edición» y todavía no has dicho qué hacer. La misma no se decide: ya está */
const undecided = (s: Scan) => s.status === "known" && s.owned?.level !== "same";

/**
 * ¿Ya lo tienes? Se contesta en cada momento, no al leer el código: depende de
 * la edición elegida y del rack de destino, y los dos cambian después.
 */
function judge(s: Scan, index: OwnedIndex, target: Collection | undefined): Scan {
  if (s.status !== "ready" || !s.results[s.pick]) return s;
  const owned = seenFrom(findOwned(s.results[s.pick], index), target);
  const accepted = owned && (s.accepted === true || s.accepted === owned.vinyl.id) && addsSomething(owned, target);
  return { ...s, owned, status: asksFirst(owned, target?.id ?? "") && !accepted ? "known" : "ready" };
}

const spoken = (s: Scan) => {
  const title = scanTitle(s);
  if (s.status === "ready") return `${title}. En la bandeja.`;
  if (s.status === "known") return `${title}. ${s.owned ? ownedLine(s.owned) : "Ya lo tienes"}.`;
  return title;
};

/** Lo que dice una lectura: el disco, o qué ha pasado con su código. */
function scanTitle({ results, pick, status, code }: Scan) {
  if (results[pick]) return results[pick].title;
  if (status === "notfound") return "Sin ficha para ese código";
  if (status === "busy") return "El catálogo va lento. Prueba en unos segundos";
  if (status === "unavailable") return "No hemos podido consultar el catálogo";
  if (status === "error") return "No hemos podido leer la ficha";
  return code;
}

/**
 * One scan, as a proposal.
 *
 * The card is still shaped like an iOS notification — it arrives while your
 * attention is on the camera, it must be readable without taking over, and you
 * must be able to get rid of it with the thumb already holding the phone. What
 * changed is what it means: nothing behind it has been written yet, so a swipe
 * is a discard and needs no apology, and the card can afford to say which
 * pressing it matched and offer the others.
 */
function ScanCard({
  scan,
  depth,
  onDrop,
  onStageAnyway,
  onCompare,
  onOther,
  onOpen,
  onManual,
  onRetry,
}: {
  scan: Scan;
  depth: number;
  onDrop: () => void;
  /** no está si no hay nada que añadir: la misma edición, donde ya está */
  onStageAnyway?: () => void;
  onCompare: () => void;
  onOther: () => void;
  onOpen: () => void;
  onManual: () => void;
  onRetry: () => void;
}) {
  const { status, results, pick } = scan;
  const match = results[pick];
  const others = Math.max(0, results.length - 1);
  const see = scan.owned?.place === "wishlist" ? "Ver cuál es" : "Ver la mía";

  const action =
    status === "busy" || status === "unavailable"
        ? { label: "Reintentar", run: onRetry }
        : status === "notfound" || status === "error"
          ? { label: "Buscar a mano", run: onManual }
          : null;

  const line =
    status === "looking"
      ? "Buscando…"
      : status === "known" && scan.owned
        ? ownedLine(scan.owned)
        : status === "notfound"
          ? scan.code
          : status === "error" || status === "busy" || status === "unavailable"
              ? scan.code
            : [edition(match) || match?.label, scan.owned?.place === "wishlist" && scan.owned.level === "same" && "En tus deseos", others > 0 && `${others} ${others === 1 ? "edición" : "ediciones"} más`]
                .filter(Boolean)
                .join(" · ");

  const onDragEnd = (_: unknown, info: PanInfo) => {
    // distance or a flick: a fast throw is a decision even when it is short
    if (Math.abs(info.offset.x) > 110 || Math.abs(info.velocity.x) > 500) onDrop();
  };

  // Tapping a staged card opens the record: the pressing it matched, the
  // other candidates, and the technical sheet. Everything the scanner already
  // knew and had nowhere to say.
  // Con aviso, solo la última lleva los botones: dos tarjetas con botones y
  // letra grande echaban «Añadir» fuera de la pantalla. Las demás se tocan.
  const choosing = status === "known" && depth === 0;
  const tappable = (status === "ready" || (status === "known" && !choosing)) && Boolean(match);
  const tap = status === "known" ? onCompare : onOpen;
  // con teclado y lector de pantalla también se abre
  const Body = tappable ? "button" : "span";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 - depth * 0.035 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16 } }}
      transition={{ type: "spring", damping: 30, stiffness: 420 }}
      drag="x"
      dragDirectionLock
      dragSnapToOrigin
      dragElastic={0.5}
      onDragEnd={onDragEnd}
      onClick={tappable ? tap : undefined}
      style={{ transformOrigin: "bottom center" }}
      className={`mb-2 flex touch-pan-y flex-wrap items-center gap-x-3 nest-lg nest-p-2.5 pr-3 backdrop-blur-2xl last:mb-0 ${
        status === "ready" ? "bg-black/70" : "bg-black/80"
      }`}
    >
      {match?.thumb ? (
        <RetryImg
          src={match.thumb}
          alt=""
          className={`h-11 w-11 shrink-0 rounded-in object-cover ${
            status === "known" ? "opacity-45" : ""
          }`}
        />
      ) : (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-in bg-white/10 text-paper/50">
          <BarcodeIcon size={16} />
        </span>
      )}

      <Body
        {...(tappable && {
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            tap();
          },
        })}
        className="min-w-0 flex-1 text-left"
      >
        {/* el aviso del catálogo en dos líneas si hace falta: cortado a la
            mitad no se entiende que hay que esperar */}
        <span
          className={`block text-sub font-medium text-paper ${
            status === "busy" || status === "unavailable" ? "line-clamp-2" : "truncate"
          }`}
        >
          {scanTitle(scan)}
        </span>
        <span className="mt-0.5 flex items-center gap-1 truncate text-caption text-paper/70">
          <span className={status === "known" ? "line-clamp-2 whitespace-normal font-medium text-paper" : "truncate"}>{line}</span>
          {tappable && (
            <svg width="7" height="7" viewBox="0 0 8 8" fill="none" aria-hidden className="shrink-0">
              <path d="M2.5 1 L5.5 4 L2.5 7" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          )}
        </span>
      </Body>

      {action && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            action.run();
          }}
          className="pressable hit shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-caption font-medium text-paper"
        >
          {action.label}
        </button>
      )}
      {choosing && (
        <div className="mt-2.5 flex basis-full flex-wrap gap-x-2 gap-y-3">
          <button
            onClick={onCompare}
            aria-label={`${see}: ${scanTitle(scan)}`}
            className="pressable hit-y min-h-9 flex-auto whitespace-nowrap rounded-full bg-white/15 px-3 py-1.5 text-caption font-medium text-paper"
          >
            {see}
          </button>
          {onStageAnyway && (
            <button
              onClick={onStageAnyway}
              aria-label={`Añadir igualmente: ${scanTitle(scan)}`}
              className="pressable hit-y min-h-9 flex-auto whitespace-nowrap rounded-full bg-white/15 px-3 py-1.5 text-caption font-medium text-paper"
            >
              Añadir igualmente
            </button>
          )}
          {!onStageAnyway && others > 0 && (
            <button
              onClick={onOther}
              aria-label={`Es otra edición: ${scanTitle(scan)}`}
              className="pressable hit-y min-h-9 flex-auto whitespace-nowrap rounded-full bg-white/15 px-3 py-1.5 text-caption font-medium text-paper"
            >
              Es otra edición
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

/**
 * Lo que se ve la primera vez, antes de que el sistema pida la cámara.
 *
 * Tres frases y un botón: cómo se usa (apuntar al código y dejar que lo lea
 * solo), que se pueden pasar muchos seguidos, y para qué queremos la cámara.
 * El botón es el que dispara la pregunta del sistema, así que la persona ya
 * sabe qué está aceptando. Sale una vez; después, la cámara abre directa.
 */
function ScannerPrimer({
  onStart,
  onType,
  onClose,
}: {
  onStart: () => void;
  onType: () => void;
  onClose: () => void;
}) {
  const steps = [
    {
      title: "Apunta al código de barras",
      body: "El de la contraportada. Lo leemos solos, sin hacer foto.",
    },
    {
      title: "Pasa todos los que quieras",
      body: "Cada disco se queda abajo, en la bandeja. Al final los añades todos de una vez.",
    },
    {
      title: "La cámara, solo para leer",
      body: "No se guarda ninguna imagen. Ahora tu móvil te pedirá permiso.",
    },
  ];
  return (
    <div
      className="absolute inset-0 z-40 flex flex-col bg-surface"
      style={{ paddingTop: "max(12px, var(--safe-top))", paddingBottom: "max(16px, var(--safe-bottom))" }}
    >
      <div className="flex shrink-0 px-3">
        <button
          onClick={onClose}
          aria-label="Cerrar el escáner"
          className="pressable flex h-11 w-11 items-center justify-center rounded-full bg-fill text-paper"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* con la letra grande no cabe entero: se desplaza, no se corta */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6">
        <div className="my-auto py-4">
          <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-fill text-paper">
            <BarcodeIcon size={24} />
          </span>
          <h2 className="text-title font-medium text-paper">Añade discos con la cámara</h2>
          <ol className="mt-7 space-y-5">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fill text-caption font-medium text-paper">
                  {i + 1}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-body font-medium text-paper">{step.title}</p>
                  <p className="mt-0.5 text-sub text-content-secondary">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 px-4">
        <button
          onClick={onStart}
          className="pressable h-12 rounded-full bg-paper text-body font-medium text-ink"
        >
          Abrir la cámara
        </button>
        <button onClick={onType} className="pressable h-12 rounded-control text-sub font-medium text-content-secondary">
          Prefiero escribir el código
        </button>
      </div>
    </div>
  );
}
