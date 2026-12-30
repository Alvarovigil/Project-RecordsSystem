/** Las cuentas de la presentación de una lista de deseos (components/wishes/WishReveal). */

/** ya vista en esta pestaña */
export const seenKey = (code: string) => `rackr.presentacion.${code}`;
/** `?presentacion` la repite siempre, para enseñarla */
export const AGAIN = "presentacion";
/** si la página no ha arrancado en este tiempo, la lista sale sin ella */
const NO_START = 7000;

export type Pose = { transform: string; shade: number };

/**
 * Lo que corre antes del primer pintado: enciende la presentación una vez por
 * lista y pestaña, y la apaga si nadie la recoge.
 */
export const revealScript = (code: string) =>
  `(function(){var d=document.documentElement,k=${JSON.stringify(seenKey(code)).replace(/</g, "\\u003c")};` +
  `try{if(sessionStorage.getItem(k)&&!/[?&]${AGAIN}\\b/.test(location.search))return;sessionStorage.setItem(k,"1")}catch(e){}` +
  `d.dataset.wishReveal="on";window.wishReveal=setTimeout(function(){delete d.dataset.wishReveal},${NO_START})})()`;

/** hasta cuántas fundas a cada lado de la del centro */
const SIDE = 5;
/** con más de estas, la estantería da la vuelta (VinylShelf3D) */
const LOOPS = 8;

/** qué discos salen en el montón: el del centro y los que la estantería tiene a los lados */
export function poses(count: number, at: number): { k: number; i: number }[] {
  const out = [];
  for (let k = -SIDE; k <= SIDE; k++) {
    const i = at + k;
    if (count > LOOPS) out.push({ k, i: (i + count) % count });
    else if (i >= 0 && i < count) out.push({ k, i });
  }
  return out;
}

type Box = { left: number; top: number; width: number; height: number };

/** la transformación (con el origen arriba a la izquierda) que lleva una caja encima de otra */
export function flight(a: Box, b: Box, scale = b.width / a.width): string {
  return `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${scale})`;
}

/** un nombre largo se escribe más pequeño, para que no se coma la pantalla */
export function nameSize(name: string): string {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  const big = name.length > 32 ? 2.75 : name.length > 20 ? 3.5 : 4.5;
  // en el teléfono manda la palabra más larga: tiene que caber entera
  const vw = Math.min(name.length > 32 ? 7.5 : 11.5, 150 / Math.max(longest, 1));
  return `clamp(1.5rem, ${vw.toFixed(1)}vw, ${big}rem)`;
}
