import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { adminConfigured, isAdmin } from "@/lib/admin/auth";
import { adminNext } from "@/lib/admin/next";
import { Brand } from "../_panel/Shell";
import s from "../_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entrar" };

export default async function AdminLogin(
  props: {
    searchParams: Promise<{ error?: string; next?: string | string[] }>;
  }
) {
  const searchParams = await props.searchParams;
  const next = adminNext(searchParams.next);
  if (await isAdmin()) redirect(next);

  return (
    <main className={s.puerta}>
      <form action="/api/admin/login" method="post">
        <Brand />
        {!adminConfigured() ? (
          <p className={s.nota}>
            Falta definir <code>ADMIN_PASSWORD</code> en el entorno (mínimo 8 caracteres).
          </p>
        ) : (
          <>
            <input type="hidden" name="next" value={next} />
            <div>
              <label htmlFor="password" className={s.etiqueta}>
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                name="password"
                autoComplete="current-password"
                autoFocus
                className={s.campo}
              />
            </div>
            {searchParams.error && (
              <p role="alert" className={s.mal}>
                Contraseña incorrecta.
              </p>
            )}
            <button className={`${s.btn} ${s.solido}`}>Entrar</button>
          </>
        )}
        <Link href="/coleccion" prefetch={false} className={`${s.btn} ${s.quieto}`}>
          Volver a Rackr
        </Link>
      </form>
    </main>
  );
}
