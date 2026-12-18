/**
 * The personal status line on the floating mini clock ("Tùng đang tập trung, đừng làm phiền nha").
 * Pure: the renderer picks the line and sends it to the mini clock window as plain text.
 */
import type { AppLanguage } from '../types';

export type MiniClockStatusMode = 'fun' | 'calm' | 'custom' | 'off';
export type IslandLayoutId = 'alcove_split' | 'music_stage' | 'cinema_bar';
export type IslandAnchorId = 'top_center' | 'below_tabs' | 'bottom_center' | 'bottom_right';
export type IslandVisibilityMode = 'always' | 'auto_slim' | 'event_only';
export type IslandReactionKind =
  | 'focus_complete'
  | 'focus_start'
  | 'focus_patrol'
  | 'idle_curious'
  | 'halfway'
  | 'last_minute'
  | 'shield_blocked'
  | 'paused_reminder'
  | 'break_done'
  | 'streak_up'
  | 'music_vibe';
export type IslandReactionStyle = 'lively' | 'minimal' | 'milestones';
export type IslandReactionFrequency = 'frequent' | 'balanced' | 'low';
export type IslandReactionActionId = 'start_break' | 'start_next_focus' | 'resume_focus' | 'open_focus';
export interface IslandReactionCta {
  label: string;
  action: IslandReactionActionId;
}
export interface IslandReactionPayload {
  id: string;
  kind: IslandReactionKind;
  title: string;
  subtitle?: string;
  durationMs?: number;
  forceShow?: boolean;
  cta?: IslandReactionCta;
  secondaryCta?: IslandReactionCta;
}
export type IslandStyleId = 'dark_glass' | 'liquid_clear' | 'obsidian' | 'aurora_edge';
export type IslandSizeId = 'compact' | 'standard' | 'wide';
export type IslandAccentId = 'auto' | 'ice' | 'amber' | 'cyan' | 'lavender';
export type IslandBgPresetId = 'none' | 'midnight_glass' | 'sakura_mist' | 'aurora_borealis' | 'sunset_ember';
export type IslandLedMode = 'off' | 'rainbow' | 'siri' | 'cyber' | 'aurora' | 'sunset' | 'comet';
export type IslandLedSpeed = 'slow' | 'normal' | 'fast';
export type IslandLedGlow = 'subtle' | 'normal' | 'vivid';

export interface MiniClockPrefs {
  /** Show your account avatar (or Mochi) inside the progress ring. */
  showAvatar: boolean;
  statusMode: MiniClockStatusMode;
  /** Used when statusMode is 'custom'. */
  customStatus: string;
  /** MacBook Dynamic Island spatial layout preset. */
  layout: IslandLayoutId;
  /** Screen anchor preset (below_tabs avoids covering browser tab bars). */
  anchor: IslandAnchorId;
  /** Expressive reaction pop-ups (animated Like, milestones, Shield lock). */
  reactionsEnabled: boolean;
  /** Visual personality style for Dynamic Island reactions. */
  reactionStyle: IslandReactionStyle;
  /** How often living idle/patrol reactions appear. */
  reactionFrequency: IslandReactionFrequency;
  /** Keep secondary ambient reactions compact (pill badge) instead of full Showtime takeover. */
  reactionCompactSecondary: boolean;
  /** Dynamic Island visual material preset. */
  style: IslandStyleId;
  /** Animated LED border mode around the Dynamic Island pill. */
  ledMode: IslandLedMode;
  /** Speed of the animated LED border. */
  ledSpeed: IslandLedSpeed;
  /** Glow intensity of the animated LED border. */
  ledGlow: IslandLedGlow;
  /** Dynamic Island expanded width preset. */
  size: IslandSizeId;
  /** Dynamic Island accent hue. */
  accent: IslandAccentId;
  /** Dynamic Island independent transparency (0..1). */
  transparency: number;
  /** Curated Dynamic Island wallpaper gradient preset. */
  bgPreset: IslandBgPresetId;
  /** Optional custom uploaded wallpaper data URL (<= 260 KB). */
  bgImage: string | null;
  /** Render custom wallpaper/preset as translucent frosted glass letting background shine through. */
  bgTransparent: boolean;
  /** Hide Dynamic Island from Windows screenshots / screen sharing (setContentProtection). */
  hideInScreenshots: boolean;
  /** Show compact synced lyric snippet on the resting pill. */
  showCompactLyrics: boolean;
  /** Show 5-bar music waveform on the resting pill. */
  showWaveform: boolean;
  /** Expand automatically on mouse hover. */
  hoverExpand: boolean;
  /** Optional small delay before expanding on mouse hover (false = instant). */
  hoverDelay: boolean;
  /** Always show Dynamic Island when app is minimized (even when Focus is idle). */
  alwaysOnMinimize: boolean;
  /** Anti-clutter visibility behavior: always visible, 8s auto-slim notch, or event-only. */
  visibilityMode: IslandVisibilityMode;
  /** Automatically hide Dynamic Island while a fullscreen app/video/game is active. */
  hideOnFullscreen: boolean;
  /** Calm Mode: dim to ~55% opacity, pause EQ waveform & hide scrolling lyrics while unhovered. */
  calmMode: boolean;
  /** Smart Ghost: quick cursor passes dim to ~18% and click through; hover 250ms opens controls. */
  smartGhost: boolean;
}

export const DEFAULT_MINI_CLOCK_PREFS: MiniClockPrefs = {
  showAvatar: true,
  statusMode: 'fun',
  customStatus: '',
  layout: 'alcove_split',
  anchor: 'top_center',
  reactionsEnabled: true,
  reactionStyle: 'lively',
  reactionFrequency: 'low',
  reactionCompactSecondary: true,
  style: 'dark_glass',
  ledMode: 'off',
  ledSpeed: 'normal',
  ledGlow: 'normal',
  size: 'standard',
  accent: 'auto',
  transparency: 0.82,
  bgPreset: 'none',
  bgImage: null,
  bgTransparent: true,
  hideInScreenshots: false,
  showCompactLyrics: true,
  showWaveform: true,
  hoverExpand: true,
  hoverDelay: false,
  alwaysOnMinimize: true,
  visibilityMode: 'always',
  hideOnFullscreen: true,
  calmMode: false,
  smartGhost: false,
};

export const MINI_CLOCK_CUSTOM_MAX = 48;

export function resolveMiniClockPrefs(p: Partial<MiniClockPrefs> | undefined | null): MiniClockPrefs {
  const mode = p?.statusMode;
  const layout = p?.layout;
  const anchor = p?.anchor;
  const style = p?.style;
  const size = p?.size;
  const accent = p?.accent;
  const bgPreset = p?.bgPreset;
  const rawTransp = Number(p?.transparency);
  const visibilityMode = p?.visibilityMode;
  const reactionStyle = p?.reactionStyle;
  const reactionFrequency = p?.reactionFrequency;
  const transparency = Number.isFinite(rawTransp)
    ? Math.max(0, Math.min(1, rawTransp))
    : DEFAULT_MINI_CLOCK_PREFS.transparency;
  const rawImg = typeof p?.bgImage === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(p.bgImage) && p.bgImage.length <= 400_000
    ? p.bgImage
    : null;
  return {
    showAvatar: p?.showAvatar ?? DEFAULT_MINI_CLOCK_PREFS.showAvatar,
    statusMode: mode === 'calm' || mode === 'custom' || mode === 'off' || mode === 'fun' ? mode : 'fun',
    customStatus: typeof p?.customStatus === 'string' ? p.customStatus.slice(0, MINI_CLOCK_CUSTOM_MAX) : '',
    layout:
      layout === 'alcove_split' || layout === 'music_stage' || layout === 'cinema_bar'
        ? layout
        : 'alcove_split',
    anchor:
      anchor === 'top_center' || anchor === 'below_tabs' || anchor === 'bottom_center' || anchor === 'bottom_right'
        ? anchor
        : 'top_center',
    reactionsEnabled: p?.reactionsEnabled ?? DEFAULT_MINI_CLOCK_PREFS.reactionsEnabled,
    reactionStyle:
      reactionStyle === 'minimal' || reactionStyle === 'milestones' ? reactionStyle : 'lively',
    reactionFrequency:
      reactionFrequency === 'frequent' || reactionFrequency === 'balanced' ? reactionFrequency : 'low',
    reactionCompactSecondary: p?.reactionCompactSecondary ?? DEFAULT_MINI_CLOCK_PREFS.reactionCompactSecondary,
    style:
      style === 'dark_glass' || style === 'liquid_clear' || style === 'obsidian' || style === 'aurora_edge'
        ? style
        : 'dark_glass',
    ledMode:
      p?.ledMode === 'rainbow' ||
      p?.ledMode === 'siri' ||
      p?.ledMode === 'cyber' ||
      p?.ledMode === 'aurora' ||
      p?.ledMode === 'sunset' ||
      p?.ledMode === 'comet'
        ? p.ledMode
        : 'off',
    ledSpeed: p?.ledSpeed === 'slow' || p?.ledSpeed === 'fast' ? p.ledSpeed : 'normal',
    ledGlow: p?.ledGlow === 'subtle' || p?.ledGlow === 'vivid' ? p.ledGlow : 'normal',
    size: size === 'compact' || size === 'standard' || size === 'wide' ? size : 'standard',
    accent:
      accent === 'auto' || accent === 'ice' || accent === 'amber' || accent === 'cyan' || accent === 'lavender'
        ? accent
        : 'auto',
    transparency,
    bgPreset:
      bgPreset === 'midnight_glass' || bgPreset === 'sakura_mist' || bgPreset === 'aurora_borealis' || bgPreset === 'sunset_ember'
        ? bgPreset
        : 'none',
    bgImage: rawImg,
    bgTransparent: p?.bgTransparent ?? DEFAULT_MINI_CLOCK_PREFS.bgTransparent,
    hideInScreenshots: p?.hideInScreenshots ?? DEFAULT_MINI_CLOCK_PREFS.hideInScreenshots,
    showCompactLyrics: p?.showCompactLyrics ?? DEFAULT_MINI_CLOCK_PREFS.showCompactLyrics,
    showWaveform: p?.showWaveform ?? DEFAULT_MINI_CLOCK_PREFS.showWaveform,
    hoverExpand: p?.hoverExpand ?? DEFAULT_MINI_CLOCK_PREFS.hoverExpand,
    hoverDelay: Boolean(p?.hoverDelay),
    alwaysOnMinimize: p?.alwaysOnMinimize ?? DEFAULT_MINI_CLOCK_PREFS.alwaysOnMinimize,
    visibilityMode:
      visibilityMode === 'auto_slim' || visibilityMode === 'event_only' ? visibilityMode : 'always',
    hideOnFullscreen: p?.hideOnFullscreen !== false,
    calmMode: Boolean(p?.calmMode),
    smartGhost: Boolean(p?.smartGhost),
  };
}

type Line = (name: string) => string;

/** Focus, fun. `{name}` is the display name, or "Mình"/"I" style copy when there is none. */
const FUN_VI: Line[] = [
  (n) => `${n} đang tập trung, đừng làm phiền nha`,
  (n) => `${n} đang cày, có gì nhắn sau nhé`,
  () => 'Chế độ không làm phiền: BẬT',
  () => 'Ai gõ cửa bây giờ sẽ bị Mochi cắn',
  (n) => `${n} đang bận làm người giỏi`,
  () => 'Đang nạp kiến thức, đừng rút phích',
  () => 'Không nhận việc vặt lúc này',
  (n) => `Suỵt… ${n} đang vào guồng`,
];
const FUN_EN: Line[] = [
  (n) => `${n} is focusing. Please don't disturb`,
  (n) => `${n} is grinding. Message later`,
  () => 'Do not disturb: ON',
  () => 'Knock now and Mochi bites',
  (n) => `${n} is busy getting smarter`,
  () => 'Loading knowledge. Do not unplug',
  () => 'Not taking side quests right now',
  (n) => `Shh… ${n} is in the zone`,
];
const CALM_VI: Line[] = [(n) => `${n} đang tập trung`];
const CALM_EN: Line[] = [(n) => `${n} is focusing`];

export interface MiniClockStatusInput {
  prefs: MiniClockPrefs;
  /** Display name; empty means no name was set. */
  name: string;
  phase: 'focus' | 'break';
  status: 'active' | 'paused' | 'break-offer';
  lang: AppLanguage;
  /** Changes every ~45 s so the fun line rotates. */
  seed: number;
}

export function miniClockStatusLine(input: MiniClockStatusInput): string {
  const { prefs, phase, status, lang, seed } = input;
  const en = lang === 'en';
  if (prefs.statusMode === 'off') return '';
  if (status === 'paused') {
    return prefs.statusMode === 'fun'
      ? en ? 'Grabbing water, back in a sec' : 'Đi rót nước, quay lại liền'
      : en ? 'Back in a moment' : 'Sẽ quay lại ngay';
  }
  if (phase === 'break') {
    return prefs.statusMode === 'fun'
      ? en ? 'On a break. Stretch those legs' : 'Đang nghỉ giải lao, duỗi chân tí'
      : en ? 'On a break' : 'Đang nghỉ giải lao';
  }
  if (prefs.statusMode === 'custom') {
    const own = prefs.customStatus.trim();
    if (own) return own.slice(0, MINI_CLOCK_CUSTOM_MAX);
  }
  const name = input.name.trim() || (en ? 'Someone' : 'Chủ nhân');
  const pool = prefs.statusMode === 'calm' ? (en ? CALM_EN : CALM_VI) : en ? FUN_EN : FUN_VI;
  const i = ((Math.floor(seed) % pool.length) + pool.length) % pool.length;
  return pool[i](name);
}

export interface IslandReactionTimings {
  firstIdleMs: number;
  idleMinMs: number;
  idleRangeMs: number;
  firstPatrolMs: number;
  patrolMinMs: number;
  patrolRangeMs: number;
  pausedSec: number;
  forceShowStart: boolean;
  allowInitialIdle: boolean;
  allowPatrol: boolean;
}

/** Exact schedule for living Dynamic Island pop-ups across the 3 frequency tiers. */
export function getReactionTimings(freq: IslandReactionFrequency): IslandReactionTimings {
  if (freq === 'balanced') {
    return {
      firstIdleMs: 480_000,
      idleMinMs: 900_000,
      idleRangeMs: 300_000,
      firstPatrolMs: 480_000,
      patrolMinMs: 900_000,
      patrolRangeMs: 300_000,
      pausedSec: 300,
      forceShowStart: false,
      allowInitialIdle: false,
      allowPatrol: true,
    };
  }
  if (freq === 'frequent') {
    return {
      firstIdleMs: 120_000,
      idleMinMs: 360_000,
      idleRangeMs: 240_000,
      firstPatrolMs: 240_000,
      patrolMinMs: 420_000,
      patrolRangeMs: 180_000,
      pausedSec: 180,
      forceShowStart: true,
      allowInitialIdle: true,
      allowPatrol: true,
    };
  }
  return {
    firstIdleMs: 900_000,
    idleMinMs: 1_200_000,
    idleRangeMs: 600_000,
    firstPatrolMs: 0,
    patrolMinMs: 0,
    patrolRangeMs: 0,
    pausedSec: 420,
    forceShowStart: false,
    allowInitialIdle: false,
    allowPatrol: false,
  };
}


// ── Smart, non-spam Focus nudges for the Dynamic Island center slot ──────────────
// Mirrored (copy-for-copy) by the NUDGES table inside electron/mini-clock.html.
export type FocusNudgeKind = 'session_start' | 'halfway' | 'paused_3m' | 'final_minute' | 'break_cue' | 'low_battery';

/** Hard word budget for every nudge so it always fits the single center slot. */
export const FOCUS_NUDGE_MAX_WORDS = 8;
/** Minimum gap between two nudges of any kind (anti-spam). */
export const FOCUS_NUDGE_COOLDOWN_MS = 90_000;
/** Show the resume nudge once the session has been paused this long. */
export const FOCUS_NUDGE_PAUSED_SEC = 180;
/** Last-minute lock-in cue (also the window where lyrics duck). */
export const FOCUS_NUDGE_FINAL_SEC = 60;

export interface FocusNudge {
  kind: FocusNudgeKind;
  text: string;
  cta?: { label: string; action: IslandReactionActionId };
}

export function nudgeWordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

const BREAK_CUES_VI = ['Uống ngụm nước nhé', 'Rời mắt khỏi màn hình 20 giây', 'Đứng dậy duỗi vai một chút'];
const BREAK_CUES_EN = ['Sip some water', 'Look away for 20 seconds', 'Stand up, roll your shoulders'];

export function focusNudge(kind: FocusNudgeKind, lang: AppLanguage, opts: { goal?: string; batteryPct?: number; cueIndex?: number } = {}): FocusNudge {
  const en = lang === 'en';
  switch (kind) {
    case 'session_start': {
      const goal = (opts.goal ?? '').trim().split(/\s+/).slice(0, 4).join(' ');
      return { kind, text: goal ? (en ? `Goal: ${goal}` : `Mục tiêu: ${goal}`) : en ? 'One goal. Begin.' : 'Một mục tiêu. Bắt đầu.' };
    }
    case 'halfway':
      return { kind, text: en ? 'Halfway. Relax shoulders, breathe' : 'Nửa chặng rồi. Thả lỏng vai, thở sâu' };
    case 'paused_3m':
      return { kind, text: en ? 'Paused a while. Ready?' : 'Tạm dừng khá lâu. Tiếp nhé?', cta: { label: en ? 'Resume' : 'Tiếp tục', action: 'resume_focus' } };
    case 'final_minute':
      return { kind, text: en ? 'Final minute. Lock in' : 'Phút cuối. Dồn sức nào' };
    case 'break_cue': {
      const pool = en ? BREAK_CUES_EN : BREAK_CUES_VI;
      const i = (((opts.cueIndex ?? 0) % pool.length) + pool.length) % pool.length;
      return { kind, text: pool[i] };
    }
    case 'low_battery': {
      const pct = Math.max(0, Math.min(100, Math.round(opts.batteryPct ?? 15)));
      return { kind, text: en ? `Battery ${pct}% — plug in` : `Pin còn ${pct}% — cắm sạc nhé` };
    }
  }
}

export interface FocusNudgeGate {
  kind: FocusNudgeKind;
  nowMs: number;
  lastShownMs: number;
  /** Kinds already shown in this session (each session-bound kind fires once). */
  shownThisSession: ReadonlySet<FocusNudgeKind>;
  examMode: boolean;
  calmMode: boolean;
}

/** Exam/Calm silence every nudge; otherwise one-per-session kinds + a global cooldown. */
export function shouldShowFocusNudge(g: FocusNudgeGate): boolean {
  if (g.examMode || g.calmMode) return false;
  if (g.kind !== 'break_cue' && g.shownThisSession.has(g.kind)) return false;
  // The final-minute cue is time-critical, so it only needs to clear a short gap.
  const gap = g.kind === 'final_minute' ? 15_000 : FOCUS_NUDGE_COOLDOWN_MS;
  return g.nowMs - g.lastShownMs >= gap;
}

/** Lyrics yield to Focus: ducked in Calm Mode, during a nudge, or in the last 60 s of a focus sprint. */
export function shouldDuckLyrics(o: { calmMode: boolean; nudgeActive: boolean; focusActive: boolean; phase: 'focus' | 'break'; remainingSec: number | null }): boolean {
  if (o.calmMode || o.nudgeActive) return true;
  return o.focusActive && o.phase === 'focus' && o.remainingSec !== null && o.remainingSec <= FOCUS_NUDGE_FINAL_SEC;
}
