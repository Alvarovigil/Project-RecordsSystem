import sharp from "sharp";
import { cutSquare, LABEL_PX, LOOK_AT, type LabelCut } from "./found";
import type { Pixels } from "./label";

/** nadie sube al catálogo una foto así de grande: lo que pase de aquí no se abre */
const TOO_MANY = 40e6;
const open = (photo: Buffer) => sharp(photo, { limitInputPixels: TOO_MANY }).autoOrient();

/** los puntos de una foto, a la medida del detector: lo mismo que saca un lienzo del navegador */
export async function pixelsOf(photo: Buffer): Promise<Pixels> {
  const { data, info } = await open(photo)
    .resize(LOOK_AT, LOOK_AT, { fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** la galleta sola, cuadrada y con el agujero en el centro; lo que se salga de la foto, transparente */
export async function cutPhoto(photo: Buffer, cut: LabelCut): Promise<Buffer> {
  const { data, info } = await open(photo).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const { left, top, side } = cutSquare(cut, w, h);
  const [x0, y0] = [Math.max(0, left), Math.max(0, top)];
  const [x1, y1] = [Math.min(w, left + side), Math.min(h, top + side)];
  const square = await sharp(data, { raw: info })
    .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    .extend({ left: x0 - left, top: y0 - top, right: left + side - x1, bottom: top + side - y1, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return sharp(square.data, { raw: square.info })
    .resize(LABEL_PX, LABEL_PX, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
}
