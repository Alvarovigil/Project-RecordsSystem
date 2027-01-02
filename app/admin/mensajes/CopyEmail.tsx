"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/lib/platform";

/** «Responder» depende de tener un programa de correo; esto no. */
export default function CopyEmail({ email }: { email: string }) {
  const [said, setSaid] = useState<"" | "Copiado" | "No se ha copiado">("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await copy(email);
        setSaid(ok ? "Copiado" : "No se ha copiado");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setSaid(""), 2500);
      }}
      className="border border-paper/20 px-4 py-2 text-[12px] text-paper/70 transition hover:border-paper/50 hover:text-paper"
    >
      <span aria-live="polite">{said || "Copiar correo"}</span>
    </button>
  );
}
