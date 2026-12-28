/**
 * La X de cerrar, una para paneles, ventanas y hojas.
 *
 * El margen lo pone quien la usa: el círculo no se ve en reposo, y lo que se
 * alinea con el contenido es el aspa.
 */
export default function CloseButton({
  onClick,
  label = "Cerrar",
  className = "",
}: {
  onClick: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`pressable hit flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-content-muted transition-colors hover:bg-fill hover:text-paper ${className}`}
    >
      <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
        <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    </button>
  );
}
