import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { getRankVfxSpec, resolveRankVfxBudget } from '../lib/rank-vfx';
import { capDpr, getVfxEngine } from '../lib/vfx-engine';
import type { PerformanceProfile, RankEffectIntensity, RankId } from '../types';

export interface RankVfxCanvasProps {
  rankId: RankId;
  size: number;
  intensity: RankEffectIntensity;
  performanceProfile?: PerformanceProfile;
  mode?: 'ambient' | 'burst';
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  angle: number;
  angularSpeed: number;
  orbitRadius: number;
  orbitTilt: number;
  colorIndex: number;
  kind: 'ember' | 'flame' | 'orbit' | 'burst' | 'prism';
}

function createParticle(
  cx: number,
  cy: number,
  radius: number,
  style: ReturnType<typeof getRankVfxSpec>['style'],
  paletteLen: number,
  mode: 'ambient' | 'burst',
  index: number,
  total: number,
): Particle {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 + Math.random() * 0.6;
  const colorIndex = index % Math.max(1, paletteLen);

  if (mode === 'burst' && index % 2 === 0) {
    const speed = radius * (0.035 + Math.random() * 0.055);
    return {
      x: cx + Math.cos(angle) * radius * 0.18,
      y: cy + Math.sin(angle) * radius * 0.18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2 + Math.random() * 3.5,
      alpha: 0.95,
      life: 0,
      maxLife: 45 + Math.random() * 35,
      angle,
      angularSpeed: (Math.random() - 0.5) * 0.08,
      orbitRadius: radius * (0.4 + Math.random() * 0.5),
      orbitTilt: 0.55 + Math.random() * 0.35,
      colorIndex,
      kind: 'burst',
    };
  }

  if (style === 'electric-orbit') {
    return {
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      size: 1.8 + Math.random() * 2.2,
      alpha: 0.6 + Math.random() * 0.4,
      life: Math.random() * 100,
      maxLife: 120 + Math.random() * 80,
      angle,
      angularSpeed: (index % 2 === 0 ? 1 : -1) * (0.018 + Math.random() * 0.022),
      orbitRadius: radius * (0.58 + (index % 3) * 0.13),
      orbitTilt: index % 2 === 0 ? 0.48 : -0.52,
      colorIndex,
      kind: 'orbit',
    };
  }

  if (style === 'blazing-flame' || style === 'solar-inferno') {
    const spread = (Math.random() - 0.5) * radius * 0.9;
    return {
      x: cx + spread,
      y: cy + radius * (0.25 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.7 + Math.random() * (style === 'solar-inferno' ? 1.5 : 1.15)),
      size: (style === 'solar-inferno' ? 3.5 : 2.6) + Math.random() * 4.2,
      alpha: 0.75 + Math.random() * 0.25,
      life: Math.random() * 40,
      maxLife: 42 + Math.random() * 38,
      angle: Math.random() * Math.PI * 2,
      angularSpeed: (Math.random() - 0.5) * 0.05,
      orbitRadius: radius * (0.55 + Math.random() * 0.35),
      orbitTilt: 0.7,
      colorIndex,
      kind: index % 3 === 0 ? 'ember' : 'flame',
    };
  }

  if (style === 'prismatic-rainbow') {
    return {
      x: cx,
      y: cy,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -(0.45 + Math.random() * 0.9),
      size: 2.2 + Math.random() * 3.4,
      alpha: 0.7 + Math.random() * 0.3,
      life: Math.random() * 60,
      maxLife: 60 + Math.random() * 50,
      angle,
      angularSpeed: (index % 2 === 0 ? 1 : -1) * (0.015 + Math.random() * 0.02),
      orbitRadius: radius * (0.54 + Math.random() * 0.36),
      orbitTilt: index % 2 === 0 ? 0.65 : -0.65,
      colorIndex,
      kind: index % 3 === 0 ? 'flame' : 'prism',
    };
  }

  // metallic-spark
  return {
    x: cx + (Math.random() - 0.5) * radius * 0.9,
    y: cy + radius * (0.2 + Math.random() * 0.45),
    vx: (Math.random() - 0.5) * 0.45,
    vy: -(0.45 + Math.random() * 0.75),
    size: 1.4 + Math.random() * 2.1,
    alpha: 0.6 + Math.random() * 0.35,
    life: Math.random() * 50,
    maxLife: 50 + Math.random() * 45,
    angle,
    angularSpeed: (Math.random() - 0.5) * 0.04,
    orbitRadius: radius * 0.65,
    orbitTilt: 0.8,
    colorIndex,
    kind: 'ember',
  };
}

export function RankVfxCanvas({
  rankId,
  size,
  intensity,
  performanceProfile = 'balanced',
  mode = 'ambient',
  className,
}: RankVfxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReduced = useReducedMotion() ?? false;
  const budget = resolveRankVfxBudget(intensity, performanceProfile, prefersReduced);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !budget.enabled || !budget.allowCanvas || size <= 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = getVfxEngine();
    const isTinyBadge = size <= 40;
    const dpr = capDpr(window.devicePixelRatio || 1, isTinyBadge ? Math.min(1.5, engine.quality.dprCap) : engine.quality.dprCap);
    const pxWidth = Math.max(1, Math.round(size * dpr));
    const pxHeight = Math.max(1, Math.round(size * dpr));
    if (canvas.width !== pxWidth || canvas.height !== pxHeight) {
      canvas.width = pxWidth;
      canvas.height = pxHeight;
    }

    const spec = getRankVfxSpec(rankId);
    const palette = spec.particlePalette;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.44;
    const count = mode === 'burst' ? Math.round(budget.particleCount * 1.65) : budget.particleCount;

    const particles: Particle[] = Array.from({ length: count }, (_, i) =>
      createParticle(cx, cy, radius, spec.style, palette.length, mode, i, count),
    );

    let lastDraw = 0;
    let elapsed = 0;
    const baseMinFrameMs = budget.fpsCap > 0 ? 1000 / budget.fpsCap : 33;
    const minFrameMs = isTinyBadge ? Math.max(baseMinFrameMs, 50) : baseMinFrameMs;
    let visibleCount = count;

    let glowSprite: HTMLCanvasElement | null = null;
    if (spec.style === 'blazing-flame' || spec.style === 'solar-inferno') {
      glowSprite = document.createElement('canvas');
      glowSprite.width = 128;
      glowSprite.height = 128;
      const gCtx = glowSprite.getContext('2d');
      if (gCtx) {
        const isSolar = spec.style === 'solar-inferno';
        const grad = gCtx.createRadialGradient(64, 64, 64 * (isSolar ? 0.12 : 0.14), 64, 64, 64);
        grad.addColorStop(0, isSolar ? 'rgba(255, 251, 235, 0.56)' : 'rgba(255, 247, 237, 0.45)');
        grad.addColorStop(isSolar ? 0.48 : 0.5, spec.glowColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        gCtx.fillStyle = grad;
        gCtx.fillRect(0, 0, 128, 128);
      }
    }

    const drawFrame = (now: number) => {
      if (now - lastDraw < minFrameMs - 1) return;
      const dt = lastDraw === 0 ? 16 : Math.min(48, now - lastDraw);
      lastDraw = now;
      elapsed += dt * 0.001;

      const isDark =
        document.documentElement.dataset.theme === 'dark'
        || document.documentElement.dataset.glassPreset === 'dark_glass';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';

      // Style-specific ambient rings / corona / prismatic aura
      if (spec.style === 'electric-orbit') {
        for (let r = 0; r < 2; r += 1) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((r === 0 ? 0.42 : -0.42) + elapsed * (r === 0 ? 0.48 : -0.38));
          ctx.scale(1, 0.48);
          ctx.beginPath();
          ctx.arc(0, 0, radius * (0.74 + r * 0.12), 0, Math.PI * 2);
          ctx.strokeStyle = r === 0 ? spec.primaryColor : spec.secondaryColor;
          ctx.globalAlpha = 0.58;
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
      } else if (spec.style === 'blazing-flame') {
        if (glowSprite) {
          const pulse = 0.88 + Math.sin(elapsed * 3.4) * 0.14;
          const r = radius * 0.96 * pulse;
          ctx.drawImage(glowSprite, cx - r, cy - r, r * 2, r * 2);
        }
      } else if (spec.style === 'solar-inferno') {
        if (glowSprite) {
          const pulse = 0.88 + Math.sin(elapsed * 3.2) * 0.16;
          const r = radius * 0.98 * pulse;
          ctx.drawImage(glowSprite, cx - r, cy - r, r * 2, r * 2);
        }

        // Solar corona rays
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(elapsed * 0.55);
        for (let ray = 0; ray < 12; ray += 1) {
          const a = (ray / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * radius * 0.38, Math.sin(a) * radius * 0.38);
          ctx.lineTo(Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96);
          ctx.strokeStyle = spec.secondaryColor;
          ctx.globalAlpha = 0.3 + Math.sin(elapsed * 3.5 + ray) * 0.12;
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }
        ctx.restore();
      } else if (spec.style === 'prismatic-rainbow') {
        for (let ring = 0; ring < 2; ring += 1) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(elapsed * (ring === 0 ? 0.65 : -0.45));
          const segCount = palette.length;
          const rDist = ring === 0 ? radius * 0.82 : radius * 0.66;
          for (let s = 0; s < segCount; s += 1) {
            const startA = (s / segCount) * Math.PI * 2;
            const endA = ((s + 1.1) / segCount) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(0, 0, rDist, startA, endA);
            ctx.strokeStyle = palette[s] ?? spec.primaryColor;
            ctx.globalAlpha = ring === 0 ? 0.74 : 0.45;
            ctx.lineWidth = ring === 0 ? 4.0 : 2.2;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Burst shockwave rings
      if (mode === 'burst' && elapsed < 1.35) {
        for (let w = 0; w < 2; w += 1) {
          const t = Math.max(0, (elapsed - w * 0.22) / 1.1);
          if (t <= 0 || t >= 1) continue;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius * (0.22 + t * 0.84), 0, Math.PI * 2);
          ctx.strokeStyle = w === 0 ? spec.secondaryColor : spec.primaryColor;
          ctx.globalAlpha = (1 - t) * 0.76;
          ctx.lineWidth = 4.5 * (1 - t) + 0.8;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Update & draw particles (the governor trims the tail under load)
      for (let i = 0; i < visibleCount; i += 1) {
        const p = particles[i];
        p.life += dt * 0.06;
        const progress = p.life / p.maxLife;

        if (progress >= 1) {
          particles[i] = createParticle(
            cx,
            cy,
            radius,
            spec.style,
            palette.length,
            'ambient',
            i,
            count,
          );
          continue;
        }

        const color = palette[p.colorIndex] ?? spec.primaryColor;
        const fade = Math.sin(Math.min(1, progress) * Math.PI);

        if (p.kind === 'orbit' || p.kind === 'prism') {
          p.angle += p.angularSpeed * (dt / 16);
          const ox = Math.cos(p.angle) * p.orbitRadius;
          const oy = Math.sin(p.angle) * p.orbitRadius * Math.abs(p.orbitTilt);
          const rot = p.orbitTilt >= 0 ? 0.38 : -0.38;
          const rx = cx + ox * Math.cos(rot) - oy * Math.sin(rot);
          const ry = cy + ox * Math.sin(rot) + oy * Math.cos(rot);

          ctx.globalAlpha = p.alpha * (0.55 + fade * 0.45);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(rx, ry, p.size, 0, Math.PI * 2);
          ctx.fill();

          if (p.kind === 'prism' && spec.prismaticFlames && i % 2 === 0) {
            ctx.globalAlpha = 0.24 * fade;
            ctx.beginPath();
            ctx.moveTo(rx - p.size * 0.8, ry);
            ctx.quadraticCurveTo(rx, ry - p.size * 3.4, rx + p.size * 0.8, ry);
            ctx.fill();
          }
          continue;
        }

        // Burst, flame, or ember particle
        p.x += p.vx * (dt / 16);
        p.y += p.vy * (dt / 16);

        if (p.kind === 'flame') {
          p.x += Math.sin(elapsed * 6 + i) * 0.35;
          const flameH = p.size * (2.2 - progress * 0.8);
          const flameW = p.size * (1 - progress * 0.45);
          ctx.globalAlpha = p.alpha * fade * 0.72;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - flameH);
          ctx.quadraticCurveTo(p.x + flameW, p.y - flameH * 0.25, p.x, p.y + flameW * 0.6);
          ctx.quadraticCurveTo(p.x - flameW, p.y - flameH * 0.25, p.x, p.y - flameH);
          ctx.fill();
        } else {
          ctx.globalAlpha = p.alpha * fade;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - progress * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    let isInView = true;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInView = entries[0]?.isIntersecting ?? true;
            },
            { rootMargin: '60px' }
          )
        : null;
    io?.observe(canvas);

    // Shared loop: no own rAF; pauses with the engine (hidden window, Exam mode) or when off-screen.
    const unsubscribe = engine.subscribe('overlay', (f) => {
      if (!isInView) return;
      visibleCount = Math.max(4, Math.round(count * f.quality.particleScale));
      drawFrame(f.now);
      engine.reportParticles(visibleCount);
    });

    return () => {
      io?.disconnect();
      unsubscribe();
    };
  }, [budget.allowCanvas, budget.enabled, budget.fpsCap, budget.particleCount, mode, rankId, size]);

  if (!budget.enabled || !budget.allowCanvas) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      className={className ? `rank-vfx-canvas ${className}` : 'rank-vfx-canvas'}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
