"use client";

import { useEffect, useState } from "react";

/** Si ya ha entrado el primer capítulo: lo fijo de las esquinas se aparta, para no imprimirse sobre él. */
export default function usePastHero() {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const first = document.getElementById("el-club");
    if (!first) return;
    const io = new IntersectionObserver(([e]) => setPast(e.isIntersecting), {
      // Abajo, un margen mínimo: en reposo el capítulo está justo debajo de la pantalla. Arriba, sin
      // límite: lo que queda por encima sigue contando, y así volver de un salto también avisa.
      rootMargin: "1000000px 0px -1% 0px",
    });
    io.observe(first);
    return () => io.disconnect();
  }, []);
  return past;
}
