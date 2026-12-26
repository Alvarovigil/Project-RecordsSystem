import { at, INK, mix, NEUTRAL, PAPER, settling, toHsv } from "./color";
import { color, painted } from "./gl";
import type { MakeVisual, RGB } from "./types";

/**
 * Calor: llamas desenfocadas, como un cartel impreso.
 *
 * Ocho focos repartidos por el ancho, cada uno con su parte del sonido. Los
 * graves no van todos a la izquierda: se reparten, para que la silueta sea una
 * cordillera y no una cuesta.
 */
const ORDER = [3, 0, 5, 1, 6, 2, 7, 4];

const FRAG = `
uniform float h[8]; uniform vec3 back, halo, warm, hot, core;
float flame(float x){
  float s=0.;
  for(int i=0;i<8;i++){
    float fi=float(i);
    float c=(fi+.5)/8.+.035*sin(time*(.11+fi*.023)+fi*2.1);
    float w=.062+.022*sin(fi*1.7+time*.07);
    float d=(x-c)/w;
    // pico afilado arriba, falda ancha abajo
    s+=h[i]*(.55*exp(-d*d*.55)+.45*exp(-(sqrt(d*d+.35)-.55)*1.05));
  }
  return s;
}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  float x=uv.x+.012*(noise(vec2(uv.y*2.5-time*.22,time*.1))-.5);
  float f=flame(x);
  // las cumbres altas se frenan: el aire de arriba es parte del cartel
  float tall=.15+.72*(1.-exp(-f*1.25));
  float q=uv.y/tall;
  vec3 c=core;
  // la brasa llega hasta el borde de abajo: nunca queda una franja vacía
  c=mix(c,hot,smoothstep(.02,.5,q));
  c=mix(c,warm,smoothstep(.56,.86,q));
  c=mix(c,halo,smoothstep(.82,1.12,q));
  c=mix(c,back,smoothstep(1.04,1.75,q));
  // el grano del papel, más visible en las luces
  float g=hash(gl_FragCoord.xy+floor(time*12.)*13.7)-.5;
  c+=g*(.045+.05*dot(c,vec3(.33)));
  o=vec4(c,1);
}`;

const fall = new Float32Array(8);
const settle = settling();

/** sin saber qué suena: un resplandor sin color sobre negro */
const NIGHT = { back: INK, halo: at(NEUTRAL[0], 0.12), warm: at(NEUTRAL[0], 0.2), hot: at(NEUTRAL[0], 0.075), core: INK };

function ramp(inks: RGB[]) {
  if (inks === NEUTRAL) return NIGHT;
  // el tono más cálido arde y el más frío es el aire
  const warmth = (c: RGB) => Math.cos(((toHsv(c)[0] - 25) * Math.PI) / 180);
  const [strong, second, cool] = [...inks].sort((a, b) => warmth(b) - warmth(a));
  return {
    back: at(mix(cool, [120, 116, 130], 0.3), 0.27),
    halo: at(mix(strong, PAPER, 0.45), 0.7),
    warm: at(strong, 0.46),
    hot: at(mix(strong, second, 0.7), 0.2),
    core: at(mix(strong, second, 0.5), 0.135),
  };
}

export const heat: MakeVisual = painted(FRAG, (gl, u, s, inks) => {
  const n = s.bars.length;
  for (let i = 0; i < 8; i++) {
    const a = Math.floor((ORDER[i] / 8) * n);
    const b = Math.floor(((ORDER[i] + 1) / 8) * n);
    let peak = 0;
    let sum = 0;
    for (let k = a; k < b; k++) {
      sum += s.bars[k];
      peak = Math.max(peak, s.bars[k]);
    }
    const breath = 0.07 + 0.045 * Math.sin(s.time * 0.5 + i * 1.9);
    const to = breath + (0.55 * (sum / (b - a)) + 0.45 * peak) * (0.62 + (i % 3) * 0.1);
    // más lento que las barras: esto arde, no salta
    fall[i] += (to - fall[i]) * (1 - Math.exp(-s.dt * (to > fall[i] ? 9 : 2.6)));
  }
  gl.uniform1fv(u("h"), fall);
  const r = ramp(inks);
  for (const k of ["back", "halo", "warm", "hot", "core"] as const) color(gl, u(k), settle(k, r[k], s.dt));
});
