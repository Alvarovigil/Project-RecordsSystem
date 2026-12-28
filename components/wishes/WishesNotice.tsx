import type { ReactNode } from "react";
import { MakeYours } from "./MakeYours";

/** Lo que se ve cuando no hay lista que enseñar: el enlace ya no abre, o ha fallado. */
export default function WishesNotice({
  title,
  body,
  alert = false,
  children,
}: {
  title: string;
  body: string;
  alert?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen-d flex-col bg-ink text-paper">
      <main
        role={alert ? "alert" : undefined}
        className="page-measure flex flex-1 flex-col items-center justify-center py-16 text-center"
      >
        <h1 className="max-w-[24ch] text-heading font-medium leading-tight">{title}</h1>
        <p className="mt-2 max-w-[34ch] text-sub text-content-muted [text-wrap:balance]">{body}</p>
        {children && <div className="mt-5">{children}</div>}
      </main>
      <MakeYours />
    </div>
  );
}
