/** con el permiso dado, lo que se espera al micro antes de decir que no contesta */
export const ANSWER = 8000;

type Permission = Pick<PermissionStatus, "state" | "addEventListener" | "removeEventListener">;

/**
 * Mientras se abre el micro: ¿se espera a la persona, o al navegador?
 *
 * Con el permiso ya dado, un navegador con el audio atascado no contesta nunca:
 * ni lo abre ni falla. Con el permiso por pedir no hay prisa, y la cuenta empieza
 * cuando lo dan. Si el navegador no dice cómo está el permiso, no se avisa de nada.
 *
 * Devuelve cómo dejar de esperar: al abrirse, al fallar o al salir.
 */
export function awaitMicrophone(
  permission: Promise<Permission | null>,
  tell: { granted: () => void; stuck: () => void },
): () => void {
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let status: Permission | null = null;
  const look = () => {
    if (over || timer !== undefined || status?.state !== "granted") return;
    tell.granted();
    timer = setTimeout(tell.stuck, ANSWER);
  };
  permission.then(
    (found) => {
      if (over || !found) return;
      status = found;
      status.addEventListener("change", look);
      look();
    },
    () => {},
  );
  return () => {
    over = true;
    clearTimeout(timer);
    status?.removeEventListener("change", look);
  };
}
