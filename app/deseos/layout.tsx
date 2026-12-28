import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import AppShell from "@/components/app/AppShell";
import Onboarding from "@/components/Onboarding";
import { ToastProvider } from "@/components/ui/Toast";
import { PlaybackProvider } from "@/lib/playback-context";
import { hasSessionCookie } from "@/lib/session-cookie";

/**
 * Las listas que se abren con un enlace, dentro o fuera de Rackr.
 *
 * Con sesión llevan la navegación de la app. Sin ella no: quien llega de un
 * chat a mirar qué regalar no tiene todavía adónde ir. La bienvenida va aquí
 * también, porque quien crea su cuenta desde una lista vuelve a ella.
 */
export default async function WishesLayout({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <PlaybackProvider>
        <ToastProvider>
          {(await hasSessionCookie()) ? <AppShell bare>{children}</AppShell> : children}
          <Onboarding />
        </ToastProvider>
      </PlaybackProvider>
    </MotionConfig>
  );
}
