"use client";

import { CatalogueBusyError } from "@/lib/catalogue-busy";
import { slugify } from "@/lib/data/supabase";
import type { Vinyl } from "@/lib/types";
import { loadCollections, DEFAULT_ID, WISHLIST_ID } from "@/lib/collections";
import { createLocalRepository } from "@/lib/data/local";
import { readLocalCopies } from "@/lib/copy";
import type { LibraryRepository, ListVisibility } from "@/lib/data/types";

const DONE_KEY = "vinilos.migrated.v1";

export type MigrationSummary = { releases: number; lists: number; items: number };

/**
 * Una estantería grande no cabe en un minuto de catálogo: si pide esperar, se
 * espera y se sigue por el mismo disco. Cualquier otro fallo sale tal cual.
 */
export async function patiently<T>(
  run: () => Promise<T>,
  wait: (seconds: number) => Promise<unknown> = (s) => new Promise((r) => setTimeout(r, s * 1000)),
): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await run();
    } catch (e) {
      if (!(e instanceof CatalogueBusyError) || tries >= 3) throw e;
      await wait(Math.min(e.retryAfter, 60) + 1);
    }
  }
}

/**
 * Moves what you built while signed out into your account.
 *
 * Runs once per browser and is idempotent anyway: releases dedupe on the
 * catalogue's unique slug, list items on their primary key. The local copy is
 * left untouched — if anything goes wrong you haven't lost your collection.
 */
export async function migrateLocalLibrary(
  target: LibraryRepository,
  onProgress: (done: number, total: number) => void = () => {},
): Promise<MigrationSummary | null> {
  if (typeof window === "undefined") return null;
  if (localStorage.getItem(DONE_KEY)) return null;

  const local = createLocalRepository();
  const releases = await local.listReleases();
  const localLists = loadCollections(releases.map((v) => v.id));
  if (releases.length === 0) return null;

  const summary: MigrationSummary = { releases: 0, lists: 0, items: 0 };

  // 1. the catalogue first: lists can only point at records that exist
  for (const release of releases) {
    await patiently(() => target.upsertRelease(release));
    summary.releases++;
    onProgress(summary.releases, releases.length);
  }

  // 2. the two predefined lists already exist in the account, so map onto them
  const targetLists = await target.listLists();
  const byKind = {
    collection: targetLists.find((l) => l.kind === "collection"),
    wishlist: targetLists.find((l) => l.kind === "wishlist"),
  };

  /* Si una subida se cortó a medias, sus racks ya existen: se sigue por ellos.
     Crear otro con el mismo nombre no se puede (la dirección es única) y la
     subida no terminaría nunca. */
  const used = new Set<string>();
  const rackFor = async (name: string, visibility: ListVisibility | undefined) => {
    let title = name;
    for (let n = 2; used.has(slugify(title)); n++) title = `${name} ${n}`;
    used.add(slugify(title));
    return (
      targetLists.find(
        (l) => l.kind === "custom" && !l.sharedBy && slugify(l.title) === slugify(title),
      ) ?? (await target.createList({ title, ...(visibility ? { visibility } : {}) }))
    );
  };

  for (const local of localLists) {
    const isPrimary = local.id === DEFAULT_ID || local.id === WISHLIST_ID;
    const destination = isPrimary
      ? local.id === WISHLIST_ID
        ? byKind.wishlist
        : byKind.collection
      : await rackFor(local.name, local.visibility);
    if (!destination) continue;
    // Solo para cerrar, y antes de meter nada: lo que elegiste no enseñar no se
    // enseña ni un momento, y lo que la cuenta ya tuviera cerrado no se abre.
    if (isPrimary && destination.visibility === "public" && local.visibility && local.visibility !== "public")
      await target.setListVisibility(destination.id, local.visibility);
    if (!isPrimary) summary.lists++;

    // Locally Mi Colección is derived (the library minus the wishlist), so its
    // vinylIds can be empty while the records exist. With an account it is a
    // real list, and skipping it lost every record that was in no rack.
    const ids =
      destination.kind === "collection"
        ? releases
            .map((v) => v.id)
            .filter((id) => !localLists.find((l) => l.id === WISHLIST_ID)?.vinylIds.includes(id))
        : local.vinylIds;

    for (const releaseId of ids) {
      await target.addToList(destination.id, releaseId);
      summary.items++;
    }
  }

  // lo apuntado de cada copia viaja con el disco; si una falla, no para la subida
  for (const [releaseId, copy] of Object.entries(readLocalCopies("local"))) {
    await target.setCopy(releaseId, copy).catch(() => undefined);
  }

  localStorage.setItem(DONE_KEY, new Date().toISOString());
  return summary;
}

/** Has this browser's local library already been claimed by an account? */
export function localLibraryMigrated() {
  return typeof window !== "undefined" && Boolean(localStorage.getItem(DONE_KEY));
}

/** Records waiting to be claimed, for the onboarding copy. */
export function localLibrarySize(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem("vinilos.releases.v1");
    return raw ? (JSON.parse(raw) as Vinyl[]).length : 0;
  } catch {
    return 0;
  }
}
