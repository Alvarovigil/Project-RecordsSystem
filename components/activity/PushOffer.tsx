"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import { useInstall } from "@/hooks/useInstall";
import { usePush } from "@/hooks/usePush";

const LATER = "rackr.avisos.luego.v1";

/**
 * Ofrecer los avisos, una vez y donde se entienden: en Actividad.
 *
 * Solo con la app instalada, que es donde hay un icono al que ponerle el
 * número. Si se dice que no, no se vuelve a preguntar: queda en Ajustes.
 */
export default function PushOffer() {
  const { standalone } = useInstall();
  const push = usePush();
  const [later, setLater] = useState(true);
  useEffect(() => {
    try {
      setLater(localStorage.getItem(LATER) === "1");
    } catch {
      /* sin almacén no se ofrece: saldría siempre */
    }
  }, []);

  if (!standalone || later || push.state !== "off") return null;

  return (
    <section className="mb-6 rounded-lg bg-fill-subtle p-4">
      <h2 className="text-body font-medium text-paper">Que Rackr te avise</h2>
      <p className="mt-1 text-sub text-content-secondary [text-wrap:pretty]">
        Verás un número en el icono cuando alguien te siga, se guarde un rack tuyo o quiera compartir su colección contigo.
      </p>
      <div className="mt-4 flex gap-2">
        <Button variant="primary" loading={push.busy} onClick={() => void push.turnOn()}>
          Activar
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            localStorage.setItem(LATER, "1");
            setLater(true);
          }}
        >
          Ahora no
        </Button>
      </div>
    </section>
  );
}
