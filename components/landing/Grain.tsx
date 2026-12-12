/**
 * Paper grain: the difference between "dark theme" and a room at night.
 *
 * Over ink it is barely there (0.035); over a photograph it has to be a little
 * stronger (`--grain-photo`) to tie the picture to the page instead of
 * leaving it pasted on top.
 */
export default function Grain({ over = "ink" }: { over?: "ink" | "photo" }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 mix-blend-overlay"
      style={{
        opacity: over === "photo" ? "var(--grain-photo)" : "var(--grain-ink)",
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
      }}
    />
  );
}
