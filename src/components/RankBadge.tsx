import { useId, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getRankVfxSpec, resolveRankVfxBudget } from '../lib/rank-vfx';
import { MOTION_EASE } from '../motion';
import type { PerformanceProfile, RankEffectIntensity, RankId } from '../types';
import { RankVfxCanvas } from './RankVfxCanvas';

export interface RankBadgeProps {
  rankId: RankId;
  size?: number;
  intensity?: RankEffectIntensity;
  performanceProfile?: PerformanceProfile;
  locked?: boolean;
  compact?: boolean;
  interactive?: boolean;
  burst?: boolean;
  className?: string;
}

function renderTierArtwork(rankId: RankId, uid: string) {
  const gA = `${uid}-a`;
  const gB = `${uid}-b`;
  const gC = `${uid}-c`;

  switch (rankId) {
    case 'rookie':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d6cfc7" />
              <stop offset="100%" stopColor="#8c7a6b" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5f1ec" />
              <stop offset="100%" stopColor="#b8ada3" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="25" fill={`url(#${gA})`} stroke="#e7e1da" strokeWidth="2" />
          <circle cx="32" cy="32" r="19" fill="none" stroke="#f7f4f0" strokeOpacity="0.45" strokeWidth="1.2" />
          <path d="M25 29v-3.5a7 7 0 0 1 14 0V29" fill="none" stroke={`url(#${gB})`} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="22" y="29" width="20" height="14" rx="4" fill={`url(#${gB})`} />
          <circle cx="32" cy="36" r="2.3" fill="#6b5d52" />
        </>
      );

    case 'spark':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="100%" stopColor="#fcd34d" />
            </linearGradient>
          </defs>
          <polygon points="32,5 56,32 32,59 8,32" fill={`url(#${gA})`} stroke="#fef3c7" strokeWidth="2" />
          <polygon points="32,12 49,32 32,52 15,32" fill="none" stroke="#fffbeb" strokeOpacity="0.5" strokeWidth="1.2" />
          <path d="M32 18l3.5 10.5L46 32l-10.5 3.5L32 46l-3.5-10.5L18 32l10.5-3.5Z" fill={`url(#${gB})`} />
          <circle cx="48" cy="15" r="2.2" fill="#fef3c7" />
          <circle cx="16" cy="49" r="1.8" fill="#fde68a" />
        </>
      );

    case 'grinder':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fdba74" />
              <stop offset="50%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffedd5" />
              <stop offset="100%" stopColor="#fb923c" />
            </linearGradient>
          </defs>
          <polygon
            points="32,5 54,17 54,47 32,59 10,47 10,17"
            fill={`url(#${gA})`}
            stroke="#fed7aa"
            strokeWidth="2"
          />
          <circle cx="32" cy="32" r="14" fill="none" stroke={`url(#${gB})`} strokeWidth="3.5" strokeDasharray="5 3" />
          <polygon points="32,22 41,27 41,37 32,42 23,37 23,27" fill={`url(#${gB})`} />
          <circle cx="32" cy="32" r="3.5" fill="#7c2d12" />
        </>
      );

    case 'locked_in':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="55%" stopColor="#059669" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ecfdf5" />
              <stop offset="100%" stopColor="#6ee7b7" />
            </linearGradient>
          </defs>
          <polygon
            points="21,7 43,7 57,21 57,43 43,57 21,57 7,43 7,21"
            fill={`url(#${gA})`}
            stroke="#a7f3d0"
            strokeWidth="2"
          />
          <circle cx="32" cy="32" r="14" fill="none" stroke={`url(#${gB})`} strokeWidth="2.4" />
          <path d="M32 13v6M32 45v6M13 32h6M45 32h6" stroke="#ecfdf5" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="32" r="5" fill={`url(#${gB})`} />
        </>
      );

    case 'iron_will':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          <path d="M12 12l20-6 20 6v21c0 13-8.5 21.5-20 26-11.5-4.5-20-13-20-26V12Z" fill={`url(#${gA})`} stroke="#e2e8f0" strokeWidth="2" />
          <path d="M19 23l13 9 13-9" fill="none" stroke={`url(#${gB})`} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19 34l13 9 13-9" fill="none" stroke="#f1f5f9" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );

    case 'flow':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#7dd3fc" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="25" fill={`url(#${gA})`} stroke="#bae6fd" strokeWidth="2" />
          <path d="M14 27c5-7 13-7 18 0s13 7 18 0" fill="none" stroke={`url(#${gB})`} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M14 37c5-7 13-7 18 0s13 7 18 0" fill="none" stroke="#f0f9ff" strokeWidth="2.8" strokeLinecap="round" />
        </>
      );

    case 'deep_focus':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
            <radialGradient id={gB} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#eff6ff" />
              <stop offset="100%" stopColor="#93c5fd" />
            </radialGradient>
          </defs>
          <polygon points="32,5 56,22 47,53 17,53 8,22" fill={`url(#${gA})`} stroke="#bfdbfe" strokeWidth="2" />
          <circle cx="32" cy="32" r="13" fill="none" stroke="#dbeafe" strokeWidth="2" />
          <circle cx="32" cy="32" r="7" fill={`url(#${gB})`} />
          <circle cx="32" cy="32" r="2.6" fill="#1e3a8a" />
        </>
      );

    case 'elite':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a5b4fc" />
              <stop offset="50%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#eef2ff" />
              <stop offset="100%" stopColor="#c7d2fe" />
            </linearGradient>
          </defs>
          <polygon points="32,4 58,32 32,60 6,32" fill={`url(#${gA})`} stroke="#e0e7ff" strokeWidth="2" />
          <polygon points="32,13 49,32 32,51 15,32" fill="none" stroke="#c7d2fe" strokeWidth="1.6" />
          <polygon points="32,20 42,32 32,44 22,32" fill={`url(#${gB})`} />
        </>
      );

    case 'ascendant':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c4b5fd" />
              <stop offset="55%" stopColor="#7c3aed" />
              <stop offset="100%" stopColor="#4c1d95" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#faf5ff" />
              <stop offset="100%" stopColor="#ddd6fe" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="26" fill="none" stroke="#ddd6fe" strokeOpacity="0.65" strokeWidth="1.6" />
          <circle cx="32" cy="32" r="22" fill={`url(#${gA})`} stroke="#ede9fe" strokeWidth="1.8" />
          <path d="M13 28c6 0 11 4 15 11-5-1-11-4-15-11Zm38 0c-6 0-11 4-15 11 5-1 11-4 15-11Z" fill={`url(#${gB})`} />
          <polygon points="32,16 37,30 32,45 27,30" fill="#ffffff" />
        </>
      );

    case 'master':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="100%" stopColor="#fcd34d" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="25" fill={`url(#${gA})`} stroke="#fef3c7" strokeWidth="2" />
          <path d="M15 41c-2-7 0-15 5-20M49 41c2-7 0-15-5-20" fill="none" stroke="#fef3c7" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M20 39l3-14 9 7 9-7 3 14H20Z" fill={`url(#${gB})`} />
          <circle cx="32" cy="21" r="2.2" fill="#fffbeb" />
        </>
      );

    case 'grandmaster':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="48%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#fde047" />
            </linearGradient>
          </defs>
          <path d="M10 13l22-7 22 7v20c0 14-9.5 22.5-22 27-12.5-4.5-22-13-22-27V13Z" fill={`url(#${gA})`} stroke="#fef08a" strokeWidth="2" />
          <path d="M32 16c5 6 9 11 9 17a9 9 0 1 1-18 0c0-4 2-7 4-10 1 3 3 4 5 4 0-4 0-8 0-11Z" fill={`url(#${gB})`} />
          <circle cx="20" cy="19" r="1.8" fill="#fef9c3" />
          <circle cx="44" cy="19" r="1.8" fill="#fef9c3" />
        </>
      );

    case 'legend':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="50%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff1f2" />
              <stop offset="100%" stopColor="#fecdd3" />
            </linearGradient>
          </defs>
          <polygon points="32,4 52,18 46,52 32,60 18,52 12,18" fill={`url(#${gA})`} stroke="#ffe4e6" strokeWidth="2" />
          <path d="M16 44c4-11 10-20 16-28 6 8 12 17 16 28-6-4-11-6-16-6s-10 2-16 6Z" fill={`url(#${gB})`} />
          <polygon points="32,24 36,34 32,42 28,34" fill="#be123c" />
        </>
      );

    case 'mythic':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f0abfc" />
              <stop offset="55%" stopColor="#9333ea" />
              <stop offset="100%" stopColor="#3b0764" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fdf4ff" />
              <stop offset="100%" stopColor="#e879f9" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="24" fill={`url(#${gA})`} stroke="#f5d0fe" strokeWidth="2" />
          <ellipse cx="32" cy="32" rx="27" ry="10" transform="rotate(-26 32 32)" fill="none" stroke="#fae8ff" strokeWidth="1.8" />
          <ellipse cx="32" cy="32" rx="27" ry="10" transform="rotate(26 32 32)" fill="none" stroke="#f0abfc" strokeOpacity="0.8" strokeWidth="1.5" />
          <polygon points="32,19 36,28 45,32 36,36 32,45 28,36 19,32 28,28" fill={`url(#${gB})`} />
          <circle cx="15" cy="18" r="2" fill="#fae8ff" />
          <circle cx="49" cy="46" r="2" fill="#fae8ff" />
        </>
      );

    case 'immortal':
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a5f3fc" />
              <stop offset="52%" stopColor="#0891b2" />
              <stop offset="100%" stopColor="#164e63" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ecfeff" />
              <stop offset="100%" stopColor="#67e8f9" />
            </linearGradient>
          </defs>
          <polygon points="32,4 54,18 54,46 32,60 10,46 10,18" fill={`url(#${gA})`} stroke="#cffafe" strokeWidth="2" />
          <polygon points="32,12 46,24 32,52 18,24" fill="none" stroke="#cffafe" strokeWidth="1.6" />
          <path d="M35 16L24 34h8l-3 14 11-18h-8l3-14Z" fill={`url(#${gB})`} />
        </>
      );

    case 'zenith':
    default:
      return (
        <>
          <defs>
            <linearGradient id={gA} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#9d174d" />
            </linearGradient>
            <linearGradient id={gB} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="50%" stopColor="#fde68a" />
              <stop offset="100%" stopColor="#fbcfe8" />
            </linearGradient>
            <linearGradient id={gC} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#f9a8d4" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="27" fill="none" stroke={`url(#${gC})`} strokeWidth="1.8" strokeDasharray="4 3" />
          <circle cx="32" cy="32" r="23" fill={`url(#${gA})`} stroke="#fef9c3" strokeWidth="2" />
          <polygon
            points="32,11 36.5,24 50,21 40,32 50,43 36.5,40 32,53 27.5,40 14,43 24,32 14,21 27.5,24"
            fill={`url(#${gB})`}
          />
          <circle cx="32" cy="32" r="4.5" fill="#fffbeb" />
        </>
      );
  }
}

export function RankBadge({
  rankId,
  size = 48,
  intensity = 'balanced',
  performanceProfile = 'balanced',
  locked = false,
  compact = false,
  interactive = false,
  burst = false,
  className,
}: RankBadgeProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion() ?? false;
  const spec = getRankVfxSpec(rankId);
  const budget = resolveRankVfxBudget(intensity, performanceProfile, prefersReduced);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const canTilt = interactive && !locked && !compact && budget.allow3DTilt;
  const shouldPulse = !locked && !compact && !prefersReduced && intensity === 'enhanced';
  const showVfxLayers = !locked && !compact && budget.enabled;
  const showCanvas = showVfxLayers && size >= 52 && budget.allowCanvas;

  const handlePointerMove = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (!canTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.round(-ny * 22 * 10) / 10,
      ry: Math.round(nx * 22 * 10) / 10,
    });
  };

  const handlePointerLeave = () => {
    if (tilt.rx !== 0 || tilt.ry !== 0) {
      setTilt({ rx: 0, ry: 0 });
    }
  };

  const tiltTransform = canTilt
    ? `perspective(680px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
    : undefined;

  return (
    <motion.span
      className={`rank-badge-wrap${compact ? ' is-compact' : ''}${locked ? ' is-locked' : ''}${interactive ? ' is-interactive' : ''}${className ? ` ${className}` : ''}`}
      data-rank={rankId}
      data-vfx={spec.style}
      data-intensity={intensity}
      data-locked={locked ? 'true' : 'false'}
      style={{ width: size, height: size }}
      onPointerMove={canTilt ? handlePointerMove : undefined}
      onPointerLeave={canTilt ? handlePointerLeave : undefined}
      animate={shouldPulse ? { scale: [1, 1.03, 1] } : undefined}
      transition={
        shouldPulse
          ? { duration: 3.2, repeat: Infinity, ease: MOTION_EASE }
          : undefined
      }
    >
      {showVfxLayers && (
        <span
          className="rank-vfx-halo"
          data-vfx={spec.style}
          aria-hidden="true"
        />
      )}
      {showCanvas && (
        <RankVfxCanvas
          rankId={rankId}
          size={Math.round(size * 1.38)}
          intensity={intensity}
          performanceProfile={performanceProfile}
          mode={burst ? 'burst' : 'ambient'}
        />
      )}
      <span className="rank-emblem-3d" style={tiltTransform ? { transform: tiltTransform } : undefined}>
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="rank-badge-svg"
        >
          {renderTierArtwork(rankId, uid)}
        </svg>
        {showVfxLayers && <span className="rank-sheen-layer" aria-hidden="true" />}
      </span>
    </motion.span>
  );
}
