"use client";

import { useState } from "react";
import { DiscPill } from "@/components/shelf/DiscBar";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import { buyWords, googleUrl, SHOPS, shopUrl } from "@/lib/buy";
import { artistText } from "@/lib/record-text";

type Wanted = { title: string; artist: string };

const BUY = "Enlaces de compra";

/** Dónde comprar un disco: Google, con la búsqueda ya escrita, y unas cuantas tiendas. */
export default function BuySheet({ record, open, onClose }: { record: Wanted; open: boolean; onClose: () => void }) {
  const words = buyWords(record);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="auto"
      width={400}
      title={BUY}
      subtitle={`${record.title}, de ${artistText(record.artist)}`}
    >
      <div className="px-5 pb-5 pt-1">
        <a
          href={googleUrl(words)}
          target="_blank"
          rel="noreferrer"
          className="pressable flex items-center gap-4 rounded-lg bg-fill px-4 py-3.5 transition-colors hover:bg-fill-strong"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-body font-medium text-paper">Buscar en Google</span>
            <span className="mt-0.5 block truncate text-sub text-content-secondary">{words}</span>
          </span>
          <Away />
        </a>
        <ul className="mt-2">
          {SHOPS.map((shop) => (
            <li key={shop.name} className="border-t border-line first:border-t-0">
              <a
                href={shopUrl(shop, words)}
                target="_blank"
                rel="noreferrer"
                className="group flex h-12 items-center gap-4 px-4 text-body text-content/90 transition-colors hover:text-paper"
              >
                <span className="flex-1">{shop.name}</span>
                {shop.used && <span className="text-sub text-content-muted">Segunda mano</span>}
                <Away />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

/** el botón y su hoja */
export function BuyButton({ record, variant }: { record: Wanted; variant?: "secondary" | "ghost" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant={variant} onClick={() => setOpen(true)}>
        {BUY}
      </Button>
      <BuySheet record={record} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** lo mismo, en la barra del disco de la estantería */
export function BuyPill({ record }: { record: Wanted }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DiscPill onClick={() => setOpen(true)}>{BUY}</DiscPill>
      <BuySheet record={record} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** se abre fuera, en otra pestaña */
const Away = () => (
  <>
    <span className="sr-only">(se abre en otra pestaña)</span>
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden className="shrink-0 text-content-muted">
      <path d="M3 9 L9 3 M4.2 3 H9 V7.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </>
);
