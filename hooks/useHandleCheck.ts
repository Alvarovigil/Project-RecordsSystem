"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { handleCandidates, handleHint, handleProblem, normaliseHandle } from "@/lib/handle";

/**
 * idle      — no hay nada escrito
 * invalid   — no cumple la regla (ver `hint`)
 * mine      — es el que ya tienes
 * checking  — preguntando
 * free      — libre
 * taken     — cogido (con `suggestion`, una alternativa que sí está libre)
 * unchecked — no se puede preguntar (sin sesión real, sin red): no bloquea,
 *             y si al guardar resulta cogido, lo dice el 23505 de siempre
 */
export type HandleState = "idle" | "invalid" | "mine" | "checking" | "free" | "taken" | "unchecked";

type Answer = { handle: string; taken: boolean; suggestion: string | null; failed?: boolean };

/** 350 ms: «marta» no son cinco preguntas, y la respuesta llega mientras escribes. */
const WAIT = 350;

/**
 * ¿Está libre este @? Mientras se escribe, con calma.
 *
 * Una sola consulta por pausa: el @ y sus alternativas a la vez, así que si
 * está cogido la sugerencia que se enseña ya se sabe libre, sin otra vuelta.
 *
 * `enabled` es «hay una sesión de verdad»: con la sesión falsa de desarrollo
 * no hay fila en profiles ni a quién preguntar, y no se pregunta.
 */
export function useHandleCheck(
  raw: string,
  { current, userId, enabled }: { current?: string | null; userId?: string | null; enabled: boolean },
) {
  const supabase = getSupabaseBrowserClient();
  const handle = normaliseHandle(raw);
  const problem = handleProblem(handle);
  const canAsk = enabled && Boolean(supabase) && !problem && handle !== current;
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!canAsk || !supabase) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const candidates = handleCandidates(handle);
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username")
        .in("username", [handle, ...candidates]);
      if (!alive) return;
      if (error || !data) {
        setAnswer({ handle, taken: false, suggestion: null, failed: true });
        return;
      }
      const used = new Set(
        data.filter((r) => r.id !== userId).map((r) => String(r.username).toLowerCase()),
      );
      setAnswer({
        handle,
        taken: used.has(handle),
        suggestion: candidates.find((c) => !used.has(c)) ?? null,
      });
    }, WAIT);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [canAsk, handle, supabase, userId]);

  const state: HandleState = useMemo(() => {
    if (problem === "empty") return "idle";
    if (problem) return "invalid";
    if (handle === current) return "mine";
    if (!canAsk) return "unchecked";
    if (answer?.handle !== handle) return "checking";
    if (answer.failed) return "unchecked";
    return answer.taken ? "taken" : "free";
  }, [problem, handle, current, canAsk, answer]);

  return {
    /** el @ ya normalizado */
    handle,
    state,
    /** la regla, cuando no se cumple */
    hint: state === "invalid" ? handleHint(problem) : null,
    /** solo cuando está cogido, y solo una que está libre */
    suggestion: state === "taken" ? (answer?.suggestion ?? null) : null,
    /** el botón principal espera */
    blocked: state === "invalid" || state === "taken" || state === "checking" || state === "idle",
  };
}
