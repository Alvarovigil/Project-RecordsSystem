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
 * lista y pestaña, y la apaga si nadie la recoge. El logo no empieza a subir
 * hasta que está: con mala red aparecería de golpe a mitad.
 */
export const revealScript = (code: string) =>
  `(function(){var d=document.documentElement,k=${JSON.stringify(seenKey(code)).replace(/</g, "\\u003c")};` +
  `try{if(sessionStorage.getItem(k)&&!/[?&]${AGAIN}\\b/.test(location.search))return;sessionStorage.setItem(k,"1")}catch(e){}` +
  `d.dataset.wishReveal="on";var i=new Image();i.onload=i.onerror=function(){d.dataset.wishLogo=""};i.src="/logo.svg";` +
  `window.wishReveal=setTimeout(function(){d.dataset.wishReveal="out";setTimeout(function(){delete d.dataset.wishReveal},450)},${NO_START})})()`;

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

/** lo que ocupa una letra, en partes del cuerpo: lo justo para saber si una línea cabe */
const wide = (c: string) =>
  /[ .,'’:;!|iIjl]/.test(c) ? 0.3 : /[frt()-]/.test(c) ? 0.42 : /[mwMW]/.test(c) ? 0.92 : c > "\u2e80" ? 1.3 : c !== c.toLowerCase() ? 0.7 : 0.58;
const widthOf = (line: string) => [...line.normalize("NFC")].reduce((n, c) => n + wide(c), 0);

/** hasta aquí, un nombre va en una línea; y hasta el segundo, en dos */
const ONE = 22;
const TWO = 56;

/**
 * El nombre, ya partido: las mismas líneas en grande y en la cabecera, para que
 * cada una vuele a la suya. Se parte donde quedan más parejas, sin dejar un
 * «de» o un «y» colgando al final.
 */
export function nameLines(name: string): string[] {
  const words = name.trim().split(/\s+/);
  const most = Math.min(name.length <= ONE ? 1 : name.length <= TWO ? 2 : 3, words.length);
  let best: string[] = [];
  let cost = Infinity;
  const cut = (from: number, left: number, lines: string[]) => {
    if (left === 1) {
      const all = [...lines, words.slice(from).join(" ")];
      const loose = all.slice(0, -1).filter((l) => /(^|\s)\S{1,3}$/.test(l)).length;
      const c = Math.max(...all.map(widthOf)) + loose * 4;
      if (c < cost) [cost, best] = [c, all];
      return;
    }
    for (let i = from + 1; i <= words.length - left + 1; i++) cut(i, left - 1, [...lines, words.slice(from, i).join(" ")]);
  };
  cut(0, most, []);
  return best;
}

/** el ancho de la línea más larga, en cuerpos: con él, el CSS elige un tamaño en que cabe entera */
export const nameWidth = (lines: string[]) => Math.ceil(Math.max(...lines.map(widthOf), 1) * 10) / 10;
