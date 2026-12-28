/** Una fila que se enciende y se apaga. `on` null: aún no se sabe. */
export default function SwitchRow({
  label,
  note,
  on,
  busy = false,
  dense = false,
  onFlip,
}: {
  label: string;
  note?: string;
  on: boolean | null;
  busy?: boolean;
  /** dentro de un panel pequeño: con ratón, fila y mando se encogen */
  dense?: boolean;
  onFlip: () => void;
}) {
  return (
    <li className={dense ? "" : "border-b border-line last:border-b-0"}>
      <button
        type="button"
        role="switch"
        aria-checked={on ?? false}
        disabled={on === null || busy}
        onClick={onFlip}
        className={`pressable flex w-full items-center gap-3 text-left transition-colors hover:bg-fill ${dense ? "min-h-tap px-3 py-2 md:min-h-9 md:py-1.5" : "px-4 py-3.5"}`}
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-content ${dense ? "text-sub md:text-caption" : "text-body"}`}>{label}</span>
          {note && <span className="block text-caption text-content-muted">{note}</span>}
        </span>
        <span
          aria-hidden
          className={`flex shrink-0 items-center rounded-full transition-colors ${dense ? "h-5 w-[34px] p-0.5" : "h-[26px] w-[44px] p-[3px]"} ${on ? "bg-paper" : "bg-fill-strong"}`}
        >
          <span
            className={`rounded-full transition-transform duration-200 ease-out ${dense ? "h-4 w-4" : "h-5 w-5"} ${on ? `${dense ? "translate-x-[14px]" : "translate-x-[18px]"} bg-ink` : "bg-content-muted"}`}
          />
        </span>
      </button>
    </li>
  );
}
