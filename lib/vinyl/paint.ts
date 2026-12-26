import { NOISE, open, program, type GL } from "@/lib/visuals/gl";
import type { RGB } from "@/lib/visuals/types";
import { HOLE, paintLabel, type Paper } from "./paper";
import type { Finish, OneDisc, VinylLook } from "./pressing";

/**
 * El pintor del vinilo: uno para toda la aplicación.
 *
 * Pinta el disco visto de frente, con su material, sus surcos y su galleta,
 * sobre nada: lo transparente es transparente de verdad y deja ver lo que haya
 * debajo. **No pinta la luz**, que no es del disco sino de la habitación: se
 * queda quieta mientras él gira, así que la pone quien lo enseña.
 *
 * Los acabados salen de mirar discos de fábrica. Lo que los distingue:
 * - translúcido: más oscuro y vivo en el canto y junto a la galleta, donde hay
 *   más plástico que atravesar;
 * - jaspeado: hebras finas estiradas hacia fuera, a rachas y no por igual;
 * - salpicado: gotas alargadas que salen del centro, muchas pequeñas y pocas
 *   grandes, porque el disco se aplasta desde el medio;
 * - galaxia y humo: nubes, unas con el borde hacia fuera y otras sin orden.
 */

/** el radio de la galleta, en partes del disco: 100 mm, y en un single, más */
const LABEL = { 12: 0.332, 10: 0.4, 7: 0.515 } as const;
export const labelOf = (size: OneDisc["size"]) => LABEL[size];

const KINDS: Finish[] = [
  "opaque",
  "translucent",
  "clear",
  "marble",
  "splatter",
  "swirl",
  "smoke",
  "split",
  "core",
  "galaxy",
  "glow",
];

const FRAG = `
uniform vec2 size; uniform int kind, n; uniform vec4 c[4]; uniform float seed, lab, sheer;
out vec4 o;
${NOISE}
const float PI=3.14159265;
vec2 dir; float r, a;
// ruido que se estira hacia fuera, sin costura al dar la vuelta
float ray(float round, float out_){ return fbm(dir*round+vec2(.71,.39)*r*out_+seed*7.); }
vec4 pick(int i){ return c[min(i,n-1)]; }
vec4 over(vec4 a, vec4 b, float t){ return mix(a,b,clamp(t,0.,1.)); }

vec4 marble(vec2 p, vec2 w){
  vec4 m=c[0];
  for(int i=1;i<max(n,2);i++){
    float s=float(i)*13.+seed;
    vec4 ink=n>1?pick(i):vec4(mix(c[0].rgb,vec3(1),.55),c[0].a);
    // hebras: la cresta de un ruido, más finas cuanto más afuera
    float f=fbm(p*2.6+w*2.4+dir*r*1.5+s);
    float vein=1.-abs(f*2.-.94)*1.9;
    vein=smoothstep(.72,1.,vein);
    float streak=smoothstep(.56,.74,fbm(dir*(9.+r*4.)+w*1.5+vec2(r*2.6,-r*1.7)+s*2.));
    float gust=smoothstep(.40,.66,fbm(p*1.5+s*3.));
    float haze=smoothstep(.38,.75,fbm(p*1.3+w*1.8+s*5.))*.34;
    m=over(m,ink,haze+(vein*.8+streak*.75*smoothstep(.34,.7,r))*gust);
  }
  return m;
}

vec4 splatter(vec2 p){
  vec4 m=c[0];
  float turn=a/(2.*PI)+.5;
  vec2 bend=(vec2(noise(p*24.+seed),noise(p*24.+seed+8.))-.5)*.014;
  for(int l=0;l<5;l++){
    float s=seed+float(l)*31.;
    float na=float(7+l*l*4), nr=float(3+l*2);
    vec2 id=floor(vec2(turn*na,r*nr));
    for(int i=-1;i<2;i++) for(int j=-1;j<2;j++){
      vec2 q=id+vec2(i,j); q.x=mod(q.x,na);
      float h=hash(q+s+17.7);
      if(hash(q+s)>.6-.16*q.y/nr) continue;
      float rc=(q.y+.2+hash(q+s+5.3)*.6)/nr, ac=((q.x+.2+hash(q+s+9.1)*.6)/na-.5)*2.*PI;
      float da=mod(a-ac+PI,2.*PI)-PI;
      // cada capa, más gotas y más pequeñas
      float wide=mix(.35,1.,h*h)*.036/(1.+float(l)*.85)*(.7+rc*.4);
      float tall=min(wide*mix(1.2,5.,hash(q+s+23.)),.75/nr);
      vec2 d=vec2(da*rc,r-rc)+bend*min(1.,wide*40.);
      // gorda por donde llega, afilada por donde salió
      float e=length(vec2(d.x/(wide*(1.+.55*clamp(d.y/tall,-1.,1.))),d.y/tall));
      float soft=max(1.6/size.x/wide,.05);
      m=over(m,n>1?pick(1+int(hash(q+s+41.)*float(n-1))):c[0],smoothstep(1.+soft,1.-soft,e));
    }
  }
  // junto a la galleta las gotas se juntan en rayos
  float rays=noise(dir*21.+seed)*.65+noise(dir*47.+seed)*.35;
  float reach=lab+.02+max(0.,rays-.42)*.34;
  return over(m,pick(1),smoothstep(reach+.006,reach-.006,r)*.92);
}

vec4 swirl(vec2 p, vec2 w){
  // las bandas se retuercen al alejarse del centro
  float k=r*2.6; mat2 t=mat2(cos(k),-sin(k),sin(k),cos(k));
  vec2 q=t*p*1.25+w*1.5;
  float f=fbm(q+seed)*3.4+fbm(q*2.3+seed+4.)*.7;
  float x=fract(f)*float(n); int i=int(x);
  vec4 m=over(c[i%n],c[(i+1)%n],smoothstep(.62,1.,fract(x)));
  if(n==1) m=vec4(mix(c[0].rgb,vec3(1),.5*smoothstep(.3,.9,abs(fract(f)*2.-1.))),c[0].a);
  // el dibujo de las capas al fluir
  float line=abs(fract(f*3.)-.5);
  m.rgb*=1.-.13*smoothstep(.12,.0,line);
  return m;
}

vec4 smoke(vec2 p, vec2 w){
  vec4 m=c[0];
  for(int i=1;i<n;i++){
    float s=seed+float(i)*9.;
    float f=fbm(p*1.35+w*2.1+s);
    f=f*.72+fbm(p*4.+w*3.+s)*.28;
    m=over(m,c[i],smoothstep(.33,.56,f)*.95);
  }
  return m;
}

vec4 split(vec2 p, vec2 w){
  float N=float(n);
  float ang=a+.66+(w.x*.10+(noise(p*9.+seed)-.5)*.035)/max(r,.3);
  float x=fract(ang/(2.*PI))*N; int i=int(x); float f=x-float(i);
  float soft=.006*N/max(r,.3);
  return over(c[i],c[(i+1)%n],smoothstep(1.-soft,1.,f)*.5+0.)+(over(c[i],c[(i+n-1)%n],smoothstep(soft,0.,f)*.5)-c[i]);
}

vec4 core(vec2 p, vec2 w){
  float edge=.66+(fbm(dir*1.6+seed)-.5)*.22+(ray(6.,1.)-.5)*.16+(noise(dir*24.+seed)-.5)*.045;
  vec4 m=c[0];
  for(int i=1;i<n;i++){ float e=edge-float(i-1)*.17; m=over(m,c[i],smoothstep(e+.02,e-.02,r)); }
  return m;
}

vec4 galaxy(vec2 p, vec2 w){
  vec4 dark=n>1?c[1]:vec4(vec3(.035),1.);
  float f=fbm(p*1.3+w*2.4+seed)*.95+ray(3.5,2.)*.35;
  float t=smoothstep(.42,.98,f+(r-.62)*.55);
  float thread=smoothstep(.8,1.,1.-abs(fbm(p*2.8+w*3.+seed*2.)*2.-1.)*1.6);
  vec4 m=over(c[0],dark,t*.95+thread*.4);
  m.rgb+=c[0].rgb*.35*smoothstep(.62,.8,fbm(p*3.4+w*2.+seed*4.))*(1.-t*.7);
  return n>2?over(m,c[2],smoothstep(.55,.8,fbm(p*1.7+w*2.+seed*8.))*.8):m;
}

void main(){
  vec2 p=(gl_FragCoord.xy/size*2.-1.)*vec2(1,-1);
  r=length(p); a=atan(p.y,p.x); dir=p/max(r,1e-4);
  float px=2./size.x;
  if(r>1.+px){ o=vec4(0); return; }
  vec2 w=vec2(fbm(p*1.9+seed),fbm(p*1.9+seed+19.))-.47;
  vec4 m=c[0];
  if(kind==3) m=marble(p,w);
  else if(kind==4) m=splatter(p);
  else if(kind==5) m=swirl(p,w);
  else if(kind==6) m=smoke(p,w);
  else if(kind==7) m=split(p,w);
  else if(kind==8) m=core(p,w);
  else if(kind==9) m=galaxy(p,w);

  // dónde hay más plástico que atravesar: el canto y el reborde de la galleta
  float thick=smoothstep(.86,1.,r)*.85+smoothstep(lab+.09,lab,r)*.45;
  float see=max(sheer,1.-smoothstep(.5,.95,m.a));
  m.rgb=mix(m.rgb,m.rgb*m.rgb*(.55+.45*m.rgb),thick*see*step(.5,m.a));
  m.a=mix(m.a,min(1.,m.a+.45),thick*see);

  // los surcos: líneas finísimas, y una pausa entre canción y canción
  float sung=smoothstep(lab+.075,lab+.085,r)*smoothstep(.972,.966,r);
  float fine=(noise(vec2(r*170.,seed))-.5)*.6+(noise(vec2(r*460.,seed+3.))-.5)*.5;
  float bright=dot(m.rgb,vec3(.3,.59,.11));
  float bite=mix(.085,.045,bright);
  m.rgb+=(m.rgb*.55+.09)*fine*sung*bite*4.;
  for(int i=0;i<5;i++){
    float at=mix(lab+.14,.93,(float(i)+.25+hash(vec2(i,seed))*.5)/5.);
    float gap=smoothstep(.0045,.0015,abs(r-at));
    m.rgb=mix(m.rgb,m.rgb*.72+.05*(1.-bright),gap*mix(.75,.4,bright));
  }
  // el final liso, sin surcos, pule más
  m.rgb+=.022*(1.-sung)*smoothstep(lab,lab+.01,r)*(1.-bright);
  // el canto redondeado coge un hilo de luz
  m.rgb+=(.1+.12*see)*smoothstep(.978,.99,r)*smoothstep(1.,.992,r);
  m.a=max(m.a,see*.6*smoothstep(.982,.99,r));
  if(kind==10){ m.rgb=mix(m.rgb,vec3(.72,1.,.62),.22+.12*smoothstep(.3,1.,r)); }
  float edge=smoothstep(1.,1.-px*1.5,r);
  m.rgb=clamp(m.rgb,0.,1.);
  o=vec4(m.rgb*m.a,m.a)*edge;
}`;

const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const CLEAR = "transparente";
const SEE_THROUGH = 0.24;

let brush: { gl: GL; p: WebGLProgram; u: (n: string) => WebGLUniformLocation; canvas: HTMLCanvasElement } | null = null;

/** el material en un lienzo aparte; nada si este navegador no puede */
function material(look: VinylLook, px: number, seed: number, label: number): HTMLCanvasElement | null {
  try {
    if (!brush || brush.gl.isContextLost()) {
      const canvas = document.createElement("canvas");
      const gl = open(canvas);
      const made = program(
        gl,
        "void main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }",
        FRAG,
      );
      gl.bindVertexArray(gl.createVertexArray());
      brush = { gl, canvas, ...made };
    }
  } catch {
    return null;
  }
  const { gl, u, p, canvas } = brush;
  canvas.width = canvas.height = px;
  gl.viewport(0, 0, px, px);
  gl.useProgram(p);
  /* de un solo color, el humo y las gotas van sobre un disco transparente */
  const alone = look.colors.length === 1 && (look.finish === "smoke" || look.finish === "splatter");
  const tints = alone ? [{ name: CLEAR, hex: "#e9ecec" }, ...look.colors] : look.colors;
  const colors = tints.slice(0, 4);
  const flat = new Float32Array(16);
  colors.forEach((t, i) => {
    const [r, g, b] = rgb(t.hex);
    flat.set([r / 255, g / 255, b / 255, t.name === CLEAR ? SEE_THROUGH : look.sheer ? 0.84 : 1], i * 4);
  });
  gl.uniform2f(u("size"), px, px);
  gl.uniform1i(u("kind"), KINDS.indexOf(look.finish));
  gl.uniform1i(u("n"), colors.length);
  gl.uniform4fv(u("c"), flat);
  gl.uniform1f(u("seed"), seed);
  gl.uniform1f(u("lab"), label);
  gl.uniform1f(u("sheer"), look.sheer ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return canvas;
}

/** un disco con su galleta: de qué es, cuánto mide y qué lleva en el centro */
export type Dressing = OneDisc & Paper;

export function paintDisc(canvas: HTMLCanvasElement, px: number, d: Dressing) {
  canvas.width = canvas.height = px;
  const g = canvas.getContext("2d")!;
  const R = px / 2;
  const label = LABEL[d.size];
  const body = material(d.look, px, d.seed, label);
  if (body) g.drawImage(body, 0, 0);
  else {
    g.fillStyle = d.look.colors[0].hex;
    g.globalAlpha = d.look.finish === "clear" ? SEE_THROUGH : 1;
    g.arc(R, R, R - 1, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }

  const r = R * label;
  paintLabel(g, R, R, r, d);

  // el papel asienta en el plástico
  g.lineWidth = Math.max(1, px * 0.0015);
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.arc(R, R, r, 0, Math.PI * 2);
  g.stroke();
  // y el agujero deja ver lo de debajo
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.arc(R, R, r * HOLE, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "source-over";
}

/** el mismo número para el mismo disco: sus aguas no cambian al volver a verlo */
export const seedOf = (id: string) => ([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % 97) + 1;

/** el color de un vinilo que tiene uno; de uno negro o transparente, nada */
export const tintOf = ({ colors }: VinylLook): RGB | null =>
  [CLEAR, "negro"].includes(colors[0]?.name) ? null : rgb(colors[0].hex);
