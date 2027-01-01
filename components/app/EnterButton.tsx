"use client";

import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { openEntry } from "@/lib/entry-door";

/** «Entrar», en las barras: la ventana, o su página donde no la hay. */
export default function EnterButton() {
  const router = useRouter();
  return (
    <Button variant="primary" size="sm" onClick={() => openEntry() || router.push("/entrar")}>
      Entrar
    </Button>
  );
}
