"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import Button from "@/components/ui/Button";
import { wall } from "@/lib/starter/tastes";
import Fan from "./Fan";

/** La bienvenida: discos que pasan por el centro, un saludo y el botón, todo junto en el centro. */
export default function Hello({ name, onStart, onLater }: { name: string; onStart: () => void; onLater: () => void }) {
  const covers = wall();
  const still = useReducedMotion();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setAt((n) => n + 1), 2200);
    return () => clearInterval(t);
  }, [still]);
  const five = [0, 1, 2, 3, 4].map((i) => {
    const src = covers[(at + i) % covers.length];
    return { key: src, src };
  });
  return (
    <div className="scroll-y h-full overflow-x-hidden text-center">
      <div
        className="flex min-h-full flex-col items-center justify-center px-6"
        style={{ paddingTop: "calc(var(--safe-top) + 24px)", paddingBottom: "calc(var(--safe-bottom) + 24px)" }}
      >
        <Fan items={five} size="min(46vw, 28dvh, 260px)" />
        <h2 className="mt-12 text-balance text-display font-medium text-paper">
          {name ? `Hola, ${name}` : "Te damos la bienvenida"}
        </h2>
        <p className="mt-3 text-body text-content-muted">Tu estantería, lista en dos minutos.</p>
        <Button size="lg" variant="primary" className="mt-10 min-w-52" onClick={onStart}>
          Empezar
        </Button>
        <Button variant="ghost" className="mt-1" onClick={onLater}>
          Ahora no
        </Button>
      </div>
    </div>
  );
}
