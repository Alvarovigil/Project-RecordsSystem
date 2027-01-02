// la hora de aquí, no la del servidor
const MADRID = { timeZone: "Europe/Madrid" } as const;

export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", ...MADRID });

export const moment = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short", ...MADRID });

// «1.240»: en español el punto no sale solo hasta las cinco cifras
export const number = (n: number) => n.toLocaleString("es-ES", { useGrouping: "always" } as Intl.NumberFormatOptions);

export const plural = (n: number, one: string, many: string) => `${number(n)} ${n === 1 ? one : many}`;
