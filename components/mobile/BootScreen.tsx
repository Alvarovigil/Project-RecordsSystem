"use client";

import { useEffect, useState } from "react";
import Loading, { Mark } from "@/components/ui/Loading";
import { SITE_NAME } from "@/lib/site";
import { isBooting, liftBoot, onBootLifted } from "@/lib/launch";

/** lo que tarda en irse, y lo que se queda montada para ello */
const LEAVE_MS = 700;
/** una espera que se va nada más verse parece un fallo */
const FLOOR_MS = 400;
/** pase lo que pase, nadie se queda detrás */
const CAP_MS = 15_000;

/**
 * The first screen of the session, held until the app is actually ready.
 *
 * What the app was doing with its first second was building itself in public:
 * the mark at one size, the mark at another, a header, sleeves arriving one at
 * a time. Every stage was honest and the sum of it looked like a web page
 * assembling. So the app builds behind this instead, and it lifts in one
 * movement onto a shelf that is already finished.
 *
 * It is one element from the server's HTML until it leaves: it lives in the
 * route's layout, not in the shelf, because every hand-over between two copies
 * of the same drawing restarted the mark's turn. The shelf only says when
 * (`liftBoot`, in lib/launch).
 *
 * Once per launch, never on navigation. Coming back to the collection from
 * Explorar must never show this; that is what made the old desktop loader feel
 * like page loads.
 *
 * It sits under the bars rather than over them (the tab bar on a phone, the
 * top bar on a desktop): they are already there from the server, and a way out
 * that appears, vanishes and reappears is the app assembling in public again.
 */
export default function BootScreen({ path }: { path: string }) {
  const [phase, setPhase] = useState<"up" | "leaving" | "gone">(() => (isBooting(path) ? "up" : "gone"));

  useEffect(() => {
    if (phase !== "up") return;
    const since = performance.now();
    let floor: ReturnType<typeof setTimeout>;
    const stop = onBootLifted(() => {
      floor = setTimeout(() => setPhase("leaving"), Math.max(0, FLOOR_MS - (performance.now() - since)));
    });
    const cap = setTimeout(liftBoot, CAP_MS);
    return () => {
      stop();
      clearTimeout(floor);
      clearTimeout(cap);
    };
  }, [phase]);
  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => setPhase("gone"), LEAVE_MS + 60);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "gone") return null;
  const leaving = phase === "leaving";
  return (
    <div
      role="status"
      aria-label="Cargando la colección"
      aria-hidden={leaving}
      className={`fixed inset-0 z-[45] flex flex-col items-center justify-center gap-5 bg-ink transition-[opacity,filter] ease-out md:z-[39] ${
        leaving ? "pointer-events-none opacity-0 blur-md motion-reduce:blur-0" : "opacity-100 blur-0"
      }`}
      style={{ paddingBottom: "var(--safe-bottom)", transitionDuration: `${LEAVE_MS}ms` }}
    >
      <Mark size={52} spinning />
      <p className="label text-content-faint">{SITE_NAME}</p>
    </div>
  );
}

/**
 * What a route of the shelf shows while its code arrives: the shelf's own
 * ground. On a cold start the opening screen is already in front; on a
 * navigation the screen that is coming is a dark room with covers in it, so
 * the wait is that dark room, empty for a moment.
 */
export function ShelfLoading() {
  return (
    <div aria-busy="true" className="fixed inset-0 bg-ink">
      <span className="sr-only">Cargando la colección</span>
    </div>
  );
}

/**
 * El suelo de la estantería mientras llega algo ya dentro de la app. La marca
 * solo sale si de verdad tarda: en un cambio de rack normal era un parpadeo.
 */
export function ShelfWait() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex h-full w-full items-center justify-center bg-ink">
      {late && (
        <span className="appear">
          <Loading size={52} label="Cargando la estantería" />
        </span>
      )}
    </div>
  );
}
