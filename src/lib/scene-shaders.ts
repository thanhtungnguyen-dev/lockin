import { musicBus } from './music-bus';
import type { BackgroundSettings } from '../types';

export type SceneShaderId = 'rainy_glass' | 'fluid_aurora' | 'warm_hearth';

export function resolveSceneShader(
  background: BackgroundSettings,
  resolvedTheme: 'light' | 'dark'
): SceneShaderId | null {
  if (background.kind === 'gradient') {
    switch (background.gradientId) {
      case 'midnight-indigo':
        return 'rainy_glass';
      case 'obsidian-ember':
      case 'nordic-slate':
        return 'fluid_aurora';
      case 'warm-cream':
      case 'mist-sage':
      case 'dawn-peach':
        return 'warm_hearth';
      default:
        return resolvedTheme === 'dark' ? 'fluid_aurora' : 'warm_hearth';
    }
  }
  if (background.kind === 'solid') {
    return resolvedTheme === 'dark' ? 'fluid_aurora' : 'warm_hearth';
  }
  return null;
}

const VERT_SRC = `attribute vec2 a_pos;
void main(){gl_Position=vec4(a_pos,0.0,1.0);}`;

const FRAG_COMMON = `precision mediump float;
uniform float u_time;
uniform vec2 u_res;
uniform float u_bass;
uniform float u_dark;
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash22(vec2 p){vec3 a=fract(p.xyx*vec3(123.34,234.34,345.65));a+=dot(a,a+34.45);return fract(vec2(a.x*a.y,a.y*a.z));}
`;

const FRAG_SHADERS: Record<SceneShaderId, string> = {
  rainy_glass: `${FRAG_COMMON}
vec3 rainLayer(vec2 uv,float scale,float t){
  vec2 st=uv*vec2(scale,scale*0.36);
  st.y+=t*0.28;
  vec2 id=floor(st);
  vec2 gv=fract(st)-0.5;
  vec2 n=hash22(id);
  float x=(n.x-0.5)*0.68+sin(st.y*2.4+n.y*6.28)*0.08;
  float y=fract(n.y+t*(0.18+n.x*0.22))-0.5;
  vec2 d=gv-vec2(x,y);
  d.y*=0.55;
  float r=length(d);
  float drop=smoothstep(0.14,0.03,r);
  float trail=smoothstep(0.055,0.0,abs(gv.x-x))*smoothstep(y,y+0.42,gv.y)*smoothstep(y+0.48,y+0.08,gv.y)*0.45;
  vec2 norm=d*(drop*2.2+trail*0.6);
  return vec3(norm,clamp(drop+trail*0.6,0.0,1.0));
}
vec3 bokeh(vec2 uv,float t){
  vec3 col=mix(vec3(0.04,0.06,0.14),vec3(0.09,0.12,0.24),1.0-uv.y);
  for(int i=0;i<5;i++){
    float fi=float(i);
    vec2 p=vec2(0.15+fi*0.18+sin(t*0.15+fi)*0.04,0.28+fract(fi*0.37)*0.48+cos(t*0.12+fi)*0.03);
    float d=length((uv-p)*vec2(u_res.x/max(u_res.y,1.0),1.0));
    float orb=smoothstep(0.26,0.02,d);
    vec3 tint=mix(vec3(0.25,0.52,0.95),vec3(0.95,0.62,0.32),fract(fi*0.61));
    col+=tint*orb*0.14;
  }
  return col;
}
void main(){
  vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.0));
  float t=u_time;
  vec3 r1=rainLayer(uv,13.0,t);
  vec3 r2=rainLayer(uv+vec2(0.37,0.19),21.0,t*1.25+3.1);
  vec2 offset=r1.xy*0.18+r2.xy*0.10;
  vec3 col=bokeh(uv+offset,t);
  float spec=pow(max(0.0,r1.z*0.7+r2.z*0.5),1.6)*0.22;
  float mist=smoothstep(0.0,0.9,1.0-uv.y)*0.08;
  col+=vec3(0.55,0.72,1.0)*(spec+mist);
  float alpha=mix(0.42,0.68,clamp(r1.z+r2.z*0.7,0.0,1.0));
  gl_FragColor=vec4(col,alpha);
}`,

  fluid_aurora: `${FRAG_COMMON}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.0,0.0)),f.x),mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),f.x),f.y);
}
float fbm(vec2 p){
  float v=0.0,a=0.5;
  mat2 rot=mat2(0.8,-0.6,0.6,0.8);
  for(int i=0;i<3;i++){v+=a*noise(p);p=rot*p*2.02;a*=0.5;}
  return v;
}
void main(){
  vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.0));
  vec2 p=(uv-0.5)*vec2(u_res.x/max(u_res.y,1.0),1.0);
  float t=u_time*(0.16+u_bass*0.12);
  vec2 q=vec2(fbm(p*1.4+vec2(t*0.4,-t*0.25)),fbm(p*1.4+vec2(5.2-t*0.3,1.3+t*0.2)));
  float w=fbm(p*1.8+1.6*q+vec2(0.0,t*0.35));
  float ribbon=smoothstep(0.28,0.82,w);
  vec3 cDarkA=vec3(0.14,0.72,0.68);
  vec3 cDarkB=vec3(0.46,0.32,0.88);
  vec3 cLightA=vec3(0.58,0.82,0.92);
  vec3 cLightB=vec3(0.82,0.72,0.96);
  vec3 cA=mix(cLightA,cDarkA,u_dark);
  vec3 cB=mix(cLightB,cDarkB,u_dark);
  vec3 col=mix(cA,cB,clamp(q.x*1.15,0.0,1.0));
  float glow=(0.48+u_bass*0.42)*ribbon;
  float alpha=clamp(glow*mix(0.32,0.46,u_dark),0.0,0.65);
  gl_FragColor=vec4(col*(0.85+u_bass*0.3),alpha);
}`,

  warm_hearth: `${FRAG_COMMON}
void main(){
  vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.0));
  float aspect=u_res.x/max(u_res.y,1.0);
  float t=u_time;
  float ray=sin((uv.x*1.4+uv.y*0.8)*4.5-t*0.18)*0.5+0.5;
  float beam=pow(ray,2.2)*smoothstep(1.1,0.1,uv.y)*0.16;
  vec3 dust=vec3(0.0);
  float dustAlpha=0.0;
  for(int layer=0;layer<2;layer++){
    float fl=float(layer);
    float sc=8.0+fl*6.0;
    vec2 st=uv*vec2(sc*aspect,sc);
    st.y-=t*(0.22+fl*0.12);
    st.x+=sin(t*0.35+st.y*0.4+fl)*0.3;
    vec2 id=floor(st);
    vec2 gv=fract(st)-0.5;
    vec2 n=hash22(id+fl*17.3);
    vec2 pos=(n-0.5)*0.65;
    float d=length(gv-pos);
    float pulse=0.55+0.45*sin(t*1.4+n.x*6.28);
    float mote=smoothstep(0.16-fl*0.04,0.02,d)*pulse;
    vec3 warm=mix(vec3(1.0,0.88,0.66),vec3(1.0,0.68,0.34),n.y);
    dust+=warm*mote*(0.45-fl*0.12);
    dustAlpha+=mote*(0.38-fl*0.1);
  }
  vec3 sunTint=mix(vec3(1.0,0.92,0.78),vec3(0.95,0.64,0.32),u_dark);
  vec3 col=sunTint*beam+dust;
  float alpha=clamp(beam+dustAlpha*0.75,0.0,0.58);
  gl_FragColor=vec4(col,alpha);
}`,
};

export interface ShaderSceneEngine {
  setShader: (id: SceneShaderId) => void;
  setPaused: (paused: boolean) => void;
  setMaxDpr: (dpr: number) => void;
  resize: () => void;
  destroy: () => void;
}

export interface ShaderSceneEngineOptions {
  maxDpr?: number;
  onContextLost?: () => void;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function createShaderSceneEngine(
  canvas: HTMLCanvasElement,
  initialShader: SceneShaderId,
  isDark: boolean,
  options: ShaderSceneEngineOptions = {}
): ShaderSceneEngine | null {
  const attrs: WebGLContextAttributes = {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  };
  const gl = (canvas.getContext('webgl2', attrs) ||
    canvas.getContext('webgl', attrs)) as WebGLRenderingContext | null;
  if (!gl) return null;

  const buffer = gl.createBuffer();
  if (!buffer) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  let program: WebGLProgram | null = null;
  let vertShader: WebGLShader | null = null;
  let fragShader: WebGLShader | null = null;
  let uTime: WebGLUniformLocation | null = null;
  let uRes: WebGLUniformLocation | null = null;
  let uBass: WebGLUniformLocation | null = null;
  let uDark: WebGLUniformLocation | null = null;
  let maxDpr = options.maxDpr ?? 1.5;
  let paused = false;
  let destroyed = false;
  let rafId = 0;
  let elapsedSec = 0;
  let lastTs = 0;
  let smoothBass = 0;
  let currentShader: SceneShaderId | null = null;

  const cleanupProgram = () => {
    if (program) {
      gl.deleteProgram(program);
      program = null;
    }
    if (vertShader) {
      gl.deleteShader(vertShader);
      vertShader = null;
    }
    if (fragShader) {
      gl.deleteShader(fragShader);
      fragShader = null;
    }
  };

  const loadShader = (id: SceneShaderId) => {
    if (destroyed || currentShader === id) return;
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SHADERS[id]);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }
    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    cleanupProgram();
    program = prog;
    vertShader = vs;
    fragShader = fs;
    currentShader = id;
    gl.useProgram(prog);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uTime = gl.getUniformLocation(prog, 'u_time');
    uRes = gl.getUniformLocation(prog, 'u_res');
    uBass = gl.getUniformLocation(prog, 'u_bass');
    uDark = gl.getUniformLocation(prog, 'u_dark');
  };

  const resize = () => {
    if (destroyed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const renderFrame = (ts: number) => {
    if (destroyed || paused) return;
    if (lastTs === 0) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    elapsedSec += dt;

    const targetBass = musicBus.active ? musicBus.frame.bass * musicBus.intensity : 0;
    smoothBass += (targetBass - smoothBass) * Math.min(1, dt * 6);

    if (program) {
      gl.useProgram(program);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (uTime) gl.uniform1f(uTime, elapsedSec);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uBass) gl.uniform1f(uBass, smoothBass);
      if (uDark) gl.uniform1f(uDark, isDark ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    rafId = window.requestAnimationFrame(renderFrame);
  };

  const startLoop = () => {
    if (destroyed || paused || rafId !== 0) return;
    lastTs = 0;
    rafId = window.requestAnimationFrame(renderFrame);
  };

  const stopLoop = () => {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    stopLoop();
    options.onContextLost?.();
  };

  canvas.addEventListener('webglcontextlost', handleContextLost);
  loadShader(initialShader);
  resize();
  startLoop();

  return {
    setShader(id: SceneShaderId) {
      loadShader(id);
    },
    setPaused(nextPaused: boolean) {
      paused = nextPaused;
      if (paused) stopLoop();
      else startLoop();
    },
    setMaxDpr(nextDpr: number) {
      maxDpr = nextDpr;
      resize();
    },
    resize,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      cleanupProgram();
      gl.deleteBuffer(buffer);
    },
  };
}
