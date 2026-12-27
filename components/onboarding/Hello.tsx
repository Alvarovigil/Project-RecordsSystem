"use client";

import Button from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import { wall } from "@/lib/starter/tastes";

/** La bienvenida: un muro de portadas, a qué se viene y cuánto se tarda. */
export default function Hello({ name, onStart, onLater }: { name: string; onStart: () => void; onLater: () => void }) {
  const covers = wall();
  const columns = [0, 1, 2, 3, 4, 5].map((c) => covers.filter((_, i) => i % 6 === c));
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div aria-hidden className="start-wall -mb-6 flex min-h-0 flex-1 justify-center gap-2.5 overflow-hidden sm:gap-4">
        {columns.map((col, c) => (
          <div
            key={c}
            className={`w-[31vw] shrink-0 sm:w-[15vw] ${c > 3 ? "hidden sm:block" : ""} ${c % 2 ? "start-drift-back" : "start-drift"}`}
          >
            {/* dos veces lo mismo: al llegar al final está otra vez al principio */}
            {[...col, ...col].map((src, i) => (
              <RetryImg
                key={i}
                src={src}
                alt=""
                draggable={false}
                className="mb-2.5 aspect-square w-full rounded-[3px] bg-fill-subtle object-cover sm:mb-4"
              />
            ))}
          </div>
        ))}
      </div>
      <div
        className="relative mx-auto w-full max-w-md shrink-0 px-5 text-center"
        style={{ paddingBottom: "calc(var(--safe-bottom) + 12px)" }}
      >
        <h2 className="text-balance text-display font-medium text-paper">
          {name ? `Hola, ${name}` : "Te damos la bienvenida"}
        </h2>
        <p className="mx-auto mt-3 max-w-[30ch] text-pretty text-body text-content-secondary">
          Vamos a montar tu estantería y tu perfil. Son un par de minutos.
        </p>
        <Button block size="lg" variant="primary" className="mt-7" onClick={onStart}>
          Empezar
        </Button>
        <Button block variant="ghost" className="mt-1.5" onClick={onLater}>
          Luego
        </Button>
      </div>
    </div>
  );
}
