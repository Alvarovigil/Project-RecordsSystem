"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Loading from "@/components/ui/Loading";
import Sheet from "@/components/ui/Sheet";
import type { Profile } from "@/lib/data/types";
import PersonRow from "./PersonRow";

type Person = Pick<Profile, "id" | "username" | "displayName" | "avatarUrl"> & { verified?: boolean };

/**
 * Una lista de personas: seguidores, siguiendo y quién le ha dado like a un
 * rack. La misma hoja, porque es la misma pregunta.
 *
 * Se lee al abrirla y no con la página: nadie ha pedido esos nombres todavía.
 */
export default function PeopleSheet({
  open,
  onClose,
  title,
  subtitle,
  load,
  empty,
  total = 0,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  load: () => Promise<Person[]>;
  empty: string;
  /** cuántas dice el contador: si aquí salen menos, se dice cuántas faltan */
  total?: number;
}) {
  const [rows, setRows] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const read = useRef(load);
  read.current = load;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setRows(null);
    setFailed(false);
    read.current().then(
      (all) => alive && setRows(all),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [open, tries]);

  const more = rows?.length ? total - rows.length : 0;

  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle} size="page" width={420}>
      <div className="px-5 py-1">
        {failed ? (
          <div className="py-6">
            <p className="text-sub text-content-muted">No se ha podido cargar. Comprueba la conexión.</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setTries((n) => n + 1)}>
              Reintentar
            </Button>
          </div>
        ) : rows === null ? (
          <div className="flex justify-center py-8">
            <Loading size={40} />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-sub text-content-muted">{empty}</p>
        ) : (
          <ul>
            {rows.map((p) => (
              <li key={p.id}>
                <PersonRow profile={p} />
              </li>
            ))}
          </ul>
        )}
        {more > 0 && (
          <p className="py-3 text-sub text-content-muted">
            Y {more} {more === 1 ? "persona" : "personas"} más.
          </p>
        )}
      </div>
    </Sheet>
  );
}
