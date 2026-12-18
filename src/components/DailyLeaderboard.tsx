/**
 * Daily leaderboard in the Rank view: podium for the top 3, then the rest of the board.
 * Until accounts exist the board is you + 10 built-in rivals (lib/friends-leaderboard.ts) that grow
 * with your focus today and stop at fixed ceilings. The climb itself is celebrated by the
 * FriendsRankUp overlay after a focus session; this view is the calm, always-available board.
 */
import { Crown, Target } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useMemo, useState, type CSSProperties } from 'react';
import {
  buildWeeklyPersonalStandings,
  formatFocusMinutes,
  minutesToPass,
  nextAbove,
  rankOf,
  rivalStandings,
  standingsWithMe,
  type FriendStanding,
} from '../lib/friends-leaderboard';
import type { AppLanguage } from '../types';
import { RivalAvatar } from './RivalAvatar';

export interface DailyLeaderboardProps {
  language: AppLanguage;
  /** Your focus minutes today. */
  myMinutes: number;
  myName?: string;
  myAvatar?: string | null;
  myFrame?: string;
  dailyFocus?: Readonly<Record<string, number>>;
  todayKey?: string;
  still: boolean;
}

const EASE: [number, number, number, number] = [0.2, 0, 0, 1];

export function DailyLeaderboard({
  language,
  myMinutes,
  myName,
  myAvatar,
  myFrame,
  dailyFocus,
  todayKey,
  still,
}: DailyLeaderboardProps) {
  const prefersReduced = useReducedMotion();
  const isStill = still || Boolean(prefersReduced);
  const en = language === 'en';
  const [mode, setMode] = useState<'rivals' | 'personal'>('rivals');
  const youLabel = en ? 'You' : 'Bạn';
  const name = myName?.trim() || youLabel;

  const rivalsBoard = useMemo(
    () => standingsWithMe(rivalStandings(myMinutes, language), myMinutes, name),
    [myMinutes, language, name],
  );
  const personalBoard = useMemo(
    () =>
      buildWeeklyPersonalStandings(
        dailyFocus,
        todayKey || '',
        myMinutes,
        language,
        myName,
      ).board,
    [dailyFocus, todayKey, myMinutes, language, myName],
  );

  const board = mode === 'personal' ? personalBoard : rivalsBoard;
  const myRank = rankOf(board);
  const target = nextAbove(board);
  const need = target ? minutesToPass(target, myMinutes) : 0;
  const line = target ? target.minutes + 1 : 1;
  const progress = target ? Math.min(1, Math.max(0, myMinutes / line)) : 1;
  const top = board[0]?.minutes || 1;
  const podium = [board[1], board[0], board[2]].filter(Boolean) as FriendStanding[];
  const rest = board.slice(3);

  return (
    <section className="wlb" aria-labelledby="wlb-title" data-still={isStill}>
      <header className="wlb-head">
        <div className="wlb-title">
          <h2 id="wlb-title">{en ? 'Daily leaderboard' : 'Bảng xếp hạng ngày'}</h2>
          <p>
            {mode === 'personal'
              ? en
                ? 'Race today against your last 7 days and personal record.'
                : 'Đua hôm nay với 7 ngày gần nhất & kỷ lục cá nhân của bạn.'
              : en
                ? 'Focus time today. Starts over at midnight.'
                : 'Thời gian Focus hôm nay. Làm mới lúc 0 giờ.'}
          </p>
        </div>
        <div className="wlb-myrank" aria-label={en ? `Your rank: ${myRank} of ${board.length}` : `Hạng của bạn: ${myRank} trên ${board.length}`}>
          <span className="wlb-myrank-label">{en ? 'Your rank' : 'Hạng của bạn'}</span>
          <span className="wlb-myrank-num">
            <span className="wlb-hash">#</span>
            {myRank}
            <small>/{board.length}</small>
          </span>
        </div>
      </header>

      <div className="wlb-tabs" role="tablist" aria-label={en ? 'Leaderboard mode' : 'Chế độ bảng xếp hạng'}>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'rivals'}
          className={`wlb-tab${mode === 'rivals' ? ' is-active' : ''}`}
          onClick={() => setMode('rivals')}
        >
          {en ? 'VS Rivals' : 'Đấu với Bot'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'personal'}
          className={`wlb-tab${mode === 'personal' ? ' is-active' : ''}`}
          onClick={() => setMode('personal')}
        >
          {en ? 'VS Yourself (7d)' : 'Đua với bản thân (7 ngày)'}
        </button>
      </div>

      <div className="wlb-target" data-top={myRank === 1}>
        <span className="wlb-target-icon" aria-hidden="true">
          {myRank === 1 ? <Crown size={16} strokeWidth={2.2} /> : <Target size={16} strokeWidth={2.2} />}
        </span>
        <div className="wlb-target-body">
          <p className="wlb-target-text">
            {target
              ? en
                ? <>Focus <strong>{formatFocusMinutes(need, true)}</strong> more to beat <strong>{target.name}</strong></>
                : <>Focus thêm <strong>{formatFocusMinutes(need, false)}</strong> để vượt <strong>{target.name}</strong></>
              : mode === 'personal'
                ? myMinutes > 0
                  ? en
                    ? <>New personal best! <strong>Today</strong> is your strongest focus run.</>
                    : <>Kỷ lục mới! <strong>Hôm nay</strong> là ngày bạn tập trung đỉnh nhất.</>
                  : en
                    ? <>Start a Focus session to set today&apos;s pace.</>
                    : <>Bắt đầu 1 phiên Focus để mở màn kỷ lục tuần này.</>
                : en
                  ? <>You beat the <strong>Final Boss</strong>. The board is yours today.</>
                  : <>Bạn đã hạ <strong>Trùm Cuối</strong>. Hôm nay bảng là của bạn.</>}
          </p>
          <span className="wlb-target-bar" aria-hidden="true">
            <motion.span
              className="wlb-target-fill"
              initial={isStill ? false : { scaleX: 0 }}
              animate={{ scaleX: progress }}
              transition={isStill ? { duration: 0 } : { duration: 0.5, ease: EASE, delay: 0.1 }}
            />
          </span>
        </div>
      </div>

      <ol className="wlb-podium" aria-label={en ? 'Top 3' : 'Top 3'}>
        {podium.map((f) => {
          const place = board.indexOf(f) + 1;
          return (
            <li
              key={f.id}
              className={`wlb-step is-p${place}${f.isMe ? ' is-me' : ''}${f.boss ? ' is-boss' : ''}`}
              style={{ '--wlb-hue': f.hue } as CSSProperties}
              data-has-frame={f.isMe && myFrame ? 'true' : undefined}
              aria-current={f.isMe ? 'true' : undefined}
            >
              <motion.div
                className="wlb-step-who"
                initial={isStill ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={isStill ? { duration: 0 } : { duration: 0.42, ease: EASE, delay: 0.16 + (place === 1 ? 0.12 : place === 2 ? 0 : 0.06) }}
              >
                {place === 1 && (
                  <span className="wlb-crown" aria-hidden="true">
                    <Crown size={18} strokeWidth={2.2} />
                  </span>
                )}
                <RivalAvatar friend={f} meAvatar={myAvatar} meFrame={myFrame} className="wlb-step-avatar" size={place === 1 ? 26 : 22} />
                <span className="wlb-step-name">
                  {f.name}
                  {f.isMe && f.name !== youLabel && <em>{youLabel}</em>}
                </span>
                <span className="wlb-step-min">{formatFocusMinutes(f.minutes, en)}</span>
              </motion.div>
              <motion.div
                className="wlb-step-block"
                initial={isStill ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={isStill ? { duration: 0 } : { type: 'spring', stiffness: 240, damping: 22, delay: place === 1 ? 0.12 : place === 2 ? 0 : 0.06 }}
              >
                <span className="wlb-step-num">{place}</span>
              </motion.div>
            </li>
          );
        })}
      </ol>

      <ol className="wlb-list" start={4}>
        {rest.map((f, i) => {
          const place = i + 4;
          return (
            <motion.li
              key={f.id}
              className={`wlb-row${f.isMe ? ' is-me' : ''}`}
              style={{ '--wlb-hue': f.hue } as CSSProperties}
              data-has-frame={f.isMe && myFrame ? 'true' : undefined}
              aria-current={f.isMe ? 'true' : undefined}
              initial={isStill ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={isStill ? { duration: 0 } : { duration: 0.3, ease: EASE, delay: 0.22 + i * 0.025 }}
            >
              <span className="wlb-rank">{place}</span>
              <RivalAvatar friend={f} meAvatar={myAvatar} meFrame={myFrame} className="wlb-avatar" />
              <span className="wlb-name">
                {f.name}
                {f.isMe && f.name !== youLabel && <em>{youLabel}</em>}
              </span>
              <span className="wlb-bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${Math.max(0.02, f.minutes / top)})` }} />
              </span>
              <span className="wlb-min">{formatFocusMinutes(f.minutes, en)}</span>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}
