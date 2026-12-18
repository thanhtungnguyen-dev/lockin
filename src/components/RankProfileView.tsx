import { Award, CheckCircle2, Flame, Lock, Play, Sparkles, Target, Timer, Trophy } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import { getStrings } from '../lib/i18n';
import {
  computeCanonicalLifetimeFocusSec,
  computeRankMilestones,
  getRankProgress,
  RANK_TIERS,
  type RankMilestoneId,
} from '../lib/rank';
import { getRankVfxSpec } from '../lib/rank-vfx';
import { formatDuration } from '../lib/i18n';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import type { AppLanguage, AppState, PerformanceProfile, RankEffectIntensity, RankId } from '../types';
import { AvatarFrame, AvatarFrameOverlay, ProfileEffect } from './ProfileLayers';
import { RankBadge } from './RankBadge';
import { RankVfxCanvas } from './RankVfxCanvas';

export interface RankProfileViewProps {
  state: AppState;
  richStatus?: string;
  language: AppLanguage;
  performanceProfile?: PerformanceProfile;
  onChangeIntensity: (next: RankEffectIntensity) => void;
  onPreviewRank: (rankId: RankId) => void;
}

const INTENSITIES: RankEffectIntensity[] = ['off', 'minimal', 'balanced', 'enhanced'];

function formatHoursDecimal(sec: number, lang: AppLanguage): string {
  const hrs = sec / 3600;
  const rounded = hrs >= 100 ? Math.round(hrs) : Math.round(hrs * 10) / 10;
  return rounded.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN');
}

function milestoneTitle(id: RankMilestoneId, s: ReturnType<typeof getStrings>): string {
  switch (id) {
    case 'first_session':
      return s.rank.milestones.firstSession;
    case 'hours_10':
      return s.rank.milestones.hours10;
    case 'hours_100':
      return s.rank.milestones.hours100;
    case 'hours_1000':
      return s.rank.milestones.hours1000;
    case 'best_day':
      return s.rank.milestones.bestDay;
    case 'current_streak':
    default:
      return s.rank.milestones.streak;
  }
}

function milestoneValueText(
  m: ReturnType<typeof computeRankMilestones>[number],
  lang: AppLanguage
): string {
  if (m.id === 'first_session') {
    return m.unlocked ? '1 / 1' : '0 / 1';
  }
  if (m.id === 'best_day') {
    return m.value > 0 ? formatDuration(m.value, lang) : '0m';
  }
  if (m.id === 'current_streak') {
    return `${m.value} ${lang === 'en' ? (m.value === 1 ? 'day' : 'days') : 'ngày'}`;
  }
  const targetHrs = Math.round((m.target ?? 3600) / 3600);
  const currentHrs = formatHoursDecimal(m.value, lang);
  return `${currentHrs} / ${targetHrs.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')}h`;
}

export function RankProfileView({
  state,
  richStatus,
  language,
  performanceProfile,
  onChangeIntensity,
  onPreviewRank,
}: RankProfileViewProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);
  const intensity: RankEffectIntensity = state.settings.rankEffectIntensity ?? 'enhanced';
  const perfProfile: PerformanceProfile =
    performanceProfile ?? state.settings.performanceProfile ?? 'balanced';
  const quietEffects = Boolean(prefersReduced || state.rewards?.exam || perfProfile === 'battery_saver');
  const canHolo = intensity !== 'off' && perfProfile !== 'battery_saver' && !prefersReduced;

  const lifetimeSec = useMemo(
    () => computeCanonicalLifetimeFocusSec(state.focus.daily),
    [state.focus.daily]
  );
  const progress = useMemo(() => getRankProgress(lifetimeSec), [lifetimeSec]);
  const milestones = useMemo(() => computeRankMilestones(state), [state]);

  const currentTierCopy = s.rank.tiers[progress.currentRank.id];
  const nextTierCopy = progress.nextRank ? s.rank.tiers[progress.nextRank.id] : null;
  const currentSpec = getRankVfxSpec(progress.currentRank.id);
  const lifetimeHoursText = formatHoursDecimal(lifetimeSec, language);
  const remainingHoursText = formatHoursDecimal(progress.remainingSec, language);

  const masteredCardsCount = useMemo(
    () => state.cards.filter((c) => c.column === 'done').length,
    [state.cards]
  );
  const activeGoalsCount = useMemo(
    () => state.learning?.goals?.filter((g) => g.status === 'active').length ?? 0,
    [state.learning]
  );
  const completedMissionsCount = useMemo(
    () => state.learning?.missions?.filter((m) => m.status === 'completed').length ?? 0,
    [state.learning]
  );

  const intensityLabel = (mode: RankEffectIntensity) => {
    switch (mode) {
      case 'off':
        return s.rank.intensityOff;
      case 'minimal':
        return s.rank.intensityMinimal;
      case 'balanced':
        return s.rank.intensityBalanced;
      case 'enhanced':
      default:
        return s.rank.intensityEnhanced;
    }
  };

  return (
    <div className="rank-profile-page" data-testid="rank-profile-view">
      <div className="rank-profile-inner">
        <header className="rank-page-header">
          <div>
            <h2>{s.rank.pageTitle}</h2>
            <p>{s.rank.pageSubtitle}</p>
          </div>
          <div
            className="segmented-track rank-intensity-switch"
            role="radiogroup"
            aria-label={s.rank.intensityLabel}
          >
            {INTENSITIES.map((mode) => {
              const active = intensity === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`rank-intensity-${mode}`}
                  className={`segmented-btn${active ? ' is-active' : ''}`}
                  onClick={() => onChangeIntensity(mode)}
                >
                  {active && (
                    <motion.span
                      layoutId="rank-intensity-pill"
                      className="segmented-pill"
                      transition={prefersReduced ? { duration: 0.08 } : MOTION_SPRING}
                      aria-hidden="true"
                    />
                  )}
                  <span className="segmented-label">{intensityLabel(mode)}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Hero Glass Card */}
        <section
          className="rank-hero-card"
          data-vfx={currentSpec.style}
          data-quiet={quietEffects ? 'true' : 'false'}
          data-has-effect={state.rewards?.equipped.effect ? 'true' : 'false'}
          aria-label={s.rank.heroCurrentLabel}
        >
          {state.rewards?.equipped.effect && (
            <svg className="rank-profile-effect" viewBox="0 0 360 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <ProfileEffect effect={state.rewards.equipped.effect} />
            </svg>
          )}
          <div className="rank-hero-main">
            <div className="rank-hero-emblem-stage" data-has-frame={state.rewards?.equipped.frame ? 'true' : 'false'}>
              <RankVfxCanvas
                rankId={progress.currentRank.id}
                size={184}
                intensity={intensity}
                performanceProfile={perfProfile}
                mode="ambient"
                className="rank-hero-vfx-canvas"
              />
              <RankBadge
                rankId={progress.currentRank.id}
                size={120}
                intensity={intensity}
                performanceProfile={perfProfile}
                interactive
              />
              {state.rewards?.equipped.frame && (
                <>
                  <svg className="rank-avatar-frame" viewBox="0 0 100 100" aria-hidden="true">
                    <AvatarFrame frame={state.rewards.equipped.frame} />
                  </svg>
                  <AvatarFrameOverlay
                    frame={state.rewards.equipped.frame}
                    size="full"
                    quiet={quietEffects}
                    className="rank-hero-frame-overlay"
                  />
                </>
              )}
            </div>
            <div className="rank-hero-info">
              <div className="rank-hero-eyebrow-row">
                <span className="rank-hero-eyebrow">{s.rank.heroCurrentLabel}</span>
                <span className="rank-hero-hours tabular-nums" data-testid="rank-lifetime-hours">
                  {s.rank.heroCumulativeLabel}: {s.rank.heroHoursUnit(lifetimeHoursText)}
                </span>
              </div>
              <div className="rank-hero-title-row">
                <h3 className="rank-hero-title">{currentTierCopy.title}</h3>
                <span className="rank-vfx-pill" data-vfx={currentSpec.style}>
                  {language === 'en' ? currentSpec.badgeEn : currentSpec.badgeVi}
                </span>
              </div>
              {richStatus && <p className="rank-live-status">{richStatus}</p>}
              <p className="rank-hero-sub">{currentTierCopy.subtitle}</p>

              <div className="rank-progress-block">
                <div className="rank-progress-labels tabular-nums">
                  <span>
                    {progress.nextRank && nextTierCopy
                      ? `${s.rank.heroNextLabel}: ${nextTierCopy.title}`
                      : s.rank.heroMaxRankReached}
                  </span>
                  <span>
                    {progress.nextRank
                      ? s.rank.heroRemainingHours(remainingHoursText)
                      : s.rank.heroHoursUnit(lifetimeHoursText)}
                  </span>
                </div>
                <div className="rank-progress-track" aria-hidden="true">
                  <motion.div
                    className="rank-progress-fill"
                    initial={prefersReduced ? false : { scaleX: 0 }}
                    animate={{ scaleX: progress.progressRatio }}
                    transition={{ duration: prefersReduced ? 0.08 : 0.65, ease: MOTION_EASE }}
                  />
                </div>
              </div>

              <div className="rank-ecosystem-strip">
                <span className="rank-ecosystem-chip tabular-nums">
                  <Timer size={13} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {language === 'en'
                      ? `${lifetimeHoursText}h Focus`
                      : `${lifetimeHoursText}h Tập trung`}
                  </span>
                </span>
                <span className="rank-ecosystem-chip tabular-nums">
                  <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {language === 'en'
                      ? `${masteredCardsCount} Mastered`
                      : `${masteredCardsCount} Đã thuộc`}
                  </span>
                </span>
                <span className="rank-ecosystem-chip tabular-nums">
                  <Target size={13} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {language === 'en'
                      ? `${activeGoalsCount} Active Goals`
                      : `${activeGoalsCount} Mục tiêu`}
                  </span>
                </span>
                <span className="rank-ecosystem-chip tabular-nums">
                  <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {language === 'en'
                      ? `${completedMissionsCount} Missions Done`
                      : `${completedMissionsCount} Nhiệm vụ xong`}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <p className="rank-honest-note">
            <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
            <span>{s.rank.honestDisclaimer}</span>
          </p>
        </section>

        {/* Milestones */}
        <section className="rank-section" aria-label={s.rank.milestonesTitle}>
          <h3 className="rank-section-title">
            <Trophy size={16} strokeWidth={2} aria-hidden="true" />
            <span>{s.rank.milestonesTitle}</span>
          </h3>
          <div className="rank-milestones-grid">
            {milestones.map((m) => (
              <div
                key={m.id}
                className={`rank-milestone-card${m.unlocked ? ' is-unlocked' : ''}`}
              >
                <div className="rank-milestone-head">
                  <span className="rank-milestone-icon" aria-hidden="true">
                    {m.id === 'current_streak' ? (
                      <Flame size={15} strokeWidth={2} />
                    ) : m.id === 'first_session' ? (
                      <CheckCircle2 size={15} strokeWidth={2} />
                    ) : m.id === 'best_day' ? (
                      <Timer size={15} strokeWidth={2} />
                    ) : (
                      <Award size={15} strokeWidth={2} />
                    )}
                  </span>
                  <span className="rank-milestone-title">{milestoneTitle(m.id, s)}</span>
                </div>
                <div className="rank-milestone-val tabular-nums">
                  {milestoneValueText(m, language)}
                </div>
                <span className="rank-milestone-status">
                  {m.unlocked ? s.rank.milestoneUnlocked : s.rank.milestoneLocked}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 15-Tier Collection */}
        <section className="rank-section" aria-label={s.rank.collectionTitle}>
          <h3 className="rank-section-title">
            <Award size={16} strokeWidth={2} aria-hidden="true" />
            <span>{s.rank.collectionTitle}</span>
          </h3>
          <div className="rank-collection-grid" data-testid="rank-collection-grid">
            {RANK_TIERS.map((tier) => {
              const unlocked = progress.unlockedRankIds.includes(tier.id);
              const isCurrent = progress.currentRank.id === tier.id;
              const tierCopy = s.rank.tiers[tier.id];
              const tierSpec = getRankVfxSpec(tier.id);
              return (
                <div
                  key={tier.id}
                  className={`rank-tile${unlocked ? ' is-unlocked' : ' is-locked'}${isCurrent ? ' is-current' : ''}${canHolo ? ' is-holo' : ''}`}
                  data-rank-tile={tier.id}
                  data-vfx={tierSpec.style}
                  onPointerMove={
                    canHolo
                      ? (e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (rect.width <= 0 || rect.height <= 0) return;
                          const px = (e.clientX - rect.left) / rect.width;
                          const py = (e.clientY - rect.top) / rect.height;
                          const rx = Math.round((0.5 - py) * 10 * 10) / 10;
                          const ry = Math.round((px - 0.5) * 10 * 10) / 10;
                          e.currentTarget.style.setProperty('--holo-x', `${Math.round(px * 100)}%`);
                          e.currentTarget.style.setProperty('--holo-y', `${Math.round(py * 100)}%`);
                          e.currentTarget.style.transform = `perspective(600px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
                        }
                      : undefined
                  }
                  onPointerLeave={
                    canHolo
                      ? (e) => {
                          e.currentTarget.style.removeProperty('--holo-x');
                          e.currentTarget.style.removeProperty('--holo-y');
                          e.currentTarget.style.removeProperty('transform');
                        }
                      : undefined
                  }
                >
                  <span className="rank-tile-holo-foil" aria-hidden="true" />
                  <div className="rank-tile-top">
                    <RankBadge
                      rankId={tier.id}
                      size={64}
                      intensity={intensity}
                      performanceProfile={perfProfile}
                      locked={!unlocked}
                    />
                    <span className="rank-tile-status-pill">
                      {!unlocked && <Lock size={11} strokeWidth={2.2} aria-hidden="true" />}
                      <span>{unlocked ? s.rank.unlockedBadge : s.rank.lockedBadge}</span>
                    </span>
                  </div>

                  <div className="rank-tile-body">
                    <div className="rank-tile-title-row">
                      <h4 className="rank-tile-title">{tierCopy.title}</h4>
                      <span className="rank-tile-threshold tabular-nums">
                        {s.rank.tierThreshold(tier.minHours)}
                      </span>
                    </div>
                    <span className="rank-vfx-pill is-compact" data-vfx={tierSpec.style}>
                      {language === 'en' ? tierSpec.badgeEn : tierSpec.badgeVi}
                    </span>
                    <p className="rank-tile-sub">{tierCopy.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm rank-tile-preview-btn"
                    data-testid={`rank-preview-btn-${tier.id}`}
                    onClick={() => onPreviewRank(tier.id)}
                  >
                    <Play size={12} strokeWidth={2.2} aria-hidden="true" />
                    <span>{unlocked ? s.rank.replayBtn : s.rank.previewBtn}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
