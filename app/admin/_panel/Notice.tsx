"use client";

import { useEffect } from "react";
import s from "./panel.module.css";

/**
 * Cómo ha ido lo último que se ha pulsado. Se quita de la dirección al verlo:
 * si no, recargar la página, o volver a ella, repetiría un «hecho» ya viejo.
 */
export default function Notice({ tone, text }: { tone: "ok" | "error"; text: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("hecho");
    url.searchParams.delete("error");
    window.history.replaceState(null, "", url);
  }, []);

  return (
    <p role={tone === "error" ? "alert" : "status"} className={`${s.aviso} ${tone === "error" ? s.avisoMal : ""}`}>
      <span className={s.dot} data-e={tone === "error" ? "mal" : "ok"} />
      {text}
    </p>
  );
}
