/**
 * Offline Multi-Layer Procedural Web Audio Soundscape Engine (Ambient Studio).
 *
 * - 12 distinct procedural offline sound layers grouped into 4 categories:
 *   rain, nature, cozy, focus — zero external audio files or network access.
 * - Routed through a shared DynamicsCompressorNode (anti-clipping limiter) ->
 *   duckGain (voice speaking ducking) -> masterGain -> ctx.destination.
 * - Smooth `setTargetAtTime` gain ramps with zero-click crossfaded loop seams.
 * - 100% backward-compatible with legacy single-track exports
 *   (`AmbientTrackId`, `AMBIENT_TRACKS`, `startAmbient`, `stopAmbient`,
 *    `setAmbientVolume`, `getAmbientState`).
 */
import type { AmbientLayerId, AmbientPresetId, AmbientSettings } from '../types';
import { onVoiceSpeakingChange } from './voice';

export type AmbientTrackId = 'rain' | 'brown' | 'cafe' | 'hearth';
export const AMBIENT_TRACKS: readonly AmbientTrackId[] = ['rain', 'brown', 'cafe', 'hearth'];

export type AmbientCategory = 'rain' | 'nature' | 'cozy' | 'focus';

export interface AmbientLayerMeta {
  id: AmbientLayerId;
  category: AmbientCategory;
  defaultVolume: number;
}

export interface AmbientPresetMeta {
  id: AmbientPresetId;
  layers: Partial<Record<AmbientLayerId, number>>;
  masterVolume: number;
}

export interface AmbientMixerSnapshot {
  playing: boolean;
  masterVolume: number;
  activePresetId: AmbientPresetId | null;
  layers: Partial<Record<AmbientLayerId, number>>;
  ducked: boolean;
}

export const AMBIENT_LAYERS: readonly AmbientLayerMeta[] = [
  // Rain
  { id: 'rain', category: 'rain', defaultVolume: 0.65 },
  { id: 'heavy_rain', category: 'rain', defaultVolume: 0.55 },
  { id: 'thunder', category: 'rain', defaultVolume: 0.4 },
  // Nature
  { id: 'forest', category: 'nature', defaultVolume: 0.6 },
  { id: 'wind', category: 'nature', defaultVolume: 0.5 },
  { id: 'ocean', category: 'nature', defaultVolume: 0.6 },
  // Cozy
  { id: 'hearth', category: 'cozy', defaultVolume: 0.55 },
  { id: 'cafe', category: 'cozy', defaultVolume: 0.5 },
  { id: 'library', category: 'cozy', defaultVolume: 0.45 },
  // Focus
  { id: 'brown', category: 'focus', defaultVolume: 0.55 },
  { id: 'pink', category: 'focus', defaultVolume: 0.45 },
  { id: 'fan', category: 'focus', defaultVolume: 0.5 },
] as const;

export const AMBIENT_PRESETS: Record<AmbientPresetId, AmbientPresetMeta> = {
  rainy_night: {
    id: 'rainy_night',
    masterVolume: 0.62,
    layers: { rain: 0.72, thunder: 0.3, hearth: 0.35 },
  },
  deep_focus: {
    id: 'deep_focus',
    masterVolume: 0.55,
    layers: { brown: 0.65, pink: 0.28, fan: 0.22 },
  },
  cozy_cafe: {
    id: 'cozy_cafe',
    masterVolume: 0.58,
    layers: { cafe: 0.68, rain: 0.34, hearth: 0.25 },
  },
  forest_escape: {
    id: 'forest_escape',
    masterVolume: 0.6,
    layers: { forest: 0.74, wind: 0.42, rain: 0.22 },
  },
  midnight_coding: {
    id: 'midnight_coding',
    masterVolume: 0.56,
    layers: { rain: 0.5, brown: 0.48, fan: 0.32 },
  },
  quiet_library: {
    id: 'quiet_library',
    masterVolume: 0.5,
    layers: { library: 0.7, pink: 0.24, rain: 0.18 },
  },
  ocean_retreat: {
    id: 'ocean_retreat',
    masterVolume: 0.6,
    layers: { ocean: 0.78, wind: 0.36 },
  },
  stormy_evening: {
    id: 'stormy_evening',
    masterVolume: 0.64,
    layers: { heavy_rain: 0.74, thunder: 0.52, wind: 0.38 },
  },
  zen_mode: {
    id: 'zen_mode',
    masterVolume: 0.52,
    layers: { forest: 0.52, ocean: 0.42, pink: 0.22 },
  },
};

const VALID_LAYER_IDS = new Set<AmbientLayerId>(AMBIENT_LAYERS.map((l) => l.id));
const LOOP_SECONDS = 4;

interface ActiveLayerNodes {
  source: AudioBufferSourceNode;
  gain: GainNode;
  extras: AudioNode[];
  oscillators: OscillatorNode[];
}

let ctx: AudioContext | null = null;
let limiter: DynamicsCompressorNode | null = null;
let duckGain: GainNode | null = null;
let masterGain: GainNode | null = null;
let unsubVoice: (() => void) | null = null;
let isMutedByDuck = false;

const activeLayers = new Map<AmbientLayerId, ActiveLayerNodes>();
const bufferCache = new Map<AmbientLayerId, AudioBuffer>();

// Logical mixer state (mirrors AudioGraph and remains inspectable in Node tests)
let mixerPlaying = false;
let mixerMasterVolume = 0.55;
let mixerActivePresetId: AmbientPresetId | null = null;
let mixerLayers: Partial<Record<AmbientLayerId, number>> = {};

// Legacy single-track tracker for backward compatibility with `getAmbientState()`
let activeTrack: AmbientTrackId | null = null;
let currentVolume = 0.45;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function sanitizeLayers(
  raw: Partial<Record<AmbientLayerId, number>> | undefined | null
): Partial<Record<AmbientLayerId, number>> {
  const out: Partial<Record<AmbientLayerId, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    const id = k as AmbientLayerId;
    if (!VALID_LAYER_IDS.has(id)) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const clamped = clamp01(v);
    if (clamped > 0.001) {
      out[id] = clamped;
    }
  }
  return out;
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!ctx) {
    ctx = new AudioCtx();

    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-12, ctx.currentTime);
    limiter.knee.setValueAtTime(18, ctx.currentTime);
    limiter.ratio.setValueAtTime(6, ctx.currentTime);
    limiter.attack.setValueAtTime(0.005, ctx.currentTime);
    limiter.release.setValueAtTime(0.18, ctx.currentTime);

    duckGain = ctx.createGain();
    duckGain.gain.setValueAtTime(isMutedByDuck ? 0.25 : 1, ctx.currentTime);

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);

    limiter.connect(duckGain);
    duckGain.connect(masterGain);
    masterGain.connect(ctx.destination);
  }

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  if (!unsubVoice) {
    let voice=false, fanfare=false, timer=0;
    const updateDuck=()=>{
      const speaking=voice || fanfare;
      isMutedByDuck = speaking;
      if (ctx && duckGain) {
        const t = ctx.currentTime;
        duckGain.gain.cancelScheduledValues(t);
        duckGain.gain.setTargetAtTime(speaking ? 0.25 : 1, t, 0.14);
      }
    };
    const onFanfare=()=>{
      fanfare=true;updateDuck();window.clearTimeout(timer);
      timer=window.setTimeout(()=>{fanfare=false;updateDuck();},1500);
    };
    window.addEventListener('lockin-fanfare',onFanfare);
    const unsubscribe=onVoiceSpeakingChange(s=>{voice=s;updateDuck();});
    unsubVoice=()=>{unsubscribe();window.removeEventListener('lockin-fanfare',onFanfare);window.clearTimeout(timer);};
  }

  return ctx;
}

function buildLayerBuffer(audio: AudioContext, layer: AmbientLayerId): AudioBuffer {
  const cached = bufferCache.get(layer);
  if (cached && cached.sampleRate === audio.sampleRate) {
    return cached;
  }

  const sampleRate = audio.sampleRate;
  const seconds = layer === 'thunder' || layer === 'ocean' ? 6 : LOOP_SECONDS;
  const length = Math.max(sampleRate * seconds, 44100);
  const buffer = audio.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let lastBrown = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let crackleEnv = 0;
    let dropEnv = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      const phase = (i / length) * Math.PI * 2;

      switch (layer) {
        case 'brown': {
          lastBrown = (lastBrown + 0.02 * white) / 1.02;
          out[i] = lastBrown * 3.1;
          break;
        }
        case 'pink': {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          out[i] = (b0 + b1 + b2 + b3 + white * 0.08) * 0.14;
          break;
        }
        case 'rain': {
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
          break;
        }
        case 'heavy_rain': {
          b0 = 0.996 * b0 + white * 0.12;
          b1 = 0.94 * b1 + white * 0.36;
          if (Math.random() < 0.0025) {
            dropEnv = (Math.random() * 0.3 + 0.1) * (Math.random() < 0.5 ? -1 : 1);
          }
          dropEnv *= 0.84;
          out[i] = (b0 + b1 + white * 0.28) * 0.2 + dropEnv * 0.4;
          break;
        }
        case 'thunder': {
          lastBrown = (lastBrown + 0.012 * white) / 1.012;
          const swell = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(phase + ch * 0.4), 3);
          out[i] = lastBrown * 4.2 * swell;
          break;
        }
        case 'forest': {
          b0 = 0.995 * b0 + white * 0.07;
          b1 = 0.92 * b1 + white * 0.15;
          const breeze = 0.65 + 0.35 * Math.sin(phase * 2 + ch * 0.7);
          out[i] = (b0 + b1) * 0.24 * breeze;
          break;
        }
        case 'wind': {
          b0 = 0.992 * b0 + white * 0.09;
          const gust = 0.5 + 0.5 * Math.sin(phase + ch * 0.9);
          out[i] = b0 * 0.45 * (0.4 + 0.6 * gust);
          break;
        }
        case 'ocean': {
          lastBrown = (lastBrown + 0.022 * white) / 1.022;
          b0 = 0.985 * b0 + white * 0.11;
          const wave = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(phase - 0.5 + ch * 0.2), 2);
          out[i] = (lastBrown * 2.4 + b0 * 0.35) * wave;
          break;
        }
        case 'hearth': {
          lastBrown = (lastBrown + 0.018 * white) / 1.018;
          if (Math.random() < 0.00055) {
            crackleEnv = (Math.random() * 0.24 + 0.08) * (Math.random() < 0.5 ? -1 : 1);
          }
          crackleEnv *= 0.88;
          out[i] = lastBrown * 2.8 + crackleEnv;
          break;
        }
        case 'cafe': {
          lastBrown = (lastBrown + 0.025 * white) / 1.025;
          b0 = 0.99 * b0 + white * 0.08;
          out[i] = lastBrown * 2.1 + b0 * 0.35;
          break;
        }
        case 'library': {
          lastBrown = (lastBrown + 0.016 * white) / 1.016;
          if (Math.random() < 0.00018) {
            crackleEnv = (Math.random() * 0.09 + 0.03) * (Math.random() < 0.5 ? -1 : 1);
          }
          crackleEnv *= 0.92;
          out[i] = lastBrown * 1.6 + crackleEnv;
          break;
        }
        case 'fan': {
          lastBrown = (lastBrown + 0.03 * white) / 1.03;
          const hum = Math.sin((i / sampleRate) * Math.PI * 2 * 60) * 0.035;
          out[i] = lastBrown * 2.2 + hum;
          break;
        }
      }
    }

    // Crossfade start & end 256 samples for a seamless zero-click loop seam
    const fadeSamples = Math.min(256, Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const a = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      const mixed = out[i] * a + out[tailIdx] * (1 - a);
      out[i] = mixed;
      out[tailIdx] = mixed;
    }
  }

  bufferCache.set(layer, buffer);
  return buffer;
}

function createLayerGraph(
  audio: AudioContext,
  layer: AmbientLayerId,
  destination: AudioNode,
  initialGain: number
): ActiveLayerNodes {
  const source = audio.createBufferSource();
  source.buffer = buildLayerBuffer(audio, layer);
  source.loop = true;

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, audio.currentTime);
  gain.gain.setTargetAtTime(clamp01(initialGain) * 0.55, audio.currentTime, 0.12);
  gain.connect(destination);

  const extras: AudioNode[] = [];
  const oscillators: OscillatorNode[] = [];

  switch (layer) {
    case 'brown': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260, audio.currentTime);
      lp.Q.setValueAtTime(0.6, audio.currentTime);
      source.connect(lp);
      lp.connect(gain);
      extras.push(lp);
      break;
    }
    case 'pink': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, audio.currentTime);
      lp.Q.setValueAtTime(0.5, audio.currentTime);
      source.connect(lp);
      lp.connect(gain);
      extras.push(lp);
      break;
    }
    case 'fan': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(220, audio.currentTime);
      bp.Q.setValueAtTime(0.7, audio.currentTime);
      source.connect(bp);
      bp.connect(gain);
      extras.push(bp);
      break;
    }
    case 'rain': {
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(220, audio.currentTime);
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2600, audio.currentTime);
      lp.Q.setValueAtTime(0.5, audio.currentTime);

      const lfo = audio.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.18, audio.currentTime);
      const lfoGain = audio.createGain();
      lfoGain.gain.setValueAtTime(380, audio.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();

      source.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      extras.push(hp, lp, lfoGain);
      oscillators.push(lfo);
      break;
    }
    case 'heavy_rain': {
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(180, audio.currentTime);
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, audio.currentTime);
      source.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      extras.push(hp, lp);
      break;
    }
    case 'thunder': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(140, audio.currentTime);
      lp.Q.setValueAtTime(0.8, audio.currentTime);
      source.connect(lp);
      lp.connect(gain);
      extras.push(lp);
      break;
    }
    case 'forest': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, audio.currentTime);
      bp.Q.setValueAtTime(0.55, audio.currentTime);
      source.connect(bp);
      bp.connect(gain);
      extras.push(bp);
      break;
    }
    case 'wind': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, audio.currentTime);
      bp.Q.setValueAtTime(1.1, audio.currentTime);

      const lfo = audio.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, audio.currentTime);
      const lfoGain = audio.createGain();
      lfoGain.gain.setValueAtTime(160, audio.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      lfo.start();

      source.connect(bp);
      bp.connect(gain);
      extras.push(bp, lfoGain);
      oscillators.push(lfo);
      break;
    }
    case 'ocean': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, audio.currentTime);
      lp.Q.setValueAtTime(0.5, audio.currentTime);
      source.connect(lp);
      lp.connect(gain);
      extras.push(lp);
      break;
    }
    case 'cafe': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, audio.currentTime);
      bp.Q.setValueAtTime(0.45, audio.currentTime);
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, audio.currentTime);

      const hum = audio.createOscillator();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(110, audio.currentTime);
      const humGain = audio.createGain();
      humGain.gain.setValueAtTime(0.008, audio.currentTime);
      hum.connect(humGain);
      humGain.connect(gain);
      hum.start();

      source.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
      extras.push(bp, lp, humGain);
      oscillators.push(hum);
      break;
    }
    case 'library': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(380, audio.currentTime);
      bp.Q.setValueAtTime(0.4, audio.currentTime);
      source.connect(bp);
      bp.connect(gain);
      extras.push(bp);
      break;
    }
    case 'hearth': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340, audio.currentTime);
      lp.Q.setValueAtTime(0.55, audio.currentTime);
      source.connect(lp);
      lp.connect(gain);
      extras.push(lp);
      break;
    }
  }

  source.start();
  return { source, gain, extras, oscillators };
}

function teardownLayerNode(node: ActiveLayerNodes, delayed: boolean): void {
  const dispose = () => {
    try {
      node.source.stop();
      node.source.disconnect();
    } catch {
      // ignore
    }
    for (const osc of node.oscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    }
    for (const extra of node.extras) {
      try {
        extra.disconnect();
      } catch {
        // ignore
      }
    }
    try {
      node.gain.disconnect();
    } catch {
      // ignore
    }
  };

  if (delayed && ctx) {
    const t = ctx.currentTime;
    try {
      node.gain.gain.cancelScheduledValues(t);
      node.gain.gain.setTargetAtTime(0, t, 0.06);
    } catch {
      // ignore
    }
    setTimeout(dispose, 220);
  } else {
    dispose();
  }
}

/**
 * Synchronizes the procedural Web Audio engine with `AmbientSettings`.
 * Smoothly ramps active layer gains without restarting already-playing unchanged layers.
 * Returns true if Web Audio playback is active, false in Node/headless or when paused/empty.
 */
export function syncAmbientEngine(ambient: AmbientSettings): boolean {
  const sanitized = sanitizeLayers(ambient.layers);
  const master = clamp01(ambient.masterVolume);
  const activeIds = Object.keys(sanitized) as AmbientLayerId[];
  const shouldPlay = Boolean(ambient.playing) && activeIds.length > 0 && master > 0.001;

  mixerMasterVolume = master;
  mixerActivePresetId = ambient.activePresetId ?? null;
  mixerLayers = sanitized;
  mixerPlaying = shouldPlay;

  if (!shouldPlay) {
    for (const [id, node] of activeLayers.entries()) {
      teardownLayerNode(node, true);
      activeLayers.delete(id);
    }
    if (ctx && masterGain) {
      const t = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(t);
      masterGain.gain.setTargetAtTime(0, t, 0.08);
    }
    return false;
  }

  const audio = ensureContext();
  if (!audio || !limiter || !masterGain) {
    return false;
  }

  const t = audio.currentTime;

  // Tear down layers no longer active
  for (const [id, node] of activeLayers.entries()) {
    if (!(id in sanitized)) {
      teardownLayerNode(node, true);
      activeLayers.delete(id);
    }
  }

  // Smoothly ramp existing layers; start only newly enabled layers
  for (const id of activeIds) {
    const targetVol = sanitized[id] ?? 0;
    const existing = activeLayers.get(id);
    if (existing) {
      existing.gain.gain.cancelScheduledValues(t);
      existing.gain.gain.setTargetAtTime(targetVol * 0.55, t, 0.08);
    } else {
      const created = createLayerGraph(audio, id, limiter, targetVol);
      activeLayers.set(id, created);
    }
  }

  masterGain.gain.cancelScheduledValues(t);
  masterGain.gain.setTargetAtTime(master * 0.5, t, 0.1);
  return true;
}

/** Smoothly fades out and tears down all active ambient layers. */
export function stopAllAmbient(): void {
  activeTrack = null;
  mixerPlaying = false;
  for (const [id, node] of activeLayers.entries()) {
    teardownLayerNode(node, true);
    activeLayers.delete(id);
  }
  if (ctx && masterGain) {
    const t = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setTargetAtTime(0, t, 0.08);
  }
}

/** Returns current multi-layer mixer snapshot for UI & unit tests. */
export function getAmbientMixerSnapshot(): AmbientMixerSnapshot {
  return {
    playing: mixerPlaying,
    masterVolume: mixerMasterVolume,
    activePresetId: mixerActivePresetId,
    layers: { ...mixerLayers },
    ducked: isMutedByDuck,
  };
}

// ---------------------------------------------------------------------------
// Backward-compatible single-track API (used by legacy callers & tests)
// ---------------------------------------------------------------------------

/**
 * Starts the specified procedural ambient track at normalized `volume` (0..1).
 * Returns false outside browser environments or when Web Audio is unavailable.
 */
export function startAmbient(track: AmbientTrackId, volume = currentVolume): boolean {
  currentVolume = clamp01(volume);
  const started = syncAmbientEngine({
    masterVolume: currentVolume,
    playing: true,
    layers: { [track]: 0.8 },
    activePresetId: null,
    savedMixes: [],
    startWithFocus: false,
    pauseDuringBreaks: false,
    continueAfterFocus: false,
    autoRestoreOnLaunch: false,
  });
  activeTrack = started ? track : null;
  return started;
}

/** Smoothly fades out and tears down any playing ambient track. */
export function stopAmbient(): void {
  stopAllAmbient();
}

/** Adjusts ambient playback volume smoothly in the range 0..1. */
export function setAmbientVolume(volume: number): void {
  currentVolume = clamp01(volume);
  mixerMasterVolume = currentVolume;
  if (ctx && masterGain && (activeTrack || mixerPlaying)) {
    const t = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setTargetAtTime(currentVolume * 0.5, t, 0.06);
  }
}

/** Returns current legacy single-track ambient playback state for UI sync and tests. */
export function getAmbientState(): {
  track: AmbientTrackId | null;
  volume: number;
  playing: boolean;
} {
  return {
    track: activeTrack,
    volume: currentVolume,
    playing: activeTrack !== null,
  };
}
