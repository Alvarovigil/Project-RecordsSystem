"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import type { ProfileDraft } from "@/components/community/ProfileFields";
import type { Profile } from "@/lib/data/types";
import SettingsPane, { SECTIONS, type SectionId } from "./SettingsPanes";
import SettingsIcon from "./icons";

/**
 * Ajustes en un ordenador: las secciones a la izquierda, y lo de cada una al
 * lado. Es lo mismo dentro de la ventana que en la página /ajustes; lo único
 * que cambia es que la ventana se cierra.
 */
export default function SettingsFrame({
  profile,
  form,
  onClose,
  onLeave,
}: {
  profile: Profile | null;
  form: ProfileDraft;
  /** la ✕ de la ventana; en la página no hay nada que cerrar */
  onClose?: () => void;
  onLeave?: () => void;
}) {
  const [at, setAt] = useState<SectionId>("perfil");
  const scroller = useRef<HTMLDivElement>(null);
  // entre llaves: en Chrome nuevo `scrollTo` devuelve una promesa, y React la
  // tomaría por la limpieza del efecto
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [at]);
  const section = SECTIONS.find((s) => s.id === at)!;

  return (
    <div className="grid h-full min-h-0 grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Secciones de Ajustes" className="flex min-h-0 flex-col overflow-y-auto border-r border-line p-3">
        <div className="flex h-11 shrink-0 items-center gap-1 px-1">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="pressable -ml-0.5 flex h-8 w-8 items-center justify-center rounded-full text-content-secondary transition-colors hover:bg-fill hover:text-paper"
            >
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
          )}
          <h1 className={`text-body font-medium text-paper ${onClose ? "" : "px-2"}`}>Ajustes</h1>
        </div>
        <ul className="mt-2 space-y-0.5">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setAt(s.id)}
                aria-current={s.id === at ? "true" : undefined}
                className={`pressable flex h-10 w-full items-center gap-3 rounded-control px-3 text-left text-sub font-medium transition-colors duration-fast ${
                  s.id === at ? "bg-fill text-paper" : "text-content-secondary hover:bg-fill-subtle hover:text-paper"
                }`}
              >
                <SettingsIcon name={s.id} />
                <span className="flex-1">{s.label}</span>
                {/* se puede mirar otra sección a medias: el punto dice dónde
                    quedó algo sin guardar */}
                {s.id === "perfil" && form.dirty && at !== "perfil" && (
                  <span role="img" aria-label="Sin guardar" className="h-1.5 w-1.5 rounded-full bg-paper" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-label={section.label} className="flex min-h-0 min-w-0 flex-col">
        <div ref={scroller} className="scroll-y min-h-0 flex-1 overflow-y-auto px-8 pb-8">
          <h2 className="flex h-[68px] items-center text-heading font-medium text-paper">{section.label}</h2>
          {/* en su caja: así el primer bloque es el primero, y no deja hueco */}
          <div>
            <SettingsPane id={at} profile={profile} form={form} onLeave={onLeave} />
          </div>
        </div>
        {at === "perfil" && form.dirty && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-8 py-3">
            <Button size="sm" variant="ghost" disabled={form.saving} onClick={form.reset}>
              Descartar
            </Button>
            <Button size="sm" variant="primary" disabled={!form.canSave} loading={form.saving} onClick={() => void form.save()}>
              Guardar
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
