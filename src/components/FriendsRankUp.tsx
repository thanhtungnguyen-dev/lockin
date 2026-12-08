/**
 * Daily leaderboard "rank slam" after a focus session (FEATURES.friendsLeaderboard).
 *
 * Sequence (ms from open, full motion):
 *   0     board rises in, rows settle            (enter)
 *   950   your card pops out of the board in 3D  (lift)
 *   1450  rows you passed slide down one place,
 *         your card flies up to its new slot     (travel)
 *   ~2050 card drops hard                        (slam)
 *   +170  impact: board shakes, dust puffs out,
 *         debris falls, new rank flips in        (impact)
 *   +900  headline settles, Continue is focused  (done)
 * Everyone's minutes count up while the card travels; the rows you passed get knocked on impact
 * and a shockwave runs along the row. Reaching the podium (#2-#3) adds the prism skin and
 * confetti; beating #1 (the Final Boss) adds the gold crown headline and a bigger burst.
 *
 * Gated by FEATURES.friendsLeaderboard (lib/features.ts). Exam mode never opens it; reduced motion
 * or the Minimal tier shows the final board with no lift, shake, dust or confetti.
 * Spec: docs/v1.1-friends-leaderboard.md
 */
import confetti from 'canvas-confetti';
import { Crown, Medal, Target, Trophy, Users, X } from 'lucide-react';
import { animate, AnimatePresence, motion, useAnimationControls, useReducedMotion, type Transition } from 'motion/react';
import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { resolveEffectGate, type EffectTier } from '../lib/effect-settings';
import {
  climbTier,
  formatFocusMinutes,
  minutesToPass,
  nextAbove,
  visiblePositions,
  withGaps,
  type FriendStanding,
  type RankChange,
} from '../lib/friends-leaderboard';
import { playCelebrate, playChime, playRankLift, playRankSlam } from '../lib/sound';
import type { AppLanguage } from '../types';
import { RivalAvatar } from './RivalAvatar';

type Phase = 'enter' | 'lift' | 'travel' | 'hang' | 'slam' | 'impact' | 'done';

const PRISM = ['#ff5e7e', '#ffb547', '#ffe66d', '#4be3a4', '#3fb8ff', '#a77bff', '#ffffff'];
const GOLD = ['#fff4c2', '#ffe08a', '#ffc44d', '#ff9f43', '#ffffff', '#ffd166'];
const SLAM_EASE: [number, number, number, number] = [0.78, 0, 1, 0.45];
const SETTLE_SPRING: Transition = { type: 'spring', stiffness: 520, damping: 30, mass: 0.8 };

export interface FriendsRankUpProps {
  open: boolean;
  change: RankChange | null;
  language: AppLanguage;
  tier: EffectTier;
  exam: boolean;
  /** Your account picture, if any. */
  meAvatar?: string | null;
  /** Equipped Discord-style 3D avatar frame id, if any. */
  meFrame?: string;
  onClose: () => void;
}

/** Seeded pseudo-random so particles don't reshuffle on every render. */
function rand(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function FriendsRankUpImpl({ open, change, language, tier, exam, meAvatar, meFrame, onClose }: FriendsRankUpProps) {
  const reduced = Boolean(useReducedMotion());
  const gate = resolveEffectGate({ tier, exam, reducedMotion: reduced });
  const still = !gate.allowContinuousMotion || gate.scale < 0.5;
  const show = open && !exam && change !== null;
  return (
    <AnimatePresence>
      {show && change && (
        <Board key={`${change.from}-${change.to}`} change={change} language={language} still={still}
          shake={gate.allowShake} particles={gate.allowParticles} scale={gate.scale} meAvatar={meAvatar} meFrame={meFrame} onClose={onClose} />
      )}
    </AnimatePresence>
  );
}

export const FriendsRankUp = memo(FriendsRankUpImpl);

function Board({
  change,
  language,
  still,
  shake,
  particles,
  scale,
  meAvatar,
  meFrame,
  onClose,
}: {
  change: RankChange;
  language: AppLanguage;
  still: boolean;
  shake: boolean;
  particles: boolean;
  scale: number;
  meAvatar?: string | null;
  meFrame?: string;
  onClose: () => void;
}) {
  const en = language === 'en';
  const titleId = useId();
  const climb = climbTier(change.to);
  const boss = climb === 'boss';
  // Prism skin + confetti only for the podium and the boss: every climb on an 11-place board is
  // "top 10", so that no longer marks anything special.
  const top10 = climb !== 'climb';
  const jump = change.from - change.to;
  const [phase, setPhase] = useState<Phase>(still ? 'done' : 'enter');
  const boardControls = useAnimationControls();
  const boardRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  // Travel time grows a little with the distance, so a 6-place climb reads as a climb.
  const travelMs = Math.min(900, 420 + jump * 70);

  useEffect(() => {
    if (still) return;
    const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
    const lift = 880;
    const travel = lift + 460;
    const hang = travel + travelMs;
    const slam = hang + 110;
    const impact = slam + 140;
    const timers = [
      at(lift, () => {
        setPhase('lift');
        playRankLift();
      }),
      at(travel, () => setPhase('travel')),
      at(hang, () => setPhase('hang')),
      at(slam, () => setPhase('slam')),
      at(impact, () => {
        setPhase('impact');
        playRankSlam();
        if (shake) {
          void boardControls.start({
            x: [0, -10 * scale, 8 * scale, -5 * scale, 2 * scale, 0],
            y: [0, 11 * scale, -5 * scale, 3 * scale, -1 * scale, 0],
            rotateX: [0, -7.5 * scale, 3.8 * scale, -1.6 * scale, 0.5 * scale, 0],
            rotateY: [0, 2.2 * scale, -1.4 * scale, 0.6 * scale, 0],
            scale: [1, 0.962, 1.014, 0.996, 1],
            transition: { duration: 0.54, ease: 'easeOut' },
          });
        }
      }),
      at(impact + 260, () => (top10 ? playCelebrate() : playChime())),
      at(impact + 900, () => setPhase('done')),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [still, travelMs, shake, scale, top10, boardControls]);

  // Confetti over the board when the new rank is top 10.
  useEffect(() => {
    if (!top10 || !particles || (phase !== 'impact' && !(still && phase === 'done'))) return;
    if (still) return;
    const box = boardRef.current?.getBoundingClientRect();
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const cx = box ? (box.left + box.width / 2) / vw : 0.5;
    const top = box ? box.top / vh : 0.2;
    const left = box ? box.left / vw : 0.3;
    const right = box ? box.right / vw : 0.7;
    const n = Math.round((boss ? 110 : 70) * scale);
    const base = { colors: boss ? GOLD : PRISM, disableForReducedMotion: true, zIndex: 160, scalar: 1.05, ticks: 260 };
    void confetti({ ...base, particleCount: n, angle: 62, spread: 64, startVelocity: 52, origin: { x: left, y: top + 0.32 } });
    void confetti({ ...base, particleCount: n, angle: 118, spread: 64, startVelocity: 52, origin: { x: right, y: top + 0.32 } });
    const t = window.setTimeout(() => {
      void confetti({ ...base, particleCount: Math.round((boss ? 180 : 110) * scale), spread: 160, startVelocity: 30, gravity: 0.7, origin: { x: cx, y: Math.max(0, top - 0.04) } });
    }, 420);
    const t2 = boss
      ? window.setTimeout(() => {
          void confetti({ ...base, colors: PRISM, particleCount: Math.round(90 * scale), spread: 100, startVelocity: 44, origin: { x: cx, y: top + 0.5 } });
        }, 900)
      : 0;
    return () => {
      window.clearTimeout(t);
      if (t2) window.clearTimeout(t2);
    };
  }, [phase, top10, boss, particles, still, scale]);

  useEffect(() => {
    if (phase === 'done') continueRef.current?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const swapped = phase === 'travel' || phase === 'hang' || phase === 'slam' || phase === 'impact' || phase === 'done';
  const order = swapped ? change.after : change.before;
  const landed = phase === 'impact' || phase === 'done';
  const lifted = phase === 'lift' || phase === 'travel' || phase === 'hang';
  const slots = useMemo(() => withGaps(visiblePositions(change.total, change.from, change.to)), [change]);
  const passedIds = useMemo(() => new Set(change.passed.map((f) => f.id)), [change]);
  const beforeMinutes = useMemo(() => new Map(change.before.map((f) => [f.id, f.minutes])), [change]);
  const myAfter = change.after.find((f) => f.isMe)?.minutes ?? 0;
  const target = nextAbove(change.after);
  const targetNeed = target ? minutesToPass(target, myAfter) : 0;
  const passedNames = change.passed.map((f) => f.name);
  const passedText = passedNames.length === 1
    ? passedNames[0]
    : `${passedNames.slice(0, 2).join(', ')}${passedNames.length > 2 ? (en ? ` +${passedNames.length - 2}` : ` và ${passedNames.length - 2} người khác`) : ''}`;

  const rowLayout: Transition = phase === 'travel'
    ? { duration: travelMs / 1000, ease: [0.45, 0, 0.2, 1] }
    : SETTLE_SPRING;

  return (
    <motion.div
      className="frk-backdrop"
      data-top10={top10}
      data-tier={climb}
      data-phase={phase}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: 0.26 }}
      onClick={(e) => {
        if (e.target === e.currentTarget && phase === 'done') onClose();
      }}
    >
      <div className="frk-stage" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="frk-headline-slot">
        <AnimatePresence>
          {landed && (
            <motion.div
              className="frk-headline"
              initial={still ? { opacity: 0 } : { opacity: 0, y: 26, scale: 0.86, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              transition={still ? { duration: 0.2 } : { type: 'spring', stiffness: 300, damping: 20, delay: 0.08 }}
            >
              {boss ? (
                <motion.span
                  className="frk-top10-chip is-boss"
                  initial={still ? false : { y: -40, rotate: -18, opacity: 0 }}
                  animate={{ y: 0, rotate: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 14, delay: 0.12 }}
                >
                  <Crown size={14} strokeWidth={2.3} aria-hidden="true" /> {en ? 'Final Boss down' : 'Trùm Cuối đã gục'}
                </motion.span>
              ) : top10 ? (
                <span className="frk-top10-chip">
                  <Medal size={13} strokeWidth={2.2} aria-hidden="true" /> Top 3
                </span>
              ) : null}
              <span className="frk-headline-rank" aria-hidden="true">
                <span className="frk-hash">#</span>
                {change.to}
              </span>
              <p className="frk-headline-text" role="status">
                {boss
                  ? en ? 'You took down the Final Boss!' : 'Bạn đã hạ gục Trùm Cuối!'
                  : en ? `You climbed to #${change.to} today` : `Bạn đã lên hạng ${change.to} hôm nay`}
              </p>
              <p className="frk-headline-sub">
                {boss
                  ? en ? 'Top of the board today' : 'Đứng đầu bảng hôm nay'
                  : en ? `Passed ${passedText}, up ${jump} ${jump === 1 ? 'place' : 'places'}` : `Vượt qua ${passedText}, tăng ${jump} bậc`}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        </div>

        <motion.div
          ref={boardRef}
          className="frk-board"
          initial={still ? { opacity: 0 } : { opacity: 0, y: 42, rotateX: 14, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.97, transition: { duration: 0.18 } }}
          transition={still ? { duration: 0.2 } : { type: 'spring', stiffness: 210, damping: 24, mass: 0.9 }}
        >
          <motion.div className="frk-board-inner" animate={boardControls}>
            {top10 && <span className="frk-prism-rim" aria-hidden="true" />}
            <header className="frk-board-head">
              <span className="frk-board-icon" aria-hidden="true">
                <Users size={16} strokeWidth={2} />
              </span>
              <div>
                <h2 id={titleId}>{en ? 'Daily leaderboard' : 'Bảng xếp hạng ngày'}</h2>
                <small>{en ? 'Focus time today' : 'Thời gian Focus hôm nay'}</small>
              </div>
              <button type="button" className="frk-close" onClick={onClose} aria-label={en ? 'Close' : 'Đóng'}>
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </header>

            <ol className="frk-list">
              {slots.map((pos, i) => {
                if (pos === null) {
                  return (
                    <li key={`gap-${slots[i - 1]}`} className="frk-gap" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </li>
                  );
                }
                const f = order[pos - 1];
                if (!f) return null;
                return (
                  <Row
                    key={f.id}
                    friend={f}
                    meAvatar={meAvatar}
                    meFrame={meFrame}
                    knocked={passedIds.has(f.id)}
                    knockIndex={change.passed.findIndex((p) => p.id === f.id)}
                    startMinutes={beforeMinutes.get(f.id) ?? f.minutes}
                    pos={pos}
                    en={en}
                    phase={phase}
                    lifted={Boolean(f.isMe) && lifted}
                    landed={landed}
                    still={still}
                    particles={particles}
                    top10={top10}
                    fromRank={change.from}
                    layoutTransition={rowLayout}
                  />
                );
              })}
            </ol>

            {particles && !still && phase === 'impact' && <Debris />}
          </motion.div>
        </motion.div>

        <AnimatePresence>
          {phase === 'done' && (
            <motion.div
              className="frk-actions"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
            >
              {target && (
                <p className="frk-next">
                  <Target size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    {en ? <>Next: <strong>{target.name}</strong>, {formatFocusMinutes(targetNeed, true)} to go</>
                      : <>Tiếp theo: <strong>{target.name}</strong>, còn {formatFocusMinutes(targetNeed, false)}</>}
                  </span>
                </p>
              )}
              <button ref={continueRef} type="button" className="frk-continue" onClick={onClose}>
                <Trophy size={15} strokeWidth={2.1} aria-hidden="true" />
                {boss ? (en ? 'Claim the throne' : 'Lên ngôi') : en ? 'Keep climbing' : 'Tiếp tục leo hạng'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function Row({
  friend,
  meAvatar,
  meFrame,
  knocked,
  knockIndex,
  startMinutes,
  pos,
  en,
  phase,
  lifted,
  landed,
  still,
  particles,
  top10,
  fromRank,
  layoutTransition,
}: {
  friend: FriendStanding;
  meAvatar?: string | null;
  meFrame?: string;
  knocked: boolean;
  knockIndex: number;
  startMinutes: number;
  pos: number;
  en: boolean;
  phase: Phase;
  lifted: boolean;
  landed: boolean;
  still: boolean;
  particles: boolean;
  top10: boolean;
  fromRank: number;
  layoutTransition: Transition;
}) {
  const me = Boolean(friend.isMe);
  // Your number keeps the old rank until the card hits the board.
  const shown = me && !landed ? fromRank : pos;
  const podium = shown <= 3 ? shown : 0;

  // Everyone's minutes tick up while the card travels; yours land on impact.
  const countNow = me ? landed : phase !== 'enter' && phase !== 'lift';
  const cardAnimate = !me && knocked && !still && phase === 'impact'
    ? { y: [0, 8, -2.5, 0], rotate: [0, -1.6, 0.8, 0], scale: [1, 0.965, 1.012, 1] }
    : !me || still
    ? { scale: 1, y: 0, z: 0, rotateX: 0, rotateY: 0, scaleY: 1 }
    : lifted
      ? { scale: 1.15, y: phase === 'hang' ? -24 : -20, z: 65, rotateX: -14, rotateY: 4, scaleY: 1 }
      : phase === 'slam'
        ? { scale: 1, y: 0, z: 0, rotateX: 0, rotateY: 0, scaleY: 1 }
        : phase === 'impact'
          ? { scale: [1.05, 1], y: 0, z: 0, rotateX: 0, rotateY: 0, scaleY: [0.88, 1.035, 1] }
          : { scale: 1, y: 0, z: 0, rotateX: 0, rotateY: 0, scaleY: 1 };

  const cardTransition: Transition = !me && knocked && phase === 'impact'
    ? { duration: 0.46, ease: 'easeOut', delay: 0.02 + Math.max(0, knockIndex) * 0.035 }
    : !me
    ? SETTLE_SPRING
    : lifted
      ? { type: 'spring', stiffness: 300, damping: 16, mass: 0.85 }
      : phase === 'slam'
        ? { duration: 0.14, ease: SLAM_EASE }
        : phase === 'impact'
          ? { duration: 0.36, ease: [0.2, 0, 0, 1] }
          : SETTLE_SPRING;

  return (
    <motion.li
      layout="position"
      transition={{ layout: layoutTransition }}
      className={`frk-row${me ? ' is-me' : ''}${podium ? ` is-podium-${podium}` : ''}${friend.boss ? ' is-boss' : ''}`}
      data-lifted={lifted}
      style={{ '--frk-hue': friend.hue, zIndex: me ? 5 : 1 } as CSSProperties}
      aria-current={me ? 'true' : undefined}
    >
      {me && lifted && <span className="frk-ghost-slot" aria-hidden="true" />}
      {me && lifted && !still && <span className="frk-speed-streaks" aria-hidden="true" />}
      <motion.div className="frk-card" animate={cardAnimate} transition={cardTransition}>
        <span className="frk-rank" aria-label={`${en ? 'Rank' : 'Hạng'} ${shown}`}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={shown}
              className="frk-rank-num"
              initial={still ? { opacity: 0 } : me ? { rotateX: -90, opacity: 0, scale: 1.6 } : { y: -10, opacity: 0 }}
              animate={{ rotateX: 0, y: 0, opacity: 1, scale: 1 }}
              exit={still ? { opacity: 0 } : me ? { rotateX: 90, opacity: 0 } : { y: 10, opacity: 0 }}
              transition={me ? { type: 'spring', stiffness: 380, damping: 18 } : { duration: 0.22, ease: [0.2, 0, 0, 1] }}
            >
              {shown}
            </motion.span>
          </AnimatePresence>
        </span>
        <RivalAvatar friend={friend} meAvatar={meAvatar} meFrame={meFrame} className="frk-avatar" size={15} />
        <span className="frk-name">
          {friend.name}
          {me && friend.name !== (en ? 'You' : 'Bạn') && <em>{en ? 'You' : 'Bạn'}</em>}
        </span>
        <span className="frk-minutes">
          <CountUp from={startMinutes} to={friend.minutes} run={countNow} still={still} en={en} />
        </span>
        {me && !still && phase === 'impact' && <span className="frk-impact-flash" aria-hidden="true" />}
        {me && (top10 || landed) && landed && (
          <span className={`frk-me-sheen${phase === 'impact' && !still ? ' is-sweeping' : ''}`} aria-hidden="true" />
        )}
      </motion.div>
      {me && !still && phase === 'impact' && (
        <>
          <span className="frk-shock" aria-hidden="true" />
          <span className="frk-shock-outer" aria-hidden="true" />
        </>
      )}
      {me && particles && !still && phase === 'impact' && <Dust />}
    </motion.li>
  );
}

/** Focus minutes that count from `from` to `to` once `run` turns on. */
function CountUp({ from, to, run, still, en }: { from: number; to: number; run: boolean; still: boolean; en: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shownRef = useRef(from);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = run ? to : from;
    if (still || shownRef.current === target) {
      shownRef.current = target;
      el.textContent = formatFocusMinutes(target, en);
      return;
    }
    const controls = animate(shownRef.current, target, {
      duration: 0.75,
      ease: [0.2, 0, 0, 1],
      onUpdate: (v) => {
        shownRef.current = Math.round(v);
        el.textContent = formatFocusMinutes(shownRef.current, en);
      },
    });
    return () => controls.stop();
  }, [from, to, run, still, en]);
  return <span ref={ref}>{formatFocusMinutes(from, en)}</span>;
}

/** Puffs that blow out sideways along the row where the card hit. */
function Dust() {
  const puffs = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const r = rand(i + 1);
        const r2 = rand(i + 41);
        return {
          i,
          left: side < 0 ? 4 + r * 18 : 78 + r * 18,
          size: 14 + r2 * 26,
          dx: side * (36 + r * 110),
          dy: -6 + r2 * 34,
          delay: r2 * 0.06,
          dur: 0.7 + r * 0.45,
        };
      }),
    [],
  );
  return (
    <span className="frk-dust" aria-hidden="true">
      {puffs.map((p) => (
        <motion.span
          key={p.i}
          className="frk-puff"
          style={{ left: `${p.left}%`, width: p.size, height: p.size }}
          initial={{ x: 0, y: 0, scale: 0.3, opacity: 0.85 }}
          animate={{ x: p.dx, y: p.dy, scale: 1.7, opacity: 0 }}
          transition={{ duration: p.dur, delay: p.delay, ease: [0.1, 0.7, 0.3, 1] }}
        />
      ))}
    </span>
  );
}

/** Grit shaken loose from the bottom edge of the board, falling with gravity. */
function Debris() {
  const chips = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const r = rand(i + 7);
        const r2 = rand(i + 77);
        return {
          i,
          left: 4 + r * 92,
          size: 2 + r2 * 4.5,
          fall: 90 + r2 * 170,
          drift: (r - 0.5) * 40,
          spin: (r2 - 0.5) * 540,
          delay: 0.04 + r * 0.22,
          dur: 0.75 + r2 * 0.55,
          dust: i % 3 === 0,
        };
      }),
    [],
  );
  return (
    <span className="frk-debris" aria-hidden="true">
      {chips.map((c) => (
        <motion.span
          key={c.i}
          className={c.dust ? 'frk-chip is-dust' : 'frk-chip'}
          style={{ left: `${c.left}%`, width: c.dust ? c.size * 4 : c.size, height: c.dust ? c.size * 4 : c.size }}
          initial={{ y: -4, x: 0, opacity: 0, rotate: 0 }}
          animate={{ y: [-4, 10, c.fall], x: [0, c.drift * 0.3, c.drift], opacity: [0, 1, 0], rotate: c.spin }}
          transition={{ duration: c.dur, delay: c.delay, ease: [0.4, 0, 0.9, 0.6], times: [0, 0.18, 1] }}
        />
      ))}
    </span>
  );
}
