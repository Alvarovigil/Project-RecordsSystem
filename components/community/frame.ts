/**
 * El marco de un perfil: el texto centrado en su celda y las portadas al lado,
 * con aire por los cuatro lados. Lo comparten «Sus tres», «Lo último», «En común» y cada rack, para que
 * se lean como la misma pieza.
 */
/** el aire de la caja, sin su línea ni sus columnas */
export const FRAME_GRID =
  "grid gap-5 px-[--frame-pad] py-6 [--frame-pad:1rem] sm:py-8 sm:[--frame-pad:2rem] lg:py-10 lg:[--frame-pad:2.5rem]";
export const FRAME = `${FRAME_GRID} border border-line sm:grid-cols-4 sm:items-center`;
export const FRAME_TEXT = "flex min-w-0 flex-col items-center text-center sm:pr-3 lg:pr-5";
export const FRAME_TITLE = "text-balance break-words text-heading font-normal uppercase leading-tight text-paper";
