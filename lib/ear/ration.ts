import type { DataMode } from "@/lib/platform";

/**
 * Lo que se puede bajar para aprender discos, según con qué se navega.
 *
 * Un disco entero son unos diez megas y una colección, cientos. En un teléfono
 * del que no consta que tenga wifi se aprende poco a poco: un tope al día, que
 * se cuenta con lo bajado de verdad y sigue contando al cerrar y volver.
 */

const MB = 1_000_000;
/** al día, en este dispositivo */
export const DAILY = 50 * MB;
/** de cada fragmento, lo que se pide entonces: dos tercios, y se reconoce casi igual */
export const PART = 700_000;
const KEPT = "rackr:sonando:datos";

type Kept = { day: string; bytes: number };
type Store = Pick<Storage, "getItem" | "setItem">;

const dayOf = (now: Date) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");

export class Ration {
  /** por si no se puede guardar: al menos cuenta en esta visita */
  private here: Kept = { day: "", bytes: 0 };

  constructor(
    private store: () => Store,
    private now: () => Date = () => new Date(),
  ) {}

  /** lo bajado hoy */
  get spent(): number {
    const day = dayOf(this.now());
    let bytes = this.here.day === day ? this.here.bytes : 0;
    try {
      const kept: Kept | null = JSON.parse(this.store().getItem(KEPT) ?? "null");
      // otra pestaña puede haber bajado más
      if (kept?.day === day && Number.isFinite(kept.bytes)) bytes = Math.max(bytes, kept.bytes);
    } catch {}
    return bytes;
  }

  spend(bytes: number) {
    if (bytes <= 0) return;
    this.here = { day: dayOf(this.now()), bytes: this.spent + bytes };
    try {
      this.store().setItem(KEPT, JSON.stringify(this.here));
    } catch {}
  }

  /** ¿se puede bajar otro fragmento? `front`: es del disco que está delante */
  allows(mode: DataMode, front: boolean): boolean {
    if (mode === "free") return true;
    if (mode === "least" && !front) return false;
    return this.spent + PART <= DAILY;
  }
}
