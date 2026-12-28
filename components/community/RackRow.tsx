"use client";

import { RackAudienceLine } from "@/components/community/RackAudience";
import type { ListVisibility } from "@/lib/data/types";
import { useState } from "react";
import Avatar from "@/components/ui/Avatar";
import LayerLink from "@/components/ui/LayerLink";
import { useInMenu } from "@/components/ui/Popover";
import SharedMark from "@/components/ui/SharedMark";
import { rackCaption, type RackView } from "@/lib/rack";
import { RACK_NAME_MAX } from "@/lib/collections";

import RackMark from "@/components/ui/RackMark";
/**
 * Un rack, en una línea. La única.
 *
 * Un rack aparece en seis sitios — la estantería, la hoja de guardar, el
 * buscador, la ficha de un disco, un perfil, el panel de colecciones — y hasta
 * ahora cada uno se había maquetado la suya: una con avatar y otra con
 * portada, una con la firma encima del número y otra al revés, una con tokens
 * y otra con `text-[14px] text-paper/90`. Seis maquetaciones del mismo objeto
 * son seis sitios donde arreglar la misma cosa, y el usuario acaba sin saber
 * si está mirando lo mismo.
 *
 * Así que hay dos formas de enseñar un rack y solo dos: {@link RackCard} en
 * grande, con su cajón, para cuando el rack es lo que se está ofreciendo — y
 * esta fila para cuando es una opción dentro de una lista. Con dos densidades,
 * porque una hoja de acciones y un resultado de búsqueda no piden el mismo
 * aire, pero nada más.
 *
 * `density`:
 * - `tile` — la fila con superficie propia, marca de 44px. La de las listas
 *   que son la pantalla: elegir rack, guardar en un rack.
 * - `compact` — sin superficie, separada por filete, marca de 36px. La de las
 *   listas que van dentro de otra cosa: resultados, la ficha de un disco.
 * - `slim` — una línea de 36px: marca de 28, nombre y número al borde derecho. La
 *   de los paneles con ratón: la columna de racks, el menú de un disco y
 *   «Guardar en». Sin fondo en reposo; solo lo lleva el que se está viendo.
 * - `line` — solo texto: nombre, número y, al otro lado, de quién es. Para
 *   cuando lo de dentro sale al pasar el ratón ({@link HoverCard}).
 */
export default function RackRow({
  rack,
  density = "tile",
  showOwner = false,
  active = false,
  disabled = false,
  as,
  onClick,
  trailing,
  actions,
  wrap = false,
  className = "",
  ...rest
}: {
  rack: RackView;
  density?: "tile" | "compact" | "slim" | "line";
  /** de quién es, delante del número. Falso en tu propia estantería */
  showOwner?: boolean;
  /** el rack que se está viendo ahora mismo */
  active?: boolean;
  disabled?: boolean;
  /** fuerza el botón cuando el rack tiene destino pero aquí no se navega a él */
  as?: "button";
  /** en un enlace, lo que hay que hacer además de navegar — cerrar la hoja */
  onClick?: () => void;
  /** el control de la derecha: la flecha, el check, los tres puntos */
  trailing?: React.ReactNode;
  /** en `slim`: los tres puntos, que ocupan el sitio del número al pasar el ratón */
  actions?: React.ReactNode;
  /**
   * Nombre y pie en hasta dos líneas en vez de cortados. Donde la fila va
   * dentro de algo estrecho (la ficha de un disco) y el pie lleva quién lo
   * hizo, «de Álvaro Rodv…» no dice de quién es.
   */
  wrap?: boolean;
  className?: string;
} & Pick<React.HTMLAttributes<HTMLElement>, "onDoubleClick" | "onMouseEnter" | "onMouseLeave"> & { "data-stop"?: boolean }) {
  if (density === "slim") {
    const row = (
      <button
        type="button"
        {...rest}
        onClick={onClick}
        disabled={disabled}
        aria-current={active || undefined}
        className={`${SLIM} ${active ? "bg-fill" : "hover:bg-fill-subtle"} focus-visible:bg-fill disabled:cursor-default ${className}`}
      >
        <RackMark cover={rack.cover} count={rack.count} size={28} loading="eager" />
        <span className="min-w-0 flex-1 truncate text-paper">{rack.title}</span>
        {/* de quién es, con su cara: el nombre le quitaba media línea al del rack */}
        {showOwner && rack.owner && (
          <span className="flex shrink-0 items-center">
            <Avatar name={rack.owner.displayName} handle={rack.owner.username} src={rack.owner.avatarUrl} size="xxs" />
            <span className="sr-only">de {rack.owner.displayName}</span>
          </span>
        )}
        {rack.sharedWith && (
          <span className="shrink-0 text-content-faint">
            <SharedMark title={`Compartido con ${rack.sharedWith}`} />
          </span>
        )}
        {/* con un control a la derecha, el número solo se lee en voz alta: ahí
            se elige por el nombre, y le quitaba sitio */}
        <span
          className={`shrink-0 text-caption tabular-nums text-content-muted ${trailing ? "sr-only" : ""} ${
            actions
              ? "transition-opacity duration-fast group-has-[:focus-visible]/row:opacity-0 group-has-[[aria-expanded=true]]/row:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-0 [@media(hover:none)]:mr-7"
              : ""
          }`}
        >
          {rack.count}
          <span className="sr-only"> {rack.count === 1 ? "disco" : "discos"}</span>
        </span>
        {trailing}
      </button>
    );
    if (!actions) return row;
    return (
      <div className="group/row relative">
        {row}
        <div className="absolute inset-y-0 right-1 flex items-center transition-opacity duration-fast group-has-[:focus-visible]/row:opacity-100 group-has-[[aria-expanded=true]]/row:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100">
          {actions}
        </div>
      </div>
    );
  }

  const tile = density === "tile";
  const cut = wrap ? "line-clamp-2 break-words" : "truncate";

  const line = density === "line";

  const body = line ? (
    <>
      <span className="min-w-0 truncate text-sub text-paper">{rack.title}</span>
      <span className="shrink-0 text-caption tabular-nums text-content-muted">
        {rack.count}
        <span className="sr-only"> {rack.count === 1 ? "disco" : "discos"}</span>
      </span>
      {showOwner && rack.owner && (
        <span className="ml-auto max-w-[45%] shrink-0 truncate pl-3 text-sub text-content-secondary">
          {rack.owner.displayName}
        </span>
      )}
    </>
  ) : (
    <>
      <RackMark cover={rack.cover} count={rack.count} size={tile ? 44 : 36} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={`${cut} text-body text-paper`}>{rack.title}</span>
          {rack.sharedWith && (
            <span className="shrink-0 text-content-faint">
              <SharedMark title={`Compartida con ${rack.sharedWith}`} />
            </span>
          )}
          {rack.locked && (
            <span aria-label="Siempre está" className="shrink-0 text-content-faint">
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                <rect x="2.5" y="5.5" width="7" height="5" rx="0.6" stroke="currentColor" />
                <path d="M4 5.5V4a2 2 0 1 1 4 0v1.5" stroke="currentColor" />
              </svg>
            </span>
          )}
        </span>
        <span className={`mt-0.5 block ${cut} text-caption text-content-muted`}>
          {rackCaption(rack, { owner: showOwner })}
        </span>
      </span>
      {trailing ?? (rack.href && as !== "button" ? <Chevron /> : null)}
    </>
  );

  const shell = [
    `pressable flex w-full items-center text-left ${line ? "gap-2" : "gap-3"}`,
    line
      ? "h-11 rounded-[3px] md:rounded-control bg-fill-subtle px-3 ring-1 ring-inset ring-transparent hover:ring-paper group-data-[open]/peek:ring-paper"
      : tile
      ? `rounded-in-md py-2.5 pl-3 pr-3 transition ${active ? "bg-fill-strong" : "bg-fill-subtle hover:bg-fill"}`
      : "py-3 transition hover:bg-fill-subtle",
    disabled ? "disabled:cursor-default" : "",
    className,
  ].join(" ");

  // LayerLink: dentro de una hoja, primero sale la hoja del historial
  if (rack.href && as !== "button" && !disabled)
    return (
      <LayerLink href={rack.href} onNavigate={onClick} className={shell}>
        {body}
      </LayerLink>
    );

  return (
    <button onClick={onClick} disabled={disabled} className={shell}>
      {body}
    </button>
  );
}

/** la fila de los paneles con ratón: las mismas medidas en la columna y en los menús */
export const SLIM =
  "flex h-9 w-full items-center gap-2.5 rounded-in px-2.5 text-left text-sub transition-colors duration-fast focus-visible:outline-none [@media(pointer:coarse)]:h-11";

/** la flecha de «esto lleva a otro sitio», del mismo gris en todas partes */
export function Chevron() {
  return (
    <span aria-hidden className="shrink-0 text-content-faint">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path
          d="M5 2.5 L9.5 7 L5 11.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/**
 * La fila de crear un rack, que es una fila de rack.
 *
 * Estaba escrita dos veces y ninguna se parecía a lo que había encima: en la
 * estantería era una línea de menú a ras de página, sin marca y con la
 * tipografía de un ajuste, justo debajo de seis cajas; en la hoja de guardar
 * directamente no estaba, así que para hacer un rack nuevo había que salir,
 * crearlo y volver a buscar el disco.
 *
 * Es la misma fila que las demás, con un + donde las otras llevan su marca: un
 * rack que todavía no existe. Al pulsarla el nombre se escribe en el mismo
 * sitio donde estaría el título, y no en un cuadro de diálogo aparte — lo que
 * se está haciendo es rellenar esta fila.
 */
export function NewRackRow({
  onCreate,
  onOpen,
  hint,
  placeholder = "El turno de noche",
  askWho = false,
}: {
  /** escribir el nombre aquí mismo, donde el rack es un paso de otra cosa */
  onCreate?: (name: string, visibility: ListVisibility) => void | Promise<unknown>;
  /** decir quién lo verá y dejar cambiarlo; quien lo pide atiende el segundo dato */
  askWho?: boolean;
  /**
   * Abrir la pantalla de crear, donde el rack es la cosa.
   *
   * En la hoja de guardar un disco, el rack nuevo es un medio: escribir el
   * nombre en la propia fila es exactamente lo que hace falta. En la
   * estantería es un fin — se está montando algo — y ahí hace falta sitio para
   * el nombre, la descripción y los discos.
   */
  onOpen?: () => void;
  /** la línea pequeña: qué va a pasar con el disco que tienes delante */
  hint?: string;
  placeholder?: string;
}) {
  const [writing, setWriting] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [visibility, setVisibility] = useState<ListVisibility>("public");

  const slim = useInMenu();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || busy || !onCreate) return;
    setBusy(true);
    try {
      await onCreate(clean, visibility);
      setVisibility("public");
      setName("");
      setWriting(false);
    } catch {
      // useLibrary ya ha dicho por qué; lo escrito sigue aquí para reintentarlo
    } finally {
      setBusy(false);
    }
  };

  if (slim && !writing)
    return (
      <button
        type="button"
        onClick={() => setWriting(true)}
        className={`${SLIM} text-content-secondary hover:bg-fill-subtle hover:text-paper focus-visible:bg-fill`}
      >
        <RackMark fresh size={28} />
        Rack nuevo
      </button>
    );

  if (!writing || onOpen)
    return (
      <button
        onClick={() => (onOpen ? onOpen() : setWriting(true))}
        className="pressable flex w-full items-center gap-3 rounded-in-md bg-fill-subtle py-2.5 pl-3 pr-3 text-left transition hover:bg-fill"
      >
        <RackMark fresh />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body text-paper">Rack nuevo</span>
          <span className="mt-0.5 block truncate text-caption text-content-muted">
            {hint ?? "Agrupa discos a tu manera"}
          </span>
        </span>
      </button>
    );

  return (
    <form onSubmit={submit} className={slim ? "rounded-in bg-fill px-2.5" : "rounded-in-md bg-fill py-2.5 pl-3 pr-3"}>
      <div className={`flex items-center ${slim ? "h-9 gap-2.5" : "gap-3"}`}>
      <RackMark fresh size={slim ? 28 : undefined} />
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => !name.trim() && setWriting(false)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          // deja de escribir; lo que hay detrás sigue abierto
          e.preventDefault();
          e.stopPropagation();
          setName("");
          setWriting(false);
        }}
        maxLength={RACK_NAME_MAX}
        placeholder={placeholder}
        enterKeyHint="done"
        aria-label="Nombre del rack nuevo"
        className={`min-w-0 flex-1 bg-transparent ${slim ? "text-sub" : "text-body"} text-paper outline-none placeholder:text-content-faint`}
      />
      <button
        type="submit"
        disabled={!name.trim() || busy}
        className={`pressable flex ${slim ? "hit-y h-6 px-2.5" : "h-8 px-3.5"} shrink-0 items-center rounded-full bg-paper text-caption font-medium text-ink transition-opacity disabled:opacity-40`}
      >
        Crear
      </button>
      </div>
      {askWho && (
        <div className="mt-2 border-t border-line pb-0.5 pt-2.5">
          <RackAudienceLine value={visibility} onChange={setVisibility} />
        </div>
      )}
    </form>
  );
}
