"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/** la portada que se deshace: dónde estaba y con qué papel */
export type Dust = { key: string; matrix: THREE.Matrix4; map: THREE.Texture; roughness: number; metalness: number };

/** cuadros por lado: finos para que parezca polvo, y un solo dibujo para la tarjeta */
const CELLS = 96;

let shared: THREE.BufferGeometry | null = null;

/**
 * La portada, cortada en cuadritos que encajan sin junta.
 *
 * Los de al lado comparten las mismas coordenadas exactas: antes de moverse, el
 * conjunto es la portada, y el cambio de la funda al polvo no se ve.
 */
function tiles(side: number): THREE.BufferGeometry {
  if (shared) return shared;
  const n = CELLS * CELLS;
  const position = new Float32Array(n * 12);
  const normal = new Float32Array(n * 12);
  const uv = new Float32Array(n * 8);
  const corner = new Float32Array(n * 8);
  const cell = new Float32Array(n * 8);
  const chance = new Float32Array(n * 12);
  const index = new Uint32Array(n * 6);
  const edge = Array.from({ length: CELLS + 1 }, (_, i) => i / CELLS);
  let c = 0;
  for (let y = 0; y < CELLS; y++)
    for (let x = 0; x < CELLS; x++, c++) {
      const r = [Math.random(), Math.random(), Math.random()];
      for (let v = 0; v < 4; v++) {
        const right = v === 1 || v === 2 ? 1 : 0;
        const up = v > 1 ? 1 : 0;
        const u = edge[x + right];
        const w = edge[y + up];
        const at = c * 4 + v;
        position.set([(u - 0.5) * side, (w - 0.5) * side, 0], at * 3);
        normal.set([0, 0, 1], at * 3);
        uv.set([u, w], at * 2);
        corner.set([right * 2 - 1, up * 2 - 1], at * 2);
        cell.set([(x + 0.5) / CELLS, (y + 0.5) / CELLS], at * 2);
        chance.set(r, at * 3);
      }
      const o = c * 4;
      index.set([o, o + 1, o + 2, o, o + 2, o + 3], c * 6);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aCorner", new THREE.BufferAttribute(corner, 2));
  g.setAttribute("aCell", new THREE.BufferAttribute(cell, 2));
  g.setAttribute("aChance", new THREE.BufferAttribute(chance, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  shared = g;
  return g;
}

/**
 * Una portada que se va en polvo.
 *
 * Empieza por una esquina y cruza hasta la otra; cada mota se suelta, sube un
 * poco a la deriva y se apaga. Todo lo mueve la tarjeta gráfica: aquí solo se
 * le dice qué hora es. El papel es el de la funda (mismas luces, mismo
 * brillo), para que el primer instante sea idéntico.
 */
export default function SleeveDust({
  dust,
  side,
  depth,
  ms,
  onReady,
  onEnd,
}: {
  dust: Dust;
  /** lado de la funda */
  side: number;
  /** cuánto sobresale la cara de su centro */
  depth: number;
  ms: number;
  /** ya está pintado encima de la funda: se puede quitar */
  onReady: () => void;
  /** ya no queda nada que ver */
  onEnd: () => void;
}) {
  const clock = useRef<{ frames: number; at: number }>({ frames: 0, at: 0 });
  const time = useMemo(() => ({ value: 0 }), []);
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      map: dust.map,
      roughness: dust.roughness,
      metalness: dust.metalness,
      clearcoat: 0.4,
      clearcoatRoughness: 0.25,
      transparent: true,
      depthWrite: false,
      // la funda sigue detrás un instante: que no peleen por el mismo sitio
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform float uTime;
          attribute vec2 aCorner;
          attribute vec2 aCell;
          attribute vec3 aChance;
          varying vec2 vCorner;
          varying float vGone;`,
        )
        .replace(
          "#include <begin_vertex>",
          `float sweep = (aCell.x + aCell.y) * 0.5;
          float cloud = 0.5 + 0.25 * sin(aCell.x * 9.0 + aCell.y * 4.0) + 0.25 * sin(aCell.y * 11.0 - aCell.x * 5.0);
          float wait = 0.52 * clamp(0.62 * sweep + 0.24 * cloud + 0.14 * aChance.x, 0.0, 1.0);
          float gone = clamp((uTime - wait) / 0.48, 0.0, 1.0);
          float go = gone * gone * (3.0 - 2.0 * gone);
          vCorner = aCorner;
          vGone = gone;
          vec3 middle = vec3((aCell - 0.5) * ${side.toFixed(3)}, 0.0);
          // en reposo, la posición exacta: así no se abren rendijas entre cuadros
          vec3 transformed = position + (middle - position) * go * (0.65 - 0.5 * aChance.y);
          transformed += go * vec3(
            0.28 + 0.34 * sin(aCell.y * 7.0 + aChance.x * 2.5),
            0.3 + 0.75 * aChance.y,
            0.15 + 0.7 * aChance.z
          );`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vCorner;
          varying float vGone;`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          // cuadrado mientras es portada, redondo en cuanto se suelta
          float dot_ = 1.0 - smoothstep(0.55, 1.0, length(vCorner));
          diffuseColor.a *= mix(1.0, dot_, smoothstep(0.0, 0.22, vGone));
          diffuseColor.a *= 1.0 - smoothstep(0.3, 1.0, vGone);
          if (diffuseColor.a < 0.004) discard;`,
        );
    };
    m.customProgramCacheKey = () => "sleeve-dust";
    return m;
  }, [dust, side, time]);
  useEffect(() => () => material.dispose(), [material]);

  const matrix = useMemo(
    () => dust.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, depth)),
    [dust, depth],
  );

  useFrame(() => {
    const c = clock.current;
    c.frames += 1;
    // el primer fotograma prepara el dibujo y puede tardar: el tiempo cuenta
    // desde que ya se ha visto
    if (c.frames === 3) {
      c.at = performance.now();
      onReady();
    }
    if (c.frames > 3 && time.value < 1) {
      time.value = Math.min(1, (performance.now() - c.at) / ms);
      if (time.value === 1) onEnd();
    }
  });

  return (
    <mesh
      geometry={tiles(side)}
      material={material}
      matrix={matrix}
      matrixAutoUpdate={false}
      frustumCulled={false}
      renderOrder={5}
    />
  );
}
