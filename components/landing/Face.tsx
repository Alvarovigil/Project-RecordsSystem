/** una persona de ejemplo: sus iniciales, nunca una cara de archivo */
export function Face({ initials }: { initials: string }) {
  return (
    <span
      aria-hidden
      className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--chapter-fill)] text-label text-[var(--chapter-muted)]"
    >
      {initials}
    </span>
  );
}
