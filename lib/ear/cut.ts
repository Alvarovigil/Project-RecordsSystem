/**
 * El principio de un .m4a, listo para abrirse sin el resto.
 *
 * Los fragmentos llevan el índice delante, así que con el primer trozo ya hay
 * canción; pero el índice promete el archivo entero y Safari no lo abre
 * cortado. Aquí se sacan los pedazos que han llegado completos y se ponen uno
 * detrás de otro en ADTS, que no lleva índice. Null si no es lo que se espera.
 */
export function cutClip(file: ArrayBuffer): ArrayBuffer | null {
  try {
    const at = new DataView(file);
    const table = open(at, 0, file.byteLength, "moov", "trak", "mdia", "minf", "stbl");
    const audio = table && find(at, table, "stsd");
    const sizes = table && find(at, table, "stsz");
    const sound = find(at, [0, file.byteLength], "mdat");
    if (!audio || !sizes || !sound || at.getUint32(sizes[0] + 4) !== 0) return null;
    // la ficha del sonido: tipo, frecuencia y canales van en los dos bytes de detrás de la etiqueta 5
    const setup = describe(at, audio);
    if (!setup) return null;
    const type = setup >> 11;
    const rate = (setup >> 7) & 15;
    const channels = (setup >> 3) & 15;
    if (type !== 2 || rate > 12 || channels < 1 || channels > 2) return null;

    const count = at.getUint32(sizes[0] + 8);
    const from = new Uint8Array(file);
    const out = new Uint8Array(file.byteLength + count * 7);
    let read = sound[0];
    let wrote = 0;
    for (let i = 0; i < count; i++) {
      const size = at.getUint32(sizes[0] + 12 + i * 4);
      if (read + size > file.byteLength) break;
      const n = size + 7;
      out.set([0xff, 0xf1, 0x40 | (rate << 2), (channels << 6) | (n >> 11), (n >> 3) & 255, ((n & 7) << 5) | 31, 0xfc], wrote);
      out.set(from.subarray(read, read + size), wrote + 7);
      read += size;
      wrote += n;
    }
    return wrote > 0 ? out.buffer.slice(0, wrote) : null;
  } catch {
    return null;
  }
}

type Box = [from: number, to: number];

/** el contenido de una caja; el de `mdat` puede acabar más allá de lo que ha llegado */
function find(at: DataView, [from, to]: Box, name: string): Box | null {
  for (let p = from; p + 8 <= to; ) {
    const size = at.getUint32(p);
    const is = String.fromCharCode(...[4, 5, 6, 7].map((i) => at.getUint8(p + i)));
    if (is === name) return [p + 8, p + size];
    if (size < 8) return null;
    p += size;
  }
  return null;
}

function open(at: DataView, from: number, to: number, ...names: string[]): Box | null {
  let box: Box | null = [from, to];
  for (const name of names) box = box && find(at, box, name);
  return box;
}

function describe(at: DataView, [from, to]: Box): number | null {
  for (let p = from; p + 4 < to; p++) {
    if (at.getUint32(p) !== 0x65736473 /* esds */) continue;
    for (let q = p + 8; q + 6 < to; q++) {
      // 4: el decodificador, con trece bytes suyos; 5: la ficha
      if (at.getUint8(q) !== 4) continue;
      q = skip(at, q + 1) + 13;
      return at.getUint8(q) === 5 ? at.getUint16(skip(at, q + 1)) : null;
    }
  }
  return null;
}

/** la longitud va en uno a cuatro bytes */
function skip(at: DataView, p: number): number {
  while (at.getUint8(p) & 128) p++;
  return p + 1;
}
