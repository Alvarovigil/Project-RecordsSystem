import { at, INK, mix, settling } from "./color";
import { color, painted, type GL } from "./gl";
import { SPAN } from "@/lib/vinyl/paper";
import type { MakeVisual, OnStage } from "./types";

/**
 * Galleta: el centro del disco, dando vueltas.
 *
 * La portada llena la pantalla, a media luz, y delante gira solo la galleta. El
 * sonido no la toca: apenas mueve la luz y el grano, que va por encima de todo
 * como en una foto de carrete. Al parar la música se frena como un plato, poco
 * a poco. Cuando cambia el disco, uno se funde en el otro.
 */

/** 16⅔ por minuto: a 33⅓, con la galleta ocupando media pantalla, marea */
const TURN = (2 * Math.PI * 16.67) / 60;
const FADE = 1.4;

const FRAG = `
uniform sampler2D coverA, coverB, labelA, labelB;
uniform vec4 has; uniform vec2 fade; uniform vec2 big;
uniform float turn, glow, grain, frame;
uniform vec3 sky, deep;
vec3 picture(sampler2D t, vec2 uv, float across){
  // la foto llena la pantalla sin deformarse, un poco por fuera
  float wide=size.x/size.y;
  vec2 p=(uv-.5)*(wide>1.?vec2(1.,1./wide):vec2(wide,1.))*.94+.5;
  p.y=1.-p.y;
  // ampliada, se ven los puntos: se difumina justo lo que se ha estirado
  float stretch=max(size.x,size.y)/max(across,1.);
  float spread=max(0.,stretch-1.)*1.1/max(across,1.);
  vec3 c=texture(t,p).rgb*2.; float w=2.;
  for(int i=0;i<12;i++){
    float a=float(i)*2.39996, d=sqrt((float(i)+.5)/12.)*spread*1.6;
    c+=texture(t,p+vec2(cos(a),sin(a))*d).rgb; w+=1.;
  }
  return c/w;
}
vec3 blank(vec2 uv){
  float f=fbm(uv*vec2(size.x/size.y,1.)*.9+vec2(time*.006,3.));
  return mix(deep,sky,smoothstep(.12,1.05,uv.y*.55+f*.7));
}
vec4 disc(sampler2D t, vec2 p){ return texture(t,p*${(SPAN / 2).toFixed(3)}+.5); }
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  vec3 a=has.x>.5?picture(coverA,uv,big.x):blank(uv);
  vec3 b=has.y>.5?picture(coverB,uv,big.y):blank(uv);
  vec3 c=mix(a,b,fade.x);
  float lum=dot(c,vec3(.3,.59,.11));
  // a media luz: más, cuanto más clara, para que se lea lo que va encima
  float photo=mix(has.x,has.y,fade.x);
  c*=mix(1.,mix(.66,.36,smoothstep(.1,.85,lum)),photo);
  vec2 q=(uv-.5)*vec2(size.x/size.y,1.);
  c*=1.-.5*smoothstep(.35,1.05,length(q));
  c*=1.+glow*.1;

  // la galleta, un pelo por debajo del centro: el título va arriba
  float wide=min(size.x,size.y*1.02);
  float R=wide*.3;
  vec2 d=(gl_FragCoord.xy-size*vec2(.5,.455))/R;
  float r=length(d);
  // la sombra que la separa del fondo
  c*=1.-.55*exp(-pow(max(0.,length(d+vec2(0.,.05))-.98)*4.2,1.15))*smoothstep(.9,1.,r);
  // fuera de la condición: dentro, la tarjeta no sabe a qué tamaño leer la foto en el borde
  float s=sin(turn), k=cos(turn);
  // en la pantalla se mira hacia abajo, y el papel se pinta desde arriba
  vec2 p=mat2(k,-s,s,k)*vec2(d.x,-d.y);
  vec4 l=mix(disc(labelA,p)*has.z,disc(labelB,p)*has.w,fade.y);
  if(r<1.03){
    // la lámpara no gira con ella
    float sheen=1.+.07*dot(normalize(d+1e-4),normalize(vec2(-.5,.8)))*r+glow*.05;
    c=mix(c,vec3(0),l.a); c+=l.rgb*sheen*.96;
    // el canto del agujero
    c*=1.-.35*smoothstep(.012,.0,abs(r-.074))*l.a;
  }
  // el grano, sobre todo; se nota más en los medios que en las luces
  float g=hash(gl_FragCoord.xy+frame*17.3)+hash(gl_FragCoord.xy*.5+frame*5.1)-1.;
  float mid=dot(c,vec3(.3,.59,.11));
  c+=g*grain*(.55+1.1*sqrt(clamp(mid,0.,1.))*(1.-mid*.45));
  o=vec4(clamp(c,0.,1.),1);
}`;

type Slot = { texture: WebGLTexture; across: number; full: boolean; of: unknown };

function slot(gl: GL): Slot {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return { texture, across: 1, full: false, of: null };
}

function fill(gl: GL, s: Slot, image: HTMLImageElement | HTMLCanvasElement | null) {
  s.of = image;
  s.full = false;
  if (!image) return;
  gl.bindTexture(gl.TEXTURE_2D, s.texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  } catch {
    return; // una imagen que el navegador no deja leer: sin ella
  }
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  s.across = image.width;
  s.full = true;
}

/** dos huecos, el que se va y el que llega, y por dónde va el cambio */
type Pair = { from: Slot; to: Slot; t: number; next: HTMLImageElement | HTMLCanvasElement | null | undefined };

export const label: MakeVisual = (canvas, calm) => {
  let speed = 0;
  let turn = -0.12;
  let light = 0;
  let gl: GL | null = null;
  let cover: Pair | null = null;
  let paper: Pair | null = null;
  let waiting: OnStage = { cover: null, label: null, known: false };
  const settle = settling();
  const pair = (g: GL): Pair => ({ from: slot(g), to: slot(g), t: 1, next: undefined });

  /** lo que llega a mitad de un cambio espera a que acabe */
  const advance = (g: GL, p: Pair, dt: number) => {
    if (p.t < 1) p.t = Math.min(1, p.t + dt / FADE);
    else if (p.next !== undefined) {
      const next = p.next;
      p.next = undefined;
      if (next === p.to.of) return;
      [p.from, p.to] = [p.to, p.from];
      fill(g, p.to, next);
      p.t = 0;
    }
  };
  const ease = (t: number) => t * t * (3 - 2 * t);

  const base = painted(
    FRAG,
    (g, u, s, inks) => {
      gl = g;
      if (!cover || !paper) {
        cover = pair(g);
        paper = pair(g);
        cover.next = waiting.cover;
        paper.next = waiting.label;
      }
      advance(g, cover, s.dt);
      advance(g, paper, s.dt);
      // solo gira lo que suena y se sabe qué es
      const to = !calm && s.playing && waiting.known ? TURN : 0;
      speed += (to - speed) * (1 - Math.exp(-s.dt / (to > speed ? 0.9 : 1.5)));
      turn = (turn - speed * s.dt) % (Math.PI * 2);
      light += (s.low - light) * (1 - Math.exp(-s.dt * 5));
      [cover.from, cover.to, paper.from, paper.to].forEach((slot, i) => {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(g.TEXTURE_2D, slot.texture);
        g.uniform1i(u(["coverA", "coverB", "labelA", "labelB"][i]), i);
      });
      g.activeTexture(g.TEXTURE0);
      g.uniform4f(u("has"), +cover.from.full, +cover.to.full, +paper.from.full, +paper.to.full);
      g.uniform2f(u("fade"), ease(cover.t), ease(paper.t));
      g.uniform2f(u("big"), cover.from.across, cover.to.across);
      g.uniform1f(u("turn"), turn);
      g.uniform1f(u("glow"), calm ? 0 : light);
      g.uniform1f(u("grain"), 0.1 + (calm ? 0 : s.level * 0.035));
      g.uniform1f(u("frame"), calm ? 1 : Math.floor(s.time * 14) % 512);
      color(g, u("sky"), settle("sky", at(mix(inks[0], INK, 0.2), 0.2), s.dt));
      color(g, u("deep"), settle("deep", at(mix(inks[1], INK, 0.4), 0.03), s.dt));
    },
    1.5,
  )(canvas, calm);

  return {
    ...base,
    stage(on) {
      waiting = on;
      if (cover) cover.next = on.cover;
      if (paper) paper.next = on.label;
    },
    dispose() {
      if (gl) for (const p of [cover, paper]) if (p) [p.from, p.to].forEach((s) => gl!.deleteTexture(s.texture));
      base.dispose();
    },
  };
};
