import { at } from "./color";
import { color, painted } from "./gl";
import type { MakeVisual } from "./types";

/**
 * Surcos: el sonido grabándose en el vinilo.
 *
 * Cada anillo es un instante. Nace junto a la galleta y se va hacia el borde,
 * con la forma de lo que sonaba entonces, así que el disco entero es la canción
 * de los últimos segundos.
 */
const RINGS = 72;
const POINTS = 96;
const EVERY = 0.07;

const FRAG = `
uniform sampler2D past; uniform float phase, turn, pulse; uniform vec3 a, b, label;
const float N=${RINGS}.;
void main(){
  bool tall=size.y>size.x;
  vec2 mid=tall?vec2(.5,.4):vec2(.64,.46);
  vec2 p=(gl_FragCoord.xy-mid*size)/min(size.x,size.y);
  float r=length(p), ang=atan(p.y,p.x)+turn;
  float inner=.15, outer=tall?.92:1.02;
  float ring=(r-inner)/(outer-inner)*N;
  // de graves a agudos y vuelta, seis veces: sin costura
  float t=abs(fract(ang/6.2831853*3.)*2.-1.);
  float w=fwidth(ring);
  float glow=0.;
  for(int k=-1;k<7;k++){
    float i=floor(ring)-float(k);
    if(i<0.||i>=N-1.) continue;
    float v=mix(texture(past,vec2(t*.94+.03,(i+.5)/N)).r,texture(past,vec2(t*.94+.03,(max(i-1.,0.)+.5)/N)).r,1.-phase);
    float age=i/N;
    float line=i+v*4.4*(1.-age*.55);
    float d=abs(ring-line);
    // en una cuesta la línea se estira: sin esto se rompe en puntos
    float wide=clamp(fwidth(ring-line),w,w*3.5)*1.25;
    glow+=smoothstep(wide,0.,d)*(.3+v*1.7)*pow(1.-age,.75);
  }
  vec3 c=mix(a,b,clamp(ring/N*1.25,0.,1.))*glow;
  c+=vec3(.96,.953,.933)*pow(min(glow,1.2),3.)*.28;
  // la luz de la lámpara, quieta, sobre el vinilo negro
  float sheen=pow(abs(cos(atan(p.y,p.x)-.7)),26.);
  c+=vec3(.05)*sheen*smoothstep(inner,inner+.05,r)*smoothstep(outer,outer-.3,r);
  // la galleta late con los graves
  float lab=inner*(.8+.07*pulse);
  float disc=smoothstep(lab+w*.004+.0015,lab-.0015,r);
  c=mix(c,label*(.8+.35*pulse)*(1.-.35*smoothstep(.0035,.001,abs(r-lab*.42))),disc);
  c=mix(c,vec3(.03),smoothstep(.0105,.0085,r));
  c+=(hash(gl_FragCoord.xy+floor(time*12.))-.5)*.02;
  o=vec4(max(c,0.)+vec3(.03),1);
}`;

export const groove: MakeVisual = (canvas, calm) => {
  const past = new Uint8Array(RINGS * POINTS);
  let texture: WebGLTexture | null = null;
  let born = 0;
  let turn = 0;
  const base = painted(
    FRAG,
    (gl, u, s, inks) => {
      if (!texture) {
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
          [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
      }
      born += s.dt;
      if (born >= EVERY) {
        born %= EVERY;
        past.copyWithin(POINTS, 0, (RINGS - 1) * POINTS);
        for (let i = 0; i < POINTS; i++) {
          const x = (i / (POINTS - 1)) * (s.bars.length - 1);
          const k = Math.floor(x);
          const v = s.bars[k] + ((s.bars[k + 1] ?? s.bars[k]) - s.bars[k]) * (x - k);
          past[i] = Math.min(255, v * 255);
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, POINTS, RINGS, 0, gl.RED, gl.UNSIGNED_BYTE, past);
      }
      if (!calm) turn += s.dt * (0.05 + s.level * 0.22);
      gl.uniform1f(u("phase"), born / EVERY);
      gl.uniform1f(u("turn"), turn);
      gl.uniform1f(u("pulse"), Math.min(1, s.low * 0.7 + s.beat * 0.5));
      color(gl, u("a"), at(inks[0], 0.62));
      color(gl, u("b"), at(inks[1], 0.4));
      color(gl, u("label"), at(inks[0], 0.4));
    },
    2,
  );
  return base(canvas, calm);
};
