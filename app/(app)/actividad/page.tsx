import { Suspense } from "react";
import ActivityView, { ActivityShell } from "@/components/ActivityView";

export const metadata = {
  title: "Actividad",
  description: "Lo que se mueve alrededor de tu colección: quién añade, quién publica y quién guarda.",
};

export default function ActivityPage() {
  // el filtro va en la dirección, y eso pide un límite para seguir siendo estática
  return (
    <Suspense fallback={<ActivityShell />}>
      <ActivityView />
    </Suspense>
  );
}
