"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import Button from "@/components/ui/Button";
import { wall } from "@/lib/starter/tastes";
import Fan from "./Fan";

/** La bienvenida: discos que pasan por el centro, un saludo y un botón. */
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
    <div className="flex h-full flex-col overflow-hidden px-6 text-center">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-12">
        <Fan items={five} size="min(46vw, 28dvh, 260px)" />
        <div>
          <h2 className="text-balance text-display font-medium text-paper">
            {name ? `Hola, ${name}` : "Te damos la bienvenida"}
          </h2>
          <p className="mt-3 text-body text-content-muted">Tu estantería, lista en dos minutos.</p>
        </div>
      </div>
      <div
        className="flex shrink-0 flex-col items-center gap-1"
        style={{ paddingBottom: "calc(var(--safe-bottom) + 12px)" }}
      >
        <Button size="lg" variant="primary" className="min-w-52" onClick={onStart}>
          Empezar
        </Button>
        <Button variant="ghost" onClick={onLater}>
          Ahora no
        </Button>
      </div>
    </div>
  );
}
