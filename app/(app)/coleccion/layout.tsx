import type { ReactNode } from "react";
import BootScreen from "@/components/mobile/BootScreen";

/** La espera del arranque vive aquí: el mismo elemento desde el HTML del servidor hasta que se va. */
export default function ShelfLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <BootScreen path="/coleccion" />
    </>
  );
}
