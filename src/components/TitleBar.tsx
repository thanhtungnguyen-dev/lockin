import { memo, useMemo } from 'react';
import { Clock, Gamepad2, Search, Timer, X } from 'lucide-react';
import { ExamToggle } from './ExamToggle';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useNow } from '../hooks/useNow';
import {
  formatDateLabel,
  formatDuration,
  formatGoal,
  getStrings,
  type AppLanguage,
} from '../lib/i18n';
import { formatCountdown, formatGmt, getZonedParts, type TzSetting } from '../lib/time';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import type { AppLogoMood } from '../lib/app-logo-mood';
import type { RankEffectIntensity, RankId } from '../types';
import { AppLogo } from './AppLogo';
import { AvatarFrameOverlay } from './ProfileLayers';
import { RankBadge } from './RankBadge';

interface TitleBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  /** Opens the Ctrl+K command palette from a hint inside the search field. */
  onOpenCommandPalette?: () => void;
  tz?: TzSetting;
  todayKey: string;
  liveFocusSec: number;
  goalMinutes: number;
  isFocusRunning: boolean;
  exam:boolean; onExam:()=>void;
  onOpenFocus: () => void;
  /** Milliseconds left of a running leisure withdrawal (0 = none). */
  leisureRemainingMs?: number;
  isDesktop: boolean;
  language?: AppLanguage;
  onLanguageChange?: (lang: AppLanguage) => void;
  rankId?: RankId;
  rankLabel?: string;
  lifetimeHours?: number;
  rankEffectIntensity?: RankEffectIntensity;
  rankVfxStyle?: string;
  onOpenRank?: () => void;
  logoMood?: AppLogoMood;
  logoTooltip?: string;
  profileAvatar?: string | null;
  profileName?: string;
  equippedFrame?: string;
}

const DEFAULT_TZ: TzSetting = { mode: 'auto' };

const LiveClockDigits = memo(function LiveClockDigits({ tz }: { tz: TzSetting }) {
  const now = useNow(1000);
  const zonedParts = getZonedParts(now, tz);
  const hh = String(zonedParts.hour).padStart(2, '0');
  const mm = String(zonedParts.minute).padStart(2, '0');
  const ss = String(zonedParts.second).padStart(2, '0');
  return <span className="clock-time tabular-nums">{hh}:{mm}:{ss}</span>;
});

const TitleBarClock = memo(function TitleBarClock({
  tz,
  todayKey,
  language,
}: {
  tz: TzSetting;
  todayKey: string;
  language: AppLanguage;
}) {
  const s = getStrings(language);
  const dateLabel = useMemo(() => formatDateLabel(todayKey, language), [todayKey, language]);
  const gmtLabel = useMemo(
    () => formatGmt(getZonedParts(Date.now(), tz).offsetMinutes),
    [tz, todayKey]
  );

  return (
    <div className="titlebar-clock" aria-label={s.titlebar.clockAria}>
      <Clock size={14} strokeWidth={1.8} className="titlebar-clock-icon" aria-hidden="true" />
      <LiveClockDigits tz={tz} />
      <span className="clock-sep" aria-hidden="true">/</span>
      <span className="clock-date">{dateLabel}</span>
      <span className="clock-gmt tabular-nums">{gmtLabel}</span>
    </div>
  );
});

function TitleBarImpl({
  searchQuery,
  onSearchChange,
  onOpenCommandPalette,
  tz = DEFAULT_TZ,
  todayKey,
  liveFocusSec,
  goalMinutes,
  isFocusRunning,
  exam,onExam,onOpenFocus,
  isDesktop,
  language = 'en',
  onLanguageChange,
  rankId,
  rankLabel,
  lifetimeHours,
  rankEffectIntensity = 'enhanced',
  rankVfxStyle,
  onOpenRank,
  logoMood = 'neutral',
  logoTooltip,
  profileAvatar,
  profileName,
  equippedFrame,
  leisureRemainingMs = 0,
}: TitleBarProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);
  const focusChipText = s.titlebar.focusChip(
    formatDuration(liveFocusSec, language),
    formatGoal(goalMinutes, language)
  );

  return (
    <header className={`win-titlebar${isDesktop ? ' is-desktop' : ''}`}>
      <div className="titlebar-brand">
        <AppLogo size={24} className="titlebar-logo" mood={logoMood} title={logoTooltip} />
        <h1 className="titlebar-name">{s.app.name}</h1>
      </div>

      <div className="titlebar-search no-drag">
        <label htmlFor="board-search" className="sr-only">
          {s.titlebar.searchAria}
        </label>
        <Search size={14} strokeWidth={1.8} className="titlebar-search-icon" aria-hidden="true" />
        <input
          id="board-search"
          type="search"
          className="titlebar-search-input"
          placeholder={s.titlebar.searchPlaceholder}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        <AnimatePresence initial={false}>
          {searchQuery && (
            <motion.button
              key="search-clear"
              type="button"
              className="titlebar-search-clear"
              onClick={() => onSearchChange('')}
              aria-label={s.titlebar.clearSearch}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 6 }}
              transition={prefersReduced ? { duration: 0.1 } : { duration: 0.16, ease: MOTION_EASE }}
            >
              <X size={13} strokeWidth={2} aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>
        {!searchQuery && onOpenCommandPalette && (
          <button
            type="button"
            className="titlebar-cmd-hint"
            data-testid="titlebar-cmd-btn"
            onClick={onOpenCommandPalette}
            title={language === 'en' ? 'Command palette' : 'Lệnh nhanh'}
            aria-label={language === 'en' ? 'Open command palette (Ctrl+K)' : 'Mở bảng lệnh nhanh (Ctrl+K)'}
          >
            <kbd>Ctrl K</kbd>
          </button>
        )}
      </div>

      <div className="titlebar-right no-drag">
        {onLanguageChange && (
          <div
            className="titlebar-lang-switch"
            role="group"
            aria-label={s.titlebar.langSwitchAria}
            data-testid="titlebar-lang-switch"
          >
            {(['vi', 'en'] as const).map((code) => {
              const active = language === code;
              return (
                <button
                  key={code}
                  type="button"
                  className={`titlebar-lang-btn${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  data-testid={`titlebar-lang-${code}`}
                  onClick={() => onLanguageChange(code)}
                >
                  {active && (
                    <motion.span
                      layoutId="titlebar-lang-pill"
                      className="titlebar-lang-pill"
                      transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                      aria-hidden="true"
                    />
                  )}
                  <span className="titlebar-lang-label">{code.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
        )}

        <ExamToggle on={exam} onToggle={onExam} language={language} />
        <TitleBarClock tz={tz} todayKey={todayKey} language={language} />

        {leisureRemainingMs > 0 && (
          <button
            type="button"
            className="titlebar-leisure-chip"
            onClick={onOpenFocus}
            data-testid="titlebar-leisure-chip"
            title={language === 'en' ? 'Leisure time left' : 'Giờ giải trí còn lại'}
          >
            <Gamepad2 size={14} strokeWidth={1.9} aria-hidden="true" />
            <span className="tabular-nums">{formatCountdown(leisureRemainingMs)}</span>
          </button>
        )}

        <button
          type="button"
          className={`titlebar-focus-chip${isFocusRunning ? ' is-running' : ''}`}
          onClick={onOpenFocus}
          aria-label={s.titlebar.openFocusAria}
        >
          <AnimatePresence initial={false}>
            {isFocusRunning && (
              <motion.span
                key="live-dot"
                className="titlebar-focus-dot"
                aria-hidden="true"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
              />
            )}
          </AnimatePresence>
          <Timer size={14} strokeWidth={1.9} aria-hidden="true" />
          <span className="tabular-nums">{focusChipText}</span>
        </button>

        {rankId && onOpenRank && (
          <button
            type="button"
            className="titlebar-rank-pill"
            data-testid="titlebar-rank-pill"
            data-rank-vfx={rankVfxStyle ?? 'metallic-spark'}
            data-rank-intensity={rankEffectIntensity}
            onClick={onOpenRank}
            aria-label={`${s.nav.rank}: ${rankLabel ?? rankId}`}
            title={[
              profileName?.trim(),
              rankLabel ?? rankId,
              lifetimeHours !== undefined ? `${lifetimeHours}h` : undefined,
            ]
              .filter(Boolean)
              .join(' · ')}
          >
            {(profileAvatar || equippedFrame) && (
              <span
                className="titlebar-avatar-wrap"
                data-has-frame={equippedFrame ? "true" : "false"}
                data-exam={exam ? "true" : "false"}
                aria-hidden="true"
              >
                {profileAvatar ? (
                  <img src={profileAvatar} alt="" width={20} height={20} className="titlebar-user-avatar" />
                ) : (
                  <span className="titlebar-avatar-fallback">
                    {(profileName?.trim()?.[0] || "M").toUpperCase()}
                  </span>
                )}
                <AvatarFrameOverlay frame={equippedFrame} size="mini" quiet={exam} />
              </span>
            )}
            <RankBadge rankId={rankId} size={18} compact intensity={rankEffectIntensity} />
            <span className="titlebar-rank-label">{rankLabel ?? rankId}</span>
          </button>
        )}
      </div>
    </header>
  );
}

export const TitleBar = memo(TitleBarImpl);
