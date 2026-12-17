import { useState } from 'react';
import { Cat, Check, Flame, Gem, Heart, Play, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Rewards } from '../lib/collection';
import {
  checkinReward,
  hasClaimedCheckin,
  momentumLabel,
  mochiBond,
  welcomeCopy,
  type MomentumLaunch,
} from '../lib/daily-ritual';
import { MOTION_EASE } from '../motion';
import type { AppLanguage } from '../types';
import '../styles/daily-ritual.css';

const DISMISS_KEY = 'lockin:daily-welcome-dismissed:v1';

function readDismissedDay(): string {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) ?? '';
  } catch {
    return '';
  }
}

export interface DailyWelcomeBannerProps {
  language: AppLanguage;
  todayKey: string;
  hour: number;
  streak: number;
  rewards: Rewards | undefined;
  dueCount: number;
  launch: MomentumLaunch;
  /** Exam mode or an active Focus session hides the banner. */
  hidden: boolean;
  onClaim: () => void;
  onLaunch: (launch: MomentumLaunch) => void;
  onOpenCollection: () => void;
}

export function DailyWelcomeBanner({
  language,
  todayKey,
  hour,
  streak,
  rewards,
  dueCount,
  launch,
  hidden,
  onClaim,
  onLaunch,
  onOpenCollection,
}: DailyWelcomeBannerProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';
  const [dismissedDay, setDismissedDay] = useState(readDismissedDay);
  // Stays visible after claiming in this session so the 1-click launch is still there.
  const [claimedHere, setClaimedHere] = useState(false);
  const claimed = hasClaimedCheckin(rewards, todayKey);
  const gift = checkinReward(streak);
  const bond = mochiBond(rewards?.mochiBondXp ?? 0);
  const copy = welcomeCopy({ en, hour, streak, dueCount, claimed });
  const visible = !hidden && dismissedDay !== todayKey && (!claimed || claimedHere);

  const dismiss = () => {
    setDismissedDay(todayKey);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, todayKey);
    } catch {
      // Ignore storage issues
    }
  };

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.aside
          key="daily-welcome"
          className="daily-welcome"
          role="region"
          aria-label={en ? 'Daily welcome-back' : 'Chào mừng trở lại mỗi ngày'}
          data-testid="daily-welcome-banner"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
          transition={prefersReduced ? { duration: 0.01 } : { duration: 0.28, ease: MOTION_EASE }}
        >
          <div className="daily-welcome-head">
            <span className="daily-welcome-mochi" aria-hidden="true">
              <Cat size={18} strokeWidth={2} />
            </span>
            <div className="daily-welcome-text">
              <h2 className="daily-welcome-title">{copy.title}</h2>
              <p className="daily-welcome-hook">{copy.hook}</p>
            </div>
            <button
              type="button"
              className="icon-btn-bordered daily-welcome-close"
              onClick={dismiss}
              aria-label={en ? 'Dismiss welcome banner' : 'Đóng lời chào'}
              data-testid="daily-welcome-dismiss"
            >
              <X size={13} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="daily-pills">
            <span
              className="daily-pill is-accent"
              title={en ? `${bond.into}/${bond.need} bond XP to next level` : `${bond.into}/${bond.need} XP gắn kết để lên cấp`}
              data-testid="mochi-bond-pill"
            >
              <Heart size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>{en ? `Mochi Bond Lv ${bond.level}` : `Gắn kết Mochi Lv ${bond.level}`}</span>
              <span className="daily-bond-bar" aria-hidden="true">
                <i style={{ width: `${bond.pct}%` }} />
              </span>
            </span>
            {streak > 0 && (
              <span className="daily-pill">
                <Flame size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? `${streak}-day streak` : `Chuỗi ${streak} ngày`}</span>
              </span>
            )}
          </div>

          <div className="daily-welcome-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={claimed}
              data-testid="daily-claim-btn"
              onClick={() => {
                onClaim();
                setClaimedHere(true);
              }}
            >
              {claimed ? (
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
              ) : (
                <Sparkles size={15} strokeWidth={2.2} aria-hidden="true" />
              )}
              <span>
                {claimed
                  ? en
                    ? 'Spark claimed'
                    : 'Đã nhận tia sáng'
                  : en
                    ? `Claim Daily Spark (+${gift.gems} Gems)`
                    : `Nhận Tia sáng hằng ngày (+${gift.gems} Gems)`}
              </span>
            </button>
            <button
              type="button"
              className="btn"
              data-testid="daily-launch-btn"
              onClick={() => {
                onLaunch(launch);
                dismiss();
              }}
            >
              <Play size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>{momentumLabel(launch, en)}</span>
            </button>
          </div>

          <button type="button" className="daily-welcome-link" onClick={onOpenCollection}>
            <Gem size={11} strokeWidth={2.2} aria-hidden="true" />{' '}
            {en ? 'Open Collection & Mochi' : 'Mở Bộ sưu tập & Mochi'}
          </button>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
