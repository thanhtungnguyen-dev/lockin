import { DEFAULT_MUSIC_PALETTE4, paletteFromPixels, type MusicPalette } from './music-analysis';
import type {
  MusicVfxIntensity,
  PerformanceProfile,
  RankEffectIntensity,
} from '../types';

export interface AudioBands {
  bass: number;
  mid: number;
  treble: number;
}

export interface MusicEnvelope {
  bass: number;
  mid: number;
  treble: number;
  bassAvg: number;
  beatImpulse: number;
  shakeX: number;
  shakeY: number;
  pulseScale: number;
  bobY: number;
  bobRot: number;
  silenceSec: number;
  sleepFactor: number;
  vibing: boolean;
  phase: number;
}

export interface MusicVfxBudget {
  scale: number;
  dprCap: number;
  fpsCap: number;
  bokehCount: number;
  raindropCount: number;
}

export interface LoopbackAudioMonitor {
  /** Legacy 3-band sample. */
  sample: () => AudioBands | null;
  /** Fill `out` (length `bins`) with the byte spectrum of the latest FFT frame. */
  sampleSpectrum: (out: Uint8Array<ArrayBuffer>) => void;
  sampleRate: number;
  fftSize: number;
  bins: number;
  dispose: () => void;
}

export type LoopbackFailure = 'unsupported' | 'denied' | 'no-audio';

export const MUSIC_FFT_SIZE = 2048;

export const DEFAULT_MUSIC_PALETTE: [string, string, string] = [
  '#6366f1',
  '#ec4899',
  '#38bdf8',
];

export function extractYouTubeVideoId(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') {
        const id = parts[1] ?? '';
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveMusicVfxScale(
  intensity: RankEffectIntensity,
  profile: PerformanceProfile,
  vfxIntensity: MusicVfxIntensity = 'vivid'
): MusicVfxBudget {
  if (intensity === 'off') {
    return { scale: 0, dprCap: 1, fpsCap: 0, bokehCount: 0, raindropCount: 0 };
  }
  const intensityMul =
    intensity === 'minimal' ? 0.55 : intensity === 'balanced' ? 0.85 : 1.05;
  const profileMul =
    profile === 'battery_saver' ? 0.65 : profile === 'balanced' ? 0.9 : 1.08;
  const userMul =
    vfxIntensity === 'subtle' ? 0.55 : vfxIntensity === 'normal' ? 0.9 : 1.32;
  const scale = Math.round(intensityMul * profileMul * userMul * 100) / 100;
  const dprCap = profile === 'battery_saver' ? 1 : 1.5;
  const fpsCap = profile === 'battery_saver' ? 30 : 60;
  const bokehCount = Math.max(12, Math.round(32 * Math.min(1.5, scale)));
  const raindropCount = Math.max(10, Math.round(24 * Math.min(1.4, scale)));
  return { scale, dprCap, fpsCap, bokehCount, raindropCount };
}

export function computeAudioBands(freqData: Uint8Array): AudioBands {
  const n = freqData.length;
  if (n === 0) return { bass: 0, mid: 0, treble: 0 };
  const bassEnd = Math.max(1, Math.floor(n * 0.12));
  const midEnd = Math.max(bassEnd + 1, Math.floor(n * 0.48));
  let bSum = 0;
  let mSum = 0;
  let tSum = 0;
  for (let i = 0; i < n; i++) {
    if (i < bassEnd) bSum += freqData[i];
    else if (i < midEnd) mSum += freqData[i];
    else tSum += freqData[i];
  }
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  return {
    bass: clamp01(bSum / (bassEnd * 255)),
    mid: clamp01(mSum / ((midEnd - bassEnd) * 255)),
    treble: clamp01(tSum / (Math.max(1, n - midEnd) * 255)),
  };
}

export function createInitialMusicEnvelope(): MusicEnvelope {
  return {
    bass: 0,
    mid: 0,
    treble: 0,
    bassAvg: 0.12,
    beatImpulse: 0,
    shakeX: 0,
    shakeY: 0,
    pulseScale: 1,
    bobY: 0,
    bobRot: 0,
    silenceSec: 0,
    sleepFactor: 1,
    vibing: false,
    phase: 0,
  };
}

export function stepBeatEnvelope(
  prev: MusicEnvelope,
  bands: AudioBands,
  dtSec: number,
  intensityScale = 1,
  options?: { shakeEnabled?: boolean; hasLoopback?: boolean }
): MusicEnvelope {
  const dt = Math.max(0.001, Math.min(0.05, dtSec));
  const hasLoopback = options?.hasLoopback ?? false;
  const shakeEnabled = options?.shakeEnabled ?? true;

  const isSilent =
    hasLoopback && bands.bass < 0.012 && bands.mid < 0.012 && bands.treble < 0.012;
  const silenceSec = isSilent ? prev.silenceSec + dt : 0;
  const targetSleep = silenceSec > 5 ? 0.14 : 1;
  const sleepRate = 1 - Math.exp(-dt * (targetSleep < prev.sleepFactor ? 1.5 : 3.2));
  const sleepFactor = prev.sleepFactor + (targetSleep - prev.sleepFactor) * sleepRate;

  const attack = 1 - Math.exp(-dt * 19);
  const release = 1 - Math.exp(-dt * 6.5);
  const avgRate = 1 - Math.exp(-dt * 1.8);

  const bass = prev.bass + (bands.bass - prev.bass) * (bands.bass > prev.bass ? attack : release);
  const mid = prev.mid + (bands.mid - prev.mid) * (bands.mid > prev.mid ? attack : release);
  const treble = prev.treble + (bands.treble - prev.treble) * (bands.treble > prev.treble ? attack : release);
  const bassAvg = prev.bassAvg + (bass - prev.bassAvg) * avgRate;

  const onset = bass - bassAvg * 1.15;
  let beatImpulse = prev.beatImpulse * Math.exp(-dt * 8.2);
  if (onset > 0.04 && prev.beatImpulse < 0.5) {
    beatImpulse = Math.min(1, Math.max(beatImpulse, onset * 4.4));
  }

  const nextPhase = prev.phase + dt * (5.2 + bass * 4.8);
  const sleeping = sleepFactor < 0.35;

  let shakeX = 0;
  let shakeY = 0;
  let pulseScale = 1;
  if (shakeEnabled && !sleeping) {
    const amp = Math.min(2.4, beatImpulse * 2.2 * intensityScale * sleepFactor);
    shakeX = Math.max(-2.4, Math.min(2.4, Math.sin(nextPhase * 3.1) * amp));
    shakeY = Math.max(-2.4, Math.min(2.4, Math.cos(nextPhase * 2.4) * amp * 0.8));
    pulseScale =
      1 + Math.min(0.022, (bass * 0.013 + beatImpulse * 0.009) * intensityScale * sleepFactor);
  }

  const bobScale = Math.min(1.4, intensityScale) * sleepFactor;
  const bobY = Math.max(0, Math.min(3.0, (bass * 1.8 + beatImpulse * 1.2) * bobScale));
  const bobRot = Math.max(
    -5.0,
    Math.min(5.0, Math.sin(nextPhase * 0.85) * (0.9 + bass * 2.6 + beatImpulse * 1.4) * bobScale)
  );
  const vibing = sleepFactor > 0.45 && (!hasLoopback || bass > 0.04 || mid > 0.04);

  return {
    bass,
    mid,
    treble,
    bassAvg,
    beatImpulse,
    shakeX,
    shakeY,
    pulseScale,
    bobY,
    bobRot,
    silenceSec,
    sleepFactor,
    vibing,
    phase: nextPhase,
  };
}

/**
 * 4-colour calm palette from the YouTube thumbnail (k-means -> OKLCH, chroma clamped).
 * The thumbnail is only sampled for colour; the user's background image is never replaced.
 */
export async function extractThumbnailPalette(videoId: string): Promise<MusicPalette> {
  if (typeof document === 'undefined' || !videoId) return DEFAULT_MUSIC_PALETTE4;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(DEFAULT_MUSIC_PALETTE4), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_MUSIC_PALETTE4);
          return;
        }
        // Skip the letterbox bars of hqdefault thumbnails.
        ctx.drawImage(img, 0, img.naturalHeight * 0.125, img.naturalWidth, img.naturalHeight * 0.75, 0, 0, 32, 24);
        resolve(paletteFromPixels(ctx.getImageData(0, 0, 32, 24).data));
      } catch {
        resolve(DEFAULT_MUSIC_PALETTE4);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(DEFAULT_MUSIC_PALETTE4);
    };
    img.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  });
}

export async function createLoopbackAudioMonitor(
  onFailure?: (reason: LoopbackFailure) => void,
): Promise<LoopbackAudioMonitor | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
    onFailure?.('unsupported');
    return null;
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
    });
    for (const vt of stream.getVideoTracks()) {
      vt.stop();
      stream.removeTrack(vt);
    }
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      onFailure?.('no-audio');
      return null;
    }
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) {
      for (const at of audioTracks) at.stop();
      onFailure?.('unsupported');
      return null;
    }
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = MUSIC_FFT_SIZE;
    // Light analyser smoothing: our own attack/release smoothing runs afterwards, and heavy
    // smoothing here would add latency and blur onsets.
    analyser.smoothingTimeConstant = 0.35;
    analyser.minDecibels = -92;
    analyser.maxDecibels = -18;
    source.connect(analyser);
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    return {
      sample: () => {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        analyser.getByteFrequencyData(freqData);
        return computeAudioBands(freqData);
      },
      sampleSpectrum: (out: Uint8Array<ArrayBuffer>) => {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        analyser.getByteFrequencyData(out);
      },
      sampleRate: ctx.sampleRate,
      fftSize: MUSIC_FFT_SIZE,
      bins: analyser.frequencyBinCount,
      dispose: () => {
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        for (const at of stream.getTracks()) at.stop();
        void ctx.close().catch(() => {});
      },
    };
  } catch (err) {
    if (typeof console !== 'undefined') console.warn('[music-vfx] loopback capture unavailable:', err);
    onFailure?.('denied');
    return null;
  }
}
