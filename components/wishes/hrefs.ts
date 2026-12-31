/** tu lista de deseos, en la estantería */
export { WISHES_HREF } from "@/lib/shelf-address";
/** sin sesión, todo lo que invita a Rackr lleva a la portada: primero, qué es */
export const HOME_HREF = "/";
/** el perfil de quien la comparte; sin sesión, primero se entra y luego se llega */
export const ownerHref = (username: string, member: boolean) => {
  const profile = `/u/${encodeURIComponent(username)}`;
  return member ? profile : `/entrar?next=${encodeURIComponent(profile)}`;
};
