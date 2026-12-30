import { isEmptyCopy, type Copy } from "./copy";
import type { LibraryRepository } from "./data/types";
import type { Vinyl } from "./types";

/**
 * Cambiar tu disco por otra edición del mismo álbum, sin perder nada.
 *
 * Son varias escrituras seguidas (los racks, tu copia, quitar la vieja) y
 * cualquiera puede fallar. La regla: lo viejo no se toca hasta que lo nuevo
 * está guardado entero. Si algo falla antes, la nueva sale de donde se había
 * metido y se lanza el fallo; la vieja, con su nota, sigue donde estaba.
 *
 * Sin React, para poder probarla (lib/swap-edition.test.ts).
 */

/** dónde estaba un disco: `inLibrary` falso es «no lo tenías» */
export type Membership = {
  inLibrary: boolean;
  lists: string[];
  /** su puesto en cada una, para devolverlo a su sitio y no al final */
  at?: Record<string, number>;
};

export type SwapRepo = Pick<
  LibraryRepository,
  | "upsertRelease"
  | "addToList"
  | "removeFromList"
  | "deleteRelease"
  | "listLists"
  | "itemsOfLists"
  | "copyOf"
  | "setCopy"
> &
  Partial<Pick<LibraryRepository, "reorderList">>;

export type Swap = {
  old: Vinyl;
  next: Vinyl;
  /** los racks donde entra la nueva */
  targets: string[];
  oldBefore: Membership;
  nextBefore: Membership;
};

/** lo que hace falta para deshacerlo */
export type Swapped = {
  movedCopy: Copy | null;
  /** la nueva ya tenía su nota, y la de la vieja se ha quedado con la vieja */
  keptCopy: boolean;
};

const sameCopy = (a: Copy, b: Copy) =>
  a.note === b.note && a.media === b.media && a.sleeve === b.sleeve && a.paid === b.paid;

/** Dejar un disco exactamente donde estaba. */
export async function restoreMembership(repo: SwapRepo, release: Vinyl, before: Membership) {
  if (!before.inLibrary) return repo.deleteRelease(release.id);
  /* Borrar quita la ficha de tu biblioteca (en local, de la lista de
     discos; en Supabase, sus filas). Sin volver a crearla, devolverlo
     a las listas no devolvía nada: en local la colección se deriva
     de los discos y `addToList(DEFAULT_ID)` no guarda. */
  await repo.upsertRelease(release);
  const ls = await repo.listLists();
  const now = await repo.itemsOfLists(ls.map((l) => l.id));
  const had = new Set(before.lists);
  for (const l of ls) {
    if (!had.has(l.id) && now[l.id]?.includes(release.id)) {
      await repo.removeFromList(l.id, release.id);
    }
  }
  const kindOf = (id: string) => ls.find((l) => l.id === id)?.kind ?? "custom";
  // primero la colección o los deseos, que deciden lo demás, y luego los racks
  const order = [...before.lists].sort(
    (a, b) => Number(kindOf(a) === "custom") - Number(kindOf(b) === "custom"),
  );
  for (const id of order) {
    if (now[id]?.includes(release.id)) continue;
    await repo.addToList(id, release.id);
    const at = before.at?.[id];
    const end = now[id]?.length ?? 0;
    // en las ordenadas por año o por nombre el puesto da igual
    if (at === undefined || at >= end || (ls.find((l) => l.id === id)?.sortBy ?? "custom") !== "custom") continue;
    // está devuelto, que es lo que importa: si el puesto no se guarda, va al final
    // en la colección compartida ya vuelve a su sitio, y no entra por el final
    const from = (await repo.itemsOfLists([id]).catch(() => null))?.[id]?.indexOf(release.id) ?? -1;
    if (from >= 0 && from !== at) await repo.reorderList?.(id, from, at).catch(() => {});
  }
}

/** ¿ha salido ya de todos los sitios donde estaba? lanza si no se puede saber */
async function isGone(repo: SwapRepo, id: string, from: string[]) {
  if (!from.length) return false;
  const now = await repo.itemsOfLists(from);
  return !from.some((l) => now[l]?.includes(id));
}

export async function swapEdition(repo: SwapRepo, swap: Swap): Promise<Swapped> {
  const { old, next, targets, nextBefore } = swap;
  // Si no se puede leer tu copia, no se sigue: «no lo sé» no es «no hay».
  const copy = await repo.copyOf(old.id);
  let movedCopy: Copy | null = null;
  let keptCopy = false;
  let deleting = false;
  try {
    await repo.upsertRelease(next);
    for (const listId of targets) await repo.addToList(listId, next.id);
    if (copy && !isEmptyCopy(copy)) {
      const there = await repo.copyOf(next.id);
      // Si la nueva ya tenía su propia nota, no se pisa: la de la vieja se
      // queda guardada con la vieja, que tampoco se borra.
      if (!there || isEmptyCopy(there)) {
        // apuntado antes de escribir: si se pierde la respuesta, también se recoge
        movedCopy = copy;
        await repo.setCopy(next.id, copy);
      } else keptCopy = !sameCopy(there, copy);
    }
    deleting = true;
    await repo.deleteRelease(old.id);
  } catch (e) {
    try {
      /* La orden de borrar pudo llegar y perderse solo la respuesta. Si la vieja
         ya no está, el cambio está hecho; y si no se puede saber, no se recoge
         nada: más vale tener las dos que ninguna. */
      const wasIn = swap.oldBefore.lists.filter((l) => targets.includes(l));
      if (deleting && (await isGone(repo, old.id, wasIn))) return await finish();
      await restoreMembership(repo, next, nextBefore);
      if (movedCopy) await repo.setCopy(next.id, null);
    } catch {
      /* sin red tampoco se puede recoger: sobra la nueva, no falta la vieja */
    }
    throw e;
  }
  return finish();

  async function finish(): Promise<Swapped> {
    // ya está con la nueva: esta sobra, y si no se borra no pasa nada
    if (movedCopy) await repo.setCopy(old.id, null).catch(() => undefined);
    return { movedCopy, keptCopy };
  }
}

/** El «Deshacer»: la misma regla al revés, la nueva sale cuando la vieja ha vuelto. */
export async function undoSwapEdition(repo: SwapRepo, swap: Swap, { movedCopy }: Swapped) {
  const { old, next, oldBefore, nextBefore } = swap;
  await restoreMembership(repo, old, oldBefore);
  if (movedCopy) await repo.setCopy(old.id, movedCopy);
  await restoreMembership(repo, next, nextBefore);
  if (movedCopy) await repo.setCopy(next.id, null).catch(() => undefined);
}
