/**
 * Lightweight Tactile Micro-SFX synthesizer via Web Audio API.
 * Warm low-passed sine/triangle envelopes (gain <= 0.04),
 * automatically silenced in Exam Mode or when sound effects are disabled.
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = true;
let sfxVolume = 0.7;

const MAX_PEAK_GAIN = 0.04;
const SILENCE = 0.0001;

export function configureMicroSfx(enabled: boolean, volume = 0.7): void {
  sfxEnabled = enabled;
  sfxVolume = Math.max(0, Math.min(1, volume));
}

function isSilenced(): boolean {
  if (!sfxEnabled || sfxVolume <= 0) return true;
  if (typeof document !== 'undefined' && document.documentElement.dataset.exam === 'true') {
    return true;
  }
  return false;
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

interface MicroVoice {
  type: OscillatorType;
  startFreq: number;
  endFreq: number;
  durationSec: number;
  gain: number;
  cutoffHz: number;
  delaySec?: number;
}

function triggerVoice(voice: MicroVoice): void {
  if (isSilenced()) return;
  const ctx = getContext();
  if (!ctx) return;

  const t0 = ctx.currentTime + (voice.delaySec ?? 0);
  const dur = Math.max(0.025, voice.durationSec);
  const peak = Math.min(MAX_PEAK_GAIN, Math.max(SILENCE, voice.gain * sfxVolume));

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gainNode = ctx.createGain();

  osc.type = voice.type;
  osc.frequency.setValueAtTime(voice.startFreq, t0);
  if (voice.endFreq !== voice.startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, voice.endFreq), t0 + dur * 0.75);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(voice.cutoffHz, t0);
  filter.Q.setValueAtTime(0.6, t0);

  gainNode.gain.setValueAtTime(SILENCE, t0);
  gainNode.gain.linearRampToValueAtTime(peak, t0 + 0.005);
  gainNode.gain.exponentialRampToValueAtTime(SILENCE, t0 + dur);

  osc.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(t0);
  osc.stop(t0 + dur + 0.01);
}

/** Subtle tactile tick for tab & navigation switches. */
export function playTabTick(): void {
  triggerVoice({
    type: 'triangle',
    startFreq: 520,
    endFreq: 660,
    durationSec: 0.042,
    gain: 0.024,
    cutoffHz: 1800,
  });
}

/** Soft rounded pop for buttons, pills, and toggles. */
export function playSoftPop(): void {
  triggerVoice({
    type: 'sine',
    startFreq: 320,
    endFreq: 490,
    durationSec: 0.06,
    gain: 0.032,
    cutoffHz: 1600,
  });
}

/** Crisp double-step micro-tick for completing a task or check item. */
export function playCheckTick(): void {
  triggerVoice({
    type: 'sine',
    startFreq: 620,
    endFreq: 760,
    durationSec: 0.045,
    gain: 0.026,
    cutoffHz: 2100,
  });
  triggerVoice({
    type: 'sine',
    startFreq: 860,
    endFreq: 980,
    durationSec: 0.055,
    gain: 0.024,
    cutoffHz: 2200,
    delaySec: 0.032,
  });
}

/** Warm tactile sweep for flashcard flips. */
export function playCardFlip(): void {
  triggerVoice({
    type: 'triangle',
    startFreq: 270,
    endFreq: 410,
    durationSec: 0.075,
    gain: 0.026,
    cutoffHz: 1400,
  });
}

/** Gentle two-note harmonic chime for calm positive feedback. */
export function playGentleChime(): void {
  triggerVoice({
    type: 'sine',
    startFreq: 523.25,
    endFreq: 523.25,
    durationSec: 0.16,
    gain: 0.028,
    cutoffHz: 2200,
  });
  triggerVoice({
    type: 'sine',
    startFreq: 659.25,
    endFreq: 659.25,
    durationSec: 0.2,
    gain: 0.026,
    cutoffHz: 2400,
    delaySec: 0.065,
  });
}
