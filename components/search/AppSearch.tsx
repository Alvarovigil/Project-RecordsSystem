"use client";

import dynamic from "next/dynamic";
import { useDevice } from "@/hooks/useDevice";
import { useLibrary } from "@/hooks/useLibrary";
import { useLibrarySaves } from "@/hooks/useLibrarySaves";
import { useIsVisitor } from "@/hooks/useSession";
import { askRecord } from "@/lib/record-layer";
import type { SearchAsk } from "@/lib/search-door";
import { LIBRARY_EVENT } from "@/lib/site";
import type { Vinyl } from "@/lib/types";

const SearchOverlay = dynamic(() => import("@/components/SearchOverlay"), { ssr: false });
const MobileSearch = dynamic(() => import("@/components/mobile/MobileSearch"), { ssr: false });

const NONE: Vinyl[] = [];
/** la pantalla de detrás lleva su propia cuenta de lo que tienes */
const tell = () => window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));

/** El buscador con tu biblioteca, montado solo mientras está abierto. */
export default function AppSearch({ ask, onClose }: { ask: SearchAsk; onClose: () => void }) {
  const lib = useLibrary();
  const mine = useLibrarySaves(lib);
  const { isPhone } = useDevice();
  // sin cuenta la estantería es de ejemplo: nada de eso es «tu colección»
  const visitor = useIsVisitor();
  const Search = isPhone ? MobileSearch : SearchOverlay;
  return (
    <Search
      open
      onClose={onClose}
      autoScan={ask.scan}
      initialQuery={ask.query}
      initialMode={ask.mode}
      collections={mine.collections}
      activeCollectionId={lib.activeListId}
      allVinilos={lib.releases}
      localVinilos={visitor ? NONE : mine.mine}
      // la ficha se abre encima de la pantalla en la que se estaba
      onJumpTo={(v: Vinyl, pick?: boolean) => askRecord(v, pick)}
      onCreateList={async (...args) => {
        const id = await mine.createList(...args);
        tell();
        return id;
      }}
      readLibrary={mine.readLibrary}
      onSaveToList={async (...args) => {
        const ok = await mine.saveToList(...args);
        if (ok) tell();
        return ok;
      }}
      onRemoveFromList={(vinylId, listId) => void lib.removeFromList(listId, vinylId).then(tell)}
      onUndoAdd={mine.undoAdd}
    />
  );
}
