import InlineScript from "@/components/ui/InlineScript";
import { authTokenName, storedSessionIn } from "@/lib/auth-cookie";
import { FAKE_SESSION } from "@/lib/dev-session";
import { SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Quién mira, sabido antes del primer pintado.
 *
 * El HTML es el mismo para todos, y la navegación no: sin cuenta hay «Inicio» y
 * «Entrar»; con ella, tu perfil. Las dos van en el HTML, y un guion de una
 * línea marca `<html data-visitor>` si aquí no hay sesión guardada. Así ni
 * asoma «Entrar» a quien tiene cuenta ni la barra se mueve al llegar el código.
 *
 *   visitor-only   solo sin cuenta
 *   member-only    solo con cuenta, o donde no hay cuentas
 *
 * En el teléfono, sin cuenta hay una barra arriba (`GuestBar`): lo que va
 * dentro de `under-guest-bar` baja lo que ella mide, y un respiro.
 */
const name = isSupabaseConfigured && !FAKE_SESSION ? authTokenName(SUPABASE_URL) : null;
const code = name
  ? `(function(){try{var n=${JSON.stringify(name)};if(!(${storedSessionIn.toString()})(n,document.cookie,localStorage.getItem(n)))document.documentElement.setAttribute("data-visitor","")}catch(e){}})();`
  : "";

const CSS = `
html:not([data-visitor]) .visitor-only{display:none!important}
html[data-visitor] .member-only{display:none!important}
@media (max-width:767px),(pointer:coarse) and (max-height:767px){
html[data-visitor] .under-guest-bar{--safe-top:calc(env(safe-area-inset-top,0px) + 3.5rem)}
html[data-visitor] .under-guest-bar [role="dialog"]{--safe-top:env(safe-area-inset-top,0px)}
}`;

export default function VisitorMark() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {code && <InlineScript code={code} />}
    </>
  );
}
