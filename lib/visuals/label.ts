import { HOLE, SPAN } from "@/lib/vinyl/paper";
import { painted, type GL } from "./gl";
import type { MakeVisual, OnStage } from "./types";

/**
 * Galleta: la portada, con un agujero en medio y la galleta detrás.
 *
 * Como las fundas troqueladas de los maxis: la portada llena la pantalla tal
 * cual es, y por el hueco asoma la galleta, que es lo único que gira. El corte
 * del cartón se queda quieto, con su sombra hacia dentro y su canto con luz:
 * por eso se ve que está detrás y no encima. El sonido no toca nada; al parar
 * la música se frena como un plato. Cuando cambia el disco, uno se funde en el otro.
 */

/** 16⅔ por minuto: a 33⅓, con la galleta ocupando media pantalla, marea */
const TURN = (2 * Math.PI * 16.67) / 60;
const FADE = 1.4;

/** lo que mide el hueco, en partes del lado corto de la pantalla */
export const CUT = 0.48;
/** la galleta es algo mayor que el hueco: su borde queda detrás del cartón */
const UNDER = 1.01;

const FRAG = `
uniform sampler2D coverA, coverB, labelA, labelB;
uniform vec4 has; uniform vec2 fade; uniform vec2 big;
uniform vec2 turn;
// ampliar una foto sin que se vean los puntos ni quede borrosa (Catmull-Rom, en nueve lecturas)
vec3 enlarged(sampler2D t, vec2 uv){
  vec2 n=vec2(textureSize(t,0)), at=uv*n, c=floor(at-.5)+.5, f=at-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f);
  vec2 w12=w1+w2, p0=(c-1.)/n, p3=(c+2.)/n, p12=(c+w2/w12)/n;
  return textureLod(t,vec2(p0.x,p0.y),0.).rgb*w0.x*w0.y+textureLod(t,vec2(p12.x,p0.y),0.).rgb*w12.x*w0.y+textureLod(t,vec2(p3.x,p0.y),0.).rgb*w3.x*w0.y
    +textureLod(t,vec2(p0.x,p12.y),0.).rgb*w0.x*w12.y+textureLod(t,p12,0.).rgb*w12.x*w12.y+textureLod(t,vec2(p3.x,p12.y),0.).rgb*w3.x*w12.y
    +textureLod(t,vec2(p0.x,p3.y),0.).rgb*w0.x*w3.y+textureLod(t,vec2(p12.x,p3.y),0.).rgb*w12.x*w3.y+textureLod(t,vec2(p3.x,p3.y),0.).rgb*w3.x*w3.y;
}
vec3 picture(sampler2D t, vec2 uv, float across){
  // llena la pantalla sin deformarse; un pelo por fuera, que las escaneadas traen borde
  float wide=size.x/size.y;
  vec2 p=(uv-.5)*(wide>1.?vec2(1.,1./wide):vec2(wide,1.))*.97+.5;
  p.y=1.-p.y;
  vec3 plain=texture(t,p).rgb;
  return max(size.x,size.y)>across?clamp(enlarged(t,p),0.,1.):plain;
}
vec4 disc(sampler2D t, vec2 p){ return texture(t,p*${(SPAN / 2 / UNDER).toFixed(4)}+.5); }
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  // sin portada, negro
  vec3 blank=vec3(.039);
  float lights=mix(has.x,has.y,fade.x);
  vec3 a=picture(coverA,uv,big.x), b=picture(coverB,uv,big.y);
  vec3 c=mix(has.x>.5?a:blank,has.y>.5?b:blank,fade.x);

  float R=min(size.x,size.y)*${(CUT / 2).toFixed(3)};
  vec2 d=(gl_FragCoord.xy-size*.5)/R;
  float r=length(d), one=1./R, hair=px/R;
  // la luz viene de arriba a la izquierda, y no gira
  float facing=dot(d/max(r,1e-4),normalize(vec2(-.5,.86)));
  vec2 s=sin(turn), k=cos(turn);
  // en la pantalla se mira hacia abajo, y el papel se pinta desde arriba
  vec2 p=vec2(d.x,-d.y);
  vec4 l=mix(disc(labelA,mat2(k.x,-s.x,s.x,k.x)*p)*has.z,disc(labelB,mat2(k.y,-s.y,s.y,k.y)*p)*has.w,fade.y);

  // por el agujero del eje se ve el papel de dentro de la funda
  float pin=${HOLE.toFixed(3)}*${UNDER.toFixed(2)};
  vec2 low=vec2(.18,-.31);
  vec3 under=vec3(.87,.865,.85)*(1.-.5*smoothstep(.62,1.05,length(d/pin-low*.6)));
  // los aros que deja la prensa en el papel: apenas un relieve
  float ring=0.;
  for(int i=0;i<2;i++){ float at=i==0?.24:.4; ring+=smoothstep(1.4*hair,0.,abs(r-at-.7*hair))-smoothstep(1.4*hair,0.,abs(r-at+.7*hair)); }
  vec3 inside=l.rgb*(1.+.07*ring*facing)+under*(1.-l.a);

  // la sombra que echa el cartón hacia dentro: ancha y suave, y otra pegada al corte
  float soft=smoothstep(.93,1.07,length(d-low*.16));
  float tight=smoothstep(.985,1.025,length(d-low*.085));
  inside*=(1.-.38*soft)*(1.-.45*tight);
  // el canto del cartón: se ve donde le da la luz, abajo a la derecha
  float lit=smoothstep(.1,.9,-facing);
  float edge=(1.6*hair+.006)*lit;
  float rim=smoothstep(1.-edge-one,1.-edge+one,r)*lit;
  // en negro, el hueco solo se insinúa
  inside=mix(inside,mix(c,vec3(1.),.72),rim*mix(.13,.92,lights));

  c=mix(inside,c,smoothstep(1.-one,1.+one,r));
  // lo justo para que un degradado no haga escalones; una foto muy ampliada pide
  // un poco de trama de papel, o se ve de plástico
  float stretch=max(size.x,size.y)/px/max(mix(big.x,big.y,fade.x),1.);
  c+=(hash(gl_FragCoord.xy)-.5)*(.012+.035*smoothstep(1.8,3.6,stretch)*smoothstep(1.,1.+one,r)*mix(has.x,has.y,fade.x));
  o=vec4(clamp(c,0.,1.),1);
}`;

type Picture = HTMLImageElement | HTMLCanvasElement | null;
/** el logotipo no gira: derecho siempre, venga de donde venga */
const isStill = (p: Picture) => p instanceof HTMLCanvasElement && p.dataset.still !== undefined;
type Slot = { texture: WebGLTexture; across: number; full: boolean; of: Picture };

function slot(gl: GL): Slot {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return { texture, across: 1, full: false, of: null };
}

function fill(gl: GL, s: Slot, image: Picture) {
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
type Pair = { from: Slot; to: Slot; t: number; next: Picture | undefined };

export const label: MakeVisual = (canvas, calm) => {
  let speed = 0;
  let turn = -0.12;
  let gl: GL | null = null;
  let cover: Pair | null = null;
  let paper: Pair | null = null;
  let waiting: OnStage = { cover: null, label: null, known: false };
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
    (g, u, s) => {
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
      [cover.from, cover.to, paper.from, paper.to].forEach((slot, i) => {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(g.TEXTURE_2D, slot.texture);
        g.uniform1i(u(["coverA", "coverB", "labelA", "labelB"][i]), i);
      });
      g.activeTexture(g.TEXTURE0);
      g.uniform4f(u("has"), +cover.from.full, +cover.to.full, +paper.from.full, +paper.to.full);
      g.uniform2f(u("fade"), ease(cover.t), ease(paper.t));
      g.uniform2f(u("big"), cover.from.across, cover.to.across);
      g.uniform2f(u("turn"), isStill(paper.from.of) ? 0 : turn, isStill(paper.to.of) ? 0 : turn);
    },
    2,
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
