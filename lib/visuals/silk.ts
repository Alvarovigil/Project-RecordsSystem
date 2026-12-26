import { at } from "./color";
import { color, painted } from "./gl";
import type { MakeVisual } from "./types";

/**
 * Seda: tela que ondea despacio, con los colores de la portada.
 *
 * El más tranquilo. El sonido no la sacude: la empuja. Suena más fuerte y
 * corre más deprisa; entran los graves y se hacen los pliegues más hondos.
 */
const FRAG = `
uniform float flow, deep, shine; uniform vec3 a, b, c;
void main(){
  vec2 p=(gl_FragCoord.xy-.5*size)/size.y;
  vec2 q=vec2(fbm(p*.9+vec2(0,flow*.35)),fbm(p*.9+vec2(5.2,-flow*.28)));
  vec2 r=vec2(fbm(p*.7+q*(1.5+deep)+vec2(1.7,flow*.22)),fbm(p*.7+q*(1.5+deep)+vec2(8.3,-flow*.18)));
  float f=fbm(p*.6+r*1.9);
  // los pliegues: la misma altura vista de canto
  float fold=.5+.5*sin((f*9.+r.x*4.+q.y*2.)*2.1+flow*.6);
  float lit=pow(fold,3.);
  vec3 col=mix(a,b,smoothstep(.32,.66,r.x));
  col=mix(col,c,smoothstep(.42,.72,q.y+.22*f));
  col*=.1+.62*fold+.25*f;
  col+=(col*.7+.09)*pow(lit,2.4)*(.35+shine);
  col*=1.-.42*dot(p,p)*.6;
  col+=(hash(gl_FragCoord.xy+floor(time*12.)*7.1)-.5)*.045;
  o=vec4(max(col,0.),1);
}`;

let flow = 40;
let deep = 0;
let shine = 0;

export const silk: MakeVisual = painted(FRAG, (gl, u, s, inks) => {
  flow += s.dt * (0.16 + s.level * 0.95 + s.beat * 0.35);
  deep += (s.low * 1.1 - deep) * (1 - Math.exp(-s.dt * 2));
  shine += (s.high * 1.2 + s.beat * 0.4 - shine) * (1 - Math.exp(-s.dt * 6));
  gl.uniform1f(u("flow"), flow);
  gl.uniform1f(u("deep"), deep);
  gl.uniform1f(u("shine"), shine);
  color(gl, u("a"), at(inks[0], 0.36));
  color(gl, u("b"), at(inks[1], 0.3));
  color(gl, u("c"), at(inks[2], 0.5));
});
