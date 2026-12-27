"use client";

/**
 * Un guion que corre antes del primer pintado, solo cuando llega del servidor.
 *
 * Pintado en el navegador (al volver a la pantalla sin recargar) no correría, y
 * React avisa de ello si sigue diciendo que es código: ahí se queda en texto.
 * Tiene que ser de cliente, o el tipo se decidiría siempre en el servidor.
 */
export default function InlineScript({ code }: { code: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
