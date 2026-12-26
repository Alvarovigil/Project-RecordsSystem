import type { MakeVisual, RGB, Sound } from "./types";

export type GL = WebGL2RenderingContext;

export function open(canvas: HTMLCanvasElement): GL {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) throw new Error("sin WebGL2");
  return gl;
}

export function program(gl: GL, vert: string, frag: string, feedback?: string[]) {
  const p = gl.createProgram()!;
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.SEPARATE_ATTRIBS);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "programa");
  const seen = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!seen.has(name)) seen.set(name, gl.getUniformLocation(p, name));
    return seen.get(name)!;
  };
  return { p, u };
}

/** azar, ruido y grano: lo que comparten todos los que pintan la pantalla entera */
export const NOISE = `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

/** un visual que es solo un fragment shader a pantalla completa */
export function painted(
  frag: string,
  uniforms: (gl: GL, u: (n: string) => WebGLUniformLocation, s: Sound, inks: RGB[]) => void,
  maxDpr = 1,
): MakeVisual {
  return (canvas) => {
    const gl = open(canvas);
    const { p, u } = program(
      gl,
      "void main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }",
      `uniform vec2 size; uniform float time; uniform float px; out vec4 o;\n${NOISE}\n${frag}`,
    );
    const vao = gl.createVertexArray();
    let scale = 1;
    return {
      maxDpr,
      resize(w, h, dpr) {
        scale = dpr;
        gl.viewport(0, 0, w * dpr, h * dpr);
      },
      frame(s, inks) {
        gl.useProgram(p);
        gl.bindVertexArray(vao);
        gl.uniform2f(u("size"), gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.uniform1f(u("time"), s.time);
        gl.uniform1f(u("px"), scale);
        uniforms(gl, u, s, inks);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    };
  };
}

export const color = (gl: GL, at: WebGLUniformLocation, c: RGB) =>
  gl.uniform3f(at, c[0] / 255, c[1] / 255, c[2] / 255);
