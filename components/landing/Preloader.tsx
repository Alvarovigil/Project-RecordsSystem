"use client";

import { Manrope } from "next/font/google";
import { useEffect, useRef, useState } from "react";
import InlineScript from "@/components/ui/InlineScript";
import { isColdStartOn } from "@/lib/launch";
import { at } from "./pieces";

const manrope = Manrope({ subsets: ["latin"], display: "block" });

/** Los fondos en 16 px: se ven desde el primer fotograma, mientras baja el bueno. */
const BLUR = [
  "UklGRngAAABXRUJQVlA4IGwAAADwAQCdASoQABAAA4BaJbACdADDnVNg6AAA/sB7sYukXy7OL9682onSN2u8TAyoCWDsyAISwWlGVsekbA7xIFIHX9JY4T7P2742gEQFae0tlRLhGa/o7G0KJpCbaoCZgsZ2Kpz0KAJ+KHAAAAA=",
  "UklGRjwAAABXRUJQVlA4IDAAAAAQAgCdASoQABAAA4BaJQBOgCHpPoHF7zEAAP7sQWpLte1a+3k1u29sRuyxp8qgAAA=",
  "UklGRkIAAABXRUJQVlA4IDYAAACQAgCdASoQABAAA4BaJZQCdH8AFx/mTH5WGZdOAAD+6/8kT/7Wd2Ohb4kqf/GEAgXgHNnrAAA=",
  "UklGRkAAAABXRUJQVlA4IDQAAACQAQCdASoQABAAA4BaJY2DrRgAiwAA/u6Ffww/xQcDGAptazDRNxSjD/0wLSIQQm6cAAAA",
  "UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoQABAAA4BaJZwAAudP1wAA/uwcTECni/vfGRbpdEsnSzZ3z4AAAA==",
  "UklGRjgAAABXRUJQVlA4ICwAAABwAQCdASoQABAAA4BaJbACdAFAAAD+7rF/PP6Rf3/bfp8RaW864lbKBPNAAA==",
  "UklGRj4AAABXRUJQVlA4IDIAAADQAQCdASoQABAAA4BaJaACdAEO/GQAAAD+7oTMaygfqOSqUbC+M/dlDupwRrBSsf8AAA==",
  "UklGRjoAAABXRUJQVlA4IC4AAADwAQCdASoQABAAA4BaJZQCsAEPBClxOzAA/tsjNs8xgp2ZhOPYvoOBOwrJAAAA",
  "UklGRjgAAABXRUJQVlA4ICwAAADQAQCdASoQABAAA4BaJZwAAp14TWIAAAD+9FR8yHHRyGDj2hItSm+4CgAAAA==",
  "UklGRkIAAABXRUJQVlA4IDYAAADQAQCdASoQABAAA4BaJYwCdACg490IAAD+vbT6V1fokexd5FxIi08dPdLWbDt84GIHoKiy0AA=",
  "UklGRj4AAABXRUJQVlA4IDIAAADQAQCdASoQABAAA4BaJQBOgCHccLdIAAD6L3os2oDStxGi/ybxwTgtgnLW7IvR9gAAAA==",
  "UklGRkQAAABXRUJQVlA4IDgAAACwAQCdASoQABAAA4BaJQBOgBhrSEgAAP716eceWHoH4fAKfvfYPN3ylK5VXGdqwy+CGy5fvArgAA==",
];

const photo = (i: number) => `/landing/carga-${String(i + 1).padStart(2, "0")}`;

/**
 * Una vez por visita, y solo si se ha entrado por aquí: volver a Inicio desde
 * otra pestaña es moverse dentro de la app. Al recargar lo sabe la sesión del
 * navegador, antes del primer pintado: por eso el guion y no un estado.
 */
const SEEN = "rackr:carga";
const once = `try{if(sessionStorage.getItem("${SEEN}"))document.documentElement.dataset.cargada="";else sessionStorage.setItem("${SEEN}","1")}catch(e){}`;

/**
 * La carga de la portada.
 *
 * La composición quieta y el fondo cambiando a corte seco; con el último,
 * el panel sube como una persiana y el índice entra detrás, escalonado. Todo es
 * CSS (`.load*` en globals.css): empieza con el HTML y acaba aunque no haya
 * JavaScript. Quien no quiera esperar toca, desliza o pulsa una tecla y sube ya.
 * Con movimiento reducido no sale.
 */
export default function Preloader() {
  const [skip] = useState(() => !isColdStartOn("/"));
  const [gone, setGone] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = panel.current;
    if (!el || gone) return;
    const lift = () => {
      const all = document
        .getAnimations()
        .filter((a): a is CSSAnimation => a instanceof CSSAnimation && a.animationName.startsWith("load-"));
      const up = all.find((a) => a.animationName === "load-up");
      const left = Number(up?.effect?.getTiming().delay ?? 0) - Number(up?.currentTime ?? 0);
      // lo que queda de espera, descontado a todas a la vez: siguen encajando
      if (left > 0) for (const a of all) a.currentTime = Number(a.currentTime ?? 0) + left;
    };
    const on = ["pointerdown", "wheel", "touchmove", "keydown"] as const;
    for (const e of on) window.addEventListener(e, lift, { passive: true });
    // si terminó antes de que llegara el JavaScript, su aviso ya se perdió
    if (el.getAnimations().every((a) => a.playState === "finished")) setGone(true);
    return () => {
      for (const e of on) window.removeEventListener(e, lift);
    };
  }, [gone]);

  if (skip) return null;
  return (
    <>
    <InlineScript code={once} />
    <div
      ref={panel}
      aria-hidden
      hidden={gone}
      className="load"
      onAnimationEnd={(e) => e.target === e.currentTarget && setGone(true)}
    >
      {BLUR.map((b, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={b}
          src={`${photo(i)}.webp`}
          srcSet={`${photo(i)}-m.webp 1100w, ${photo(i)}.webp 2000w`}
          sizes="max(100vw, 100svh)"
          alt=""
          fetchPriority={i < 2 ? "high" : "auto"}
          className="load-bg"
          style={{ ...at(i), backgroundImage: `url(data:image/webp;base64,${b})` }}
        />
      ))}
      <div className="film load-grain" />
      <div className={`load-type ${manrope.className}`}>
        <span>Rackr</span>
        <span>NJ-07701</span>
        <Marks />
        <span>Designed and</span>
        <span>Developed</span>
        <span>
          <Registered />
          2026
        </span>
        <span>Barcelona</span>
      </div>
    </div>
    </>
  );
}

/** la fila de sellos: el mundo y las iniciales del logo, escuchar, al momento, el disco */
function Marks() {
  return (
    <svg viewBox="0 0 1066 212" className="load-marks" fill="none" stroke="currentColor" strokeWidth="12">
      <rect x="6" y="6" width="422" height="200" rx="100" />
      <circle cx="540" cy="106" r="100" />
      <circle cx="750" cy="106" r="100" />
      <circle cx="960" cy="106" r="97" strokeWidth="18" />
      <g strokeWidth="9.5">
        <circle cx="109" cy="106" r="69" />
        <ellipse cx="109" cy="106" rx="38" ry="69" />
        <path d="M109 37v138M40 106h138M60 58q49 32 98 0M60 154q49-32 98 0" />
      </g>
      <g fill="currentColor" stroke="none">
        <path transform="translate(210 30) scale(.6)" d="M1.64663 238.708C2.30513 238.708 2.85388 238.598 3.29289 238.378C8.78042 237.281 13.6094 234.757 17.78 230.806C21.9505 226.635 25.5723 219.611 28.6453 209.734L79.6793 42.1443C81.8744 35.5592 82.8621 30.2912 82.6426 26.3402C82.4231 22.3892 81.3256 19.5356 79.3501 17.7796C77.5941 15.8041 75.0698 14.3774 71.7773 13.4993H70.4603L71.7773 8.56057H119.519L57.9487 209.734C55.9732 216.099 54.9854 221.257 54.9854 225.208C55.2049 229.159 56.083 232.232 57.6195 234.427C59.3755 236.403 61.79 237.72 64.863 238.378C65.741 238.598 66.5093 238.708 67.1678 238.708L65.8508 243.646H0.000366618L1.64663 238.708ZM97.1297 130.713L126.433 128.079L140.262 214.014C141.579 222.135 143.335 228.062 145.53 231.793C147.725 235.305 150.688 237.61 154.42 238.708H155.078L153.432 243.646H115.239L97.1297 130.713ZM81.9841 124.457H105.361C115.458 124.457 124.348 120.287 132.03 111.946C139.932 103.605 146.408 90.9833 151.456 74.0817C156.066 58.4971 157.383 45.2173 155.407 34.2422C153.432 23.2672 147.066 17.7796 136.311 17.7796H106.678L105.032 8.56057H147.176C157.493 8.56057 165.834 11.3043 172.199 16.7919C178.565 22.2794 182.516 29.962 184.052 39.8395C185.808 49.4976 185.04 60.5824 181.747 73.094C178.016 86.4835 172.528 97.7879 165.285 107.007C158.041 116.226 149.7 123.031 140.262 127.421C131.043 131.811 121.385 133.786 111.288 133.347L109.971 134.006H74.4113L81.9841 124.457Z" />
        <path transform="translate(29 30) scale(.6)" d="M503.234 113.263C505.209 107.117 506.416 102.178 506.855 98.4464C507.294 94.4953 506.965 91.5321 505.868 89.5566C504.77 87.3616 503.014 85.825 500.6 84.947C499.722 84.7275 498.953 84.6178 498.295 84.6178L499.612 80.0083H541.427L491.381 243.646H463.065L503.234 113.263ZM505.868 187.674C515.745 158.699 525.294 135.762 534.513 118.86C543.951 101.958 552.951 90.5443 561.511 84.6178C570.072 78.6912 578.413 77.045 586.534 79.679L574.023 108.653L572.047 108.324C566.56 105.251 559.975 106.458 552.292 111.946C544.829 117.433 536.598 128.518 527.598 145.2C518.599 161.882 509.489 184.93 500.27 214.343L505.868 187.674Z" />
      </g>
      <g fill="currentColor" strokeWidth="10" strokeLinejoin="round">
        <path d="M515 67v78l66-39z" />
        <path d="M757 45l-57 73h50v48l57-73h-50z" />
      </g>
      <g strokeWidth="14" strokeLinecap="round">
        <circle cx="960" cy="106" r="24" />
        <path d="M897 106a63 63 0 0 1 63-63M1023 106a63 63 0 0 1-63 63" />
      </g>
    </svg>
  );
}

/** la ® de la composición: del alto de las cifras, con el trazo de las letras */
function Registered() {
  return (
    <svg viewBox="0 0 186 186" className="load-reg" fill="none" stroke="currentColor">
      <circle cx="93" cy="93" r="87" strokeWidth="12" />
      <path d="M69 137V54h26a24 24 0 0 1 0 48H69M97 102l27 35" strokeWidth="15" />
    </svg>
  );
}
