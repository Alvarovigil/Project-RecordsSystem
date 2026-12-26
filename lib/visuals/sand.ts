import { at, NEUTRAL, settling } from "./color";
import { color, open, program } from "./gl";
import type { MakeVisual } from "./types";

/**
 * Arena sobre un altavoz.
 *
 * Las figuras de Chladni: una plancha que vibra tiene líneas que no se mueven,
 * y la arena acaba en ellas porque en el resto no para de saltar. Aquí pasa lo
 * mismo, grano a grano: cada uno salta tanto como vibra su sitio y cae hacia la
 * línea quieta más cercana. Con un golpe de graves cambia la nota de la plancha
 * y la arena viaja a la figura siguiente. En silencio, se queda donde está.
 */

/** [n, m, signo]: de figuras sencillas a tupidas */
const FIGURES: [number, number, number][] = [
  [1, 2, 1],
  [1, 3, 1],
  [2, 3, 0.8],
  [1, 4, 1],
  [2, 4, 1],
  [3, 4, -0.7],
  [1, 5, 1],
  [2, 5, 1],
  [3, 5, 1],
  [4, 5, 0.8],
];

const FIELD = `
uniform vec3 A; uniform vec3 B; uniform float blend;
const float PI=3.14159265;
vec3 plate(vec2 p, vec3 k){
  vec2 a=p*PI*k.x, b=p*PI*k.y;
  float f=cos(a.x)*cos(b.y)+k.z*cos(b.x)*cos(a.y);
  float dx=-PI*(k.x*sin(a.x)*cos(b.y)+k.z*k.y*sin(b.x)*cos(a.y));
  float dy=-PI*(k.y*cos(a.x)*sin(b.y)+k.z*k.x*cos(b.x)*sin(a.y));
  return vec3(f,dx,dy);
}
vec3 field(vec2 p){ return mix(plate(p,A),plate(p,B),blend); }`;

const MOVE = `
in vec2 pos; in float seed; out vec2 next;
uniform float dt, energy, time, aspect;
${FIELD}
uint h(uint x){ x^=x>>16; x*=0x7feb352dU; x^=x>>15; x*=0x846ca68bU; return x^(x>>16); }
void main(){
  uint n=h(uint(gl_VertexID)+uint(time*1000.)*7919u);
  vec4 r=vec4(n&255u,(n>>8)&255u,(n>>16)&255u,n>>24)/255.;
  vec3 f=field(pos*.5);
  vec2 g=f.yz*.5;
  // hacia la línea quieta, sin pasarse
  vec2 pull=-f.x*g/(dot(g,g)+.6);
  float len=length(pull); pull*=min(1.,.22/max(len,1e-4));
  // los saltos: donde más vibra, más alto; unos granos son más ligeros
  float loose=.5+3.4*pow(seed,5.);
  float jump=(.15+abs(f.x)*.3)*loose;
  float ang=r.x*6.2831853;
  vec2 hop=vec2(cos(ang),sin(ang))*(r.y+.15)*jump;
  next=pos+(pull*3.2+hop*2.1)*energy*dt*(.7+.6*seed);
  // lo que cae fuera vuelve a caer dentro: siempre queda algún grano suelto
  vec2 edge=vec2(aspect,1.)*1.04;
  if(any(greaterThan(abs(next),edge)) || (r.z<.0035 && r.w<energy*.5))
    next=(vec2(fract(r.x*97.+seed*31.),fract(r.y*61.+seed*17.))*2.-1.)*edge;
  gl_Position=vec4(0);
}`;

const SHOW = `
in vec2 pos; in float seed; out float s;
uniform float aspect, dot_;
void main(){ s=seed; gl_Position=vec4(pos/vec2(aspect,1.),0,1); gl_PointSize=dot_*(.75+.7*fract(seed*53.)); }`;

const GRAIN = `
in float s; out vec4 o; uniform vec3 tint; uniform float glow;
void main(){
  float d=length(gl_PointCoord-.5);
  float a=smoothstep(.5,.3,d)*(.45+.5*fract(s*91.))*glow;
  vec3 c=mix(vec3(.96,.953,.933),tint,step(.62,fract(s*17.)));
  o=vec4(c*a,a);
}`;

export const sand: MakeVisual = (canvas, calm) => {
  const gl = open(canvas);
  const move = program(gl, MOVE, "out vec4 o; void main(){ o=vec4(0); }", ["next"]);
  const show = program(gl, SHOW, GRAIN);
  const count = Math.min(190000, Math.max(50000, Math.round((innerWidth * innerHeight) / 8)));

  const aspect0 = innerWidth / innerHeight;
  const start = new Float32Array(count * 2).map((_, i) => (Math.random() * 2 - 1) * (i % 2 ? 1 : aspect0));
  const seeds = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, seeds);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(count).map(() => Math.random()), gl.STATIC_DRAW);
  const sides = [0, 1].map(() => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, start, gl.DYNAMIC_COPY);
    const vaos = [move, show].map(({ p }) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      for (const [name, buf, size] of [["pos", buffer, 2], ["seed", seeds, 1]] as const) {
        const where = gl.getAttribLocation(p, name);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(where);
        gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0);
      }
      return vao;
    });
    return { buffer, vaos };
  });
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  const feedback = gl.createTransformFeedback();

  const settle = settling();
  let aspect = aspect0;
  let grain = 2;
  let from = 1;
  let to = 4;
  let blend = 1;
  let held = 0;
  let shown = 0;
  let glow = 0.3;
  let side = 0;

  return {
    maxDpr: 2,
    resize(w, h, dpr) {
      aspect = w / h;
      grain = 1.55 * dpr;
      gl.viewport(0, 0, w * dpr, h * dpr);
    },
    frame(s, inks) {
      const dt = Math.min(s.dt, 0.034);
      held += dt;
      shown += dt;
      blend = Math.min(1, blend + dt / 1.4);
      // cambia con un golpe; y si la canción no los tiene, cuando ya cansa
      if (!calm && s.playing && ((held > 4 && s.beat > 0.9) || held > 10)) {
        held = 0;
        from = to;
        const wanted = Math.round((0.15 + s.high * 0.9 + s.mid * 0.35) * (FIGURES.length - 1));
        to = Math.min(FIGURES.length - 1, Math.max(0, wanted + Math.round(Math.random() * 4 - 2)));
        if (to === from) to = (to + 1) % FIGURES.length;
        blend = 0;
      }
      const ease = blend * blend * (3 - 2 * blend);
      // al abrir, unos segundos para que la primera figura se forme sola
      const energy = s.playing && !calm ? 0.3 + s.level * 1.3 + s.beat * 0.9 : shown < 5 ? 0.8 : 0;

      const here = sides[side];
      const there = sides[1 - side];
      if (energy > 0) {
        gl.useProgram(move.p);
        gl.uniform1f(move.u("dt"), dt);
        gl.uniform1f(move.u("time"), shown % 4000);
        gl.uniform1f(move.u("energy"), energy);
        gl.uniform1f(move.u("aspect"), aspect);
        gl.uniform1f(move.u("blend"), ease);
        gl.uniform3f(move.u("A"), ...FIGURES[from]);
        gl.uniform3f(move.u("B"), ...FIGURES[to]);
        gl.bindVertexArray(here.vaos[0]);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, there.buffer);
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.endTransformFeedback();
        gl.disable(gl.RASTERIZER_DISCARD);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        side = 1 - side;
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(show.p);
      gl.uniform1f(show.u("aspect"), aspect);
      gl.uniform1f(show.u("dot_"), grain);
      // sin saber qué suena, la arena está casi a oscuras; sin música, más
      const lit = inks !== NEUTRAL ? 1 : s.playing ? 0.7 : 0.3;
      glow += (lit - glow) * (1 - Math.exp(-s.dt / 0.9));
      gl.uniform1f(show.u("glow"), glow);
      color(gl, show.u("tint"), settle("tint", at(inks[0], 0.6), s.dt));
      gl.bindVertexArray(sides[side].vaos[1]);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.bindVertexArray(null);
    },
    dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
};
