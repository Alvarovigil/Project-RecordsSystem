import { at, INK, light, mix, PAPER, settling } from "./color";
import { color, painted } from "./gl";
import type { MakeVisual, RGB } from "./types";

/**
 * Cristal: la portada, vista a través de un vidrio acanalado.
 *
 * Detrás hay un cielo muy difuminado, claro arriba y oscuro abajo. Unas pocas
 * manchas de color se estiran dentro de su canal hasta un canto nítido, y los
 * canales de al lado repiten la forma cada vez más borrosa. Cada mancha oye su
 * parte del sonido, pero están repartidas sin orden y unas suben y otras bajan:
 * no es un ecualizador.
 */
const VOICES = 11;

const FRAG = `
uniform vec4 v[${VOICES}]; uniform vec3 ink[${VOICES}]; uniform float reach[${VOICES}];
uniform float n, drift; uniform vec3 sky, deep, left, right;
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  float at=uv.x*n, i=floor(at), u=at-i;
  // cada canal es una lente: enseña un poco menos de lo que tiene detrás
  float x=(i+.5+(u-.5)*.45)/n, y=uv.y;
  float sway=.05*sin(drift*.31+x*3.)+.035*sin(drift*.17+2.+x*5.);
  float up=smoothstep(.16,.9,y+sway+.16*sin(x*3.1-.5)-.05);
  vec3 c=mix(deep,sky,up);
  float side=smoothstep(.55,-.08,x+.07*sin(drift*.13+y*2.));
  c=mix(c,left,side*(1.-.35*y)*.96);
  float far=smoothstep(.55,1.1,x+.05*sin(drift*.11+1.+y*2.4));
  c=mix(c,right,far*smoothstep(1.02,.2,y)*.92);
  float bow=(2.*u-1.)*(2.*u-1.);
  for(int k=0;k<${VOICES};k++){
    float d=i-v[k].x, off=abs(d), dir=v[k].z, amp=v[k].w;
    if(off>7.||amp<.004) continue;
    // el eco se aleja más por un lado que por el otro, y se queda más corto
    float side=d*dir>0.?.62:.36;
    float soft=off<.5?1.5/size.y+.0012:.016+.024*off;
    float edge=v[k].y-dir*(off*.034+bow*.013*dir);
    float s=dir*(y-edge);
    float body=exp(min(s,0.)/reach[k])*(1.-smoothstep(-soft,soft,s));
    float a=body*exp(-off*side)*amp*(off<.5?1.:.82);
    // en el canal nítido el color se enciende hacia el canto
    vec3 tint=mix(ink[k],ink[k]*1.12,off<.5?exp(min(s,0.)/.05):0.);
    c=mix(c,tint,min(a,1.));
  }
  // la junta entre canales
  c*=1.-.13*exp(-u*n*.32)*smoothstep(0.,.06,u+.02);
  c+=.018*smoothstep(.9,1.,u);
  c+=(hash(gl_FragCoord.xy+floor(time*12.)*7.3)-.5)*.024;
  o=vec4(max(c,0.),1);
}`;

/** [dónde, de 0 a 1; hacia arriba o hacia abajo; qué color; qué parte del sonido] */
const CAST: [number, 1 | -1, number, number][] = [
  [0.41, 1, 0, 0.05],
  [0.6, 1, 3, 0.16],
  [0.38, -1, 4, 0.1],
  [0.67, 1, 1, 0.3],
  [0.56, -1, 4, 0.22],
  [0.31, -1, 2, 0.42],
  [0.79, 1, 3, 0.55],
  [0.57, -1, 1, 0.5],
  [0.25, 1, 2, 0.68],
  [0.88, -1, 0, 0.62],
  [0.47, 1, 1, 0.8],
];

const fract = (x: number) => x - Math.floor(x);

export const glass: MakeVisual = (canvas, calm) => {
  const v = new Float32Array(VOICES * 4);
  const ink = new Float32Array(VOICES * 3);
  const reach = new Float32Array(VOICES);
  const heard = new Float32Array(VOICES);
  /** la vida de cada mancha: aparece, está y se va a otro canal */
  const life = CAST.map((_, k) => 0.22 + fract(k * 0.618) * 0.5);
  const moved = CAST.map(() => 0);
  const settle = settling();
  // una tinta que usan tres manchas avanza un tercio con cada una
  const uses = CAST.reduce<number[]>((n, [, , t]) => ((n[t] = (n[t] ?? 0) + 1), n), []);
  let drift = 4;
  let n = 32;
  const base = painted(
    FRAG,
    (gl, u, s, inks) => {
      const awake = s.playing ? 1 : 0;
      if (!calm) drift += s.dt * (0.12 + s.level * 1.6);
      const byLight = [...inks].sort((a, b) => light(b) - light(a));
      const tints: RGB[] = [
        at(inks[0], 0.4),
        at(inks[1], 0.3),
        at(inks[2] ?? inks[0], 0.52),
        mix(at(byLight[2] ?? inks[0], 0.02), INK, 0.4),
        mix(PAPER, byLight[0], 0.1),
      ];
      CAST.forEach(([x, dir, tint, band], k) => {
        const a = Math.floor(band * s.bars.length);
        let sum = 0;
        for (let i = a; i < a + 10; i++) sum += s.bars[Math.min(i, s.bars.length - 1)] / 10;
        heard[k] += (sum - heard[k]) * (1 - Math.exp(-s.dt * (sum > heard[k] ? 8 : 1.7)));
        // en silencio casi no pasa el tiempo; con música, vive unos veinte segundos
        if (!calm) life[k] += (s.dt / (17 + (k % 4) * 5)) * (0.08 + awake * (0.7 + heard[k]));
        if (life[k] >= 1) {
          life[k] = 0;
          moved[k]++;
        }
        const shown = Math.sin(Math.PI * life[k]) ** 0.55;
        const place = x + (fract(moved[k] * 0.381 + k * 0.27) - 0.5) * (moved[k] ? 0.22 : 0);
        const go = 0.13 + heard[k] * 0.42;
        v.set(
          [
            Math.round(Math.min(0.95, Math.max(0.05, place)) * n - 0.5),
            dir > 0 ? 0.42 + (k % 3) * 0.07 + go : 0.5 - (k % 3) * 0.06 - go,
            dir,
            shown * Math.min(1, 0.72 + heard[k] * 1.1),
          ],
          k * 4,
        );
        reach[k] = 0.12 + heard[k] * 0.22;
        ink.set(settle(`ink${tint}`, tints[tint], s.dt / uses[tint]).map((c) => c / 255), k * 3);
      });
      gl.uniform4fv(u("v"), v);
      gl.uniform3fv(u("ink"), ink);
      gl.uniform1fv(u("reach"), reach);
      gl.uniform1f(u("n"), n);
      gl.uniform1f(u("drift"), drift);
      color(gl, u("sky"), settle("sky", mix(at(byLight[0], 0.82), PAPER, 0.62), s.dt));
      color(gl, u("deep"), settle("deep", at(mix(inks[1], INK, 0.45), 0.035), s.dt));
      color(gl, u("left"), settle("left", at(mix(inks[2] ?? inks[1], INK, 0.25), 0.075), s.dt));
      color(gl, u("right"), settle("right", at(inks[0], 0.15), s.dt));
    },
    1.5,
  )(canvas, calm);
  return {
    ...base,
    resize(w, h, dpr) {
      // el canal mide parecido en cualquier pantalla: en una estrecha hay menos
      n = Math.max(14, Math.min(40, Math.round(w / 45)));
      base.resize(w, h, dpr);
    },
  };
};
