import type { Slot } from "@/lib/explore-day";

/**
 * Lo que este aparato ya ha enseñado en el turno de ahora.
 *
 * El gusto cambia con cada disco que se guarda, y con él el orden: sin esto,
 * guardar uno y recargar movía la pantalla. Lo que ya salió se queda hasta que
 * toque cambiarlo. No sale de aquí ni dice nada de nadie: son ids y un turno.
 */
export const EXPLORE_KEY = "rackr.explorar.v1";

type Memory = { person: string; slots: Record<string, { turn: string; ids: string[] }> };
let memory: Memory | null = null;

function read(person: string): Memory {
  if (memory?.person === person) return memory;
  try {
    const saved = JSON.parse(localStorage.getItem(EXPLORE_KEY) ?? "null") as Memory | null;
    if (saved?.person === person && saved.slots) return (memory = saved);
  } catch {
    /* sin almacén vale la memoria de esta visita */
  }
  return (memory = { person, slots: {} });
}

/**
 * Lo elegido, respetando lo que ya se enseñó en este mismo turno.
 *
 * `there` dice qué sigue pudiendo salir: lo que has guardado o han borrado se
 * va, y su sitio lo ocupa uno nuevo al final.
 */
export function settled(person: string, slot: Slot | { name: string; turn: string }, fresh: string[], there: (id: string) => boolean): string[] {
  const m = read(person);
  const turn = String(slot.turn);
  const before = m.slots[slot.name];
  const kept = before?.turn === turn ? before.ids.filter(there) : [];
  const ids = [...kept, ...fresh.filter((id) => !kept.includes(id))].slice(0, Math.max(fresh.length, kept.length));
  m.slots[slot.name] = { turn, ids };
  try {
    localStorage.setItem(EXPLORE_KEY, JSON.stringify(m));
  } catch {
    /* lleno o en privado: se recalcula, que da casi siempre lo mismo */
  }
  return ids;
}

export function forgetExplore() {
  memory = null;
  try {
    localStorage.removeItem(EXPLORE_KEY);
  } catch {
    /* nada que borrar */
  }
}
