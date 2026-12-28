/** con menos portadas, el rack de hoy no llena su sitio */
export const TODAY_MIN = 5;

/** el día en el calendario de quien mira, como un número que sube de uno en uno */
export const dayNumber = (d: Date) =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
