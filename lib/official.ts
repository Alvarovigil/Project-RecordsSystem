/**
 * La cuenta de Rackr Club: no se sigue ni se deja de seguir, está para todos.
 *
 * Se reconoce por su id y nunca por el nombre, que se puede cambiar y quedárselo
 * otra persona, ni por la marca de verificada, que puede tenerla más gente. No es
 * un secreto. La base de datos lleva el mismo en `is_official` (0038).
 *
 * Vale en el navegador y en el servidor. En la comunidad de ejemplo no está, y
 * ahí es siempre `false`.
 */
export const OFFICIAL_ID = "d2b6968d-8742-40bc-9f69-7f43ed8b9d86";

export const isOfficial = (profileId: string | null | undefined): boolean => profileId === OFFICIAL_ID;
