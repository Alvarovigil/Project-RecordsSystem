"use client";

import { useEffect, useRef, useState } from "react";
import { PLAIN, VISUALS, type VisualId } from "@/lib/visuals";
import { inksFrom, NEUTRAL } from "@/lib/visuals/color";
import type { OnStage, Sound, Visual } from "@/lib/visuals/types";

const BANDS = 112;

/** callado estos segundos, el dibujo va más despacio: puede quedarse horas así */
const IDLE = 20;
const SLOW = 90;

/**
 * El dibujo de «Sonando»: monta el visual elegido, funde uno en otro al cambiar
 * y le da en cada fotograma el sonido y los colores. Llena la caja en la que esté.
 */
export default function Drawing({
  look,
  stage,
  cover,
  read,
  onPlain,
}: {
  look: VisualId;
  /** lo que hay puesto, para el que enseña el disco */
  stage: OnStage;
  /** de donde salen los colores; sin saber qué suena, ninguno */
  cover: string | null;
  read: (bars: Float32Array, dt: number) => boolean;
  /** este dispositivo no puede con los demás: se queda en el sencillo */
  onPlain: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  /** veces que el sistema ha retirado la tarjeta gráfica: se vuelve a montar */
  const [lost, setLost] = useState(0);
  /** el que se ve y, mientras se funden, el que se va */
  const drawn = useRef<{ canvas: HTMLCanvasElement; visual: Visual }[]>([]);
  const inks = useRef(NEUTRAL);
  const [sound] = useState<Sound>(() => ({
    bars: new Float32Array(BANDS),
    low: 0,
    mid: 0,
    high: 0,
    level: 0,
    beat: 0,
    playing: false,
    dt: 0,
    time: 0,
  }));

  const latest = useRef({ stage, read });
  useEffect(() => {
    latest.current.read = read;
  }, [read]);
  useEffect(() => {
    latest.current.stage = stage;
    for (const l of drawn.current) l.visual.stage?.(stage);
  }, [stage]);
  useEffect(() => {
    if (!cover) return void (inks.current = NEUTRAL);
    let alive = true;
    void inksFrom(cover).then((found) => {
      if (alive) inks.current = found;
    });
    return () => {
      alive = false;
    };
  }, [cover]);
  useEffect(() => {
    if (lost > 2) onPlain();
  }, [lost, onPlain]);

  useEffect(() => {
    const parent = box.current;
    if (!parent) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mount = (make: (typeof VISUALS)[number]["make"]) => {
      const canvas = document.createElement("canvas");
      canvas.className = "absolute inset-0 h-full w-full opacity-0 transition-opacity duration-1000 ease-out";
      return { canvas, visual: make(canvas, calm) };
    };
    let layer: ReturnType<typeof mount>;
    try {
      layer = mount(lost > 2 ? PLAIN : VISUALS.find((v) => v.id === look)!.make);
    } catch (e) {
      console.warn("visual", look, e);
      layer = mount(PLAIN);
    }
    const { canvas, visual } = layer;
    parent.append(canvas);
    const size = () => {
      const dpr = Math.min(visual.maxDpr, window.devicePixelRatio || 1);
      canvas.width = Math.round(parent.clientWidth * dpr);
      canvas.height = Math.round(parent.clientHeight * dpr);
      visual.resize(parent.clientWidth, parent.clientHeight, dpr);
      // cambiar de tamaño lo borra: se repinta antes de que se vea vacío
      visual.frame({ ...sound, dt: 0 }, inks.current);
    };
    visual.stage?.(latest.current.stage);
    const onLost = () => setLost((n) => n + 1);
    canvas.addEventListener("webglcontextlost", onLost);
    const watch = new ResizeObserver(size);
    size();
    watch.observe(parent);
    drawn.current.push(layer);
    const shown = requestAnimationFrame(() => requestAnimationFrame(() => (canvas.style.opacity = "1")));
    return () => {
      cancelAnimationFrame(shown);
      canvas.removeEventListener("webglcontextlost", onLost);
      watch.disconnect();
      canvas.style.opacity = "0";
      setTimeout(() => {
        drawn.current = drawn.current.filter((l) => l !== layer);
        canvas.remove();
        visual.dispose();
      }, 1000);
    };
  }, [look, lost, sound]);

  useEffect(() => {
    const raw = new Float32Array(BANDS);
    const { bars } = sound;
    const mean = (a: number, b: number) => {
      let sum = 0;
      for (let i = Math.floor(a * BANDS); i < b * BANDS; i++) sum += bars[i];
      return sum / ((b - a) * BANDS);
    };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let before = performance.now();
    let usual = 0;
    let since = 0;
    /** el tiempo de los dibujos se para despacio cuando se calla */
    let flow = 0;
    let idle = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (idle > IDLE && now - before < SLOW) return;
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      sound.playing = latest.current.read(raw, dt);
      idle = sound.playing ? 0 : idle + dt;

      // sube de golpe y cae con peso
      for (let i = 0; i < BANDS; i++)
        bars[i] += (raw[i] - bars[i]) * (1 - Math.exp(-dt * (calm ? 1.5 : raw[i] > bars[i] ? 26 : 7)));
      sound.low = mean(0, 0.2);
      sound.mid = mean(0.2, 0.6);
      sound.high = mean(0.6, 1);
      sound.level = mean(0, 1);
      // un golpe es un grave que sobresale de los graves de siempre
      let punch = 0;
      for (let i = 0; i < BANDS * 0.16; i++) punch += raw[i] / (BANDS * 0.16);
      since += dt;
      sound.beat *= Math.exp(-dt * 5);
      if (!calm && punch > usual * 1.22 + 0.06 && since > 0.24) {
        sound.beat = 1;
        since = 0;
      }
      usual += (punch - usual) * (1 - Math.exp(-dt * 1.8));
      sound.dt = dt;
      flow += ((sound.playing && !calm ? 1 : 0) - flow) * (1 - Math.exp(-dt / 1.2));
      sound.time += dt * flow;
      for (const l of drawn.current) l.visual.frame(sound, inks.current);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [sound]);

  return <div ref={box} aria-hidden className="absolute inset-0 bg-ink" />;
}
