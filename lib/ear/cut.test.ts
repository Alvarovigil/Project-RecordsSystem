import assert from "node:assert/strict";
import { test } from "node:test";
import { cutClip } from "./cut";

const n32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const box = (name: string, body: number[], size = body.length + 8) => [...n32(size), ...[...name].map((c) => c.charCodeAt(0)), ...body];
const zeros = (n: number) => Array<number>(n).fill(0);

/** un .m4a mínimo: pedazos de 10, 20 y 30 bytes, estéreo a 44.100 */
function clip(setup = [0x12, 0x10]) {
  const esds = box("esds", [0, 0, 0, 0, 3, 0x80, 0x80, 34, 0, 0, 0, 4, 20, ...zeros(13), 5, 2, ...setup, 6, 1, 2]);
  const stsd = box("stsd", [...n32(0), ...n32(1), ...box("mp4a", [...zeros(28), ...esds])]);
  const stsz = box("stsz", [...n32(0), ...n32(0), ...n32(3), ...n32(10), ...n32(20), ...n32(30)]);
  const moov = box("moov", box("trak", box("mdia", box("minf", box("stbl", [...stsd, ...stsz])))));
  const sound = [...Array<number>(10).fill(1), ...Array<number>(20).fill(2), ...Array<number>(30).fill(3)];
  return new Uint8Array([...box("ftyp", zeros(4)), ...moov, ...box("mdat", sound)]);
}

test("se queda con los pedazos que han llegado enteros", () => {
  const whole = clip();
  const all = new Uint8Array(cutClip(whole.buffer)!);
  assert.equal(all.length, 60 + 3 * 7);
  // cabecera: AAC normal, 44.100, dos canales y su tamaño
  assert.deepEqual([...all.slice(0, 7)], [0xff, 0xf1, 0x50, 0x80, 17 >> 3, ((17 & 7) << 5) | 31, 0xfc]);
  const cut = new Uint8Array(cutClip(whole.slice(0, -1).buffer)!);
  assert.equal(cut.length, 30 + 2 * 7);
  assert.equal(cut[17 + 7], 2);
});

test("si no es lo que se espera, nada", () => {
  assert.equal(cutClip(new ArrayBuffer(0)), null);
  assert.equal(cutClip(new Uint8Array(200).fill(7).buffer), null);
  assert.equal(cutClip(clip([0x2b, 0x92]).buffer), null, "otro tipo de sonido");
  assert.equal(cutClip(clip().slice(0, 60).buffer), null, "ni el índice entero");
});
