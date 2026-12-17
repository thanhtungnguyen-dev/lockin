import { memo, useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Coffee, Flame, PiggyBank, ShieldCheck, Sparkles, Target, Timer } from 'lucide-react';
import { animate, AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  formatDuration,
  formatGoal,
  getStrings,
  type AppLanguage,
} from '../lib/i18n';
import { MOTION_EASE, MOTION_SPRING, REWARD_SPRING } from '../motion';
import { getRankVfxSpec, type RankVfxSpec, type RankVfxStyle } from '../lib/rank-vfx';
import type { FocusSessionQuality, PerformanceProfile, RankEffectIntensity, RankId } from '../types';
import { AppLogo } from './AppLogo';
import { CelebrationFullscreenVfx } from './CelebrationFullscreenVfx';
import { SessionSlides } from './RewardMotion';
import type { Rewards } from '../lib/collection';
import { FocusPet } from './FocusPet';
import { RankBadge } from './RankBadge';

export type CelebrationMode = 'all-done' | 'goal' | 'focus';

export interface CelebrationRankSurge {
  rankId: RankId;
  rankTitle: string;
  nextRankTitle?: string;
  prevRatio: number;
  nextRatio: number;
  remainingText: string;
  vfxStyle: RankVfxStyle;
}

interface CelebrationOverlayProps {
  open: boolean;
  mode?: CelebrationMode;
  language?: AppLanguage;
  goalMinutes?: number;
  reviewedToday: number;
  liveFocusSec: number;
  streak: number;
  /** Spoken praise line shown on screen (focus / goal modes). */
  praise?: string;
  /** Minutes of the focus phase just completed (focus mode). */
  focusMinutes?: number;
  /** Break length offered after a completed focus phase (focus mode). */
  breakMinutes?: number;
  /** Focus quality telemetry captured for the completed session. */
  sessionQuality?: FocusSessionQuality | null;
  /** Rank progression surge shown after a focus session completes. */
  rewards?:Rewards; quietRewards?:boolean;
  rankSurge?: CelebrationRankSurge;
  vfxSpec?: RankVfxSpec;
  rankIntensity?: RankEffectIntensity;
  performanceProfile?: PerformanceProfile;
  reduceDecorativeMotion?: boolean;
  /** Visual Effects setting: full-screen celebration canvas on/off. */
  fullscreenVfx?: boolean;
  petEnabled?: boolean;
  /** Starts the offered break (focus mode). */
  onStartBreak?: () => void;
  /** Keeps the earned break in the Leisure bank instead of resting now (focus mode). */
  onBankBreak?: () => void;
  activeLearningMissionTitle?: string;
  onOpenLearning?: () => void;
  onClose: () => void;
}

function AnimatedCount({
  value,
  active,
  reduced,
  formatter,
}: {
  value: number;
  active: boolean;
  reduced: boolean;
  formatter?: (n: number) => string;
}) {
  const [display, setDisplay] = useState(reduced ? value : 0);

  useEffect(() => {
    if (!active || reduced || value <= 0) return;
    const controls = animate(0, value, {
      duration: 0.65,
      ease: MOTION_EASE,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, active, reduced]);

  const shown = reduced || value <= 0 ? value : display;
  return <>{formatter ? formatter(shown) : shown}</>;
}

function CelebrationOverlayImpl({
  open,
  mode = 'all-done',
  language = 'vi',
  goalMinutes = 120,
  reviewedToday,
  liveFocusSec,
  streak,
  praise,
  focusMinutes,
  breakMinutes,
  sessionQuality,
  rewards,quietRewards=false,rankSurge,
  vfxSpec = getRankVfxSpec('rookie'),
  rankIntensity = 'balanced',
  performanceProfile = 'balanced',
  reduceDecorativeMotion = false,
  fullscreenVfx = true,
  petEnabled = false,
  onStartBreak,
  onBankBreak,
  activeLearningMissionTitle,
  onOpenLearning,
  onClose,
}: CelebrationOverlayProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const s = getStrings(language);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(onClose, mode === 'focus' ? 12000 : 8500);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, mode]);

  const isGoal = mode === 'goal';
  const isFocus = mode === 'focus';
  const isQuiet = prefersReduced || reduceDecorativeMotion || performanceProfile === 'battery_saver';
  const showPet = petEnabled && (isFocus || (isGoal && focusMinutes !== undefined));
  const goalFormatted = formatGoal(goalMinutes, language);
  const badgeLabel = isGoal
    ? s.celebration.goalBadge(goalFormatted)
    : isFocus
      ? s.reward.focusCompleteBadge(focusMinutes ?? 0)
      : s.celebration.allDoneBadge;
  const titleText = isGoal
    ? s.celebration.goalTitle
    : isFocus
      ? s.reward.focusCompleteTitle
      : s.celebration.allDoneTitle;
  const subtitleText =
    praise ??
    (isGoal
      ? s.celebration.goalSub(goalFormatted)
      : isFocus
        ? s.reward.focusCompleteSub(breakMinutes ?? 5)
        : s.celebration.allDoneSub);
  const laterLabel = language === 'en' ? 'Later' : 'Để sau';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="celebration-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26, ease: MOTION_EASE }}
          onClick={onClose}
        >
          {fullscreenVfx && <CelebrationFullscreenVfx
            spec={vfxSpec}
            intensity={rankIntensity}
            performanceProfile={performanceProfile}
            prefersReduced={prefersReduced || reduceDecorativeMotion}
            mode={mode}
            focusMinutes={focusMinutes}
          />}
          {!isQuiet && (
            <div
              className={`celebration-shockwave-stage${isGoal ? ' is-goal' : ''}${isFocus ? ' is-focus' : ''}`}
              aria-hidden="true"
            >
              <motion.span
                className="celebration-specular-bloom"
                initial={{ scale: 0.35, opacity: 0.72 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{ duration: 0.85, ease: MOTION_EASE }}
              />
              <motion.span
                className="celebration-shockwave-ring is-outer"
                initial={{ scale: 0.42, opacity: 0.78 }}
                animate={{ scale: 1.9, opacity: 0 }}
                transition={{ duration: 0.96, ease: MOTION_EASE }}
              />
              <motion.span
                className="celebration-shockwave-ring is-inner"
                initial={{ scale: 0.36, opacity: 0.9 }}
                animate={{ scale: 1.48, opacity: 0 }}
                transition={{ duration: 0.74, ease: MOTION_EASE, delay: 0.08 }}
              />
              <motion.span
                className="celebration-shockwave-ring is-specular"
                initial={{ scale: 0.3, opacity: 0.85 }}
                animate={{ scale: 1.24, opacity: 0 }}
                transition={{ duration: 0.58, ease: MOTION_EASE, delay: 0.16 }}
              />
            </div>
          )}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="celebrate-title"
            data-testid="celebration-dialog"
            data-celebration-mode={mode}
            data-quiet={isQuiet ? 'true' : 'false'}
            className={`celebration-card${isGoal ? ' is-goal' : ''}${isFocus ? ' is-focus' : ''}`}
            onClick={(e) => e.stopPropagation()}
            initial={
              isQuiet
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.86, y: 22 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              isQuiet
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    scale: 0.94,
                    y: 10,
                    transition: { duration: 0.22, ease: MOTION_EASE },
                  }
            }
            transition={isQuiet ? { duration: 0.14 } : REWARD_SPRING}
          >
            {!isQuiet && <span className="celebration-card-gleam" aria-hidden="true" />}
            <motion.div
              className={`celebration-emblem${showPet ? ' has-focus-pet' : ''}`}
              aria-hidden="true"
              initial={prefersReduced ? false : { scale: 0.55, rotate: -10, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={
                prefersReduced
                  ? { duration: 0.14 }
                  : { ...REWARD_SPRING, delay: 0.06 }
              }
            >
              {showPet ? (
                <FocusPet mood="celebrating" language={language} showBubble={false}
                  still={prefersReduced || reduceDecorativeMotion || performanceProfile === 'battery_saver'} />
              ) : isGoal ? (
                <Target size={32} strokeWidth={1.9} />
              ) : isFocus ? (
                <Sparkles size={32} strokeWidth={1.9} />
              ) : (
                <AppLogo size={42} />
              )}
            </motion.div>

            <motion.span
              className="celebration-badge tabular-nums"
              initial={prefersReduced ? false : { opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={
                prefersReduced
                  ? { duration: 0.14 }
                  : { duration: 0.28, ease: MOTION_EASE, delay: 0.12 }
              }
            >
              {badgeLabel}
            </motion.span>

            <motion.h2
              id="celebrate-title"
              className="celebration-title"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReduced
                  ? { duration: 0.14 }
                  : { duration: 0.3, ease: MOTION_EASE, delay: 0.16 }
              }
            >
              {titleText}
            </motion.h2>

            <motion.p
              className="celebration-sub"
              initial={prefersReduced ? false : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReduced
                  ? { duration: 0.14 }
                  : { duration: 0.3, ease: MOTION_EASE, delay: 0.2 }
              }
            >
              {subtitleText}
            </motion.p>

            {(isFocus || isGoal) && sessionQuality && sessionQuality.totalSec >= 10 && (() => {
              const q = sessionQuality;
              const isPerfect = q.score >= 95 && q.phoneAlerts === 0;
              const details: string[] = [];
              if (q.phoneAlerts > 0) details.push(s.focus.qualityPhoneCount(q.phoneAlerts));
              if (q.awayAlerts > 0) details.push(s.focus.qualityAwayCount(q.awayAlerts));
              if (q.lookingAwayAlerts > 0) details.push(s.focus.qualityLookingCount(q.lookingAwayAlerts));
              if (q.drowsyAlerts > 0) details.push(s.focus.qualityDrowsyCount(q.drowsyAlerts));
              if (q.postureAlerts > 0) details.push(s.focus.qualityPostureCount(q.postureAlerts));
              return (
                <div
                  className={`quality-breakdown-row${isPerfect ? ' is-perfect' : ''}`}
                  data-testid="celebration-quality"
                >
                  <div className="quality-breakdown-main">
                    <ShieldCheck size={15} strokeWidth={2.1} aria-hidden="true" />
                    <span className="tabular-nums">{s.focus.qualityScore(q.score)}</span>
                    {isPerfect && (
                      <span className="quality-perfect-chip">{s.focus.qualityPerfectBadge}</span>
                    )}
                  </div>
                  <div className="quality-breakdown-sub">
                    {details.length > 0 ? details.join(' · ') : s.focus.qualityZeroDistractions}
                  </div>
                </div>
              );
            })()}

            {rewards && focusMinutes && <SessionSlides r={rewards} language={language} quiet={quietRewards}
              quality={sessionQuality && sessionQuality.totalSec>=10?sessionQuality.score:undefined}/>}
            <div className="celebration-stats">
              <motion.div
                className="celebration-stat"
                initial={isQuiet ? false : { opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={isQuiet ? undefined : { y: -2, scale: 1.02 }}
                whileTap={isQuiet ? undefined : { scale: 0.98 }}
                transition={
                  isQuiet
                    ? { duration: 0.14 }
                    : { ...MOTION_SPRING, delay: 0.22 }
                }
              >
                <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  <AnimatedCount
                    value={reviewedToday}
                    active={open}
                    reduced={isQuiet}
                    formatter={s.celebration.statReviewed}
                  />
                </span>
              </motion.div>

              <motion.div
                className="celebration-stat"
                initial={isQuiet ? false : { opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={isQuiet ? undefined : { y: -2, scale: 1.02 }}
                whileTap={isQuiet ? undefined : { scale: 0.98 }}
                transition={
                  isQuiet
                    ? { duration: 0.14 }
                    : { ...MOTION_SPRING, delay: 0.28 }
                }
              >
                <Timer size={16} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  {s.celebration.statFocusPrefix}{' '}
                  <AnimatedCount
                    value={liveFocusSec}
                    active={open}
                    reduced={isQuiet}
                    formatter={(sec) => formatDuration(sec, language)}
                  />
                </span>
              </motion.div>

              <motion.div
                className="celebration-stat"
                initial={isQuiet ? false : { opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={isQuiet ? undefined : { y: -2, scale: 1.02 }}
                whileTap={isQuiet ? undefined : { scale: 0.98 }}
                transition={
                  isQuiet
                    ? { duration: 0.14 }
                    : { ...MOTION_SPRING, delay: 0.34 }
                }
              >
                <Flame size={16} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  <AnimatedCount
                    value={streak}
                    active={open}
                    reduced={isQuiet}
                    formatter={s.celebration.statStreak}
                  />
                </span>
              </motion.div>
            </div>

            {isFocus && rankSurge && (
              <div
                className="celebration-rank-surge"
                data-testid="celebration-rank-surge"
                data-vfx={rankSurge.vfxStyle}
              >
                <div className="celebration-rank-surge-head">
                  <RankBadge
                    rankId={rankSurge.rankId}
                    size={36}
                    intensity="enhanced"
                    compact
                  />
                  <span className="celebration-rank-surge-titles">
                    {rankSurge.nextRankTitle
                      ? `${rankSurge.rankTitle} → ${rankSurge.nextRankTitle}`
                      : rankSurge.rankTitle}
                  </span>
                  <span className="celebration-rank-surge-rem tabular-nums">
                    {rankSurge.remainingText}
                  </span>
                </div>
                <div className="celebration-rank-bar-track" aria-hidden="true">
                  <motion.div
                    className="celebration-rank-bar-fill"
                    initial={prefersReduced ? false : { scaleX: rankSurge.prevRatio }}
                    animate={{ scaleX: rankSurge.nextRatio }}
                    transition={
                      prefersReduced
                        ? { duration: 0.1 }
                        : { duration: 0.75, ease: MOTION_EASE, delay: 0.2 }
                    }
                  />
                </div>
              </div>
            )}

            {isFocus && onBankBreak && breakMinutes ? (
              <p className="celebration-bank-note" data-testid="celebration-bank-note">
                <PiggyBank size={14} strokeWidth={2} aria-hidden="true" />
                <span>
                  {language === 'en'
                    ? `+${breakMinutes}m of rest is in your Leisure bank`
                    : `+${breakMinutes} phút nghỉ đã vào Quỹ giải trí`}
                </span>
              </p>
            ) : null}

            {isFocus && onStartBreak && breakMinutes ? (
              <div className="celebration-actions">
                <button
                  type="button"
                  className="btn btn-primary celebration-btn"
                  onClick={() => {
                    onStartBreak();
                    onClose();
                  }}
                  autoFocus
                >
                  <Coffee size={16} strokeWidth={2.1} aria-hidden="true" />
                  <span>{s.focus.startBreakBtn(breakMinutes)}</span>
                </button>
                {activeLearningMissionTitle && onOpenLearning && (
                  <button
                    type="button"
                    className="btn celebration-btn"
                    data-testid="celebration-open-learning"
                    onClick={() => {
                      onClose();
                      onOpenLearning();
                    }}
                  >
                    <BookOpen size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{s.ecosystem.rateUnderstandingWithTitle(activeLearningMissionTitle)}</span>
                  </button>
                )}
                {onBankBreak ? (
                  <button
                    type="button"
                    className="btn celebration-btn"
                    data-testid="celebration-bank-break"
                    onClick={() => {
                      onBankBreak();
                      onClose();
                    }}
                  >
                    <PiggyBank size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{s.focus.skipBreakBtn}</span>
                  </button>
                ) : (
                  <button type="button" className="btn celebration-btn" onClick={onClose}>
                    {laterLabel}
                  </button>
                )}
              </div>
            ) : (
              <div className="celebration-actions">
                {activeLearningMissionTitle && onOpenLearning && (
                  <button
                    type="button"
                    className="btn celebration-btn"
                    data-testid="celebration-open-learning"
                    onClick={() => {
                      onClose();
                      onOpenLearning();
                    }}
                  >
                    <BookOpen size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{s.ecosystem.rateUnderstandingWithTitle(activeLearningMissionTitle)}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary celebration-btn"
                  onClick={onClose}
                  autoFocus
                >
                  {s.celebration.continueBtn}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const CelebrationOverlay = memo(CelebrationOverlayImpl);
