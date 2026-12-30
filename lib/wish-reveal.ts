/** Las cuentas de la presentación de una lista de deseos (components/wishes/WishReveal). */

/** ya abierta en esta pestaña */
export const seenKey = (code: string) => `rackr.presentacion.${code}`;
/** `?presentacion` la repite siempre, para enseñarla */
export const AGAIN = "presentacion";
/** si la página no ha arrancado en este tiempo, la lista sale sin ella */
const NO_START = 9000;

/**
 * Lo que corre antes del primer pintado: pone la tarjeta, si en esta pestaña no
 * se ha abierto ya, y la quita si la página no arranca. Apunta también si se
 * pulsa antes de que haya nadie para atenderlo. La tarjeta no entra hasta que
 * está el logo: con mala red aparecería a medias.
 */
export const revealScript = (code: string) =>
  `(function(){var d=document.documentElement,k=${JSON.stringify(seenKey(code)).replace(/</g, "\\u003c")};` +
  `try{if(sessionStorage.getItem(k)&&!/[?&]${AGAIN}\\b/.test(location.search))return}catch(e){}` +
  `d.dataset.wishReveal="on";var i=new Image();i.onload=i.onerror=function(){d.dataset.wishLogo=""};i.src="/logo.svg";` +
  `d.addEventListener("click",function(e){if(e.target.closest(".wish-card"))d.dataset.wishOpen=""});` +
  `window.wishReveal=setTimeout(function(){d.dataset.wishReveal="out";setTimeout(function(){delete d.dataset.wishReveal},450)},${NO_START})})()`;

/** lo que ocupa una letra, en partes del cuerpo: lo justo para saber si una línea cabe */
const wide = (c: string) =>
  /[ .,'’:;!|iIjl]/.test(c) ? 0.3 : /[frt()-]/.test(c) ? 0.42 : /[mwMW]/.test(c) ? 0.92 : c > "\u2e80" ? 1.3 : c !== c.toLowerCase() ? 0.7 : 0.58;
const widthOf = (line: string) => [...line.normalize("NFC")].reduce((n, c) => n + wide(c), 0);

/** hasta aquí, un nombre va en una línea; y hasta el segundo, en dos */
const ONE = 22;
const TWO = 56;

/**
 * El nombre, ya partido: las mismas líneas en la tarjeta y en la cabecera. Se parte donde quedan más parejas, sin dejar un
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
