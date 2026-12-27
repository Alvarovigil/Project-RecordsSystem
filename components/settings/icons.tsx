/** Los iconos del menú de tu cuenta y de Ajustes: un solo trazo y un solo tamaño. */
const PATHS = {
  perfil: "M10 10.2a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8ZM3.6 16.8c.8-2.7 3.3-4.3 6.4-4.3s5.6 1.6 6.4 4.3",
  privacidad: "M5.6 9h8.8a1.3 1.3 0 0 1 1.3 1.3v5a1.3 1.3 0 0 1-1.3 1.3H5.6a1.3 1.3 0 0 1-1.3-1.3v-5A1.3 1.3 0 0 1 5.6 9ZM6.9 9V6.5a3.1 3.1 0 0 1 6.2 0V9",
  avisos: "M10 2.8a4.9 4.9 0 0 0-4.9 4.9c0 4-1.6 5.5-1.6 5.5h13s-1.6-1.5-1.6-5.5A4.9 4.9 0 0 0 10 2.8ZM8.3 16a1.9 1.9 0 0 0 3.4 0",
  coleccion: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  app: "M6.8 2.8h6.4a1.4 1.4 0 0 1 1.4 1.4v11.6a1.4 1.4 0 0 1-1.4 1.4H6.8a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4ZM9 14.7h2",
  cuenta: "M3.2 5h13.6v10H3.2ZM3.5 5.4 10 10.6l6.5-5.2",
  // mandos y no un engranaje: a este tamaño el engranaje parece un sol
  ajustes: "M3 6.5h6.5M13.5 6.5H17M3 13.5h3.5M10.5 13.5H17M11.5 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8.5 15.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  deseos: "M10 16.3S3.3 12.6 3.3 7.9A3.6 3.6 0 0 1 10 6.1a3.6 3.6 0 0 1 6.7 1.8c0 4.7-6.7 8.4-6.7 8.4Z",
  ayuda: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM8 8.2a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.3M10 13.6v.1",
  escribir: "M3.3 4.5h13.4v9H9l-3.2 2.7v-2.7H3.3Z",
  salir: "M8 3.5H4.5v13H8M12.5 6.5 16 10l-3.5 3.5M16 10H8",
  panel: "M3.5 3.5h5v5h-5ZM11.5 3.5h5v5h-5ZM3.5 11.5h5v5h-5ZM11.5 11.5h5v5h-5Z",
} as const;

export type IconName = keyof typeof PATHS;

export default function SettingsIcon({ name }: { name: IconName }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0">
      <path d={PATHS[name]} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
