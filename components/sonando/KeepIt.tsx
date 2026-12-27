"use client";

import { useState } from "react";
import type { CatalogueItem } from "@/components/CatalogueSheet";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";
import type { DiscogsResult } from "@/hooks/useCatalogueSearch";
import { sameArtist, sameTitle } from "@/lib/find-owned";
import { cleanName, songQuery } from "@/lib/song-query";

type Song = { title: string; artist: string; album: string };

/** el disco en vinilo, buscado al pedirlo: solo se sabe cómo se llama */
async function lookUp(song: Song): Promise<CatalogueItem | null> {
  const r = await fetch(`/api/discogs/search?q=${encodeURIComponent(songQuery(song))}`);
  if (!r.ok) throw new Error("search");
  const { results = [], degraded }: { results?: DiscogsResult[]; degraded?: string } = await r.json();
  // otro disco suyo no vale; y un número de álbum no es el de una edición
  const found = results.find(
    (x) =>
      !x.isMaster &&
      sameArtist(artistFromCatalogueTitle(x.title) ?? "", song.artist) &&
      sameTitle(albumFromCatalogueTitle(x.title) ?? "", cleanName(song.album)),
  );
  if (!found && degraded) throw new Error("search");
  return found ? { ...found, album: true } : null;
}

/** Guardar el disco de una canción que ha sonado y no está en la colección. */
export default function KeepIt({ song }: { song: Song }) {
  const { mine, save, wish } = useCatalogueSave();
  const toast = useToast();
  const [busy, setBusy] = useState<"save" | "wish" | null>(null);
  const [done, setDone] = useState<"save" | "wish" | null>(null);
  const undone = () => setDone(null);
  const keep = async (how: "save" | "wish") => {
    setBusy(how);
    try {
      const item = await lookUp(song);
      if (!item) toast.show("No hemos encontrado ese disco en vinilo.");
      else if (how === "save" ? await save(item, undone) : await wish(item, undone)) setDone(how);
    } catch {
      toast.show("El catálogo no contesta. Prueba en unos segundos.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mt-6 flex flex-wrap gap-2.5">
      <Button variant="primary" loading={busy === "save"} disabled={busy !== null || done === "save"} onClick={() => void keep("save")}>
        {done === "save" ? "Guardado" : `Guardar en ${mine?.name ?? "Mi Colección"}`}
      </Button>
      {done !== "save" && (
        <Button loading={busy === "wish"} disabled={busy !== null || done === "wish"} onClick={() => void keep("wish")}>
          {done === "wish" ? "En deseos" : "Lo quiero"}
        </Button>
      )}
    </div>
  );
}
