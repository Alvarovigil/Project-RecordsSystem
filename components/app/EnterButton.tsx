"use client";

import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { openEntry, type EntryAsk } from "@/lib/entry-door";

/** «Entrar», en las barras: la ventana, o su página donde no la hay. */
export default function EnterButton({ label = "Entrar", ask }: { label?: string; ask?: EntryAsk }) {
  const router = useRouter();
  return (
    <Button variant="primary" size="sm" onClick={() => openEntry(ask) || router.push("/entrar")}>
      {label}
    </Button>
  );
}
