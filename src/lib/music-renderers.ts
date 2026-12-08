/**
 * Canvas 2D renderers for the music-reactive background. Shared by the full-screen layer
 * and the small live preview in Settings. Every renderer pre-renders its sprites once per
 * palette / size change and draws with drawImage + globalAlpha in the hot path.
 */
import type { MusicFrame, MusicPalette } from './music-analysis';
import { smoothAR } from './music-analysis';
import { interleavedGradientNoise, simplex2 } from './noise';
import { ParticlePool, type QualityLevel } from './vfx-engine';
import type { MusicVfxMode } from '../types';

function isDarkSurface(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.dataset.theme === 'dark'
    || document.documentElement.dataset.glassPreset === 'dark_glass';
}

export interface RenderInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  t: number;
  dt: number;
  frame: MusicFrame;
  palette: MusicPalette;
  quality: QualityLevel;
  /** Overall intensity multiplier (tier x user intensity), ~0.3..1.3. */
  intensity: number;
  /** Opacity multiplier, used for cross-fades. */
  alpha: number;
}

export interface MusicRenderer {
  /** Returns the number of particles / sprites drawn (for the debug HUD). */
  draw(input: RenderInput): number;
  dispose?(): void;
}

type Canvas2D = HTMLCanvasElement | OffscreenCanvas;

function makeCanvas(w: number, h: number): Canvas2D {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

function ctx2d(c: Canvas2D): CanvasRenderingContext2D | null {
  return c.getContext('2d') as CanvasRenderingContext2D | null;
}

let grainTile: Canvas2D | null = null;

/** 64x64 blue-noise-like grain tile used to dither gradients (kills banding). */
export function getGrainTile(): Canvas2D | null {
  if (grainTile) return grainTile;
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null;
  const c = makeCanvas(64, 64);
  const g = ctx2d(c);
  if (!g) return null;
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const v = Math.round(interleavedGradientNoise(x, y) * 255);
      const i = (y * 64 + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

function dither(input: RenderInput, amount: number) {
  const tile = getGrainTile();
  if (!tile) return;
  const { ctx, width, height } = input;
  const pattern = ctx.createPattern(tile as CanvasImageSource, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = amount;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

// --------------------------------------------------------------------------------------------
// Aurora — layered simplex ribbons rendered at low resolution and upscaled (free soft blur).
// --------------------------------------------------------------------------------------------

function createAurora(): MusicRenderer {
  let low: Canvas2D | null = null;
  let lctx: CanvasRenderingContext2D | null = null;
  let lw = 0;
  let lh = 0;
  let breath = 0;
  return {
    draw(input) {
      const { ctx, width, height, t, frame, palette, quality, intensity, alpha } = input;
      const down = quality.level >= 2 ? 8 : 6;
      const w = Math.max(16, Math.ceil(width / down));
      const h = Math.max(16, Math.ceil(height / down));
      if (!low || w !== lw || h !== lh) {
        low = makeCanvas(w, h);
        lctx = ctx2d(low);
        lw = w;
        lh = h;
      }
      if (!lctx) return 0;
      const g = lctx;
      g.clearRect(0, 0, w, h);
      const dark = isDarkSurface();
      g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      breath = smoothAR(breath, frame.bass, input.dt, 80, 380);
      const scale = 1 + Math.min(0.03, breath * 0.03); // bass breathing 1-3%
      const lift = frame.lift;
      const curtain = h * (0.34 + lift * 0.16) * scale;
      const steps = 28;
      const drift = t * 0.045;
      for (let layer = 0; layer < 4; layer++) {
        const colour = palette[layer % 4];
        const baseY = h * (0.2 + layer * 0.14);
        const amp = h * (0.08 + layer * 0.02) * (1 + frame.mid * 0.4);
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = (s / steps) * w;
          const n = simplex2(s * 0.16 + layer * 7.3, drift + layer * 1.9);
          const y = baseY + n * amp;
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        for (let s = steps; s >= 0; s--) {
          const x = (s / steps) * w;
          const n = simplex2(s * 0.12 + layer * 3.1 + 40, drift * 1.3 + layer);
          const thick = curtain * (0.55 + 0.45 * (0.5 + 0.5 * n));
          const y = baseY + simplex2(s * 0.16 + layer * 7.3, drift + layer * 1.9) * amp + thick;
          g.lineTo(x, y);
        }
        g.closePath();
        g.fillStyle = colour;
        g.globalAlpha = (0.16 + frame.glow * 0.16 + lift * 0.08) * Math.min(1.15, intensity);
        g.fill();
      }
      // Soft colour pools underneath the ribbons.
      for (let i = 0; i < 3; i++) {
        const cx = w * (0.25 + i * 0.25 + 0.08 * simplex2(i * 5.1, t * 0.03));
        const cy = h * (0.55 + 0.12 * simplex2(i * 2.7 + 9, t * 0.025));
        const r = Math.max(w, h) * (0.22 + lift * 0.06) * scale;
        g.globalAlpha = (0.1 + frame.glow * 0.1) * intensity;
        g.fillStyle = palette[(i + 1) % 4];
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;

      ctx.save();
      ctx.globalAlpha = Math.min(0.85, 0.75 * alpha * frame.awake + 0.1);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const ox = (width * (scale - 1)) / 2;
      const oy = (height * (scale - 1)) / 2;
      ctx.drawImage(low as CanvasImageSource, -ox, -oy, width * scale, height * scale);
      ctx.restore();
      dither(input, 0.045);
      return 4;
    },
  };
}

// --------------------------------------------------------------------------------------------
// Silk Wave — three additive Bezier waves with glow + 1.5 px core, beat ripples.
// --------------------------------------------------------------------------------------------

function createSilk(): MusicRenderer {
  const ripples = new ParticlePool(6);
  const xs = new Float32Array(13);
  const ys = new Float32Array(13);
  let cooldown = 0;
  return {
    draw(input) {
      const { ctx, width, height, t, dt, frame, palette, quality, intensity, alpha } = input;
      const a = alpha * frame.awake * (isDarkSurface() ? 1 : 0.78);
      ctx.save();
      ctx.globalCompositeOperation = isDarkSurface() ? 'lighter' : 'source-over';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      cooldown = Math.max(0, cooldown - dt);
      if (frame.pulse > 0.75 && cooldown === 0 && frame.awake > 0.5) {
        cooldown = 0.45;
        const i = ripples.spawn();
        if (i >= 0) {
          ripples.x[i] = width * (0.3 + 0.4 * (0.5 + 0.5 * simplex2(t, 3)));
          ripples.y[i] = height * (0.72 + 0.06 * simplex2(t, 9));
          ripples.size[i] = 12;
          ripples.life[i] = 1;
          ripples.color[i] = ripples.count % 4;
        }
      }
      for (let i = ripples.count - 1; i >= 0; i--) {
        ripples.size[i] += dt * (140 + frame.bass * 120);
        ripples.life[i] -= dt * 0.85;
        if (ripples.life[i] <= 0) {
          ripples.kill(i);
          continue;
        }
        ctx.beginPath();
        ctx.ellipse(ripples.x[i], ripples.y[i], ripples.size[i], ripples.size[i] * 0.32, 0, 0, Math.PI * 2);
        ctx.strokeStyle = palette[ripples.color[i]];
        ctx.globalAlpha = ripples.life[i] * 0.22 * a;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      const glowW = 10 * quality.blurScale;
      for (let w = 0; w < 3; w++) {
        const baseY = height * (0.7 + w * 0.055);
        const amp = height * (0.035 + frame.mid * 0.07 * intensity) * (1 - w * 0.18);
        const shimmer = frame.treble * 3;
        const n = xs.length;
        for (let k = 0; k < n; k++) {
          const u = k / (n - 1);
          xs[k] = u * width;
          ys[k] =
            baseY +
            simplex2(u * 2.2 + w * 4.1, t * (0.18 + w * 0.05)) * amp +
            Math.sin(u * 40 + t * 9 + w) * shimmer;
        }
        ctx.beginPath();
        ctx.moveTo(xs[0], ys[0]);
        for (let k = 1; k < n - 1; k++) {
          const mx = (xs[k] + xs[k + 1]) / 2;
          const my = (ys[k] + ys[k + 1]) / 2;
          ctx.quadraticCurveTo(xs[k], ys[k], mx, my);
        }
        ctx.lineTo(xs[n - 1], ys[n - 1]);
        ctx.strokeStyle = palette[w % 4];
        ctx.lineWidth = glowW;
        ctx.globalAlpha = (0.08 + frame.glow * 0.08) * a;
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.globalAlpha = (0.16 + frame.glow * 0.12) * a;
        ctx.stroke();
        ctx.strokeStyle = '#fffaf0';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = (0.5 + frame.treble * 0.25) * a;
        ctx.stroke();
      }
      ctx.restore();
      return 3 + ripples.count;
    },
  };
}

// --------------------------------------------------------------------------------------------
// Bokeh — depth-sorted discs with hexagonal aperture highlights, treble twinkle, beat bloom.
// --------------------------------------------------------------------------------------------

function renderBokehSprite(colour: string, soft: number): Canvas2D {
  const size = 96;
  const c = makeCanvas(size, size);
  const g = ctx2d(c);
  if (!g) return c;
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, colour);
  grad.addColorStop(Math.max(0.2, 0.78 - soft * 0.5), colour);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.55;
  g.fillStyle = grad;
  g.beginPath();
  g.arc(r, r, r, 0, Math.PI * 2);
  g.fill();
  // Hexagonal aperture ring (lens blades)
  g.globalAlpha = 0.32 * (1 - soft * 0.6);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath();
  for (let k = 0; k <= 6; k++) {
    const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const x = r + Math.cos(ang) * r * 0.74;
    const y = r + Math.sin(ang) * r * 0.74;
    if (k === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.globalAlpha = 0.5 * (1 - soft * 0.7);
  g.fillStyle = '#fffbee';
  g.beginPath();
  g.arc(r * 0.72, r * 0.7, r * 0.12, 0, Math.PI * 2);
  g.fill();
  return c;
}

function createBokeh(): MusicRenderer {
  const N = 56;
  const pool = new ParticlePool(N);
  let sprites: Canvas2D[] = [];
  let spritePalette: MusicPalette | null = null;
  let bloom = 0;
  let seeded = false;
  const seed = () => {
    pool.clear();
    for (let i = 0; i < N; i++) {
      const p = pool.spawn();
      const depth = i / (N - 1); // sorted far -> near
      pool.x[p] = (i * 0.618) % 1;
      pool.y[p] = (i * 0.377 + 0.13) % 1;
      pool.size[p] = depth;
      pool.vy[p] = 0.006 + depth * 0.02;
      pool.vx[p] = (((i * 0.731) % 1) - 0.5) * 0.006;
      pool.seed[p] = (i * 2.399) % (Math.PI * 2);
      pool.color[p] = i % 4;
    }
    seeded = true;
  };
  return {
    draw(input) {
      const { ctx, width, height, t, dt, frame, palette, quality, intensity, alpha } = input;
      if (!seeded) seed();
      if (palette !== spritePalette) {
        spritePalette = palette;
        sprites = [];
        for (let c = 0; c < 4; c++) {
          for (let s = 0; s < 3; s++) sprites.push(renderBokehSprite(palette[c], s / 2));
        }
      }
      bloom = smoothAR(bloom, frame.pulse, dt, 30, 120);
      const active = Math.max(10, Math.round(N * quality.particleScale * Math.min(1, intensity + 0.2)));
      const a = alpha * frame.awake * (isDarkSurface() ? 1 : 0.78);
      ctx.save();
      ctx.globalCompositeOperation = isDarkSurface() ? 'lighter' : 'source-over';
      // Pool order is far -> near: draw in order so near discs sit on top.
      for (let i = 0; i < active; i++) {
        const depth = pool.size[i];
        pool.y[i] -= pool.vy[i] * dt * (0.6 + frame.mid * 0.8);
        pool.x[i] += pool.vx[i] * dt;
        if (pool.y[i] < -0.1) pool.y[i] = 1.1;
        if (pool.x[i] < -0.1) pool.x[i] = 1.1;
        if (pool.x[i] > 1.1) pool.x[i] = -0.1;
        const softIdx = depth < 0.33 ? 2 : depth < 0.66 ? 1 : 0;
        const sprite = sprites[pool.color[i] * 3 + softIdx];
        const r = (10 + depth * 34) * (1 + bloom * 0.06);
        const twinkle = 0.78 + 0.22 * Math.sin(t * (2 + depth * 3) + pool.seed[i]) * (0.3 + frame.treble);
        ctx.globalAlpha = Math.min(0.9, (0.22 + depth * 0.32 + bloom * 0.12) * twinkle * a);
        ctx.drawImage(sprite as CanvasImageSource, pool.x[i] * width - r, pool.y[i] * height - r, r * 2, r * 2);
      }
      ctx.restore();
      return active;
    },
  };
}

// --------------------------------------------------------------------------------------------
// Raindrop — refraction-style drops on glass that grow, slide with gravity and merge.
// --------------------------------------------------------------------------------------------

function renderDropSprite(tint: string): Canvas2D {
  const size = 64;
  const c = makeCanvas(size, size);
  const g = ctx2d(c);
  if (!g) return c;
  const r = size / 2 - 2;
  // Body: mostly transparent with a tinted lower half (light refracted through the drop).
  const body = g.createRadialGradient(size / 2, size / 2 + r * 0.35, r * 0.1, size / 2, size / 2, r);
  body.addColorStop(0, 'rgba(255,255,255,0.10)');
  body.addColorStop(0.7, tint);
  body.addColorStop(1, 'rgba(10,14,30,0.55)');
  g.globalAlpha = 0.5;
  g.fillStyle = body;
  g.beginPath();
  g.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  g.fill();
  // Dark rim at the bottom edge
  g.globalAlpha = 0.35;
  g.strokeStyle = 'rgba(8,10,24,0.9)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.arc(size / 2, size / 2, r - 1, Math.PI * 0.1, Math.PI * 0.9);
  g.stroke();
  // Specular highlight top-left
  g.globalAlpha = 0.85;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(size / 2 - r * 0.34, size / 2 - r * 0.4, r * 0.24, r * 0.15, -0.6, 0, Math.PI * 2);
  g.fill();
  return c;
}

const DROP_STATIC = 0;
const DROP_SLIDING = 1;

function createRaindrops(): MusicRenderer {
  const CAP = 90;
  const pool = new ParticlePool(CAP);
  let sprites: Canvas2D[] = [];
  let spritePalette: MusicPalette | null = null;
  let spawnAcc = 0;
  let lastPulse = 0;
  let rnd = 12345;
  const rand = () => {
    rnd = (rnd * 1664525 + 1013904223) >>> 0;
    return rnd / 4294967296;
  };
  const spawn = (width: number, height: number, r: number) => {
    const i = pool.spawn();
    if (i < 0) return;
    pool.x[i] = rand() * width;
    pool.y[i] = rand() * height * 0.92;
    pool.size[i] = r;
    pool.vy[i] = 0;
    pool.vx[i] = 0;
    pool.kind[i] = DROP_STATIC;
    pool.life[i] = 6 + rand() * 10;
    pool.color[i] = Math.floor(rand() * 4);
    pool.seed[i] = rand() * 6.28;
  };
  return {
    draw(input) {
      const { ctx, width, height, t, dt, frame, palette, quality, intensity, alpha } = input;
      if (palette !== spritePalette) {
        spritePalette = palette;
        sprites = palette.map(renderDropSprite);
      }
      const cap = Math.max(16, Math.round(CAP * quality.particleScale * Math.min(1, intensity + 0.2)));
      spawnAcc += dt * (5 + frame.mid * 6);
      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        if (pool.count < cap) spawn(width, height, 1.5 + rand() * 3.5);
      }
      // A beat adds a couple of fresh drops, never a burst.
      if (frame.pulse > 0.8 && lastPulse <= 0.8 && pool.count < cap - 2) {
        spawn(width, height, 3 + rand() * 3);
        spawn(width, height, 2 + rand() * 2);
      }
      lastPulse = frame.pulse;

      // Physics
      for (let i = pool.count - 1; i >= 0; i--) {
        pool.life[i] -= dt;
        if (pool.kind[i] === DROP_STATIC) {
          pool.size[i] += dt * 0.08;
          if (pool.size[i] > 5.2) pool.kind[i] = DROP_SLIDING;
        } else {
          pool.vy[i] = Math.min(260, pool.vy[i] + dt * (90 + pool.size[i] * 18));
          pool.y[i] += pool.vy[i] * dt;
          pool.x[i] += Math.sin(t * 3 + pool.seed[i]) * dt * 6;
          // Leave a tiny trail droplet now and then.
          if (rand() < dt * 3 && pool.count < cap) {
            const j = pool.spawn();
            if (j >= 0) {
              pool.x[j] = pool.x[i];
              pool.y[j] = pool.y[i] - pool.size[i] * 1.6;
              pool.size[j] = Math.max(0.8, pool.size[i] * 0.28);
              pool.kind[j] = DROP_STATIC;
              pool.life[j] = 2 + rand() * 3;
              pool.vy[j] = 0;
              pool.color[j] = pool.color[i];
              pool.seed[j] = pool.seed[i];
            }
          }
          // Merge with static drops in the path.
          for (let j = pool.count - 1; j >= 0; j--) {
            if (j === i || pool.kind[j] !== DROP_STATIC) continue;
            const dx = pool.x[j] - pool.x[i];
            const dy = pool.y[j] - pool.y[i];
            const rr = pool.size[i] + pool.size[j];
            if (dx * dx + dy * dy < rr * rr) {
              pool.size[i] = Math.min(9, Math.hypot(pool.size[i], pool.size[j]));
              pool.vy[i] *= 0.82;
              pool.kill(j);
              if (j < i) i -= 1;
            }
          }
        }
        if (pool.life[i] <= 0 || pool.y[i] > height + 20) pool.kill(i);
      }

      const a = alpha * (0.45 + 0.55 * frame.awake);
      ctx.save();
      for (let i = 0; i < pool.count; i++) {
        const r = pool.size[i];
        const fade = Math.min(1, pool.life[i] * 1.5);
        ctx.globalAlpha = Math.min(0.95, (0.55 + frame.treble * 0.25) * fade * a);
        const sx = pool.kind[i] === DROP_SLIDING ? r * 0.92 : r;
        const sy = pool.kind[i] === DROP_SLIDING ? r * 1.18 : r;
        ctx.drawImage(sprites[pool.color[i]] as CanvasImageSource, pool.x[i] - sx, pool.y[i] - sy, sx * 2, sy * 2);
      }
      ctx.restore();
      return pool.count;
    },
  };
}

// --------------------------------------------------------------------------------------------
// Lo-fi CRT — film grain (pre-generated frames), subtle rolling bar. Scanlines + vignette and
// treble-scaled chromatic aberration live in CSS on `.music-crt-overlay`.
// --------------------------------------------------------------------------------------------

function createCrt(): MusicRenderer {
  const frames: Canvas2D[] = [];
  let frameIdx = 0;
  let acc = 0;
  let rnd = 777;
  const build = () => {
    for (let f = 0; f < 4; f++) {
      const c = makeCanvas(128, 128);
      const g = ctx2d(c);
      if (!g) continue;
      const img = g.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        rnd = (rnd * 1664525 + 1013904223) >>> 0;
        const v = rnd >>> 24;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 40;
      }
      g.putImageData(img, 0, 0);
      frames.push(c);
    }
  };
  return {
    draw(input) {
      const { ctx, width, height, t, dt, frame, palette, alpha } = input;
      if (frames.length === 0) build();
      if (frames.length === 0) return 0;
      acc += dt;
      if (acc > 1 / 14) {
        acc = 0;
        frameIdx = (frameIdx + 1) % frames.length;
      }
      const pattern = ctx.createPattern(frames[frameIdx] as CanvasImageSource, 'repeat');
      ctx.save();
      if (pattern) {
        ctx.globalAlpha = 0.16 * alpha * (0.5 + 0.5 * frame.awake);
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
      }
      const barY = ((t * 0.07) % 1.2 - 0.1) * height;
      ctx.globalAlpha = (0.035 + frame.glow * 0.04) * alpha;
      ctx.fillStyle = palette[2];
      ctx.fillRect(0, barY, width, Math.max(18, height * 0.04));
      ctx.restore();
      return 1;
    },
  };
}

// --------------------------------------------------------------------------------------------
// Ultra Mix — aurora base + a cross-fade between two of the other modes, light CRT grain.
// --------------------------------------------------------------------------------------------

const MIX_CYCLE_SEC = 22;
const MIX_FADE_SEC = 4;

/** Weights for the two mixed layers at time t: [indexA, weightA, indexB, weightB]. */
export function ultraMixWeights(t: number, layers: number): [number, number, number, number] {
  const slot = Math.floor(t / MIX_CYCLE_SEC);
  const within = t - slot * MIX_CYCLE_SEC;
  const a = slot % layers;
  const b = (slot + 1) % layers;
  const fadeStart = MIX_CYCLE_SEC - MIX_FADE_SEC;
  if (within < fadeStart) return [a, 1, b, 0];
  const k = (within - fadeStart) / MIX_FADE_SEC;
  const eased = k * k * (3 - 2 * k);
  return [a, 1 - eased, b, eased];
}

function createUltraMix(): MusicRenderer {
  const aurora = createAurora();
  const layers = [createSilk(), createBokeh(), createRaindrops()];
  const crt = createCrt();
  let sub: RenderInput | null = null;
  return {
    draw(input) {
      // One reusable input object: no allocation per frame.
      if (!sub) sub = { ...input };
      else Object.assign(sub, input);
      const base = input.alpha;
      sub.alpha = base * 0.9;
      let n = aurora.draw(sub);
      const w = ultraMixWeights(input.t, layers.length);
      if (w[1] > 0.01) {
        sub.alpha = base * w[1] * 0.85;
        n += layers[w[0]].draw(sub);
      }
      if (w[3] > 0.01) {
        sub.alpha = base * w[3] * 0.85;
        n += layers[w[2]].draw(sub);
      }
      sub.alpha = base * 0.45;
      n += crt.draw(sub);
      return n;
    },
  };
}

export function createMusicRenderer(mode: MusicVfxMode): MusicRenderer | null {
  switch (mode) {
    case 'aurora':
      return createAurora();
    case 'wave':
      return createSilk();
    case 'bokeh':
      return createBokeh();
    case 'raindrop':
      return createRaindrops();
    case 'crt':
      return createCrt();
    case 'cinema':
      return createUltraMix();
    default:
      return null;
  }
}
