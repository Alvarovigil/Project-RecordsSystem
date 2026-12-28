/**
 * ¿Es esta foto la galleta de un disco?
 *
 * El catálogo trae las fotos de una edición sin decir qué es cada una. Una
 * galleta se reconoce mirándola: un círculo casi a sangre y, justo en su
 * centro, el agujero, que es siempre igual de pequeño. Una medalla o una
 * pegatina redonda tienen el círculo, pero no el agujero.
 *
 * También hay fotos del disco entero, con la galleta a un tercio: valen para
 * la galleta, y para saber de qué color es el vinilo si nadie lo ha escrito.
 */
export type Pixels = { data: ArrayLike<number>; width: number; height: number };

/** en partes de la foto, para llevarlo de la miniatura a la grande */
export type LabelPhoto = {
  kind: "label" | "disc";
  /** centro, en partes del ancho y del alto */
  x: number;
  y: number;
  /** radio de la galleta, en partes del lado corto */
  r: number;
  /** cuánto se parece, de 0 a 1 */
  score: number;
  /** el color del vinilo, si se ve el disco entero */
  vinyl?: [number, number, number];
  /** y lo que se ve de él en la foto, para saber si lleva más de uno */
  around?: [number, number, number][];
};

type RGB = [number, number, number];
const TURN = Math.PI * 2;
const RAYS = 60;
const COS = Array.from({ length: RAYS }, (_, i) => Math.cos((i / RAYS) * TURN));
const SIN = Array.from({ length: RAYS }, (_, i) => Math.sin((i / RAYS) * TURN));
/** el agujero mide 7,2 mm; la galleta, 100; el disco, 301 */
const HOLE = 0.072;
const LABEL_OF_DISC = 0.332;

/** por debajo de esto, mejor no enseñar nada */
const SURE = { label: 0.6, disc: 0.56 };
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const gap = (a: RGB, b: RGB) =>
  Math.abs(a[0] - b[0]) * 0.3 + Math.abs(a[1] - b[1]) * 0.5 + Math.abs(a[2] - b[2]) * 0.2;

export function readLabelPhoto({ data, width: w, height: h }: Pixels): LabelPhoto | null {
  const side = Math.min(w, h);
  if (side < 60 || Math.max(w, h) / side > 1.25) return null;

  const rgb = (x: number, y: number): RGB | null => {
    const i = Math.round(x);
    const j = Math.round(y);
    if (i < 0 || j < 0 || i >= w || j >= h) return null;
    const k = (j * w + i) * 4;
    return [data[k], data[k + 1], data[k + 2]];
  };

  /** en cuántas direcciones cambia el color al cruzar un círculo, de 0 a 1 */
  const crossing = (cx: number, cy: number, r: number, least: number) => {
    let crossed = 0;
    let seen = 0;
    for (let i = 0; i < RAYS; i++) {
      const a = rgb(cx + COS[i] * (r - 2), cy + SIN[i] * (r - 2));
      const b = rgb(cx + COS[i] * (r + 2), cy + SIN[i] * (r + 2));
      if (!a || !b) continue;
      seen++;
      if (gap(a, b) > least) crossed++;
    }
    return seen ? { share: crossed / seen, seen: seen / RAYS } : { share: 0, seen: 0 };
  };
  /**
   * Un borde de verdad cambia ahí y no al lado. En un collage cambia en todas
   * partes, así que se le descuenta lo que cambia un poco más adentro.
   */
  const border = (cx: number, cy: number, r: number, least: number, strict: number) => {
    const on = crossing(cx, cy, r, least);
    if (on.share < 0.5) return { ...on, share: 0 };
    const near = (crossing(cx, cy, r - 6, least).share + crossing(cx, cy, r - 9, least).share) / 2;
    return { ...on, share: on.share * (1 - strict * near) };
  };

  /** lo que queda fuera de la galleta es liso: vinilo, o la mesa */
  const plain = (cx: number, cy: number, r: number) => {
    const out: RGB[] = [];
    for (let i = 0; i < RAYS; i++)
      for (const k of [1.06, 1.14, 1.22]) {
        const c = rgb(cx + COS[i] * r * k, cy + SIN[i] * r * k);
        if (c) out.push(c);
      }
    if (out.length < 8) return 0;
    const mean = [0, 1, 2].map((n) => out.reduce((a, c) => a + c[n], 0) / out.length) as RGB;
    return 1 - clamp((out.reduce((a, c) => a + gap(c, mean), 0) / out.length - 10) / 40);
  };

  /**
   * El agujero: una mancha lisa del tamaño que toca, y distinta de lo que la
   * rodea hacia todos los lados por igual.
   */
  const hole = (cx: number, cy: number, r: number) => {
    const middle = rgb(cx, cy);
    if (!middle) return 0;
    let flat = 0;
    let out = 0;
    const away: RGB = [0, 0, 0];
    const rays: RGB[] = [];
    for (let i = 0; i < RAYS; i += 3) {
      const inside = rgb(cx + COS[i] * r * 0.6, cy + SIN[i] * r * 0.6);
      const around = rgb(cx + COS[i] * (r + 2), cy + SIN[i] * (r + 2));
      if (!inside || !around) return 0;
      if (gap(inside, middle) < 24) flat++;
      if (gap(around, middle) > 20) out++;
      const d: RGB = [around[0] - middle[0], around[1] - middle[1], around[2] - middle[2]];
      rays.push(d);
      for (const n of [0, 1, 2]) away[n] += d[n];
    }
    // todos los lados cambian en la misma dirección (más claro, más rojo…)
    const long = Math.hypot(...away) || 1;
    const same = rays.filter((d) => (d[0] * away[0] + d[1] * away[1] + d[2] * away[2]) / long > 10).length;
    return (flat / rays.length) * Math.min(out, same) / rays.length;
  };

  const best: { label?: LabelPhoto; disc?: LabelPhoto } = {};
  const keep = (found: LabelPhoto) => {
    if (found.score > (best[found.kind]?.score ?? 0)) best[found.kind] = found;
  };
  const loose = Math.round(side * 0.06);

  for (let dx = -loose; dx <= loose; dx++)
    for (let dy = -loose; dy <= loose; dy++) {
      const cx = w / 2 + dx;
      const cy = h / 2 + dy;
      // la galleta sola, casi a sangre
      const bore = boreAt(cx, cy, side * 0.47);
      if (bore > 0.55)
        for (let r = side * 0.38; r <= side * 0.54; r += 1) {
          const rim = border(cx, cy, r, 10, 0.5);
          if (rim.seen < 0.2) continue;
          const looks = Math.sqrt(bore * rim.share);
          if (looks > 0.5)
            keep({ kind: "label", x: cx / w, y: cy / h, r: r / side, score: looks * (0.5 + 0.5 * plain(cx, cy, r)) });
        }
      // el disco entero: su borde, la galleta a un tercio y un agujero de nada
      for (let R = side * 0.42; R <= side * 0.505; R += 1) {
        const rim = crossing(cx, cy, R, 7);
        if (rim.seen < 0.3 || rim.share < 0.5) continue;
        const label = border(cx, cy, R * LABEL_OF_DISC, 9, 0.75);
        if (label.share < 0.6) continue;
        const pin = hole(cx, cy, Math.max(1, R * LABEL_OF_DISC * HOLE));
        keep({
          kind: "disc",
          x: cx / w,
          y: cy / h,
          r: (R * LABEL_OF_DISC) / side,
          score: Math.sqrt(label.share * rim.share) * (0.75 + 0.25 * pin),
        });
      }
    }

  /* Un disco entero y una galleta sola se parecen: los dos son un círculo con
     un agujero. Lo que los separa es el tamaño del agujero. */
  const { disc, label } = best;
  if (disc && disc.score > SURE.disc && boreAt(disc.x * w, disc.y * h, (disc.r * side) / LABEL_OF_DISC) < 0.5) {
    const there = centred(disc);
    return { ...there, ...grooves(there) };
  }
  if (!label || label.score < SURE.label) return null;
  const cx = label.x * w;
  const cy = label.y * h;
  const r = label.r * side;
  const bore = boreAt(cx, cy, r);
  /* Un dibujo claro en medio de la galleta se parece a un agujero, y se tomaba el
     disco entero por su galleta. */
  if (bore >= 0.65 && (bore > 0.92 || !ringed(cx, cy, r))) return { ...label, around: corners(label) };
  const third = bore >= 0.65 ? 1 : Math.max(...[-2, -1, 0, 1, 2].map((d) => border(cx, cy, r * LABEL_OF_DISC + d, 9, 0.75).share));
  if (third < 0.33 || busy(cx, cy, r) > 22) return null;
  const whole = centred({ ...label, kind: "disc", r: label.r * LABEL_OF_DISC });
  return { ...whole, ...grooves(whole) };

  /**
   * El borde del disco puede salirse de la foto y engañar con el centro. La
   * galleta se ve entera, así que manda ella: donde su borde corta más limpio.
   */
  function centred(p: LabelPhoto): LabelPhoto {
    const cut = (cx: number, cy: number, r: number) => {
      let sum = 0;
      for (let i = 0; i < RAYS; i++) {
        const a = rgb(cx + COS[i] * (r - 1.5), cy + SIN[i] * (r - 1.5));
        const b = rgb(cx + COS[i] * (r + 1.5), cy + SIN[i] * (r + 1.5));
        if (a && b) sum += Math.min(gap(a, b), 60);
      }
      return sum / RAYS;
    };
    const [x, y, r] = [p.x * w, p.y * h, p.r * side];
    const reach = side * 0.05;
    let top = { x, y, r, cut: cut(x, y, r) * 1.1 };
    for (let dx = -reach; dx <= reach; dx += 0.5)
      for (let dy = -reach; dy <= reach; dy += 0.5)
        for (let k = 0.9; k <= 1.12; k += 0.02) {
          const c = cut(x + dx, y + dy, r * k);
          if (c > top.cut) top = { x: x + dx, y: y + dy, r: r * k, cut: c };
        }
    return { ...p, x: top.x / w, y: top.y / h, r: top.r / side };
  }

  /** el agujero que le tocaría a una galleta de este radio */
  function boreAt(cx: number, cy: number, r: number) {
    let bore = 0;
    for (const k of [0.7, 0.85, 1, 1.15, 1.3]) bore = Math.max(bore, hole(cx, cy, r * HOLE * k));
    return bore;
  }

  /** otro papel a un tercio, cortado a la vez en casi todas las direcciones, y surcos lisos después */
  function ringed(cx: number, cy: number, r: number) {
    if (busy(cx, cy, r) > 12) return false;
    const at = (k: number) => middle(Array.from({ length: RAYS }, (_, i) => rgb(cx + COS[i] * r * k, cy + SIN[i] * r * k)));
    if (gap(at(0.27), at(0.42)) < 20) return false;
    return Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((d) => crossing(cx, cy, r * LABEL_OF_DISC + d, 9).share)) > 0.7;
  }

  /** lo que cambia al ir hacia fuera: mucho en una galleta con letras, poco en los surcos */
  function busy(cx: number, cy: number, r: number) {
    const rays: number[] = [];
    for (let i = 0; i < RAYS; i++) {
      let sum = 0;
      for (const k of [0.45, 0.55, 0.65, 0.75]) {
        const a = rgb(cx + COS[i] * r * k, cy + SIN[i] * r * k);
        const b = rgb(cx + COS[i] * r * (k + 0.1), cy + SIN[i] * r * (k + 0.1));
        if (a && b) sum += gap(a, b) / 4;
      }
      rays.push(sum);
    }
    return rays.sort((a, b) => a - b)[RAYS >> 1];
  }

  /** el color entre la galleta y el borde: el del medio, que no se cree los brillos */
  /** en la foto de una galleta sola, el vinilo asoma por las esquinas */
  function corners(p: LabelPhoto): RGB[] {
    const R = p.r * side * 1.07;
    const found: RGB[] = [];
    for (let y = 1; y < h; y += 4)
      for (let x = 1; x < w; x += 4) {
        if (Math.hypot(x - p.x * w, y - p.y * h) <= R) continue;
        const c = rgb(x, y)!;
        // casi blanco es papel o mesa tantas veces como vinilo: no dice nada
        if (Math.min(...c) < 185) found.push(c);
      }
    return found;
  }

  function grooves(p: LabelPhoto): Pick<LabelPhoto, "vinyl" | "around"> {
    const R = (p.r * side) / LABEL_OF_DISC;
    const around = [0.5, 0.62, 0.74, 0.86]
      .flatMap((k) => Array.from({ length: RAYS }, (_, i) => rgb(p.x * w + COS[i] * R * k, p.y * h + SIN[i] * R * k)))
      .filter((c): c is RGB => c !== null);
    return { vinyl: middle(around), around };
  }

  function middle(colors: (RGB | null)[]): RGB {
    const seen = colors.filter((c): c is RGB => c !== null);
    const mid = (n: number) => seen.map((c) => c[n]).sort((a, b) => a - b)[seen.length >> 1] ?? 0;
    return [mid(0), mid(1), mid(2)];
  }
}
