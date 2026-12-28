"use client";

import { useEffect } from "react";
import Button from "@/components/ui/Button";
import WishesNotice from "@/components/wishes/WishesNotice";

export default function WishesError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <WishesNotice alert title="No hemos podido abrir la lista" body="Comprueba la conexión e inténtalo otra vez.">
      {/* `retry` y no `reset`: hay que volver a preguntar, no repintar lo mismo */}
      <Button size="sm" onClick={retry}>
        Reintentar
      </Button>
    </WishesNotice>
  );
}
