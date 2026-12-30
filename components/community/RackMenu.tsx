"use client";

import { useRef, useState } from "react";
import { LeaveRack } from "@/components/community/CollaboratorsSheet";
import Button from "@/components/ui/Button";
import Confirm from "@/components/ui/Confirm";
import Dots from "@/components/ui/Dots";
import Popover from "@/components/ui/Popover";
import Sheet, { SheetRow } from "@/components/ui/Sheet";
import { useDevice } from "@/hooks/useDevice";
import { RACK_NAME_MAX } from "@/lib/collections";

export type RackActions = {
  /** en una lista de racks: ir a editarlo */
  onEdit?: () => void;
  onShare?: () => void;
  /** «Compartir enlace» donde también se comparte con alguien */
  shareLabel?: string;
  /** ya tiene un enlace dado, y se puede retirar */
  onStopSharing?: () => void;
  /** solo lo ves tú: antes de dar un enlace hay que dejar que se abra */
  onOpenUp?: () => Promise<unknown>;
  onRename?: (name: string) => void;
  /** en la colección, compartirla con alguien; en un rack de antes, quién lo edita */
  onPeople?: () => void;
  peopleLabel?: string;
  onDelete?: () => void;
  /** es de otra persona y lo tienes guardado: dejar de tenerlo */
  onForget?: () => void;
  /** es de otra persona y colaboras en él */
  canLeave?: boolean;
};

/**
 * Los tres puntos de un rack: lo mismo y en el mismo orden donde haya uno.
 *
 * Compartir, renombrar, con quién, y al final lo que no tiene vuelta. Cada
 * sitio dice qué se puede hacer; si no queda nada, no hay tres puntos. Cambiar
 * el nombre se hace aquí mismo, eliminar pregunta siempre, y compartir un rack
 * privado ofrece antes abrirlo: un enlace que nadie puede ver no es un enlace.
 */
export default function RackMenu({
  id,
  name,
  label = "Más opciones",
  what = "rack",
  className = "",
  onEdit,
  onShare,
  shareLabel = "Compartir",
  onStopSharing,
  onOpenUp,
  onRename,
  onPeople,
  peopleLabel = "Quién lo edita",
  onDelete,
  onForget,
  canLeave = false,
}: RackActions & {
  id: string;
  name: string;
  /** en una lista hay muchos iguales: que diga de cuál es */
  label?: string;
  /** la colección y los deseos no se llaman rack */
  what?: string;
  /** la forma del botón */
  className?: string;
}) {
  const { isPhone } = useDevice();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [asking, setAsking] = useState<"delete" | "leave" | "open" | null>(null);

  if (!onEdit && !onShare && !onStopSharing && !onRename && !onPeople && !onDelete && !canLeave && !onForget) return null;

  const close = () => {
    setOpen(false);
    setRenaming(false);
  };
  const go = (then: () => void) => () => {
    close();
    then();
  };

  const rows = renaming ? (
    <form
      className="p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const next = String(new FormData(e.currentTarget).get("name") ?? "").trim();
        if (next && next !== name) onRename?.(next);
        close();
        button.current?.focus({ preventScroll: true });
      }}
    >
      <input
        autoFocus
        name="name"
        defaultValue={name}
        maxLength={RACK_NAME_MAX}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="Nombre del rack"
        enterKeyHint="done"
        autoComplete="off"
        className="h-9 w-full rounded-field bg-fill px-3 text-sub text-paper outline-none ring-1 ring-inset ring-transparent transition-shadow placeholder:text-content-muted focus:ring-line-strong [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:text-body"
      />
      <div className="mt-2.5 flex gap-2">
        <Button type="button" size="sm" variant="ghost" block onClick={() => setRenaming(false)}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" variant="primary" block>
          Guardar
        </Button>
      </div>
    </form>
  ) : (
    <div className={isPhone ? "py-1" : "py-1.5"}>
      {onEdit && <SheetRow label={`Editar ${what}`} onClick={go(onEdit)} />}
      {onShare && <SheetRow label={shareLabel} onClick={go(() => (onOpenUp ? setAsking("open") : onShare()))} />}
      {onStopSharing && <SheetRow label="Dejar de compartir" onClick={go(onStopSharing)} />}
      {onRename && <SheetRow label="Renombrar" onClick={() => setRenaming(true)} />}
      {onPeople && <SheetRow label={peopleLabel} onClick={go(onPeople)} />}
      {(onDelete || canLeave || onForget) && (
        <div className={`border-t border-line first:mt-0 first:border-0 first:pt-0 ${isPhone ? "mt-1 pt-1" : "mt-1.5 pt-1.5"}`}>
          {onForget && <SheetRow label="Quitar de guardados" danger onClick={go(onForget)} />}
          {canLeave && <SheetRow label="Salir del rack" danger onClick={go(() => setAsking("leave"))} />}
          {onDelete && <SheetRow label="Eliminar" danger onClick={go(() => setAsking("delete"))} />}
        </div>
      )}
    </div>
  );

  return (
    <>
      <button
        type="button"
        ref={button}
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={label}
        aria-haspopup
        aria-expanded={open}
        className={`pressable flex shrink-0 items-center justify-center text-content-secondary transition-colors hover:text-paper aria-expanded:text-paper ${className}`}
      >
        <Dots />
      </button>

      {isPhone ? (
        <Sheet open={open} onClose={close} title={name} size="auto">
          {rows}
        </Sheet>
      ) : (
        <Popover open={open} onClose={close} anchor={button} label={`Opciones de ${name}`} place="end" className="w-52">
          {rows}
        </Popover>
      )}

      {onDelete && (
        <Confirm
          open={asking === "delete"}
          onClose={() => setAsking(null)}
          title={`Se eliminará «${name}»`}
          body="Desaparece para ti y para quien lo vea o lo edite contigo. Los discos siguen en tu colección. No se puede deshacer."
          confirmLabel="Eliminar"
          onConfirm={onDelete}
        />
      )}
      {canLeave && <LeaveRack open={asking === "leave"} onClose={() => setAsking(null)} listId={id} listTitle={name} />}
      {onOpenUp && onShare && (
        <Confirm
          open={asking === "open"}
          onClose={() => setAsking(null)}
          danger={false}
          title={`Solo tú ves «${name}»`}
          body="Si lo compartes, se podrá abrir con el enlace. No saldrá en tu perfil."
          confirmLabel="Compartir"
          onConfirm={() => void onOpenUp().then((ok) => ok !== false && onShare())}
        />
      )}
    </>
  );
}
