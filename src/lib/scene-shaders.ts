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
uniform float u_mid;
uniform vec2 u_mouse;
uniform float u_dark;
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash22(vec2 p){vec3 a=fract(p.xyx*vec3(123.34,234.34,345.65));a+=dot(a,a+34.45);return fract(vec2(a.x*a.y,a.y*a.z));}
`;

const FRAG_SHADERS: Record<SceneShaderId, string> = {
  rainy_glass: `${FRAG_COMMON}
vec4 rainLayer(vec2 uv,float scale,float t,float seed){
  vec2 st=uv*vec2(scale,scale*0.34);
  st.y+=t*0.24;
  vec2 id=floor(st);
  vec2 gv=fract(st)-0.5;
  vec2 n=hash22(id+seed);
  float wiggle=sin(st.y*3.2+n.y*6.2831+u_mid*1.4)*0.055;
  float x=(n.x-0.5)*0.66+wiggle;
  float y=fract(n.y+t*(0.16+n.x*0.24))-0.5;
  vec2 d=gv-vec2(x,y);
  d.y*=0.58;
  float r=length(d);
  float dropMask=smoothstep(0.115,0.025,r);
  float rim=smoothstep(0.115,0.075,r)*smoothstep(0.035,0.088,r);
  vec2 nDir=d/max(r,0.001);
  float meniscus=pow(max(0.0,dot(nDir,normalize(vec2(0.62,0.78)))),3.2)*rim;
  float glint=smoothstep(0.048,0.012,length(d-vec2(0.026,0.032)))*dropMask;
  float trailMask=smoothstep(0.038,0.004,abs(gv.x-x))*smoothstep(y+0.02,y+0.36,gv.y)*smoothstep(y+0.44,y+0.08,gv.y);
  float microPhase=fract(gv.y*7.5+n.x*11.0);
  float microDrop=smoothstep(0.032,0.008,length(vec2((gv.x-x)*1.45,(microPhase-0.5)*0.11)))*trailMask;
  vec2 refractVec=d*(dropMask*2.8+microDrop*0.95+trailMask*0.32);
  float spec=glint*0.95+meniscus*0.75+microDrop*0.28;
  float mask=clamp(dropMask+microDrop*0.65+trailMask*0.25,0.0,1.0);
  return vec4(refractVec,spec,mask);
}
vec3 cityBokeh(vec2 uv,float aspect,float t,float bass,float mid){
  vec3 col=mix(vec3(0.035,0.055,0.125),vec3(0.08,0.115,0.22),1.0-uv.y);
  for(int i=0;i<6;i++){
    float fi=float(i);
    vec2 center=vec2(
      0.12+fi*0.155+sin(t*0.14+fi*1.7)*0.045,
      0.24+fract(fi*0.41)*0.52+cos(t*0.11+fi*1.3)*0.035
    );
    float d=length((uv-center)*vec2(aspect,1.0));
    float radius=0.19+0.055*fract(fi*0.73)+bass*0.045;
    float orb=smoothstep(radius,radius*0.12,d);
    float ring=smoothstep(radius*0.95,radius*0.68,d)*smoothstep(radius*0.45,radius*0.75,d)*0.35;
    vec3 warm=vec3(0.98,0.64,0.30);
    vec3 cool=vec3(0.28,0.58,0.98);
    vec3 rose=vec3(0.76,0.44,0.88);
    vec3 tint=fi<2.5?mix(cool,warm,fract(fi*0.63)):mix(warm,rose,fract(fi*0.47));
    col+=tint*(orb+ring)*(0.12+bass*0.11+mid*0.05);
  }
  return col;
}
void main(){
  vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.0));
  float aspect=u_res.x/max(u_res.y,1.0);
  float t=u_time;
  vec2 parallaxBg=u_mouse*0.022;
  vec2 parallaxFg=u_mouse*0.008;
  vec4 r1=rainLayer(uv+parallaxFg,14.5,t,1.7);
  vec4 r2=rainLayer(uv+vec2(0.41,0.23)+parallaxFg*0.6,23.0,t*1.28+4.2,9.3);
  vec2 refractOffset=r1.xy*0.20+r2.xy*0.11;
  vec3 col=cityBokeh(uv+parallaxBg+refractOffset,aspect,t,u_bass,u_mid);
  float spec=(r1.z*0.78+r2.z*0.52)*(0.68+u_mid*0.45+u_bass*0.25);
  float dropCover=clamp(r1.w+r2.w*0.7,0.0,1.0);
  vec2 vigUv=uv*2.0-1.0;
  float condensation=smoothstep(0.45,1.38,length(vigUv*vec2(0.88,1.0)))*0.16;
  col+=vec3(0.74,0.86,1.0)*spec*0.55;
  col=mix(col,col*vec3(0.86,0.92,1.0)+vec3(0.05,0.07,0.11),condensation);
  float alpha=mix(0.38,0.66,dropCover)+condensation*0.25;
  gl_FragColor=vec4(col,clamp(alpha,0.0,0.74));
}`,

  fluid_aurora: `${FRAG_COMMON}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.0,0.0)),f.x),mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),f.x),f.y);
}
float fbm4(vec2 p){
  float v=0.0,a=0.5;
  mat2 rot=mat2(0.8,-0.6,0.6,0.8);
  for(int i=0;i<4;i++){v+=a*noise(p);p=rot*p*2.03;a*=0.5;}
  return v;
}
float starField(vec2 uv,float aspect,float t){
  vec2 st=uv*vec2(38.0*aspect,38.0);
  vec2 id=floor(st);
  vec2 gv=fract(st)-0.5;
  vec2 n=hash22(id+13.7);
  float present=step(0.935,hash21(id+5.1));
  vec2 pos=(n-0.5)*0.72;
  float d=length(gv-pos);
  float twinkle=0.55+0.45*sin(t*(1.8+n.x*2.6)+n.y*6.2831);
  return present*smoothstep(0.095,0.01,d)*twinkle;
}
void main(){
  vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.0));
  float aspect=u_res.x/max(u_res.y,1.0);
  vec2 p=(uv-0.5)*vec2(aspect,1.0)+u_mouse*0.045;
  float bassLift=u_bass*0.18;
  float t=u_time*(0.14+u_bass*0.10);
  vec2 q=vec2(
    fbm4(p*1.35+vec2(t*0.36,-t*0.22)),
    fbm4(p*1.35+vec2(5.2-t*0.28,1.3+t*0.19))
  );
  vec2 warp=p*1.75+1.65*q+vec2(u_mouse.x*0.08,t*0.32+bassLift);
  float w=fbm4(warp);
  float wShift=fbm4(warp+vec2(0.06,0.03));
  float ribbon=smoothstep(0.26,0.80,w);
  float edgeSheen=clamp(abs(w-wShift)*8.5,0.0,1.0)*ribbon;
  vec3 cDarkA=vec3(0.10,0.78,0.70);
  vec3 cDarkB=vec3(0.48,0.34,0.92);
  vec3 cDarkEdge=vec3(0.62,0.92,0.98);
  vec3 cLightA=vec3(0.56,0.82,0.93);
  vec3 cLightB=vec3(0.80,0.70,0.95);
  vec3 cLightEdge=vec3(0.98,0.86,0.94);
  vec3 cA=mix(cLightA,cDarkA,u_dark);
  vec3 cB=mix(cLightB,cDarkB,u_dark);
  vec3 cEdge=mix(cLightEdge,cDarkEdge,u_dark);
  vec3 col=mix(cA,cB,clamp(q.x*1.18,0.0,1.0));
  col=mix(col,cEdge,edgeSheen*(0.32+u_mid*0.36));
  float stars=starField(uv+u_mouse*0.012,aspect,u_time)*u_dark;
  col+=vec3(0.84,0.91,1.0)*stars*(0.55+u_mid*0.35);
  float glow=(0.46+u_bass*0.44+u_mid*0.14)*ribbon;
  float alpha=clamp(glow*mix(0.30,0.48,u_dark)+stars*0.35,0.0,0.68);
  gl_FragColor=vec4(col*(0.86+u_bass*0.30),alpha);
}`,

  warm_hearth: `${FRAG_COMMON}
float moteLayer(vec2 uv,float aspect,float scale,float speed,float seed,float t){
  vec2 st=uv*vec2(scale*aspect,scale);
  st.y-=t*speed;
  st.x+=sin(t*0.28+uv.y*2.4+seed)*0.32;
  vec2 id=floor(st);
  vec2 gv=fract(st)-0.5;
  vec2 n=hash22(id+seed);
  float keep=step(0.46,hash21(id+seed*2.3));
  vec2 drift=vec2(sin(t*0.65+n.x*6.2831),cos(t*0.52+n.y*6.2831))*0.14;
  vec2 pos=(n-0.5)*0.72+drift;
  float radius=0.045+0.075*fract(n.x*7.13);
  float d=length(gv-pos);
  float twinkle=0.45+0.55*sin(t*(1.1+n.y*1.4)+n.x*6.2831);
  return keep*smoothstep(radius,radius*0.12,d)*twinkle;
}
void main(){
  vec2 uv=gl_FragCoord.xy/max(u_res,vec2(1.0));
  float aspect=u_res.x/max(u_res.y,1.0);
  float t=u_time;
  vec2 rayUv=uv+u_mouse*0.025;
  float diag=rayUv.x*1.35+rayUv.y*0.72;
  float rA=sin(diag*5.2-t*0.16)*0.5+0.5;
  float rB=sin(diag*9.6+t*0.11+1.7)*0.5+0.5;
  float rC=sin(diag*3.1-t*0.09+3.4)*0.5+0.5;
  float sunAtten=smoothstep(1.15,0.05,uv.y)*smoothstep(1.25,-0.1,uv.x);
  float rays=(pow(rA,2.6)*0.52+pow(rB,3.2)*0.26+pow(rC,2.0)*0.22)*sunAtten*(0.15+u_mid*0.09+u_bass*0.05);
  float hearthDist=length((uv-vec2(0.52+u_mouse.x*0.03,-0.08))*vec2(aspect*0.68,1.15));
  float hearthGlow=smoothstep(0.95,0.0,hearthDist)*(0.12+u_bass*0.22+u_mid*0.06);
  float m1=moteLayer(uv+u_mouse*0.010,aspect,7.5,0.14,3.1,t);
  float m2=moteLayer(uv+u_mouse*0.020+vec2(0.31,0.17),aspect,13.0,0.22,19.7,t);
  float m3=moteLayer(uv+u_mouse*0.032+vec2(0.67,0.43),aspect,20.5,0.31,41.3,t);
  float motes=(m1*0.42+m2*0.32+m3*0.22)*(0.78+u_mid*0.35);
  vec3 sunCol=mix(vec3(1.0,0.93,0.80),vec3(0.96,0.68,0.36),u_dark);
  vec3 hearthCol=mix(vec3(1.0,0.80,0.58),vec3(0.98,0.54,0.24),u_dark);
  vec3 moteCol=mix(vec3(1.0,0.90,0.72),vec3(1.0,0.76,0.44),u_dark);
  vec3 col=sunCol*rays+hearthCol*hearthGlow+moteCol*motes;
  float alpha=clamp(rays*0.95+hearthGlow*0.72+motes*0.68,0.0,0.58);
  gl_FragColor=vec4(col,alpha);
}`,
};

export interface ShaderSceneEngine {
  setShader: (id: SceneShaderId) => void;
  setPaused: (paused: boolean) => void;
  setMaxDpr: (dpr: number) => void;
  setTargetFps: (fps: number) => void;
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
  let uMid: WebGLUniformLocation | null = null;
  let uMouse: WebGLUniformLocation | null = null;
  let uDark: WebGLUniformLocation | null = null;
  let maxDpr = options.maxDpr ?? 1.25;
  let minFrameMs = 0;
  let lastDrawTs = 0;
  let paused = false;
  let destroyed = false;
  let rafId = 0;
  let elapsedSec = 0;
  let lastTs = 0;
  let smoothBass = 0;
  let smoothMid = 0;
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;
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
    uMid = gl.getUniformLocation(prog, 'u_mid');
    uMouse = gl.getUniformLocation(prog, 'u_mouse');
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
    if (minFrameMs > 0 && lastDrawTs > 0 && ts - lastDrawTs < minFrameMs) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }
    lastDrawTs = ts;
    if (lastTs === 0) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    elapsedSec += dt;

    const targetBass = musicBus.active ? musicBus.frame.bass * musicBus.intensity : 0;
    const targetMid = musicBus.active ? musicBus.frame.mid * musicBus.intensity : 0;
    const audioAlpha = Math.min(1, dt * 6);
    smoothBass += (targetBass - smoothBass) * audioAlpha;
    smoothMid += (targetMid - smoothMid) * audioAlpha;
    const mouseAlpha = Math.min(1, dt * 3.2);
    smoothMouseX += (targetMouseX - smoothMouseX) * mouseAlpha;
    smoothMouseY += (targetMouseY - smoothMouseY) * mouseAlpha;

    if (program) {
      gl.useProgram(program);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (uTime) gl.uniform1f(uTime, elapsedSec);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uBass) gl.uniform1f(uBass, smoothBass);
      if (uMid) gl.uniform1f(uMid, smoothMid);
      if (uMouse) gl.uniform2f(uMouse, smoothMouseX, smoothMouseY);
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

  const handlePointerMove = (e: PointerEvent) => {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    targetMouseX = Math.max(-1, Math.min(1, (e.clientX / vw) * 2 - 1));
    targetMouseY = Math.max(-1, Math.min(1, 1 - (e.clientY / vh) * 2));
  };

  canvas.addEventListener('webglcontextlost', handleContextLost);
  window.addEventListener('pointermove', handlePointerMove, { passive: true });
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
    setTargetFps(fps: number) {
      minFrameMs = fps > 0 && fps < 58 ? Math.round(1000 / fps) - 1 : 0;
    },
    resize,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('pointermove', handlePointerMove);
      cleanupProgram();
      gl.deleteBuffer(buffer);
    },
  };
}
