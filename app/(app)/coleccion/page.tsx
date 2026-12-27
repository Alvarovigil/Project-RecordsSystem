import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Suspense } from "react";
import ShelfApp from "@/components/ShelfApp";
import { ShelfLoading } from "@/components/mobile/BootScreen";
import { FAKE_SESSION } from "@/lib/dev-session";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tu colección",
  // your own shelf is nobody else's business
  robots: { index: false },
};

/** Your own shelf. Without a session there is nothing here to show. */
export default async function ShelfPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // the fake session browses the placeholder shelf, not a Supabase one
  if (!isSupabaseConfigured || FAKE_SESSION) {
    return (
      <Suspense fallback={<ShelfLoading path="/coleccion" />}>
        <ShelfApp />
      </Suspense>
    );
  }

  const supabase = await getSupabaseServerClient();
  const { data } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
  if (!data.user) {
    // quien venía a editar un rack concreto entra y sigue; quien venía sin más, a la portada
    const { editar } = await props.searchParams;
    if (typeof editar === "string")
      redirect(`/entrar?next=${encodeURIComponent(`/coleccion?editar=${encodeURIComponent(editar)}`)}`);
    redirect("/");
  }

  return (
    <Suspense fallback={<ShelfLoading path="/coleccion" />}>
      <ShelfApp authenticated />
    </Suspense>
  );
}
