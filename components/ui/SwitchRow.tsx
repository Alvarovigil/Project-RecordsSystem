/** Una fila que se enciende y se apaga. `on` null: aún no se sabe. */
export default function SwitchRow({
  label,
  note,
  on,
  busy = false,
  onFlip,
}: {
  label: string;
  note?: string;
  on: boolean | null;
  busy?: boolean;
  onFlip: () => void;
}) {
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        role="switch"
        aria-checked={on ?? false}
        disabled={on === null || busy}
        onClick={onFlip}
        className="pressable flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-fill"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body text-content">{label}</span>
          {note && <span className="block text-caption text-content-muted">{note}</span>}
        </span>
        <span
          aria-hidden
          className={`flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "bg-paper" : "bg-fill-strong"}`}
        >
          <span
            className={`h-5 w-5 rounded-full transition-transform duration-200 ease-out ${on ? "translate-x-[18px] bg-ink" : "bg-content-muted"}`}
          />
        </span>
      </button>
    </li>
  );
}
