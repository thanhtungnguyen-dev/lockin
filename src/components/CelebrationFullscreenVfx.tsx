import { memo, useEffect, useRef } from 'react';
import { useIsPresent } from 'motion/react';
import { IGNITION_MS, resolveCelebrationVfxBudget } from '../lib/celebration-vfx';
import type { RankVfxSpec } from '../lib/rank-vfx';
import { capDpr, getVfxEngine, ParticlePool } from '../lib/vfx-engine';
import type { PerformanceProfile, RankEffectIntensity } from '../types';

interface CelebrationFullscreenVfxProps {
  spec: RankVfxSpec;
  intensity: RankEffectIntensity;
  performanceProfile: PerformanceProfile;
  prefersReduced: boolean;
  mode: 'focus' | 'goal' | 'all-done';
  focusMinutes?: number;
}

type Point = { x: number; y: number };
type Edge = Point & { angle: number; length: number; depth: number; glow: CanvasGradient; flame: CanvasGradient };

const TAU = Math.PI * 2;
const MAX_CANVAS_PIXELS = 2_900_000;
const RAINBOW = ['#ff536d', '#ff963d', '#fff174', '#78ffd0', '#57ccff', '#9f8bff', '#ff78ed'];
const METALLIC = ['#ffeac2', '#ffcb71', '#fff6d6', '#f1a747'];
const ELECTRIC = ['#e9fbff', '#5acfff', '#b1f2ff', '#9f95ff'];
const FLAME = ['#ffe084', '#ff952d', '#ffd36b', '#ff5935'];
const RAINBOW_LIGHT = ['#e11d48', '#ea580c', '#ca8a04', '#059669', '#0284c7', '#7c3aed', '#db2777'];
const METALLIC_LIGHT = ['#d97706', '#b45309', '#f59e0b', '#c2410c'];
const ELECTRIC_LIGHT = ['#0284c7', '#2563eb', '#4f46e5', '#0891b2'];
const FLAME_LIGHT = ['#dc2626', '#ea580c', '#d97706', '#e11d48'];

function lightningPoints(a: Point, b: Point, spread: number, depth: number, points: Point[]) {
  if (depth === 0) {
    points.push(b);
    return;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const shift = (Math.random() - 0.5) * spread;
  const middle = { x: (a.x + b.x) / 2 - dy / length * shift, y: (a.y + b.y) / 2 + dx / length * shift };
  lightningPoints(a, middle, spread * 0.63, depth - 1, points);
  lightningPoints(middle, b, spread * 0.63, depth - 1, points);
}

function trace(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
}

export const CelebrationFullscreenVfx = memo(function CelebrationFullscreenVfx({
  spec, intensity, performanceProfile, prefersReduced, mode, focusMinutes,
}: CelebrationFullscreenVfxProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const present = useIsPresent();
  const { kind, strength, particleCount, fpsCap, dprCap } =
    resolveCelebrationVfxBudget(intensity, performanceProfile, prefersReduced, mode, focusMinutes);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !present || kind === 'off') return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const style = spec.style;
    const fire = style === 'blazing-flame' || style === 'solar-inferno';
    const solar = style === 'solar-inferno';
    const electric = style === 'electric-orbit';
    const prism = style === 'prismatic-rainbow';
    const darkPalette = fire ? FLAME : electric ? ELECTRIC : prism ? RAINBOW : METALLIC;
    const lightPalette = fire ? FLAME_LIGHT : electric ? ELECTRIC_LIGHT : prism ? RAINBOW_LIGHT : METALLIC_LIGHT;
    const engine = getVfxEngine();
    // Typed-array pool: emitting never allocates. Burst particles get air drag, embers do not.
    const particles = new ParticlePool(Math.max(8, Math.ceil(particleCount * 1.1)));
    const KIND_BURST = 1;
    let edges: Edge[] = [];
    // Two contiguous spectra let each edge sample one moving rectangle, even across the seam.
    const spectrumWidth = 768;
    const ribbon = prism ? document.createElement('canvas') : null;
    if (ribbon) {
      ribbon.width = spectrumWidth * 2;
      ribbon.height = 96;
      const paint = ribbon.getContext('2d');
      if (paint) {
        for (let x = 0; x < spectrumWidth; x += 3) {
          const hue = x / spectrumWidth * 360;
          const depth = 76 + 18 * Math.sin(x / spectrumWidth * TAU * 5);
          const glow = paint.createLinearGradient(0, 0, 0, depth);
          glow.addColorStop(0, `hsl(${hue} 100% 70% / .66)`);
          glow.addColorStop(.28, `hsl(${hue + 32} 100% 65% / .29)`);
          glow.addColorStop(1, 'transparent');
          paint.fillStyle = glow;
          paint.fillRect(x, 0, 3, 96);
          paint.fillRect(x + spectrumWidth, 0, 3, 96);
        }
      }
    }
    let width = 0;
    let height = 0;
    let perimeter = 0;
    let last = 0;
    let nextDraw = 0;
    let elapsed = 0;
    let spawnRemainder = 0;
    let ignited = false;
    let finished = false;
    let lightning: Point[][] = [];
    let lightningTime = -Infinity;

    const isDarkTheme = () =>
      typeof document === 'undefined'
      || document.documentElement.dataset.theme === 'dark'
      || document.documentElement.dataset.glassPreset === 'dark_glass';

    function makeRadialGlowSprite(stops: [number, string][]): HTMLCanvasElement {
      const sprite = document.createElement('canvas');
      sprite.width = 64;
      sprite.height = 64;
      const gCtx = sprite.getContext('2d');
      if (gCtx) {
        const g = gCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
        for (const [offset, color] of stops) g.addColorStop(offset, color);
        gCtx.fillStyle = g;
        gCtx.fillRect(0, 0, 64, 64);
      }
      return sprite;
    }

    const haloSprite = makeRadialGlowSprite([
      [0, `${spec.secondaryColor}44`],
      [0.45, `${spec.primaryColor}24`],
      [1, '#0000'],
    ]);
    const electricEdgeSprite = electric
      ? makeRadialGlowSprite([
          [0, '#ddf6ffe0'],
          [0.33, '#52bfff75'],
          [1, '#2e71ff00'],
        ])
      : null;

    function resize() {
      const surface = canvas!;
      const context = ctx!;
      const bounds = surface.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const dpr = Math.min(
        capDpr(window.devicePixelRatio || 1, Math.min(dprCap, engine.quality.dprCap)),
        Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, width * height)),
      );
      perimeter = 2 * (width + height);
      surface.width = Math.ceil(width * dpr);
      surface.height = Math.ceil(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const baseDepth = Math.min(width, height) * 0.13;
      edges = [
        { x: 0, y: 0, angle: 0, length: width, depth: baseDepth * (fire ? 0.25 : 1) },
        { x: width, y: 0, angle: Math.PI / 2, length: height, depth: baseDepth * (fire ? 0.76 : 1) },
        { x: width, y: height, angle: Math.PI, length: width, depth: baseDepth * (fire ? 1.52 : 1) },
        { x: 0, y: height, angle: -Math.PI / 2, length: height, depth: baseDepth * (fire ? 0.76 : 1) },
      ].map((edge) => {
        const glow = context.createLinearGradient(0, 0, 0, Math.max(1, edge.depth * 2));
        glow.addColorStop(0, fire ? (solar ? '#ffb538aa' : '#ff5b28a0') : electric ? '#308bff70' : '#fdbe6c64');
        glow.addColorStop(0.35, fire ? '#ef401a46' : electric ? '#574dff32' : '#df8f3c25');
        glow.addColorStop(1, '#0000');
        const flame = context.createLinearGradient(0, 0, 0, Math.max(1, edge.depth * strength));
        flame.addColorStop(0, solar ? '#fff3ae' : '#ffe29a');
        flame.addColorStop(0.16, solar ? '#ffcb52' : '#ffa640');
        flame.addColorStop(0.43, solar ? '#ff972bac' : '#fa632abb');
        flame.addColorStop(0.77, '#ef342751');
        flame.addColorStop(1, '#f73c2000');
        return { ...edge, glow, flame };
      });
      lightningTime = -Infinity;
    }

    function emit(burst: boolean) {
      const i = particles.spawn();
      if (i < 0) return;
      const edge = edges[fire && Math.random() < 0.6 ? 2 : Math.floor(Math.random() * edges.length)];
      const along = Math.random() * edge.length;
      const angle = burst ? Math.random() * TAU : edge.angle + Math.PI / 2;
      const speed = burst ? 240 + Math.random() * Math.hypot(width, height) * 0.47 : 22 + Math.random() * 115;
      const life = burst ? 0.48 + Math.random() * 0.7 : 0.65 + Math.random() * (fire ? 2.4 : 1.3);
      particles.x[i] = burst ? width / 2 : edge.x + Math.cos(edge.angle) * along + Math.cos(angle) * 6;
      particles.y[i] = burst ? height / 2 : edge.y + Math.sin(edge.angle) * along + Math.sin(angle) * 6;
      particles.vx[i] = Math.cos(angle) * speed + (Math.random() - 0.5) * 66;
      particles.vy[i] = burst ? Math.sin(angle) * speed : fire ? -45 - Math.random() * 160 : Math.sin(angle) * speed;
      particles.life[i] = life;
      particles.maxLife[i] = life;
      particles.size[i] = (0.9 + Math.random() * 3.6) * strength;
      particles.spin[i] = Math.random() * TAU;
      particles.color[i] = Math.floor(Math.random() * darkPalette.length);
      particles.kind[i] = burst ? KIND_BURST : 0;
    }

    function drawShockwave(context: CanvasRenderingContext2D) {
      const dark = isDarkTheme();
      const radius = Math.hypot(width, height) / 2;
      context.save();
      context.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      if (kind === 'full' && elapsed < IGNITION_MS * 0.65) {
        const flashP = elapsed / (IGNITION_MS * 0.65);
        const flashR = Math.max(40, radius * (0.28 + flashP * 0.48));
        context.globalAlpha = (1 - flashP) * (dark ? 0.88 : 0.68);
        context.drawImage(haloSprite, width / 2 - flashR, height / 2 - flashR, flashR * 2, flashR * 2);
      }
      const delays = kind === 'full' ? [0, 95, 195] : [0];
      for (const [idx, delay] of delays.entries()) {
        const progress = (elapsed - delay) / (IGNITION_MS - delay);
        if (progress <= 0 || progress >= 1) continue;
        const distance = radius * (1 - (1 - progress) ** 2.1);
        context.beginPath();
        context.arc(width / 2, height / 2, distance, 0, TAU);
        context.strokeStyle = idx === 1 ? spec.secondaryColor : spec.primaryColor;
        context.lineWidth = (kind === 'full' ? 28 : 10) * strength * (1 - progress) + 1;
        context.globalAlpha = (1 - progress) * (kind === 'full' ? (dark ? 0.26 : 0.32) : 0.16);
        context.stroke();
        context.strokeStyle = idx === 2 ? (dark ? '#fff7d6' : spec.primaryColor) : spec.secondaryColor;
        context.lineWidth = (kind === 'full' ? 3.4 : 1.6) * strength;
        context.globalAlpha = (1 - progress) * (kind === 'full' ? (dark ? 0.82 : 0.72) : 0.36);
        context.stroke();
      }
      context.restore();
    }

    function drawEdge(context: CanvasRenderingContext2D, edge: Edge, index: number, t: number) {
      const { length, depth } = edge;
      context.save();
      context.translate(edge.x, edge.y);
      context.rotate(edge.angle);
      if (ribbon) {
        const offset = [0, width, width + height, 2 * width + height][index];
        const phase = (offset / perimeter - t * 52 / 360) % 1;
        const sourceX = ((phase + 1) % 1) * spectrumWidth;
        context.drawImage(ribbon, sourceX, 0, length / perimeter * spectrumWidth, ribbon.height,
          0, 0, length, depth * strength);
      } else {
        context.fillStyle = edge.glow;
        context.fillRect(0, 0, length, depth * 2);
      }

      if (fire) {
        context.fillStyle = edge.flame;
        const spacing = Math.max(25, depth * 0.29);
        const alpha = context.globalAlpha;
        // Overlap tongues with staggered heights and different sway in each layer.
        for (let layer = 0; layer < 2; layer++) {
          context.globalAlpha = alpha * (layer === 0 ? 0.87 : 0.74);
          context.beginPath();
          for (let i = 0; i <= Math.ceil(length / spacing); i++) {
            const phase = i * 2.37 + index * 1.82 + layer * 1.6;
            const x = (i + 0.45 * layer) * spacing;
            const sway = spacing * (0.23 + 0.62 * Math.sin(t * 4.6 + phase));
            const span = spacing * (0.64 + 0.14 * Math.sin(phase + 2.4));
            const peak = depth * strength * (layer === 0 ? 0.94 : 0.66) *
              (0.52 + 0.28 * Math.sin(t * 3.9 + phase) + 0.16 * Math.cos(t * 6.8 - phase));
            context.moveTo(x - span, 0);
            context.bezierCurveTo(x - span, peak * 0.39, x + sway - span * 0.17, peak * 0.66, x + sway, peak);
            context.bezierCurveTo(x + sway + span * 0.41, peak * 0.69, x + span, peak * 0.28, x + span, 0);
            context.closePath();
          }
          context.fill();
        }
      }
      context.restore();
    }

    function drawElectric(context: CanvasRenderingContext2D, t: number) {
      if (elapsed - lightningTime > 67) {
        lightningTime = elapsed;
        lightning = [];
        const inset = 9;
        const run = Math.min(320, perimeter * 0.16);
        const head = (t * 610) % perimeter;
        for (let orbit = 0; orbit < 2; orbit++) {
          const start = (head + orbit * perimeter * 0.5) % perimeter;
          let offset = 0;
          for (const edge of edges) {
            for (const wrap of [0, perimeter]) {
              const from = Math.max(offset, start - wrap);
              const to = Math.min(offset + edge.length, start + run - wrap);
              if (to <= from) continue;
              const pointAt = (p: number) => ({
                x: edge.x + Math.cos(edge.angle) * (p - offset) - Math.sin(edge.angle) * inset,
                y: edge.y + Math.sin(edge.angle) * (p - offset) + Math.cos(edge.angle) * inset,
              });
              const a = pointAt(from);
              const b = pointAt(to);
              const main = [a];
              lightningPoints(a, b, 23 * strength, 4, main);
              lightning.push(main);
              const fork = main[9];
              const end = {
                x: fork.x + (b.x - a.x) * 0.32 - Math.sin(edge.angle) * 37 * strength,
                y: fork.y + (b.y - a.y) * 0.32 + Math.cos(edge.angle) * 37 * strength,
              };
              const branch = [fork];
              lightningPoints(fork, end, 13, 3, branch);
              lightning.push(branch);
            }
            offset += edge.length;
          }
        }
      }
      context.save();
      context.strokeStyle = '#5bbdff';
      context.lineWidth = 1.2;
      context.strokeRect(8, 8, width - 16, height - 16);
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.beginPath();
      for (const path of lightning) trace(context, path);
      context.strokeStyle = '#276aff65';
      context.lineWidth = 14 * strength;
      context.stroke();
      context.strokeStyle = '#61d8ffd5';
      context.lineWidth = 5 * strength;
      context.stroke();
      context.strokeStyle = '#f1fdff';
      context.lineWidth = 1.4 * strength;
      context.stroke();
      if (electricEdgeSprite) {
        for (const [index, edge] of edges.entries()) {
          const radius = 17 + 12 * (0.5 + 0.5 * Math.sin(t * 5 - index * 1.5));
          context.drawImage(electricEdgeSprite, edge.x - radius * 2, edge.y - radius * 2, radius * 4, radius * 4);
        }
      }
      context.restore();
    }

    function drawMetallic(context: CanvasRenderingContext2D, t: number) {
      const distance = (t * 330) % (width + height + 350) - 175;
      const sweep = context.createLinearGradient(distance - 145, 0, distance + 120, 165);
      sweep.addColorStop(0, '#ed983300');
      sweep.addColorStop(0.42, '#ffb54122');
      sweep.addColorStop(0.52, '#fff3c0ac');
      sweep.addColorStop(0.59, '#fbd68935');
      sweep.addColorStop(1, '#ed983300');
      const rim = Math.min(width, height) * 0.088;
      context.save();
      context.beginPath();
      context.rect(0, 0, width, height);
      context.rect(rim, rim, width - rim * 2, height - rim * 2);
      context.clip('evenodd');
      context.fillStyle = sweep;
      context.fillRect(0, 0, width, height);
      context.restore();
    }

    function drawParticles(context: CanvasRenderingContext2D, dt: number) {
      const dark = isDarkTheme();
      const activePalette = dark ? darkPalette : lightPalette;
      context.save();
      context.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      context.lineCap = 'round';
      const drag = Math.exp(-dt * 1.6);
      const P = particles;
      for (let i = P.count - 1; i >= 0; i--) {
        P.life[i] -= dt;
        if (P.life[i] <= 0) {
          P.kill(i);
          continue;
        }
        if (P.kind[i] === KIND_BURST) {
          // Air drag + flutter: confetti slows down and sways instead of flying off-screen.
          P.vx[i] = P.vx[i] * drag + Math.sin(P.spin[i] + elapsed * 0.006) * 14 * dt;
          P.vy[i] *= drag;
        }
        P.x[i] += P.vx[i] * dt;
        P.y[i] += P.vy[i] * dt;
        if (!fire) P.vy[i] += 20 * dt;
        const x = P.x[i];
        const y = P.y[i];
        const fade = Math.min(1, P.life[i] * 2, (P.maxLife[i] - P.life[i]) * 14);
        // Keep a clear reading area once the ignition is over.
        const distance = Math.max(Math.abs(x / width - 0.5), Math.abs(y / height - 0.5));
        const centerDim = elapsed < IGNITION_MS ? 1 : 0.18 + 0.82 * Math.min(1, distance * 2.8);
        const alpha = fade * centerDim;
        const color = activePalette[P.color[i] % activePalette.length];
        context.fillStyle = color;
        context.strokeStyle = color;
        if (prism || i % 3 === 0) {
          // |sin| on the spin gives a 3D flip (flutter) to every sparkle.
          const size = P.size[i] * (0.75 + Math.abs(Math.sin(P.spin[i] + elapsed * 0.0035)));
          context.globalAlpha = alpha * (dark ? 0.26 : 0.22);
          context.beginPath();
          context.arc(x, y, size * 1.9, 0, TAU);
          context.fill();
          context.globalAlpha = dark ? alpha : Math.min(1, alpha * 1.15);
          context.beginPath();
          context.moveTo(x, y - size * 1.55);
          context.lineTo(x + size * 0.48, y - size * 0.48);
          context.lineTo(x + size * 1.55, y);
          context.lineTo(x + size * 0.48, y + size * 0.48);
          context.lineTo(x, y + size * 1.55);
          context.lineTo(x - size * 0.48, y + size * 0.48);
          context.lineTo(x - size * 1.55, y);
          context.lineTo(x - size * 0.48, y - size * 0.48);
          context.closePath();
          context.fill();
        } else {
          context.globalAlpha = alpha * (dark ? 0.72 : 0.85);
          context.beginPath();
          context.moveTo(x, y);
          context.lineTo(x - P.vx[i] * 0.048, y - P.vy[i] * 0.048);
          context.lineWidth = Math.max(1.25, P.size[i] * 0.75);
          context.stroke();
          context.globalAlpha = alpha * (dark ? 0.28 : 0.22);
          context.beginPath();
          context.arc(x, y, P.size[i] * 1.9, 0, TAU);
          context.fill();
          context.globalAlpha = dark ? alpha : Math.min(1, alpha * 1.15);
          context.beginPath();
          context.arc(x, y, P.size[i] * 0.88, 0, TAU);
          context.fill();
        }
      }
      context.restore();
    }

    let unsubscribe: (() => void) | null = null;
    let budgetCount = particleCount;

    function tick(now: number, quality: { particleScale: number }) {
      const context = ctx!;
      if (finished) return;
      const step = last ? now - last : 0;
      if (now < nextDraw - 2) return;
      last = now;
      const interval = 1000 / fpsCap;
      nextDraw = Math.max(now - interval, nextDraw || now) + interval;
      const delta = Math.min(step, 50);
      elapsed += step;
      context.clearRect(0, 0, width, height);
      budgetCount = Math.max(12, Math.round(particleCount * quality.particleScale));

      if (kind === 'shockwave' && elapsed >= IGNITION_MS) {
        finished = true;
        unsubscribe?.();
        unsubscribe = null;
        return;
      }
      if (width < 20 || height < 20) return;
      if (kind === 'full') {
        if (!ignited) {
          ignited = true;
          for (let i = 0; i < budgetCount; i++) emit(true);
        }
        const t = elapsed / 1000;
        const aura = Math.max(0, Math.min(1, (elapsed - IGNITION_MS) / 340));
        if (aura > 0) {
          spawnRemainder += delta / 1000 * budgetCount * 0.62;
          const count = Math.floor(spawnRemainder);
          spawnRemainder -= count;
          for (let i = 0; i < count && particles.count < budgetCount; i++) emit(false);
          context.globalAlpha = aura * Math.min(1, 0.82 * strength);
          edges.forEach((edge, index) => drawEdge(context, edge, index, t));
          if (electric) drawElectric(context, t);
          if (!fire && !electric && !prism) drawMetallic(context, t);
        }
        drawParticles(context, delta / 1000);
        engine.reportParticles(particles.count);
      }
      if (elapsed < IGNITION_MS) drawShockwave(context);
    }

    resize();
    // Shared loop at 'celebration' priority (highest): never starved by background effects.
    unsubscribe = engine.subscribe('celebration', (f) => tick(f.now, f.quality));
    window.addEventListener('resize', resize);
    return () => {
      unsubscribe?.();
      window.removeEventListener('resize', resize);
    };
  }, [spec, present, kind, strength, particleCount, fpsCap, dprCap]);

  if (kind === 'off') return null;
  return (
    <canvas ref={ref} className="celebration-fullscreen-vfx" aria-hidden="true"
      data-testid="celebration-fullscreen-vfx" data-vfx={spec.style} data-budget={kind} />
  );
});
