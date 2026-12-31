const BARS = [3, 1, 2, 1, 1, 3, 2, 1, 4, 1, 2, 2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1];

/** la contraportada de un disco, con su código de barras: es lo que lee el escáner */
export default function Barcode({ className }: { className: string }) {
  return (
    <span aria-hidden className={`land-back ${className}`}>
      {BARS.map((w, i) => (
        <span key={i} className="bg-ink" style={{ width: w * 1.2 }} />
      ))}
    </span>
  );
}
