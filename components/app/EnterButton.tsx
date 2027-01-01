"use client";

import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { openEntry, pointAtGate } from "@/lib/entry-door";
import { go } from "@/lib/go";

/** «Entrar», en las barras: la ventana, o su página donde no la hay. */
export default function EnterButton() {
  const router = useRouter();
  return (
    <Button variant="primary" size="sm" onClick={() => pointAtGate() || openEntry() || go("/entrar", {}, (to, how) => router[how](to))}>
      Entrar
    </Button>
  );
}
