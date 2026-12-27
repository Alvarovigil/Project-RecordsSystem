"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import { useRepository } from "@/hooks/useRepository";
import ProfileFields, { useProfileDraft } from "@/components/community/ProfileFields";
import ProfileHero from "@/components/community/ProfileHero";
import { useDevice } from "@/hooks/useDevice";
import { standoutsOf } from "@/lib/collection-portrait";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import type { Profile, ProfileStats } from "@/lib/data/types";

/**
 * Editing who you are.
 *
 * The handle is the only field that can fail, so it is the only one that gets
 * validated while you type — checked after you stop, never on every keystroke,
 * and answered in place. Telling someone their username was taken *after* they
 * press Save is the classic version of this form, and it is the one that makes
 * people abandon it.
 *
 * Save is disabled until something actually changed. A form whose primary
 * button is always live invites a pointless round trip and, worse, makes
 * "nothing happened" look identical to "it worked".
 *
 * En pantalla ancha, al lado, tu página pública tal y como quedará: se escribe
 * mirando el resultado y no imaginándolo.
 */
export default function EditProfileSheet({
  open,
  onClose,
  profile,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  onSaved: (p: Profile) => void;
}) {
  const { isPhone } = useDevice();
  const form = useProfileDraft(profile, open, onSaved);
  const { draft, check, dirty, saving } = form;

  /* Escape o un clic fuera borraban lo escrito sin avisar. En el móvil aún no
     se pregunta: al arrastrar, la hoja ya ha salido de la pantalla cuando
     avisa de que se cierra. */
  const [leaving, setLeaving] = useState(false);
  const close = () => (dirty && !isPhone && !saving ? setLeaving(true) : onClose());

  const save = async () => {
    if (await form.save()) onClose();
  };

  return (
    <>
    <Sheet
      open={open}
      onClose={close}
      title="Editar perfil"
      size="tall"
      width={880}
      action={
        <Button size="sm" variant="primary" disabled={!form.canSave} loading={saving} onClick={save}>
          Guardar
        </Button>
      }
    >
      {/* en una ventana baja se desplaza el formulario y la vista previa no */}
      <div className={isPhone ? undefined : "grid min-h-0 flex-1 grid-cols-2"}>
      <div className={`px-5 py-5 ${isPhone ? "" : "scroll-y min-h-0 overflow-y-auto px-6"}`}>
        <ProfileFields form={form} />
      </div>
      {!isPhone && open && (
        <Preview
          profile={profile}
          draft={{ ...draft, displayName: draft.displayName.trim(), username: check.handle || draft.username, bio: draft.bio.trim() }}
        />
      )}
      </div>
    </Sheet>
    <Confirm
      open={open && leaving}
      onClose={() => setLeaving(false)}
      title="Se perderá lo que has cambiado"
      body="Aún no has guardado los cambios de tu perfil."
      confirmLabel="Salir sin guardar"
      cancelLabel="Seguir editando"
      // después de la pregunta, no a la vez: así el foco vuelve por su orden
      onConfirm={() => setTimeout(onClose, 0)}
    />
    </>
  );
}

/** Tu página pública, con lo que hay escrito ahora mismo en el formulario. */
function Preview({
  profile,
  draft,
}: {
  profile: Profile;
  draft: Pick<Profile, "displayName" | "username" | "bio" | "avatarUrl">;
}) {
  const repo = useRepository();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [backdrop, setBackdrop] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    repo
      .profileStats(profile.id)
      .then((s) => alive && setStats(s))
      .catch(() => {});
    // el mismo fondo que el perfil: el disco que más veces has colocado
    void (async () => {
      const lists = (await repo.listsOfProfile(profile.id)).slice(0, 8);
      const buckets = await Promise.all(lists.map((l) => repo.releasesOfList(l.id).catch(() => [] as Vinyl[])));
      const filed = new Map<string, number>();
      const byId = new Map<string, Vinyl>();
      for (const v of buckets.flat()) {
        byId.set(v.id, v);
        filed.set(v.id, (filed.get(v.id) ?? 0) + 1);
      }
      const top = standoutsOf([...byId.values()], filed, 1)[0];
      if (alive && top) setBackdrop(coverFor(top));
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, profile.id]);

  return (
    <section aria-label="Vista previa de tu página" className="min-w-0 overflow-hidden border-l border-line pb-8">
      <ProfileHero profile={{ ...draft, verified: profile.verified }} backdrop={backdrop} stats={stats} taste={null} mine preview />
      <p className="mt-7 px-6 text-center text-caption text-content-faint">Así se verá tu página</p>
    </section>
  );
}
