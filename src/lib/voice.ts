/**
 * Bilingual Voice engine: plays pre-recorded offline clips (`./voice/<id>.mp3`)
 * in Vietnamese or English, falling back to Web Speech API (`vi-VN` / `en-US`) if unavailable.
 *
 * - No overlapping speech: equal/higher priority cancels lower priority.
 * - Nudge lines enforce a minimum spacing gap to avoid annoyance.
 * - Tracks pending delayed timers so `stopVoice()` or higher-priority cues cancel them cleanly.
 */
import type { AppLanguage } from '../types';
import { getVoiceScripts, pickVoiceLine, type VoiceCategory, type VoiceLine } from './voice-scripts';

export type VoicePriority = 'nudge' | 'celebrate';

const PRIORITY_RANK: Record<VoicePriority, number> = { nudge: 1, celebrate: 2 };
/** Minimum gap between two nudge lines (celebrations ignore it). */
const NUDGE_MIN_GAP_MS = 15_000;

let voiceEnabled = true;
let voiceVolume = 0.8;
let voiceLanguage: AppLanguage = 'vi';
/** Per-line loudness multiplier (strict warnings are spoken louder). */
let activeBoost = 1;
let current: { audio: HTMLAudioElement | null; priority: number } | null = null;
let pending: { timer: number; priority: number } | null = null;
let lastNudgeAt = 0;
const lastIdByCategory = new Map<string, string>();
const missingClips = new Set<string>();
const speakingListeners = new Set<(speaking: boolean) => void>();
let speakingState = false;

function emitSpeaking(next: boolean): void {
  if (speakingState === next) return;
  speakingState = next;
  for (const cb of speakingListeners) {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  }
}

export function onVoiceSpeakingChange(cb: (speaking: boolean) => void): () => void {
  speakingListeners.add(cb);
  return () => {
    speakingListeners.delete(cb);
  };
}

export interface SpokenLine extends VoiceLine {
  category: VoiceCategory;
}

export interface VoiceDebugApi {
  history: SpokenLine[];
}

declare global {
  interface Window {
    __ontapVoiceDebug?: VoiceDebugApi;
  }
}

function debugRecord(line: SpokenLine): void {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return;
  const dbg = (window.__ontapVoiceDebug ??= { history: [] });
  dbg.history.push(line);
  if (dbg.history.length > 50) dbg.history.shift();
}

export function setVoiceLanguage(lang: AppLanguage): void {
  voiceLanguage = lang === 'en' ? 'en' : 'vi';
}

export function getVoiceLanguage(): AppLanguage {
  return voiceLanguage;
}

export function configureVoice(enabled: boolean, volume: number, language?: AppLanguage): void {
  voiceEnabled = enabled;
  voiceVolume = Math.max(0, Math.min(1, volume));
  if (language) {
    voiceLanguage = language === 'en' ? 'en' : 'vi';
  }
  if (!enabled) stopVoice();
  if (current?.audio) current.audio.volume = effectiveVolume();
}

export function stopVoice(): void {
  if (pending !== null) {
    if (typeof window !== 'undefined') {
      window.clearTimeout(pending.timer);
    }
    pending = null;
  }
  if (current?.audio) {
    try {
      current.audio.pause();
    } catch {
      // ignore
    }
  }
  current = null;
  emitSpeaking(false);
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // ignore
  }
}

function effectiveVolume(): number {
  return Math.max(0, Math.min(1, voiceVolume * activeBoost));
}

function findSystemVoice(lang: AppLanguage): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis?.getVoices() ?? [];
    const prefix = lang === 'en' ? 'en' : 'vi';
    return (
      voices.find((v) => v.lang?.toLowerCase().startsWith(lang === 'en' ? 'en-us' : 'vi-vn')) ??
      voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) ??
      null
    );
  } catch {
    return null;
  }
}

/** True when the Web Speech fallback has a matching system voice available. */
export function hasSystemVietnameseVoice(): boolean {
  return findSystemVoice('vi') !== null;
}

export function hasSystemVoice(lang: AppLanguage = voiceLanguage): boolean {
  return findSystemVoice(lang) !== null;
}

function speakWithSystemVoice(text: string, priority: number, lang: AppLanguage): boolean {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  const voice = findSystemVoice(lang);
  if (!synth || !voice) return false;
  try {
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = voice;
    utter.lang = voice.lang;
    utter.rate = lang === 'en' ? 0.98 : 0.95;
    utter.pitch = lang === 'en' ? 1.02 : 1.05;
    utter.volume = effectiveVolume();
    utter.onend = () => {
      if (current?.audio === null) {
        current = null;
        emitSpeaking(false);
      }
    };
    utter.onerror = () => {
      if (current?.audio === null) {
        current = null;
        emitSpeaking(false);
      }
    };
    current = { audio: null, priority };
    emitSpeaking(true);
    synth.speak(utter);
    return true;
  } catch {
    emitSpeaking(false);
    return false;
  }
}

function playLine(line: VoiceLine, priority: number, lang: AppLanguage): void {
  if (missingClips.has(line.id)) {
    speakWithSystemVoice(line.text, priority, lang);
    return;
  }
  const audio = new Audio(`./voice/${line.id}.mp3`);
  audio.volume = effectiveVolume();
  audio.preload = 'auto';
  current = { audio, priority };
  emitSpeaking(true);
  const clear = () => {
    if (current?.audio === audio) {
      current = null;
      emitSpeaking(false);
    }
  };
  audio.addEventListener('ended', clear, { once: true });
  audio.addEventListener(
    'error',
    () => {
      missingClips.add(line.id);
      if (current?.audio === audio) {
        current = null;
        if (!speakWithSystemVoice(line.text, priority, lang)) {
          emitSpeaking(false);
        }
      }
    },
    { once: true }
  );
  audio.play().catch(() => {
    // Autoplay rejection or decode failure: try the system voice once.
    if (current?.audio === audio) {
      current = null;
      if (!speakWithSystemVoice(line.text, priority, lang)) {
        emitSpeaking(false);
      }
    }
  });
}

export interface SpeakOptions {
  priority?: VoicePriority;
  /** Delay before speaking (lets the chime finish first). */
  delayMs?: number;
  /** Bypass the nudge min-gap (e.g. the settings "test voice" button). */
  force?: boolean;
  /** Optional language override (defaults to active voiceLanguage). */
  language?: AppLanguage;
  /** Loudness multiplier for this line (default 1; clamped to the 0..1 output range). */
  volumeBoost?: number;
}

/**
 * Speaks a random line of `category` in the active language.
 * Returns the chosen line (even when voice is muted so callers can show matching text),
 * or null when suppressed by the nudge spacing gap.
 */
export function speak(category: VoiceCategory, options: SpeakOptions = {}): SpokenLine | null {
  const lang = options.language ?? voiceLanguage;
  const priorityName =
    options.priority ??
    (category === 'focus_complete' ||
    category === 'focus_perfect' ||
    category === 'card_mastered' ||
    category === 'review_combo' ||
    category === 'goal' ||
    category === 'all_done'
      ? 'celebrate'
      : 'nudge');
  const priority = PRIORITY_RANK[priorityName];
  const nowMs = Date.now();

  if (
    priorityName === 'nudge' &&
    category !== 'session_kickoff' &&
    !options.force &&
    nowMs - lastNudgeAt < NUDGE_MIN_GAP_MS
  ) {
    return null;
  }

  const scripts = getVoiceScripts(lang);
  const cacheKey = `${lang}:${category}`;
  const line = pickVoiceLine(scripts[category], lastIdByCategory.get(cacheKey) ?? null);
  lastIdByCategory.set(cacheKey, line.id);
  const spoken: SpokenLine = { ...line, category };
  debugRecord(spoken);

  if (!voiceEnabled || typeof window === 'undefined') return spoken;
  // Never interrupt a higher-priority playing or queued line (e.g. praise) with a nudge.
  if (current && current.priority > priority) return spoken;
  if (pending && pending.priority > priority) return spoken;
  // The session kickoff greeting must not swallow the first real reminder.
  if (priorityName === 'nudge' && category !== 'session_kickoff') lastNudgeAt = nowMs;

  if (pending !== null) {
    window.clearTimeout(pending.timer);
    pending = null;
  }

  const run = () => {
    if (!voiceEnabled) return;
    if (current && current.priority > priority) return;
    stopVoice();
    activeBoost = Math.max(0.5, options.volumeBoost ?? 1);
    playLine(line, priority, lang);
  };
  if (options.delayMs && options.delayMs > 0) {
    const timer = window.setTimeout(() => {
      pending = null;
      run();
    }, options.delayMs);
    pending = { timer, priority };
  } else {
    run();
  }
  return spoken;
}
