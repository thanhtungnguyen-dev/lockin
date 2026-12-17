/**
 * Zero-dependency WebGL2/WebGL1 PBR 3D Engine for LockIn Studio.
 * Renders:
 *  - 'mochi-turntable': Interactive 360° 3D Clay Mochi with all 9 3D accessories & live moods.
 *  - 'chest-3d': Interactive 3D Mochi Treasure Chest with hinged lid, gold clasp & rarity beams.
 *
 * Lighting: Cook-Torrance GGX specular + Hemisphere IBL + warm clay subsurface rim + floor AO shadow catcher.
 * Lifecycle: DPR <= 1.5, pauses on document.hidden, handles webglcontextlost, zero GL resource leaks.
 */

export type Mochi3DMode = 'mochi-turntable' | 'chest-3d';
export type Mochi3DMood = 'idle' | 'happy' | 'focused' | 'sleepy' | 'alert';
export type Chest3DPhase = 'idle' | 'shaking' | 'burst' | 'levitate' | 'reveal';
export type RarityTier = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export interface Mochi3DConfig {
  mode: Mochi3DMode;
  accessory?: string;
  mood?: Mochi3DMood;
  chestPhase?: Chest3DPhase;
  chestReady?: boolean;
  rarity?: RarityTier;
  theme?: 'light' | 'dark';
  autoRotate?: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

type GL = WebGLRenderingContext | WebGL2RenderingContext;
type Vec3 = [number, number, number];

interface Geometry {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

interface GPUMesh {
  posBuf: WebGLBuffer;
  normBuf: WebGLBuffer;
  idxBuf: WebGLBuffer;
  count: number;
}

interface Material {
  color: Vec3;
  roughness: number;
  metallic: number;
  sss?: number;
  emissive?: Vec3;
  alpha?: number;
}

/* ==========================================================================
   Minimal Float32Array 4x4 Matrix & Vec3 Math (column-major, zero alloc hot path)
   ========================================================================== */

function mat4Create(): Float32Array {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

function mat4Identity(out: Float32Array): Float32Array {
  out.fill(0);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

function mat4Copy(out: Float32Array, a: Float32Array): Float32Array {
  out.set(a);
  return out;
}

function mat4Multiply(out: Float32Array, a: Float32Array, b: Float32Array): Float32Array {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let i = 0; i < 4; i++) {
    const o = i * 4;
    const b0 = b[o], b1 = b[o + 1], b2 = b[o + 2], b3 = b[o + 3];
    out[o] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[o + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[o + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[o + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}

function mat4Translate(out: Float32Array, a: Float32Array, x: number, y: number, z: number): Float32Array {
  if (out !== a) out.set(a);
  out[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
  out[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
  out[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
  out[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
  return out;
}

function mat4Scale(out: Float32Array, a: Float32Array, x: number, y: number, z: number): Float32Array {
  out[0] = a[0] * x; out[1] = a[1] * x; out[2] = a[2] * x; out[3] = a[3] * x;
  out[4] = a[4] * y; out[5] = a[5] * y; out[6] = a[6] * y; out[7] = a[7] * y;
  out[8] = a[8] * z; out[9] = a[9] * z; out[10] = a[10] * z; out[11] = a[11] * z;
  if (out !== a) {
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }
  return out;
}

function mat4RotateX(out: Float32Array, a: Float32Array, rad: number): Float32Array {
  const s = Math.sin(rad), c = Math.cos(rad);
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  if (out !== a) {
    out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = a[3];
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }
  out[4] = a10 * c + a20 * s;
  out[5] = a11 * c + a21 * s;
  out[6] = a12 * c + a22 * s;
  out[7] = a13 * c + a23 * s;
  out[8] = a20 * c - a10 * s;
  out[9] = a21 * c - a11 * s;
  out[10] = a22 * c - a12 * s;
  out[11] = a23 * c - a13 * s;
  return out;
}

function mat4RotateY(out: Float32Array, a: Float32Array, rad: number): Float32Array {
  const s = Math.sin(rad), c = Math.cos(rad);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  if (out !== a) {
    out[4] = a[4]; out[5] = a[5]; out[6] = a[6]; out[7] = a[7];
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }
  out[0] = a00 * c - a20 * s;
  out[1] = a01 * c - a21 * s;
  out[2] = a02 * c - a22 * s;
  out[3] = a03 * c - a23 * s;
  out[8] = a00 * s + a20 * c;
  out[9] = a01 * s + a21 * c;
  out[10] = a02 * s + a22 * c;
  out[11] = a03 * s + a23 * c;
  return out;
}

function mat4RotateZ(out: Float32Array, a: Float32Array, rad: number): Float32Array {
  const s = Math.sin(rad), c = Math.cos(rad);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  if (out !== a) {
    out[8] = a[8]; out[9] = a[9]; out[10] = a[10]; out[11] = a[11];
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }
  out[0] = a00 * c + a10 * s;
  out[1] = a01 * c + a11 * s;
  out[2] = a02 * c + a12 * s;
  out[3] = a03 * c + a13 * s;
  out[4] = a10 * c - a00 * s;
  out[5] = a11 * c - a01 * s;
  out[6] = a12 * c - a02 * s;
  out[7] = a13 * c - a03 * s;
  return out;
}

function mat4Perspective(out: Float32Array, fovy: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4LookAt(out: Float32Array, eye: Vec3, center: Vec3, up: Vec3): Float32Array {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

/** Computes inverse-transpose 3x3 normal matrix from column-major 4x4 model matrix. */
function mat3NormalFromMat4(out: Float32Array, m: Float32Array): Float32Array {
  const a00 = m[0], a01 = m[1], a02 = m[2];
  const a10 = m[4], a11 = m[5], a12 = m[6];
  const a20 = m[8], a21 = m[9], a22 = m[10];

  const b01 = a22 * a11 - a12 * a21;
  const b11 = -a22 * a10 + a12 * a20;
  const b21 = a21 * a10 - a11 * a20;

  let det = a00 * b01 + a01 * b11 + a02 * b21;
  if (Math.abs(det) < 1e-6) {
    out[0] = 1; out[1] = 0; out[2] = 0;
    out[3] = 0; out[4] = 1; out[5] = 0;
    out[6] = 0; out[7] = 0; out[8] = 1;
    return out;
  }
  det = 1.0 / det;
  out[0] = b01 * det;
  out[1] = b11 * det;
  out[2] = b21 * det;
  out[3] = (-a22 * a01 + a02 * a21) * det;
  out[4] = (a22 * a00 - a02 * a20) * det;
  out[5] = (-a21 * a00 + a01 * a20) * det;
  out[6] = (a12 * a01 - a02 * a11) * det;
  out[7] = (-a12 * a00 + a02 * a10) * det;
  out[8] = (a11 * a00 - a01 * a10) * det;
  return out;
}

/* ==========================================================================
   Procedural Sculpted Geometry Builders
   ========================================================================== */

function createSphere(latSegs = 20, lonSegs = 28, deform?: (x: number, y: number, z: number) => Vec3): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let lat = 0; lat <= latSegs; lat++) {
    const theta = (lat * Math.PI) / latSegs;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let lon = 0; lon <= lonSegs; lon++) {
      const phi = (lon * 2 * Math.PI) / lonSegs;
      const x = sinT * Math.cos(phi);
      const y = cosT;
      const z = sinT * Math.sin(phi);
      if (deform) {
        const p = deform(x, y, z);
        positions.push(p[0], p[1], p[2]);
        // Estimate smooth normal via finite difference on sphere surface
        const eps = 0.015;
        const p1 = deform(
          Math.sin(theta + eps) * Math.cos(phi),
          Math.cos(theta + eps),
          Math.sin(theta + eps) * Math.sin(phi),
        );
        const p2 = deform(
          sinT * Math.cos(phi + eps),
          cosT,
          sinT * Math.sin(phi + eps),
        );
        const t1x = p1[0] - p[0], t1y = p1[1] - p[1], t1z = p1[2] - p[2];
        const t2x = p2[0] - p[0], t2y = p2[1] - p[1], t2z = p2[2] - p[2];
        let nx = t2y * t1z - t2z * t1y;
        let ny = t2z * t1x - t2x * t1z;
        let nz = t2x * t1y - t2y * t1x;
        const nl = Math.hypot(nx, ny, nz);
        if (nl > 1e-5) {
          nx /= nl; ny /= nl; nz /= nl;
          if (nx * x + ny * y + nz * z < 0) {
            nx = -nx; ny = -ny; nz = -nz;
          }
          normals.push(nx, ny, nz);
        } else {
          normals.push(x, y, z);
        }
      } else {
        positions.push(x, y, z);
        normals.push(x, y, z);
      }
    }
  }

  for (let lat = 0; lat < latSegs; lat++) {
    for (let lon = 0; lon < lonSegs; lon++) {
      const a = lat * (lonSegs + 1) + lon;
      const b = a + lonSegs + 1;
      indices.push(a, b, a + 1);
      indices.push(b, b + 1, a + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

/** Sculpted plump Mochi head: subtly pear-cheeked, soft rounded silhouette. */
function createMochiHead(): Geometry {
  return createSphere(26, 36, (x, y, z) => {
    const cheek = Math.max(0, -y + 0.15) * 0.14;
    const frontSoft = Math.max(0, z) * 0.04;
    const px = x * (1.14 + cheek);
    const py = y * 0.94 - (1 - Math.abs(y)) * 0.02;
    const pz = z * (1.02 + cheek * 0.55) + frontSoft * (1 - y * y);
    return [px, py, pz];
  });
}

/** Rounded cat ear cone with soft rounded tip and flat base. */
function createCatEar(): Geometry {
  return createSphere(16, 20, (x, y, z) => {
    const t = (y + 1) * 0.5; // 0 at base, 1 at tip
    const taper = Math.pow(1 - t * 0.78, 0.82);
    const px = x * 0.44 * taper;
    const py = t * 0.92;
    const pz = z * 0.28 * taper + (1 - t) * 0.04;
    return [px, py, pz];
  });
}

function createCylinder(radTop = 1, radBot = 1, height = 1, segs = 24, openEnded = false): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const halfH = height * 0.5;
  const slope = (radBot - radTop) / height;

  for (let i = 0; i <= segs; i++) {
    const phi = (i * 2 * Math.PI) / segs;
    const cx = Math.cos(phi);
    const sz = Math.sin(phi);
    const ny = slope;
    const nl = Math.hypot(cx, ny, sz) || 1;

    positions.push(cx * radTop, halfH, sz * radTop);
    normals.push(cx / nl, ny / nl, sz / nl);

    positions.push(cx * radBot, -halfH, sz * radBot);
    normals.push(cx / nl, ny / nl, sz / nl);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  if (!openEnded) {
    if (radTop > 0.001) {
      const centerIdx = positions.length / 3;
      positions.push(0, halfH, 0);
      normals.push(0, 1, 0);
      for (let i = 0; i <= segs; i++) {
        const phi = (i * 2 * Math.PI) / segs;
        positions.push(Math.cos(phi) * radTop, halfH, Math.sin(phi) * radTop);
        normals.push(0, 1, 0);
      }
      for (let i = 0; i < segs; i++) {
        indices.push(centerIdx, centerIdx + 1 + i + 1, centerIdx + 1 + i);
      }
    }
    if (radBot > 0.001) {
      const centerIdx = positions.length / 3;
      positions.push(0, -halfH, 0);
      normals.push(0, -1, 0);
      for (let i = 0; i <= segs; i++) {
        const phi = (i * 2 * Math.PI) / segs;
        positions.push(Math.cos(phi) * radBot, -halfH, Math.sin(phi) * radBot);
        normals.push(0, -1, 0);
      }
      for (let i = 0; i < segs; i++) {
        indices.push(centerIdx, centerIdx + 1 + i, centerIdx + 1 + i + 1);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

function createTorus(majorR = 1, minorR = 0.25, majorSegs = 28, minorSegs = 14, arc = Math.PI * 2): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= majorSegs; i++) {
    const u = (i / majorSegs) * arc;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    for (let j = 0; j <= minorSegs; j++) {
      const v = (j / minorSegs) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const r = majorR + minorR * cv;
      positions.push(r * cu, minorR * sv, r * su);
      normals.push(cv * cu, sv, cv * su);
    }
  }

  for (let i = 0; i < majorSegs; i++) {
    for (let j = 0; j < minorSegs; j++) {
      const a = i * (minorSegs + 1) + j;
      const b = a + minorSegs + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

/** Rounded box built by superellipsoid mapping so edges catch crisp GGX specular highlights. */
function createRoundedBox(power = 0.28, segs = 18): Geometry {
  const spow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p);
  return createSphere(segs, segs * 2, (x, y, z) => [
    spow(x, power),
    spow(y, power),
    spow(z, power),
  ]);
}

/** Half-barrel chest lid: arched upper cylinder with closed ends, centered along X. */
function createBarrelLid(segs = 22): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const halfW = 0.5;
  const r = 0.5;

  // Curved top surface (z from -r to +r, y from 0 to +r)
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI; // 0 = +z, pi = -z
    const cz = Math.cos(a);
    const sy = Math.sin(a);
    positions.push(-halfW, sy * r, cz * r);
    normals.push(0, sy, cz);
    positions.push(halfW, sy * r, cz * r);
    normals.push(0, sy, cz);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  // Left cap (x = -halfW)
  const leftCenter = positions.length / 3;
  positions.push(-halfW, 0, 0);
  normals.push(-1, 0, 0);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    positions.push(-halfW, Math.sin(a) * r, Math.cos(a) * r);
    normals.push(-1, 0, 0);
  }
  for (let i = 0; i < segs; i++) {
    indices.push(leftCenter, leftCenter + 1 + i, leftCenter + 1 + i + 1);
  }

  // Right cap (x = +halfW)
  const rightCenter = positions.length / 3;
  positions.push(halfW, 0, 0);
  normals.push(1, 0, 0);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    positions.push(halfW, Math.sin(a) * r, Math.cos(a) * r);
    normals.push(1, 0, 0);
  }
  for (let i = 0; i < segs; i++) {
    indices.push(rightCenter, rightCenter + 1 + i + 1, rightCenter + 1 + i);
  }

  // Bottom lip plate (so open lid looks solid underneath)
  const botStart = positions.length / 3;
  positions.push(
    -halfW, 0, r,
    halfW, 0, r,
    halfW, 0, -r,
    -halfW, 0, -r,
  );
  for (let k = 0; k < 4; k++) normals.push(0, -1, 0);
  indices.push(botStart, botStart + 2, botStart + 1, botStart, botStart + 3, botStart + 2);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

/** Faceted crystal diamond gem for chest levitation & crown centerpiece. */
function createFacetedGem(): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const sides = 8;

  const pushTri = (a: Vec3, b: Vec3, c: Vec3) => {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    indices.push(base, base + 1, base + 2);
  };

  const top: Vec3 = [0, 1.0, 0];
  const bot: Vec3 = [0, -1.0, 0];
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const p0: Vec3 = [Math.cos(a0) * 0.68, 0.12, Math.sin(a0) * 0.68];
    const p1: Vec3 = [Math.cos(a1) * 0.68, 0.12, Math.sin(a1) * 0.68];
    pushTri(top, p1, p0);
    pushTri(bot, p0, p1);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

/** Curved flowing cape mesh draped behind Mochi's back. */
function createCapeMesh(): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const cols = 14;
  const rows = 10;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = neck, 1 = hem
    const width = 0.56 + v * 0.58;
    const arcSpan = 1.65 + v * 0.45;
    const y = 0.25 - v * 1.15;
    const zCurve = -0.35 - v * 0.48 - Math.sin(v * Math.PI) * 0.1;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols - 0.5;
      const ang = u * arcSpan;
      const ripple = Math.sin(u * Math.PI * 4) * 0.045 * v;
      const x = Math.sin(ang) * width;
      const z = zCurve + (1 - Math.cos(ang)) * 0.34 + ripple;
      positions.push(x, y, z);
      const nx = Math.sin(ang) * 0.5;
      const ny = 0.28;
      const nz = -0.82;
      const nl = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / nl, ny / nl, nz / nl);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
      // Backface triangles so cape is solid from every orbit angle
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

/** Quad on XZ plane for the soft shadow catcher. */
function createFloorQuad(): Geometry {
  return {
    positions: new Float32Array([
      -1, 0, -1,
       1, 0, -1,
       1, 0,  1,
      -1, 0,  1,
    ]),
    normals: new Float32Array([
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
    ]),
    indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
  };
}

/* ==========================================================================
   GLSL ES 1.00 PBR Shaders (Compatible with both WebGL2 and WebGL1)
   ========================================================================== */

const PBR_VERT = `
attribute vec3 a_pos;
attribute vec3 a_norm;

uniform mat4 u_model;
uniform mat4 u_viewProj;
uniform mat3 u_normMat;

varying vec3 v_worldPos;
varying vec3 v_normal;

void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  v_worldPos = wp.xyz;
  v_normal = normalize(u_normMat * a_norm);
  gl_Position = u_viewProj * wp;
}
`;

const PBR_FRAG = `
precision highp float;

varying vec3 v_worldPos;
varying vec3 v_normal;

uniform vec3 u_camPos;
uniform vec3 u_color;
uniform float u_roughness;
uniform float u_metallic;
uniform float u_sss;
uniform vec3 u_emissive;
uniform float u_alpha;
uniform float u_isDark;

const float PI = 3.14159265359;

float D_GGX(float NdotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float denom = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 0.0001);
}

float G_SchlickGGX(float NdotV, float rough) {
  float r = rough + 1.0;
  float k = (r * r) * 0.125;
  return NdotV / (NdotV * (1.0 - k) + k);
}

vec3 F_Schlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 evalLight(
  vec3 L, vec3 radiance, vec3 N, vec3 V,
  vec3 albedo, vec3 F0, float rough, float metal, float sss
) {
  vec3 H = normalize(V + L);
  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 0.001);
  float NdotH = max(dot(N, H), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  float D = D_GGX(NdotH, rough);
  float G = G_SchlickGGX(NdotV, rough) * G_SchlickGGX(NdotL, rough);
  vec3 F = F_Schlick(HdotV, F0);

  vec3 spec = (D * G * F) / max(4.0 * NdotV * NdotL, 0.001);
  vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
  vec3 diff = kD * albedo / PI;

  // Warm clay subsurface wrap diffuse for tactile matte feel
  float wrapL = max((dot(N, L) + 0.45) / 1.45, 0.0);
  vec3 sssTint = albedo * vec3(1.08, 0.72, 0.56);
  vec3 sssContrib = sss * (1.0 - metal) * sssTint * wrapL * 0.28;

  return (diff + spec) * radiance * NdotL + sssContrib * radiance;
}

vec3 studioEnv(vec3 R, float rough) {
  float h = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 groundCol = mix(vec3(0.28, 0.24, 0.30), vec3(0.14, 0.12, 0.20), u_isDark);
  vec3 horizonCol = mix(vec3(0.86, 0.80, 0.78), vec3(0.42, 0.40, 0.56), u_isDark);
  vec3 zenithCol = mix(vec3(0.95, 0.96, 1.0), vec3(0.56, 0.64, 0.92), u_isDark);
  vec3 baseEnv = mix(groundCol, horizonCol, smoothstep(0.15, 0.52, h));
  baseEnv = mix(baseEnv, zenithCol, smoothstep(0.50, 0.95, h));

  // Crisp studio overhead softbox reflection for metals & glossy eyes
  vec3 boxDir = normalize(vec3(0.45, 0.82, 0.45));
  float softbox = smoothstep(0.72 - rough * 0.42, 0.96, dot(R, boxDir));
  vec3 rimDir = normalize(vec3(-0.7, 0.55, -0.45));
  float rimBox = smoothstep(0.76 - rough * 0.38, 0.96, dot(R, rimDir));
  return baseEnv + vec3(1.25, 1.18, 1.05) * softbox * (1.15 - rough * 0.75)
                 + vec3(0.75, 0.85, 1.15) * rimBox * (0.65 - rough * 0.4);
}

void main() {
  vec3 N = normalize(v_normal);
  vec3 V = normalize(u_camPos - v_worldPos);
  float rough = clamp(u_roughness, 0.06, 0.96);
  float metal = clamp(u_metallic, 0.0, 1.0);

  // Convert sRGB color input to linear for accurate PBR math
  vec3 albedo = pow(max(u_color, vec3(0.0001)), vec3(2.2));
  vec3 F0 = mix(vec3(0.04), albedo, metal);

  // Studio 3-point lighting rig
  vec3 keyL = normalize(vec3(2.2, 3.2, 2.8));
  vec3 fillL = normalize(vec3(-2.6, 1.4, 1.8));
  vec3 rimL = normalize(vec3(-0.9, 2.2, -2.8));

  vec3 Lo = vec3(0.0);
  Lo += evalLight(keyL, vec3(2.55, 2.38, 2.15), N, V, albedo, F0, rough, metal, u_sss);
  Lo += evalLight(fillL, vec3(0.82, 0.94, 1.22), N, V, albedo, F0, rough, metal, u_sss * 0.4);
  Lo += evalLight(rimL, vec3(1.45, 1.10, 0.95), N, V, albedo, F0, rough, metal, u_sss * 0.7);

  // Hemisphere IBL diffuse + glossy/metallic specular reflection
  vec3 R = reflect(-V, N);
  float NdotV = max(dot(N, V), 0.001);
  vec3 Fenv = F_Schlick(NdotV, F0);
  vec3 hemi = mix(
    mix(vec3(0.32, 0.25, 0.28), vec3(0.16, 0.14, 0.24), u_isDark),
    mix(vec3(0.84, 0.86, 0.94), vec3(0.46, 0.50, 0.68), u_isDark),
    N.y * 0.5 + 0.5
  );
  vec3 iblDiff = (vec3(1.0) - Fenv) * (1.0 - metal) * albedo * hemi * 0.62;
  vec3 iblSpec = studioEnv(R, rough) * Fenv * (1.0 - rough * 0.55) * mix(0.45, 1.15, metal);

  // Warm clay rim glow (Fresnel grazing edge)
  float fresnelRim = pow(1.0 - NdotV, 3.0);
  vec3 clayRim = vec3(1.0, 0.78, 0.62) * fresnelRim * u_sss * 0.34;

  vec3 color = iblDiff + iblSpec + Lo + clayRim + u_emissive;

  // Soft ACES filmic tone mapping
  color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));

  gl_FragColor = vec4(color, u_alpha);
}
`;

const SHADOW_VERT = `
attribute vec3 a_pos;
uniform mat4 u_model;
uniform mat4 u_viewProj;
varying vec2 v_uv;
void main() {
  v_uv = a_pos.xz;
  gl_Position = u_viewProj * u_model * vec4(a_pos, 1.0);
}
`;

const SHADOW_FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform float u_opacity;
uniform float u_isDark;
void main() {
  float d = length(v_uv);
  float core = smoothstep(0.95, 0.05, d);
  float contact = smoothstep(0.55, 0.0, d);
  float a = (core * 0.34 + contact * 0.26) * u_opacity;
  vec3 shadowCol = mix(vec3(0.18, 0.10, 0.20), vec3(0.02, 0.01, 0.06), u_isDark);
  gl_FragColor = vec4(shadowCol, a);
}
`;

const BEAM_VERT = `
attribute vec3 a_pos;
uniform mat4 u_model;
uniform mat4 u_viewProj;
varying vec3 v_local;
void main() {
  v_local = a_pos;
  gl_Position = u_viewProj * u_model * vec4(a_pos, 1.0);
}
`;

const BEAM_FRAG = `
precision mediump float;
varying vec3 v_local;
uniform vec3 u_beamColor;
uniform float u_intensity;
uniform float u_time;
void main() {
  float h = clamp(v_local.y + 0.5, 0.0, 1.0);
  float fadeV = smoothstep(0.0, 0.16, h) * pow(1.0 - h, 1.35);
  float angle = atan(v_local.z, v_local.x);
  float rays = 0.58 + 0.42 * sin(angle * 6.0 + u_time * 2.6 + h * 2.2);
  float a = fadeV * rays * u_intensity * 0.46;
  gl_FragColor = vec4(u_beamColor * (1.2 + 0.35 * (1.0 - h)), a);
}
`;

/* ==========================================================================
   Material Palette & Rarity Colors
   ========================================================================== */

const RARITY_RGB: Record<RarityTier, Vec3> = {
  Common: [0.76, 0.84, 0.94],
  Rare: [0.35, 0.74, 1.0],
  Epic: [0.74, 0.54, 1.0],
  Legendary: [1.0, 0.80, 0.32],
};

const MAT_CLAY_WARM: Material = { color: [0.99, 0.80, 0.58], roughness: 0.56, metallic: 0.0, sss: 0.92 };
const MAT_CLAY_CREAM: Material = { color: [1.0, 0.94, 0.84], roughness: 0.58, metallic: 0.0, sss: 0.85 };
const MAT_CLAY_EAR_INNER: Material = { color: [0.96, 0.56, 0.62], roughness: 0.60, metallic: 0.0, sss: 0.8 };
const MAT_CLAY_BLUSH: Material = { color: [0.96, 0.54, 0.62], roughness: 0.55, metallic: 0.0, sss: 0.7 };
const MAT_EYE_GLOSS: Material = { color: [0.16, 0.09, 0.14], roughness: 0.08, metallic: 0.04, sss: 0.0 };
const MAT_EYE_SPARK: Material = { color: [1.0, 0.99, 0.96], roughness: 0.1, metallic: 0.0, emissive: [0.6, 0.58, 0.52] };
const MAT_NOSE: Material = { color: [0.46, 0.22, 0.28], roughness: 0.28, metallic: 0.0, sss: 0.2 };
const MAT_GOLD: Material = { color: [0.98, 0.78, 0.32], roughness: 0.22, metallic: 0.92, sss: 0.0 };
const MAT_SILVER: Material = { color: [0.85, 0.88, 0.94], roughness: 0.20, metallic: 0.88, sss: 0.0 };
const MAT_CHEST_WOOD: Material = { color: [0.36, 0.18, 0.34], roughness: 0.42, metallic: 0.06, sss: 0.18 };
const MAT_CHEST_WOOD_DARK: Material = { color: [0.22, 0.10, 0.24], roughness: 0.48, metallic: 0.05, sss: 0.12 };

/* ==========================================================================
   WebGL Program Helper
   ========================================================================== */

function compileShader(gl: GL, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: GL, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

/* ==========================================================================
   Mochi3DEngine Class
   ========================================================================== */

export class Mochi3DEngine {
  private canvas: HTMLCanvasElement;
  private gl: GL | null = null;
  private config: Required<Omit<Mochi3DConfig, 'onContextLost' | 'onContextRestored'>> & {
    onContextLost?: () => void;
    onContextRestored?: () => void;
  };

  private pbrProg: WebGLProgram | null = null;
  private shadowProg: WebGLProgram | null = null;
  private beamProg: WebGLProgram | null = null;

  private pbrLocs: Record<string, WebGLUniformLocation | null> = {};
  private pbrAttribs = { pos: -1, norm: -1 };
  private shadowLocs: Record<string, WebGLUniformLocation | null> = {};
  private shadowPosAttrib = -1;
  private beamLocs: Record<string, WebGLUniformLocation | null> = {};
  private beamPosAttrib = -1;

  private meshes: Record<string, GPUMesh> = {};
  private buffers: WebGLBuffer[] = [];

  private rafId = 0;
  private destroyed = false;
  private paused = false;
  private contextLost = false;
  private lastTime = 0;
  private elapsed = 0;

  // Interactive Orbit & Spring Squish Physics
  private yaw = 0.24;
  private pitch = 0.14;
  private velYaw = 0;
  private velPitch = 0;
  private dragging = false;
  private lastPtrX = 0;
  private lastPtrY = 0;
  private dragDist = 0;
  private idleSinceDrag = 10;

  private squish = 0;
  private squishVel = 0;
  private hop = 0;
  private hopVel = 0;

  // Chest animated state
  private lidAngle = 0;
  private lidVel = 0;
  private gemLift = 0;
  private beamPower = 0;
  private shakeTime = 0;

  // Natural blink clock
  private nextBlinkAt = 2.4;
  private blinkPhase = 0;

  // Scratch matrices (zero per-frame GC allocations)
  private readonly projMat = mat4Create();
  private readonly viewMat = mat4Create();
  private readonly viewProjMat = mat4Create();
  private readonly normalMat = new Float32Array(9);
  private readonly matStack: Float32Array[] = Array.from({ length: 12 }, () => mat4Create());
  private stackDepth = 0;
  private readonly tmpMat = mat4Create();
  private readonly camPos: Vec3 = [0, 0.72, 4.15];

  constructor(canvas: HTMLCanvasElement, config: Mochi3DConfig) {
    this.canvas = canvas;
    this.config = {
      mode: config.mode,
      accessory: config.accessory ?? '',
      mood: config.mood ?? 'idle',
      chestPhase: config.chestPhase ?? 'idle',
      chestReady: config.chestReady ?? true,
      rarity: config.rarity ?? 'Legendary',
      theme: config.theme ?? 'dark',
      autoRotate: config.autoRotate ?? true,
      onContextLost: config.onContextLost,
      onContextRestored: config.onContextRestored,
    };

    if (this.config.mode === 'chest-3d') {
      this.yaw = -0.34;
      this.pitch = 0.24;
    }

    if (!this.initGL()) {
      throw new Error('WebGL unavailable');
    }

    this.bindEvents();
    this.resize();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public update(partial: Partial<Mochi3DConfig>): void {
    const prevPhase = this.config.chestPhase;
    const prevAcc = this.config.accessory;
    const prevMood = this.config.mood;

    if (partial.mode !== undefined) this.config.mode = partial.mode;
    if (partial.accessory !== undefined) this.config.accessory = partial.accessory;
    if (partial.mood !== undefined) this.config.mood = partial.mood;
    if (partial.chestPhase !== undefined) this.config.chestPhase = partial.chestPhase;
    if (partial.chestReady !== undefined) this.config.chestReady = partial.chestReady;
    if (partial.rarity !== undefined) this.config.rarity = partial.rarity;
    if (partial.theme !== undefined) this.config.theme = partial.theme;
    if (partial.autoRotate !== undefined) this.config.autoRotate = partial.autoRotate;

    // Trigger joyful micro-squish when equipping/previewing a new accessory or changing mood
    if (
      this.config.mode === 'mochi-turntable' &&
      ((partial.accessory !== undefined && partial.accessory !== prevAcc) ||
        (partial.mood !== undefined && partial.mood !== prevMood))
    ) {
      this.triggerSquish(0.75);
    }

    // Trigger chest kinetic impulses on phase change
    if (this.config.mode === 'chest-3d' && partial.chestPhase && partial.chestPhase !== prevPhase) {
      if (partial.chestPhase === 'shaking') {
        this.shakeTime = 0;
        this.squishVel -= 2.4;
      } else if (partial.chestPhase === 'burst') {
        this.lidVel = 16.5;
        this.squishVel -= 5.2;
        this.hopVel = 3.8;
      } else if (partial.chestPhase === 'idle') {
        this.lidVel = -6.0;
      }
    }
  }

  public triggerSquish(strength = 1.0): void {
    this.squishVel -= 4.8 * strength;
    this.hopVel = Math.max(this.hopVel, 2.4 * strength);
    this.velYaw += (Math.random() > 0.5 ? 1 : -1) * 1.4 * strength;
  }

  public resetView(): void {
    if (this.config.mode === 'chest-3d') {
      this.yaw = -0.34;
      this.pitch = 0.24;
    } else {
      this.yaw = 0.24;
      this.pitch = 0.14;
    }
    this.velYaw = 0;
    this.velPitch = 0;
    this.triggerSquish(0.6);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && !this.destroyed && !this.contextLost && !this.rafId) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  public resize(): void {
    const gl = this.gl;
    if (!gl || this.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || 260));
    const cssH = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || 220));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    mat4Perspective(this.projMat, (34 * Math.PI) / 180, w / h, 0.2, 30.0);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.unbindEvents();
    this.releaseGLResources();
    this.gl = null;
  }

  /* ---- WebGL Setup & Cleanup ---- */

  private initGL(): boolean {
    const attrs: WebGLContextAttributes = {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: false,
      powerPreference: 'default',
    };
    const gl =
      (this.canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ??
      (this.canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) ??
      (this.canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);

    if (!gl) return false;
    this.gl = gl;

    this.pbrProg = linkProgram(gl, PBR_VERT, PBR_FRAG);
    this.shadowProg = linkProgram(gl, SHADOW_VERT, SHADOW_FRAG);
    this.beamProg = linkProgram(gl, BEAM_VERT, BEAM_FRAG);
    if (!this.pbrProg || !this.shadowProg || !this.beamProg) {
      this.releaseGLResources();
      return false;
    }

    this.pbrAttribs = {
      pos: gl.getAttribLocation(this.pbrProg, 'a_pos'),
      norm: gl.getAttribLocation(this.pbrProg, 'a_norm'),
    };
    this.pbrLocs = {
      model: gl.getUniformLocation(this.pbrProg, 'u_model'),
      viewProj: gl.getUniformLocation(this.pbrProg, 'u_viewProj'),
      normMat: gl.getUniformLocation(this.pbrProg, 'u_normMat'),
      camPos: gl.getUniformLocation(this.pbrProg, 'u_camPos'),
      color: gl.getUniformLocation(this.pbrProg, 'u_color'),
      roughness: gl.getUniformLocation(this.pbrProg, 'u_roughness'),
      metallic: gl.getUniformLocation(this.pbrProg, 'u_metallic'),
      sss: gl.getUniformLocation(this.pbrProg, 'u_sss'),
      emissive: gl.getUniformLocation(this.pbrProg, 'u_emissive'),
      alpha: gl.getUniformLocation(this.pbrProg, 'u_alpha'),
      isDark: gl.getUniformLocation(this.pbrProg, 'u_isDark'),
    };

    this.shadowPosAttrib = gl.getAttribLocation(this.shadowProg, 'a_pos');
    this.shadowLocs = {
      model: gl.getUniformLocation(this.shadowProg, 'u_model'),
      viewProj: gl.getUniformLocation(this.shadowProg, 'u_viewProj'),
      opacity: gl.getUniformLocation(this.shadowProg, 'u_opacity'),
      isDark: gl.getUniformLocation(this.shadowProg, 'u_isDark'),
    };

    this.beamPosAttrib = gl.getAttribLocation(this.beamProg, 'a_pos');
    this.beamLocs = {
      model: gl.getUniformLocation(this.beamProg, 'u_model'),
      viewProj: gl.getUniformLocation(this.beamProg, 'u_viewProj'),
      beamColor: gl.getUniformLocation(this.beamProg, 'u_beamColor'),
      intensity: gl.getUniformLocation(this.beamProg, 'u_intensity'),
      time: gl.getUniformLocation(this.beamProg, 'u_time'),
    };

    // Upload procedural sculpted geometry library once
    this.meshes = {
      sphere: this.uploadMesh(gl, createSphere(20, 28)),
      sphereLow: this.uploadMesh(gl, createSphere(12, 16)),
      head: this.uploadMesh(gl, createMochiHead()),
      ear: this.uploadMesh(gl, createCatEar()),
      cyl: this.uploadMesh(gl, createCylinder(1, 1, 1, 22, false)),
      cone: this.uploadMesh(gl, createCylinder(0.05, 1, 1, 22, false)),
      beamCone: this.uploadMesh(gl, createCylinder(1.25, 0.34, 1.0, 24, true)),
      torus: this.uploadMesh(gl, createTorus(1.0, 0.22, 28, 12)),
      torusThin: this.uploadMesh(gl, createTorus(1.0, 0.11, 28, 12)),
      torusArc: this.uploadMesh(gl, createTorus(1.0, 0.13, 24, 12, Math.PI * 1.12)),
      box: this.uploadMesh(gl, createRoundedBox(0.28, 14)),
      lid: this.uploadMesh(gl, createBarrelLid(20)),
      gem: this.uploadMesh(gl, createFacetedGem()),
      cape: this.uploadMesh(gl, createCapeMesh()),
      floor: this.uploadMesh(gl, createFloorQuad()),
    };

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0, 0, 0, 0);

    return true;
  }

  private uploadMesh(gl: GL, geo: Geometry): GPUMesh {
    const posBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.positions, gl.STATIC_DRAW);

    const normBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.normals, gl.STATIC_DRAW);

    const idxBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);

    this.buffers.push(posBuf, normBuf, idxBuf);
    return { posBuf, normBuf, idxBuf, count: geo.indices.length };
  }

  private releaseGLResources(): void {
    const gl = this.gl;
    if (!gl) return;
    for (const buf of this.buffers) {
      gl.deleteBuffer(buf);
    }
    this.buffers = [];
    this.meshes = {};
    if (this.pbrProg) { gl.deleteProgram(this.pbrProg); this.pbrProg = null; }
    if (this.shadowProg) { gl.deleteProgram(this.shadowProg); this.shadowProg = null; }
    if (this.beamProg) { gl.deleteProgram(this.beamProg); this.beamProg = null; }
  }

  /* ---- DOM Events (Orbit + Click Squish + Visibility + Context Loss) ---- */

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.dragging = true;
    this.dragDist = 0;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    this.idleSinceDrag = 0;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure on detached/synthetic events
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPtrX;
    const dy = e.clientY - this.lastPtrY;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    this.dragDist += Math.hypot(dx, dy);

    this.yaw += dx * 0.0115;
    this.pitch = Math.max(-0.48, Math.min(0.68, this.pitch + dy * 0.0085));
    this.velYaw = dx * 0.16;
    this.velPitch = dy * 0.11;
    this.idleSinceDrag = 0;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.dragging = false;
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    // Quick tap without dragging triggers tactile clay squish!
    if (this.dragDist < 7) {
      this.triggerSquish(1.0);
    }
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    } else if (!this.destroyed && !this.paused && !this.contextLost && !this.rafId) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.config.onContextLost?.();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.buffers = [];
    this.meshes = {};
    if (this.initGL()) {
      this.resize();
      this.config.onContextRestored?.();
      if (!this.destroyed && !this.paused && !document.hidden) {
        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame(this.loop);
      }
    }
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  /* ---- Transform Stack Helpers ---- */

  private pushMat(): Float32Array {
    const parent = this.matStack[this.stackDepth];
    this.stackDepth++;
    const next = this.matStack[this.stackDepth];
    mat4Copy(next, parent);
    return next;
  }

  private popMat(): void {
    if (this.stackDepth > 0) this.stackDepth--;
  }

  private curMat(): Float32Array {
    return this.matStack[this.stackDepth];
  }

  private drawMesh(meshName: string, mat: Material, localTransform?: (m: Float32Array) => void): void {
    const gl = this.gl;
    const mesh = this.meshes[meshName];
    if (!gl || !mesh || !this.pbrProg) return;

    const m = this.tmpMat;
    mat4Copy(m, this.curMat());
    if (localTransform) localTransform(m);
    mat3NormalFromMat4(this.normalMat, m);

    const alpha = mat.alpha ?? 1.0;
    if (alpha < 0.99) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    } else {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    gl.uniformMatrix4fv(this.pbrLocs.model, false, m);
    gl.uniformMatrix3fv(this.pbrLocs.normMat, false, this.normalMat);
    gl.uniform3fv(this.pbrLocs.color, mat.color);
    gl.uniform1f(this.pbrLocs.roughness, mat.roughness);
    gl.uniform1f(this.pbrLocs.metallic, mat.metallic);
    gl.uniform1f(this.pbrLocs.sss, mat.sss ?? 0.0);
    gl.uniform3fv(this.pbrLocs.emissive, mat.emissive ?? [0, 0, 0]);
    gl.uniform1f(this.pbrLocs.alpha, alpha);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
    gl.enableVertexAttribArray(this.pbrAttribs.pos);
    gl.vertexAttribPointer(this.pbrAttribs.pos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
    gl.enableVertexAttribArray(this.pbrAttribs.norm);
    gl.vertexAttribPointer(this.pbrAttribs.norm, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);

    if (alpha < 0.99) {
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  /* ---- Physics & Main Render Loop ---- */

  private loop = (now: number) => {
    this.rafId = 0;
    if (this.destroyed || this.paused || this.contextLost || document.hidden) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.stepPhysics(dt);
    this.render();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepPhysics(dt: number): void {
    // Orbit inertia + gentle showcase turntable drift
    if (!this.dragging) {
      this.idleSinceDrag += dt;
      this.yaw += this.velYaw * dt;
      this.pitch = Math.max(-0.48, Math.min(0.68, this.pitch + this.velPitch * dt));
      const damp = Math.exp(-5.4 * dt);
      this.velYaw *= damp;
      this.velPitch *= damp;

      if (this.config.autoRotate && this.idleSinceDrag > 1.8) {
        const driftBlend = Math.min(1, (this.idleSinceDrag - 1.8) * 0.8);
        const speed = this.config.mode === 'chest-3d' ? 0.24 : 0.34;
        this.yaw += speed * driftBlend * dt;
        // Gently ease pitch back toward ideal hero angle
        const idealPitch = this.config.mode === 'chest-3d' ? 0.24 : 0.14;
        this.pitch += (idealPitch - this.pitch) * Math.min(1, dt * 1.4 * driftBlend);
      }
    }

    // Damped click-squish spring
    const kSquish = 135;
    const cSquish = 11.5;
    const aSquish = -kSquish * this.squish - cSquish * this.squishVel;
    this.squishVel += aSquish * dt;
    this.squish += this.squishVel * dt;

    // Hop spring
    if (this.hop > 0 || this.hopVel > 0) {
      this.hopVel -= 18.0 * dt;
      this.hop += this.hopVel * dt;
      if (this.hop < 0) {
        this.hop = 0;
        this.hopVel = 0;
        this.squishVel -= 1.8;
      }
    }

    // Blink clock
    if (this.elapsed >= this.nextBlinkAt) {
      this.blinkPhase += dt * 7.5;
      if (this.blinkPhase >= Math.PI) {
        this.blinkPhase = 0;
        this.nextBlinkAt = this.elapsed + 2.4 + Math.random() * 2.8;
      }
    }

    // Chest hinge + beam state machine
    if (this.config.mode === 'chest-3d') {
      const phase = this.config.chestPhase;
      let targetLid = 0;
      let targetGem = 0;
      let targetBeam = 0;

      if (phase === 'shaking') {
        this.shakeTime += dt;
        targetLid = 0.09 + Math.abs(Math.sin(this.shakeTime * 26)) * 0.14;
        targetBeam = 0.24;
      } else if (phase === 'burst') {
        targetLid = 1.92;
        targetGem = 0.72;
        targetBeam = 1.15;
      } else if (phase === 'levitate') {
        targetLid = 1.78;
        targetGem = 1.05;
        targetBeam = 0.92;
      } else if (phase === 'reveal') {
        targetLid = 1.62;
        targetGem = 0.88;
        targetBeam = 0.56;
      } else {
        targetLid = this.config.chestReady ? 0.04 + Math.sin(this.elapsed * 2.2) * 0.03 : 0;
        targetGem = 0;
        targetBeam = this.config.chestReady ? 0.08 : 0;
      }

      const lidAcc = (targetLid - this.lidAngle) * 78 - this.lidVel * 9.5;
      this.lidVel += lidAcc * dt;
      this.lidAngle = Math.max(0, Math.min(2.25, this.lidAngle + this.lidVel * dt));

      this.gemLift += (targetGem - this.gemLift) * Math.min(1, dt * 6.5);
      this.beamPower += (targetBeam - this.beamPower) * Math.min(1, dt * 7.0);
    }
  }

  private render(): void {
    const gl = this.gl;
    if (!gl || !this.pbrProg || !this.shadowProg || !this.beamProg) return;

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const dist = this.config.mode === 'chest-3d' ? 4.35 : 4.35;
    const camY = this.config.mode === 'chest-3d' ? 0.58 : 0.42;
    const targetY = this.config.mode === 'chest-3d' ? 0.12 : 0.02;
    this.camPos[0] = 0;
    this.camPos[1] = camY;
    this.camPos[2] = dist;

    mat4LookAt(this.viewMat, this.camPos, [0, targetY, 0], [0, 1, 0]);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);

    const isDark = this.config.theme === 'dark' ? 1.0 : 0.0;

    // 1. Soft floor shadow catcher
    this.renderShadow(isDark);

    // 2. Main PBR scene
    gl.useProgram(this.pbrProg);
    gl.uniformMatrix4fv(this.pbrLocs.viewProj, false, this.viewProjMat);
    gl.uniform3fv(this.pbrLocs.camPos, this.camPos);
    gl.uniform1f(this.pbrLocs.isDark, isDark);

    this.stackDepth = 0;
    mat4Identity(this.matStack[0]);

    if (this.config.mode === 'chest-3d') {
      this.renderChestScene();
      // 3. Volumetric rarity light beams (additive blend pass)
      if (this.beamPower > 0.02) {
        this.renderChestBeams();
      }
    } else {
      this.renderMochiScene();
    }
  }

  private renderShadow(isDark: number): void {
    const gl = this.gl;
    const floor = this.meshes.floor;
    if (!gl || !floor || !this.shadowProg) return;

    gl.useProgram(this.shadowProg);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    const sx = (this.config.mode === 'chest-3d' ? 1.25 : 1.05) * (1 - this.squish * 0.22 - this.hop * 0.16);
    const sz = sx * 0.88;
    const opacity = Math.max(0.25, 1.0 - this.hop * 0.55);

    mat4Identity(this.tmpMat);
    mat4Translate(this.tmpMat, this.tmpMat, 0, -0.92, 0);
    mat4Scale(this.tmpMat, this.tmpMat, sx, 1, sz);

    gl.uniformMatrix4fv(this.shadowLocs.model, false, this.tmpMat);
    gl.uniformMatrix4fv(this.shadowLocs.viewProj, false, this.viewProjMat);
    gl.uniform1f(this.shadowLocs.opacity, opacity);
    gl.uniform1f(this.shadowLocs.isDark, isDark);

    gl.bindBuffer(gl.ARRAY_BUFFER, floor.posBuf);
    gl.enableVertexAttribArray(this.shadowPosAttrib);
    gl.vertexAttribPointer(this.shadowPosAttrib, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, floor.idxBuf);
    gl.drawElements(gl.TRIANGLES, floor.count, gl.UNSIGNED_SHORT, 0);

    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /* ==========================================================================
     Scene A: 3D Clay Mochi + 9 Dynamic 3D Accessories
     ========================================================================== */

  private renderMochiScene(): void {
    const t = this.elapsed;
    const mood = this.config.mood;
    const acc = this.config.accessory;

    const breatheRate = mood === 'sleepy' ? 1.45 : mood === 'happy' ? 3.8 : mood === 'alert' ? 5.2 : 2.2;
    const breatheAmp = mood === 'sleepy' ? 0.032 : mood === 'happy' ? 0.045 : 0.025;
    const breathe = Math.sin(t * breatheRate) * breatheAmp;

    const moodHop = mood === 'happy' ? Math.abs(Math.sin(t * 4.2)) * 0.14 : 0;
    const alertJitter = mood === 'alert' ? Math.sin(t * 34) * 0.022 : 0;
    const scaleY = 1 + breathe + this.squish;
    const scaleXZ = 1 / Math.sqrt(Math.max(0.55, scaleY));

    const root = this.pushMat();
    mat4RotateX(root, root, this.pitch);
    mat4RotateY(root, root, this.yaw);
    mat4Translate(root, root, alertJitter, -0.18 + this.hop * 0.34 + moodHop, 0);
    mat4Scale(root, root, scaleXZ, scaleY, scaleXZ);

    // Subtle color tint for sleepy mint vibe or warm honey default
    const furMat: Material =
      mood === 'sleepy'
        ? { color: [0.80, 0.95, 0.89], roughness: 0.56, metallic: 0.0, sss: 0.90 }
        : MAT_CLAY_WARM;

    // 1. Plump Body
    this.drawMesh('sphere', furMat, (m) => {
      mat4Translate(m, m, 0, -0.34, -0.02);
      mat4Scale(m, m, 0.58, 0.44, 0.52);
    });
    // Cream tummy oval
    this.drawMesh('sphere', MAT_CLAY_CREAM, (m) => {
      mat4Translate(m, m, 0, -0.36, 0.24);
      mat4Scale(m, m, 0.34, 0.28, 0.32);
    });

    // 2. Stubby front & back paws
    const pawLift = mood === 'happy' ? Math.sin(t * 8.4) * 0.06 : 0;
    this.drawMesh('sphere', MAT_CLAY_CREAM, (m) => {
      mat4Translate(m, m, -0.28, -0.66 + Math.max(0, pawLift), 0.30);
      mat4Scale(m, m, 0.18, 0.12, 0.20);
    });
    this.drawMesh('sphere', MAT_CLAY_CREAM, (m) => {
      mat4Translate(m, m, 0.28, -0.66 + Math.max(0, -pawLift), 0.30);
      mat4Scale(m, m, 0.18, 0.12, 0.20);
    });
    this.drawMesh('sphere', furMat, (m) => {
      mat4Translate(m, m, -0.36, -0.64, -0.22);
      mat4Scale(m, m, 0.17, 0.13, 0.19);
    });
    this.drawMesh('sphere', furMat, (m) => {
      mat4Translate(m, m, 0.36, -0.64, -0.22);
      mat4Scale(m, m, 0.17, 0.13, 0.19);
    });

    // 3. Articulated curled tail (multi-segment wagging chain)
    const wagSpeed = mood === 'happy' ? 6.5 : mood === 'sleepy' ? 1.2 : 2.6;
    const wagAmp = mood === 'happy' ? 0.38 : mood === 'sleepy' ? 0.09 : 0.22;
    const wag = Math.sin(t * wagSpeed) * wagAmp;
    const tailMat = this.pushMat();
    mat4Translate(tailMat, tailMat, 0.08, -0.44, -0.48);
    mat4RotateY(tailMat, tailMat, wag);
    for (let s = 0; s < 5; s++) {
      const k = s / 4;
      const segMat = s >= 3 ? MAT_CLAY_CREAM : furMat;
      this.drawMesh('sphereLow', segMat, (m) => {
        mat4Translate(m, m, Math.sin(k * 1.4) * 0.24, k * 0.34 + Math.sin(k * Math.PI) * 0.06, -k * 0.34);
        const r = 0.135 - k * 0.025;
        mat4Scale(m, m, r, r, r * 1.15);
      });
    }
    this.popMat();

    // 4. Torso accessories (scarf, hoodie, cape)
    if (acc === 'scarf') this.renderAccessoryScarf(t);
    if (acc === 'hoodie') this.renderAccessoryHoodie(t);
    if (acc === 'cape') this.renderAccessoryCape(t);

    // 5. Head Assembly (tilts & nods with mood)
    const head = this.pushMat();
    const headNod =
      mood === 'sleepy'
        ? 0.16 + Math.sin(t * 1.4) * 0.06
        : mood === 'focused'
          ? 0.08
          : mood === 'alert'
            ? -0.08
            : Math.sin(t * 1.6) * 0.035;
    const headTiltZ =
      mood === 'happy'
        ? Math.sin(t * 3.8) * 0.10
        : mood === 'sleepy'
          ? 0.09
          : Math.sin(t * 1.1) * 0.045;
    mat4Translate(head, head, 0, 0.32, 0.04);
    mat4RotateX(head, head, headNod);
    mat4RotateZ(head, head, headTiltZ);

    // Sculpted chubby head
    this.drawMesh('head', furMat, (m) => {
      mat4Scale(m, m, 0.72, 0.68, 0.68);
    });

    // Soft cream muzzle/cheek patch
    this.drawMesh('sphere', MAT_CLAY_CREAM, (m) => {
      mat4Translate(m, m, 0, -0.18, 0.44);
      mat4Scale(m, m, 0.56, 0.32, 0.36);
    });

    // Articulated Ears (left & right with twitch + inner pink shell)
    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 1.7 + 0.8)), 16) * 0.18;
    const earDroop = mood === 'sleepy' ? 0.24 : mood === 'alert' ? -0.12 : 0;
    for (const side of [-1, 1] as const) {
      const ear = this.pushMat();
      mat4Translate(ear, ear, side * 0.50, 0.40, 0.02);
      mat4RotateZ(ear, ear, -side * (0.34 + earDroop + (side === 1 ? earTwitch : 0)));
      mat4RotateX(ear, ear, 0.08);
      this.drawMesh('ear', furMat, (m) => {
        mat4Scale(m, m, 0.72, 0.74, 0.72);
      });
      this.drawMesh('ear', MAT_CLAY_EAR_INNER, (m) => {
        mat4Translate(m, m, 0, 0.05, 0.09);
        mat4Scale(m, m, 0.44, 0.50, 0.36);
      });
      this.popMat();
    }

    // Rosy cheek blushes
    for (const side of [-1, 1] as const) {
      this.drawMesh('sphereLow', MAT_CLAY_BLUSH, (m) => {
        mat4Translate(m, m, side * 0.44, -0.14, 0.58);
        mat4RotateY(m, m, side * 0.42);
        mat4Scale(m, m, 0.14, 0.075, 0.06);
      });
    }

    // Glossy Eyes (blinking + mood expressions)
    const blinkOpen = Math.max(0.08, 1 - Math.sin(this.blinkPhase) * 0.92);
    const eyeScaleY =
      mood === 'sleepy'
        ? 0.22
        : mood === 'happy'
          ? 0.36
          : (mood === 'alert' ? 1.18 : 1.0) * blinkOpen;
    const eyeScaleX = mood === 'happy' ? 1.18 : mood === 'alert' ? 1.12 : 1.0;

    for (const side of [-1, 1] as const) {
      this.drawMesh('sphereLow', MAT_EYE_GLOSS, (m) => {
        mat4Translate(m, m, side * 0.28, 0.04, 0.64);
        mat4RotateY(m, m, side * 0.24);
        if (mood === 'happy') mat4RotateZ(m, m, -side * 0.14);
        mat4Scale(m, m, 0.115 * eyeScaleX, 0.135 * eyeScaleY, 0.07);
      });

      // Twin cute eye catchlights when eyes are open
      if (eyeScaleY > 0.45) {
        this.drawMesh('sphereLow', MAT_EYE_SPARK, (m) => {
          mat4Translate(m, m, side * 0.28 - 0.035, 0.085, 0.705);
          mat4Scale(m, m, 0.036, 0.036, 0.025);
        });
        this.drawMesh('sphereLow', MAT_EYE_SPARK, (m) => {
          mat4Translate(m, m, side * 0.28 + 0.03, -0.01, 0.702);
          mat4Scale(m, m, 0.018, 0.018, 0.018);
        });
      }
    }

    // Determined / Alert eyebrows
    if (mood === 'focused' || mood === 'alert') {
      const browMat: Material = { color: [0.55, 0.31, 0.28], roughness: 0.5, metallic: 0 };
      const browAngle = mood === 'alert' ? 0.36 : 0.22;
      for (const side of [-1, 1] as const) {
        this.drawMesh('box', browMat, (m) => {
          mat4Translate(m, m, side * 0.29, 0.22, 0.65);
          mat4RotateY(m, m, side * 0.26);
          mat4RotateZ(m, m, -side * browAngle);
          mat4Scale(m, m, 0.13, 0.032, 0.032);
        });
      }
    }

    // Cute clay button nose & happy mouth
    this.drawMesh('sphereLow', MAT_NOSE, (m) => {
      mat4Translate(m, m, 0, -0.08, 0.71);
      mat4Scale(m, m, 0.068, 0.048, 0.045);
    });
    if (mood === 'happy' || mood === 'alert') {
      this.drawMesh('sphereLow', { color: [0.68, 0.28, 0.36], roughness: 0.32, metallic: 0 }, (m) => {
        mat4Translate(m, m, 0, -0.20, 0.68);
        mat4Scale(m, m, 0.095, 0.075, 0.045);
      });
    } else {
      for (const side of [-1, 1] as const) {
        this.drawMesh('sphereLow', MAT_NOSE, (m) => {
          mat4Translate(m, m, side * 0.062, -0.17, 0.695);
          mat4RotateZ(m, m, side * 0.35);
          mat4Scale(m, m, 0.055, 0.022, 0.022);
        });
      }
    }

    // 6. Head Accessories (crown, phones, shades, glasses, flower, partyhat)
    if (acc === 'crown') this.renderAccessoryCrown(t);
    if (acc === 'phones') this.renderAccessoryPhones();
    if (acc === 'shades') this.renderAccessoryShades();
    if (acc === 'glasses') this.renderAccessoryGlasses();
    if (acc === 'flower') this.renderAccessoryFlower(t);
    if (acc === 'partyhat') this.renderAccessoryPartyhat();

    this.popMat(); // head
    this.popMat(); // root
  }

  /* ---- All 9 Sculpted 3D Accessories ---- */

  private renderAccessoryCrown(t: number): void {
    const crown = this.pushMat();
    mat4Translate(crown, crown, 0, 0.68, 0.03);
    mat4RotateZ(crown, crown, Math.sin(t * 2.2) * 0.025);

    // Base gold band
    this.drawMesh('cyl', MAT_GOLD, (m) => {
      mat4Scale(m, m, 0.36, 0.16, 0.34);
    });
    // Royal velvet inner dome
    this.drawMesh('sphereLow', { color: [0.68, 0.12, 0.22], roughness: 0.72, metallic: 0.05, sss: 0.2 }, (m) => {
      mat4Translate(m, m, 0, 0.06, 0);
      mat4Scale(m, m, 0.31, 0.16, 0.29);
    });
    // 5 gold crown prongs + jewel pearls
    const jewelColors: Vec3[] = [
      [1.0, 0.22, 0.38],
      [0.32, 0.78, 1.0],
      [0.30, 0.94, 0.62],
      [0.78, 0.50, 1.0],
      [1.0, 0.85, 0.30],
    ];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + Math.PI * 0.5;
      const cx = Math.cos(ang) * 0.31;
      const cz = Math.sin(ang) * 0.30;
      const isFront = i === 0;
      this.drawMesh('cone', MAT_GOLD, (m) => {
        mat4Translate(m, m, cx, isFront ? 0.21 : 0.17, cz);
        mat4Scale(m, m, isFront ? 0.095 : 0.075, isFront ? 0.28 : 0.21, isFront ? 0.095 : 0.075);
      });
      this.drawMesh('sphereLow', MAT_GOLD, (m) => {
        mat4Translate(m, m, cx, isFront ? 0.36 : 0.29, cz);
        mat4Scale(m, m, 0.042, 0.042, 0.042);
      });
      const jc = jewelColors[i];
      this.drawMesh('gem', { color: jc, roughness: 0.12, metallic: 0.15, emissive: [jc[0] * 0.35, jc[1] * 0.35, jc[2] * 0.35] }, (m) => {
        mat4Translate(m, m, Math.cos(ang) * 0.36, 0.0, Math.sin(ang) * 0.35);
        mat4Scale(m, m, 0.055, 0.065, 0.055);
      });
    }
    this.popMat();
  }

  private renderAccessoryPhones(): void {
    const bandMat: Material = { color: [0.22, 0.24, 0.34], roughness: 0.36, metallic: 0.25 };
    const cupMat: Material = { color: [0.96, 0.46, 0.38], roughness: 0.28, metallic: 0.12, sss: 0.2 };
    const cushionMat: Material = { color: [0.16, 0.16, 0.22], roughness: 0.72, metallic: 0.0 };
    const glowRing: Material = { color: [0.42, 0.88, 1.0], roughness: 0.18, metallic: 0.2, emissive: [0.22, 0.65, 0.88] };

    // Over-head arch band (rotated into XY plane)
    this.drawMesh('torusArc', bandMat, (m) => {
      mat4Translate(m, m, 0, 0.08, 0.02);
      mat4RotateX(m, m, Math.PI * 0.5);
      mat4RotateY(m, m, -0.18);
      mat4Scale(m, m, 0.86, 0.75, 0.80);
    });

    // Left & Right studio earcups
    for (const side of [-1, 1] as const) {
      const cup = this.pushMat();
      mat4Translate(cup, cup, side * 0.85, 0.02, 0.02);
      mat4RotateZ(cup, cup, Math.PI * 0.5);
      this.drawMesh('cyl', cushionMat, (m) => {
        mat4Translate(m, m, 0, side * 0.06, 0);
        mat4Scale(m, m, 0.26, 0.12, 0.28);
      });
      this.drawMesh('sphereLow', cupMat, (m) => {
        mat4Translate(m, m, 0, -side * 0.05, 0);
        mat4Scale(m, m, 0.24, 0.14, 0.26);
      });
      this.drawMesh('torusThin', glowRing, (m) => {
        mat4Translate(m, m, 0, -side * 0.13, 0);
        mat4Scale(m, m, 0.15, 0.15, 0.15);
      });
      this.popMat();
    }
  }

  private renderAccessoryShades(): void {
    const frameMat: Material = { color: [0.10, 0.11, 0.15], roughness: 0.20, metallic: 0.35 };
    const lensMat: Material = { color: [0.06, 0.08, 0.14], roughness: 0.06, metallic: 0.85 };

    const shades = this.pushMat();
    mat4Translate(shades, shades, 0, 0.05, 0.74);

    // Twin cool lenses + frames
    for (const side of [-1, 1] as const) {
      this.drawMesh('box', frameMat, (m) => {
        mat4Translate(m, m, side * 0.30, 0, -0.02);
        mat4RotateY(m, m, side * 0.22);
        mat4Scale(m, m, 0.23, 0.15, 0.045);
      });
      this.drawMesh('box', lensMat, (m) => {
        mat4Translate(m, m, side * 0.30, 0, 0.012);
        mat4RotateY(m, m, side * 0.22);
        mat4Scale(m, m, 0.195, 0.12, 0.028);
      });
      // Temple arms
      this.drawMesh('box', frameMat, (m) => {
        mat4Translate(m, m, side * 0.62, 0.02, -0.34);
        mat4RotateY(m, m, side * 0.20);
        mat4Scale(m, m, 0.032, 0.035, 0.36);
      });
    }
    // Metallic bridge
    this.drawMesh('box', MAT_GOLD, (m) => {
      mat4Translate(m, m, 0, 0.04, 0.02);
      mat4Scale(m, m, 0.12, 0.028, 0.028);
    });
    this.popMat();
  }

  private renderAccessoryGlasses(): void {
    const glassLens: Material = { color: [0.68, 0.90, 1.0], roughness: 0.06, metallic: 0.25, alpha: 0.34 };
    const gls = this.pushMat();
    mat4Translate(gls, gls, 0, 0.05, 0.74);

    for (const side of [-1, 1] as const) {
      this.drawMesh('torusThin', MAT_GOLD, (m) => {
        mat4Translate(m, m, side * 0.29, 0, 0);
        mat4RotateY(m, m, side * 0.20);
        mat4RotateX(m, m, Math.PI * 0.5);
        mat4Scale(m, m, 0.19, 0.19, 0.19);
      });
      this.drawMesh('cyl', glassLens, (m) => {
        mat4Translate(m, m, side * 0.29, 0, 0);
        mat4RotateY(m, m, side * 0.20);
        mat4RotateX(m, m, Math.PI * 0.5);
        mat4Scale(m, m, 0.17, 0.015, 0.17);
      });
      this.drawMesh('box', MAT_GOLD, (m) => {
        mat4Translate(m, m, side * 0.60, 0.01, -0.34);
        mat4RotateY(m, m, side * 0.18);
        mat4Scale(m, m, 0.02, 0.022, 0.35);
      });
    }
    this.drawMesh('box', MAT_GOLD, (m) => {
      mat4Translate(m, m, 0, 0.02, 0.02);
      mat4Scale(m, m, 0.11, 0.02, 0.02);
    });
    this.popMat();
  }

  private renderAccessoryFlower(t: number): void {
    const petalMat: Material = { color: [1.0, 0.74, 0.84], roughness: 0.44, metallic: 0.0, sss: 0.85 };
    const centerMat: Material = { color: [1.0, 0.84, 0.28], roughness: 0.38, metallic: 0.05, sss: 0.4 };
    const leafMat: Material = { color: [0.36, 0.78, 0.48], roughness: 0.52, metallic: 0.0, sss: 0.5 };

    const fl = this.pushMat();
    mat4Translate(fl, fl, 0.50, 0.42, 0.38);
    mat4RotateY(fl, fl, 0.48);
    mat4RotateX(fl, fl, -0.32);
    mat4RotateZ(fl, fl, Math.sin(t * 2.4) * 0.08);

    this.drawMesh('sphereLow', centerMat, (m) => {
      mat4Scale(m, m, 0.10, 0.10, 0.07);
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this.drawMesh('sphereLow', petalMat, (m) => {
        mat4Translate(m, m, Math.cos(a) * 0.16, Math.sin(a) * 0.16, -0.01);
        mat4RotateZ(m, m, a);
        mat4Scale(m, m, 0.13, 0.095, 0.045);
      });
    }
    // Two little leaves behind
    for (const s of [-1, 1] as const) {
      this.drawMesh('sphereLow', leafMat, (m) => {
        mat4Translate(m, m, s * 0.16, -0.18, -0.04);
        mat4RotateZ(m, m, s * 0.7);
        mat4Scale(m, m, 0.14, 0.06, 0.03);
      });
    }
    this.popMat();
  }

  private renderAccessoryPartyhat(): void {
    const hatMat: Material = { color: [0.46, 0.52, 0.98], roughness: 0.42, metallic: 0.08, sss: 0.3 };
    const stripeMat: Material = { color: [1.0, 0.80, 0.34], roughness: 0.30, metallic: 0.45 };
    const pomMat: Material = { color: [1.0, 0.52, 0.68], roughness: 0.75, metallic: 0.0, sss: 0.6 };

    const hat = this.pushMat();
    mat4Translate(hat, hat, -0.08, 0.86, 0.02);
    mat4RotateZ(hat, hat, 0.16);
    mat4RotateX(hat, hat, -0.06);

    this.drawMesh('cone', hatMat, (m) => {
      mat4Scale(m, m, 0.32, 0.66, 0.32);
    });
    this.drawMesh('torusThin', stripeMat, (m) => {
      mat4Translate(m, m, 0, -0.30, 0);
      mat4Scale(m, m, 0.33, 0.33, 0.33);
    });
    this.drawMesh('torusThin', stripeMat, (m) => {
      mat4Translate(m, m, 0, -0.04, 0);
      mat4Scale(m, m, 0.21, 0.21, 0.21);
    });
    this.drawMesh('sphereLow', pomMat, (m) => {
      mat4Translate(m, m, 0, 0.36, 0);
      mat4Scale(m, m, 0.11, 0.11, 0.11);
    });
    this.popMat();
  }

  private renderAccessoryScarf(t: number): void {
    const scarfMat: Material = { color: [0.88, 0.24, 0.32], roughness: 0.72, metallic: 0.0, sss: 0.45 };
    const trimMat: Material = { color: [1.0, 0.90, 0.72], roughness: 0.70, metallic: 0.0, sss: 0.35 };

    // Neck wrap torus
    this.drawMesh('torus', scarfMat, (m) => {
      mat4Translate(m, m, 0, -0.10, 0.04);
      mat4Scale(m, m, 0.56, 0.48, 0.52);
    });
    // Draped scarf tail in front-right with subtle sway
    const sway = Math.sin(t * 2.2) * 0.06;
    const tail = this.pushMat();
    mat4Translate(tail, tail, 0.26, -0.32, 0.46);
    mat4RotateZ(tail, tail, -0.18 + sway);
    mat4RotateX(tail, tail, -0.22);
    this.drawMesh('box', scarfMat, (m) => {
      mat4Scale(m, m, 0.14, 0.28, 0.055);
    });
    this.drawMesh('box', trimMat, (m) => {
      mat4Translate(m, m, 0, -0.16, 0.008);
      mat4Scale(m, m, 0.145, 0.045, 0.058);
    });
    this.popMat();
  }

  private renderAccessoryHoodie(t: number): void {
    const fabricMat: Material = { color: [0.46, 0.44, 0.88], roughness: 0.76, metallic: 0.0, sss: 0.4 };
    const cordMat: Material = { color: [0.98, 0.96, 0.92], roughness: 0.60, metallic: 0.0 };

    // Cozy shoulder cowl
    this.drawMesh('torus', fabricMat, (m) => {
      mat4Translate(m, m, 0, -0.16, 0.0);
      mat4Scale(m, m, 0.62, 0.62, 0.56);
    });
    // Folded hood resting behind head
    this.drawMesh('sphereLow', fabricMat, (m) => {
      mat4Translate(m, m, 0, -0.06, -0.52);
      mat4Scale(m, m, 0.46, 0.30, 0.28);
    });
    // Twin hoodie drawstrings
    const sway = Math.sin(t * 2.5) * 0.05;
    for (const side of [-1, 1] as const) {
      this.drawMesh('cyl', cordMat, (m) => {
        mat4Translate(m, m, side * 0.14, -0.38, 0.48);
        mat4RotateZ(m, m, side * 0.08 + sway);
        mat4Scale(m, m, 0.022, 0.26, 0.022);
      });
      this.drawMesh('sphereLow', MAT_GOLD, (m) => {
        mat4Translate(m, m, side * 0.15, -0.51, 0.48);
        mat4Scale(m, m, 0.032, 0.038, 0.032);
      });
    }
  }

  private renderAccessoryCape(t: number): void {
    const capeMat: Material = { color: [0.42, 0.18, 0.74], roughness: 0.62, metallic: 0.08, sss: 0.35 };
    const flutter = Math.sin(t * 2.8) * 0.06;

    // Gold clasp necklace
    this.drawMesh('torusThin', MAT_GOLD, (m) => {
      mat4Translate(m, m, 0, -0.10, 0.04);
      mat4Scale(m, m, 0.54, 0.46, 0.50);
    });
    this.drawMesh('gem', { color: [1.0, 0.32, 0.44], roughness: 0.14, metallic: 0.2, emissive: [0.35, 0.08, 0.14] }, (m) => {
      mat4Translate(m, m, 0, -0.12, 0.54);
      mat4Scale(m, m, 0.09, 0.10, 0.06);
    });

    // Flowing royal cape behind body
    const cape = this.pushMat();
    mat4Translate(cape, cape, 0, -0.14, -0.06);
    mat4RotateX(cape, cape, 0.14 + flutter);
    this.drawMesh('cape', capeMat);
    this.popMat();
  }

  /* ==========================================================================
     Scene B: Interactive 3D Mochi Treasure Chest
     ========================================================================== */

  private renderChestScene(): void {
    const t = this.elapsed;
    const phase = this.config.chestPhase;
    const ready = this.config.chestReady;
    const rarityCol = RARITY_RGB[this.config.rarity] ?? RARITY_RGB.Legendary;

    let shakeX = 0;
    let shakeZ = 0;
    let shakeRotZ = 0;
    let levitateY = 0;

    if (phase === 'shaking') {
      const ramp = Math.min(1, this.shakeTime / 0.85);
      shakeX = Math.sin(this.shakeTime * 46) * 0.09 * (0.4 + ramp * 0.8);
      shakeZ = Math.cos(this.shakeTime * 39) * 0.05 * ramp;
      shakeRotZ = Math.sin(this.shakeTime * 34) * 0.14 * (0.35 + ramp * 0.85);
    } else if (phase === 'levitate') {
      levitateY = 0.22 + Math.sin(t * 3.4) * 0.08;
    } else if (phase === 'reveal') {
      levitateY = 0.08 + Math.sin(t * 2.2) * 0.04;
    } else if (ready) {
      levitateY = Math.sin(t * 2.4) * 0.05;
    }

    const scaleY = 1 + this.squish;
    const scaleXZ = 1 / Math.sqrt(Math.max(0.6, scaleY));

    const root = this.pushMat();
    mat4RotateX(root, root, this.pitch);
    mat4RotateY(root, root, this.yaw);
    mat4Translate(root, root, shakeX, -0.22 + levitateY + this.hop * 0.28, shakeZ);
    mat4RotateZ(root, root, shakeRotZ);
    mat4Scale(root, root, scaleXZ, scaleY, scaleXZ);

    const trimMat: Material = ready || phase !== 'idle' ? MAT_GOLD : MAT_SILVER;
    const bodyMat: Material = ready || phase !== 'idle' ? MAT_CHEST_WOOD : MAT_CHEST_WOOD_DARK;

    // 1. Lower Chest Base Box
    this.drawMesh('box', bodyMat, (m) => {
      mat4Translate(m, m, 0, -0.22, 0);
      mat4Scale(m, m, 0.94, 0.48, 0.64);
    });

    // Metallic rim framing (top lip & bottom skirt)
    this.drawMesh('box', trimMat, (m) => {
      mat4Translate(m, m, 0, 0.18, 0);
      mat4Scale(m, m, 0.98, 0.065, 0.68);
    });
    this.drawMesh('box', trimMat, (m) => {
      mat4Translate(m, m, 0, -0.66, 0);
      mat4Scale(m, m, 0.98, 0.065, 0.68);
    });

    // 4 vertical corner metallic reinforcement straps
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        this.drawMesh('box', trimMat, (m) => {
          mat4Translate(m, m, sx * 0.91, -0.22, sz * 0.61);
          mat4Scale(m, m, 0.085, 0.49, 0.085);
        });
      }
      // Mid-panel brass band strips
      this.drawMesh('box', trimMat, (m) => {
        mat4Translate(m, m, sx * 0.44, -0.22, 0);
        mat4Scale(m, m, 0.065, 0.49, 0.675);
      });
    }

    // Glowing inner treasure bed (visible when lid opens!)
    const glowStrength = Math.max(0.25, this.beamPower * 1.4);
    this.drawMesh('box', {
      color: rarityCol,
      roughness: 0.2,
      metallic: 0.1,
      emissive: [rarityCol[0] * glowStrength, rarityCol[1] * glowStrength, rarityCol[2] * glowStrength],
    }, (m) => {
      mat4Translate(m, m, 0, 0.14, 0);
      mat4Scale(m, m, 0.82, 0.06, 0.52);
    });

    // 2. Sculpted Metallic Gold Mochi Clasp on front center
    const claspGlow = ready || phase !== 'idle' ? 0.22 : 0.0;
    this.drawMesh('box', trimMat, (m) => {
      mat4Translate(m, m, 0, 0.14, 0.69);
      mat4Scale(m, m, 0.20, 0.18, 0.065);
    });
    // Cute cat-ear crown silhouette on lockplate
    for (const side of [-1, 1] as const) {
      this.drawMesh('ear', trimMat, (m) => {
        mat4Translate(m, m, side * 0.11, 0.25, 0.70);
        mat4RotateZ(m, m, -side * 0.22);
        mat4Scale(m, m, 0.18, 0.18, 0.14);
      });
    }
    this.drawMesh('gem', {
      color: rarityCol,
      roughness: 0.1,
      metallic: 0.2,
      emissive: [rarityCol[0] * (claspGlow + this.beamPower * 0.6), rarityCol[1] * (claspGlow + this.beamPower * 0.6), rarityCol[2] * (claspGlow + this.beamPower * 0.6)],
    }, (m) => {
      mat4Translate(m, m, 0, 0.14, 0.76);
      mat4Scale(m, m, 0.095, 0.11, 0.065);
    });

    // 3. Hinged Barrel Lid (pivots cleanly around back edge z = -0.64, y = 0.22)
    const lid = this.pushMat();
    mat4Translate(lid, lid, 0, 0.22, -0.64);
    mat4RotateX(lid, lid, -this.lidAngle);
    mat4Translate(lid, lid, 0, 0, 0.64);

    this.drawMesh('lid', bodyMat, (m) => {
      mat4Scale(m, m, 1.88, 0.92, 1.28);
    });
    // Arched gold bands hugging the barrel lid
    for (const xPos of [-0.88, -0.44, 0.44, 0.88]) {
      this.drawMesh('lid', trimMat, (m) => {
        mat4Translate(m, m, xPos, 0, 0);
        mat4Scale(m, m, 0.12, 0.98, 1.35);
      });
    }
    // Front lip clasp catch on lid
    this.drawMesh('box', trimMat, (m) => {
      mat4Translate(m, m, 0, 0.06, 0.67);
      mat4Scale(m, m, 0.16, 0.08, 0.06);
    });
    this.popMat(); // lid

    // 4. Levitating Rarity Crystal Gem rising from open chest
    if (this.gemLift > 0.04) {
      const gem = this.pushMat();
      const floatY = 0.26 + this.gemLift * 0.92 + Math.sin(t * 4.5) * 0.06;
      mat4Translate(gem, gem, 0, floatY, 0);
      mat4RotateY(gem, gem, t * 2.4);
      mat4RotateZ(gem, gem, Math.sin(t * 2.0) * 0.16);
      const s = 0.22 + this.gemLift * 0.16;
      this.drawMesh('gem', {
        color: rarityCol,
        roughness: 0.08,
        metallic: 0.22,
        emissive: [rarityCol[0] * 0.72, rarityCol[1] * 0.72, rarityCol[2] * 0.72],
      }, (m) => {
        mat4Scale(m, m, s, s * 1.25, s);
      });
      // Orbiting golden halo ring around levitating gem
      this.drawMesh('torusThin', MAT_GOLD, (m) => {
        mat4RotateX(m, m, Math.PI * 0.35 + t * 1.4);
        mat4Scale(m, m, s * 1.45, s * 1.45, s * 1.45);
      });
      this.popMat();
    }

    this.popMat(); // root
  }

  private renderChestBeams(): void {
    const gl = this.gl;
    const cone = this.meshes.beamCone;
    if (!gl || !cone || !this.beamProg) return;

    const rarityCol = RARITY_RGB[this.config.rarity] ?? RARITY_RGB.Legendary;

    gl.useProgram(this.beamProg);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.uniformMatrix4fv(this.beamLocs.viewProj, false, this.viewProjMat);
    gl.uniform3fv(this.beamLocs.beamColor, rarityCol);
    gl.uniform1f(this.beamLocs.time, this.elapsed);

    gl.bindBuffer(gl.ARRAY_BUFFER, cone.posBuf);
    gl.enableVertexAttribArray(this.beamPosAttrib);
    gl.vertexAttribPointer(this.beamPosAttrib, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cone.idxBuf);

    // Outer wide volumetric cone + crisp inner core beam
    for (let layer = 0; layer < 2; layer++) {
      mat4Identity(this.tmpMat);
      mat4RotateX(this.tmpMat, this.tmpMat, this.pitch);
      mat4RotateY(this.tmpMat, this.tmpMat, this.yaw + (layer === 0 ? this.elapsed * 0.45 : -this.elapsed * 0.75));
      const h = layer === 0 ? 2.25 : 1.75;
      const w = layer === 0 ? 0.92 : 0.48;
      mat4Translate(this.tmpMat, this.tmpMat, 0, 0.02 + h * 0.42, 0);
      mat4Scale(this.tmpMat, this.tmpMat, w, h, w);
      gl.uniformMatrix4fv(this.beamLocs.model, false, this.tmpMat);
      gl.uniform1f(this.beamLocs.intensity, this.beamPower * (layer === 0 ? 0.75 : 1.15));
      gl.drawElements(gl.TRIANGLES, cone.count, gl.UNSIGNED_SHORT, 0);
    }

    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
