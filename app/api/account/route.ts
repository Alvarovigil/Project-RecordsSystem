import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Borrar tu cuenta, de verdad y para siempre.
 *
 * Quién eres lo dice tu propio token (cabecera Authorization), no una cookie:
 * así funciona igual en la web que dentro de la app nativa. Con ese token se
 * pregunta a Supabase quién es, y solo entonces la clave de servicio borra ese
 * usuario y nadie más.
 *
 * Al borrar el usuario se va en cascada todo lo suyo (perfil, racks, discos en
 * sus racks, seguidores, tu copia, portadas elegidas). Los discos que añadió al
 * catálogo compartido se quedan, sin autor: son de todos.
 *
 * Apple lo exige a cualquier app que deje crear una cuenta.
 */
export async function DELETE(req: NextRequest) {
  if (!isSupabaseConfigured) return Response.json({ error: "Sin base de datos" }, { status: 503 });
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return Response.json({ error: "Sin sesión" }, { status: 401 });

  const asker = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await asker.auth.getUser(token);
  if (error || !data.user) return Response.json({ error: "Sin sesión" }, { status: 401 });

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return Response.json(
      { error: "Ahora mismo no se puede borrar la cuenta. Escríbenos y lo hacemos a mano." },
      { status: 503 },
    );
  }

  const { error: gone } = await admin.auth.admin.deleteUser(data.user.id);
  if (gone) return Response.json({ error: "No se ha podido borrar. Inténtalo otra vez." }, { status: 500 });
  return Response.json({ ok: true });
}
