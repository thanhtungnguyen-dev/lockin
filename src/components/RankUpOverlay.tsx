import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { getStrings } from '../lib/i18n';
import type { RankTier } from '../lib/rank';
import { getRankVfxSpec } from '../lib/rank-vfx';
import { MOTION_EASE, MOTION_SPRING, EASING, RANK_UP_TIMELINE } from '../motion';
import type { AppLanguage, PerformanceProfile, RankEffectIntensity } from '../types';
import { RankBadge } from './RankBadge';
import { RankVfxCanvas } from './RankVfxCanvas';

export interface RankUpOverlayProps {
  open: boolean;
  fromRank: RankTier;
  toRank: RankTier;
  intensity: RankEffectIntensity;
  performanceProfile?: PerformanceProfile;
  language: AppLanguage;
  isPreview?: boolean;
  onClose: () => void;
}

export function RankUpOverlay({
  open,
  fromRank,
  toRank,
  intensity,
  performanceProfile = 'balanced',
  language,
  isPreview = false,
  onClose,
}: RankUpOverlayProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const s = getStrings(language);
  const instantMode = prefersReduced || intensity === 'off' || intensity === 'minimal';
  const cardControls = useAnimationControls();
  const [stage, setStage] = useState<'gather' | 'burst' | 'settle'>(
    isPreview ? 'burst' : 'gather',
  );

  useEffect(() => {
    if (!open || instantMode) {
      return;
    }
    const triggerCardRecoil = () => {
      void cardControls.start({
        rotateX: [0, -5.5, 2.8, -1.1, 0],
        y: [0, 8, -3.5, 1.2, 0],
        scale: [1, 0.975, 1.01, 1],
        transition: { duration: 0.46, ease: 'easeOut' },
      });
    };
    if (isPreview) {
      const t0 = window.setTimeout(() => {
        setStage('burst');
        triggerCardRecoil();
      }, 0);
      const t1 = window.setTimeout(() => setStage('settle'), 450);
      return () => {
        window.clearTimeout(t0);
        window.clearTimeout(t1);
      };
    }
    const t0 = window.setTimeout(() => setStage('gather'), 0);
    const t1 = window.setTimeout(() => {
      setStage('burst');
      triggerCardRecoil();
    }, prefersReduced ? 120 : RANK_UP_TIMELINE.buildUp);
    const t2 = window.setTimeout(() => setStage('settle'), prefersReduced ? 240 : RANK_UP_TIMELINE.settle);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, instantMode, isPreview, prefersReduced, cardControls]);

  const activeStage = instantMode ? 'settle' : stage;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const toCopy = s.rank.tiers[toRank.id];
  const fromCopy = s.rank.tiers[fromRank.id];
  const toSpec = getRankVfxSpec(toRank.id);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="rank-up-overlay"
          data-testid="rank-up-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.1 : 0.24, ease: MOTION_EASE }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rank-up-title"
            className="rank-up-card"
            data-vfx={toSpec.style}
            onClick={(e) => e.stopPropagation()}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 8, transition: { duration: 0.18, ease: MOTION_EASE } }
            }
            transition={prefersReduced ? { duration: 0.12 } : MOTION_SPRING}
          >
            <motion.div className="rank-up-recoil-wrap" animate={cardControls}>
            <button
              type="button"
              className="icon-btn rank-up-close"
              onClick={onClose}
              aria-label={s.rank.celebrationDismissBtn}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
              <span className="sr-only">{s.rank.celebrationDismissBtn}</span>
            </button>

            <span className="rank-up-badge-pill">
              <Sparkles size={13} strokeWidth={2.1} aria-hidden="true" />
              <span>{isPreview ? s.rank.previewBtn : s.rank.celebrationBadge}</span>
            </span>

            <div className="rank-up-stage" data-stage={activeStage}>
              {activeStage !== 'gather' && (
                <RankVfxCanvas
                  rankId={toRank.id}
                  size={260}
                  intensity={intensity}
                  performanceProfile={performanceProfile}
                  mode="burst"
                  className="rank-up-vfx-backdrop"
                />
              )}
              <AnimatePresence mode="wait">
                {activeStage === 'gather' ? (
                  <motion.div
                    key={`from-${fromRank.id}`}
                    className="rank-up-charge"
                    initial={{ scale: 1, opacity: 1 }}
                    animate={prefersReduced ? { scale: 1 } : { scale: [1, 0.96, 1.05, 1.08], rotate: [0, -2, 2, 0] }}
                    exit={{ scale: 0.72, opacity: 0 }}
                    transition={prefersReduced
                      ? { duration: 0.12 }
                      : { duration: RANK_UP_TIMELINE.buildUp / 1000, ease: EASING.standard, times: [0, 0.3, 0.75, 1] }}
                  >
                    <RankBadge
                      rankId={fromRank.id}
                      size={96}
                      intensity={intensity}
                      performanceProfile={performanceProfile}
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key={`to-${toRank.id}`}
                    initial={prefersReduced ? { opacity: 0 } : { scale: 1.55, y: -28, rotateX: -24, opacity: 0 }}
                    animate={
                      prefersReduced
                        ? { opacity: 1, scale: 1 }
                        : activeStage === 'burst'
                          ? { scale: [1.55, 0.92, 1.05, 1], y: 0, rotateX: [-24, 6, 0], opacity: 1 }
                          : { scale: 1, y: 0, rotateX: 0, opacity: 1 }
                    }
                    transition={prefersReduced ? { duration: 0.12 } : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <RankBadge
                      rankId={toRank.id}
                      size={124}
                      intensity={intensity}
                      performanceProfile={performanceProfile}
                      interactive
                      burst
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <span className="rank-vfx-pill" data-vfx={toSpec.style}>
              {language === 'en' ? toSpec.badgeEn : toSpec.badgeVi}
            </span>

            <h2 id="rank-up-title" className="rank-up-title">
              {s.rank.celebrationTitle}
            </h2>
            <p className="rank-up-sub">
              {s.rank.celebrationSub(toCopy.title)}
            </p>
            {fromRank.id !== toRank.id && (
              <p className="rank-up-transition tabular-nums">
                {fromCopy.title} → {toCopy.title} ({s.rank.tierThreshold(toRank.minHours)})
              </p>
            )}
            <p className="rank-up-flavor">{toCopy.subtitle}</p>

            <button
              type="button"
              className="btn btn-primary rank-up-dismiss-btn"
              data-testid="rank-up-dismiss"
              onClick={onClose}
              autoFocus
            >
              {s.rank.celebrationDismissBtn}
            </button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
