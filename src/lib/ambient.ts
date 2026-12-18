/**
 * Offline Multi-Layer Procedural Web Audio Soundscape Engine v2 (Ambient Studio).
 *
 * - 12 distinct procedural offline sound layers grouped into 4 categories:
 *   rain, nature, cozy, focus — zero external audio files or network access.
 * - Uses Paul Kellet 7-pole Pink Noise, leak-integrated Brown Noise,
 *   Voss-McCartney 1/f organic modulation, synthetic warm room ConvolverNode,
 *   lofi velvet anti-fatigue dip (-3.2 dB @ 3.0 kHz) & warm high-shelf
 *   (-4.5 dB @ 4.2 kHz), and Poisson-scheduled live micro-events (Minnaert raindrops, wood crackles, distant thunder,
 *   songbird chirps, cafe clinks, page turns).
 * - Routed through transparent limiter -> warmBody -> fatigueDip -> warmShelf -> duckGain -> masterGain.
 */
import type { AmbientLayerId, AmbientPresetId, AmbientSettings } from '../types';
import { onVoiceSpeakingChange } from './voice';

export type AmbientTrackId = 'rain' | 'brown' | 'cafe' | 'hearth';
export const AMBIENT_TRACKS: readonly AmbientTrackId[] = ['rain', 'brown', 'cafe', 'hearth'];

export type AmbientCategory = 'rain' | 'nature' | 'cozy' | 'focus';
export type AmbientWarmthMode = 'lofi' | 'natural';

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
const LOOP_SECONDS = 10;

/**
 * Studio-recorded seamless .ogg loops for the 10 real-world ambient layers.
 * `brown` and `pink` remain pure mathematical noise generators.
 */
export const AMBIENT_SAMPLE_URLS: Partial<Record<AmbientLayerId, string>> = {
  rain: './ambient-audio/rain.ogg',
  heavy_rain: './ambient-audio/heavy_rain.ogg',
  thunder: './ambient-audio/thunder.ogg',
  forest: './ambient-audio/forest.ogg',
  wind: './ambient-audio/wind.ogg',
  ocean: './ambient-audio/ocean.ogg',
  hearth: './ambient-audio/hearth.ogg',
  cafe: './ambient-audio/cafe.ogg',
  library: './ambient-audio/library.ogg',
  fan: './ambient-audio/fan.ogg',
};

/**
 * Voss-McCartney 1/f flicker noise generator for organic weather, wind,
 * flame, and wave intensity shifts in [-1, 1] without robotic LFO repetition.
 */
export class VossMcCartneyModulator {
  private readonly rows: number[];
  private readonly range: number;
  private readonly maxCounter: number;
  private counter = 0;

  constructor(rowCount = 5) {
    const count = Math.max(2, Math.min(8, Math.floor(rowCount)));
    this.rows = new Array(count).fill(0).map(() => (Math.random() * 2 - 1) / count);
    this.range = 1 / count;
    this.maxCounter = (1 << count) - 1;
  }

  next(): number {
    const prev = this.counter;
    this.counter = (this.counter + 1) % this.maxCounter;
    const diff = prev ^ this.counter;
    let sum = 0;
    for (let i = 0; i < this.rows.length; i++) {
      if ((diff & (1 << i)) !== 0) {
        this.rows[i] = (Math.random() * 2 - 1) * this.range;
      }
      sum += this.rows[i];
    }
    return Math.max(-1, Math.min(1, sum));
  }
}

interface ActiveLayerNodes {
  source: AudioBufferSourceNode;
  gain: GainNode;
  extras: AudioNode[];
  oscillators: OscillatorNode[];
  cleanups: Array<() => void>;
}

let ctx: AudioContext | null = null;
let limiter: DynamicsCompressorNode | null = null;
let warmBody: BiquadFilterNode | null = null;
let fatigueDip: BiquadFilterNode | null = null;
let warmShelf: BiquadFilterNode | null = null;
let reverbNode: ConvolverNode | null = null;
let reverbGain: GainNode | null = null;
let duckGain: GainNode | null = null;
let masterGain: GainNode | null = null;
let unsubVoice: (() => void) | null = null;
let isMutedByDuck = false;

const LOFI_VINYL_URL = './ambient-audio/lofi_vinyl.ogg';
let vinylBuffer: AudioBuffer | null = null;
let vinylLoadPromise: Promise<AudioBuffer | null> | null = null;
let vinylNode: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let vinylRequested = false;

const activeLayers = new Map<AmbientLayerId, ActiveLayerNodes>();
const bufferCache = new Map<AmbientLayerId, AudioBuffer>();
const sampleBufferCache = new Map<AmbientLayerId, AudioBuffer>();
const sampleLoadPromises = new Map<AmbientLayerId, Promise<AudioBuffer | null>>();
const layerGenerations = new Map<AmbientLayerId, number>();
let shortBurstBuffer: AudioBuffer | null = null;

// Logical mixer state (mirrors AudioGraph and remains inspectable in Node tests)
let mixerPlaying = false;
let mixerMasterVolume = 0.55;
let mixerActivePresetId: AmbientPresetId | null = null;
let mixerLayers: Partial<Record<AmbientLayerId, number>> = {};
let mixerWarmthMode: AmbientWarmthMode = 'lofi';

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

/** Build a velvet warm stereo synthetic room impulse response (1.85s, lowpassed). */
function buildRoomImpulse(audio: AudioContext): AudioBuffer {
  const sampleRate = audio.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * 1.85));
  const ir = audio.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.8);
      const raw = (Math.random() * 2 - 1) * env;
      lp = lp * 0.72 + raw * 0.28;
      data[i] = lp * 0.65;
    }
  }
  return ir;
}

function getShortBurstBuffer(audio: AudioContext): AudioBuffer {
  if (shortBurstBuffer && shortBurstBuffer.sampleRate === audio.sampleRate) {
    return shortBurstBuffer;
  }
  const len = Math.max(1, Math.floor(audio.sampleRate * 0.85));
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + w * 0.099;
    b1 = 0.96 * b1 + w * 0.296;
    b2 = 0.57 * b2 + w * 0.95;
    data[i] = (b0 + b1 + b2 + w * 0.18) * 0.16;
  }
  shortBurstBuffer = buf;
  return buf;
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
    limiter.threshold.setValueAtTime(-6, ctx.currentTime);
    limiter.knee.setValueAtTime(18, ctx.currentTime);
    limiter.ratio.setValueAtTime(2.0, ctx.currentTime);
    limiter.attack.setValueAtTime(0.012, ctx.currentTime);
    limiter.release.setValueAtTime(0.25, ctx.currentTime);

    warmBody = ctx.createBiquadFilter();
    warmBody.type = 'lowshelf';
    warmBody.frequency.setValueAtTime(160, ctx.currentTime);
    warmBody.gain.setValueAtTime(mixerWarmthMode === 'lofi' ? 1.8 : 0, ctx.currentTime);

    fatigueDip = ctx.createBiquadFilter();
    fatigueDip.type = 'peaking';
    fatigueDip.frequency.setValueAtTime(3400, ctx.currentTime);
    fatigueDip.Q.setValueAtTime(0.9, ctx.currentTime);
    fatigueDip.gain.setValueAtTime(mixerWarmthMode === 'lofi' ? -1.8 : 0, ctx.currentTime);

    warmShelf = ctx.createBiquadFilter();
    warmShelf.type = 'highshelf';
    warmShelf.frequency.setValueAtTime(6000, ctx.currentTime);
    warmShelf.gain.setValueAtTime(mixerWarmthMode === 'lofi' ? -3.2 : 0, ctx.currentTime);

    reverbNode = ctx.createConvolver();
    reverbNode.buffer = buildRoomImpulse(ctx);
    reverbGain = ctx.createGain();
    reverbGain.gain.setValueAtTime(0.18, ctx.currentTime);

    duckGain = ctx.createGain();
    duckGain.gain.setValueAtTime(isMutedByDuck ? 0.25 : 1, ctx.currentTime);

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);

    limiter.connect(warmBody);
    warmBody.connect(fatigueDip);
    fatigueDip.connect(warmShelf);
    warmShelf.connect(duckGain);
    reverbNode.connect(reverbGain);
    reverbGain.connect(duckGain);
    duckGain.connect(masterGain);
    masterGain.connect(ctx.destination);
  }

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  if (!unsubVoice) {
    let voice = false;
    let fanfare = false;
    let timer = 0;
    const updateDuck = () => {
      const speaking = voice || fanfare;
      isMutedByDuck = speaking;
      if (ctx && duckGain) {
        const t = ctx.currentTime;
        duckGain.gain.cancelScheduledValues(t);
        duckGain.gain.setTargetAtTime(speaking ? 0.25 : 1, t, 0.14);
      }
    };
    const onFanfare = () => {
      fanfare = true;
      updateDuck();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        fanfare = false;
        updateDuck();
      }, 1500);
    };
    window.addEventListener('lockin-fanfare', onFanfare);
    const unsubscribe = onVoiceSpeakingChange((s) => {
      voice = s;
      updateDuck();
    });
    unsubVoice = () => {
      unsubscribe();
      window.removeEventListener('lockin-fanfare', onFanfare);
      window.clearTimeout(timer);
    };
  }

  return ctx;
}

/** Populate one channel with decorrelated 7-pole Paul Kellet Pink + Brown samples & 2048 cosine seam. */
function buildLayerBuffer(audio: AudioContext, layer: AmbientLayerId): AudioBuffer {
  const cached = bufferCache.get(layer);
  if (cached && cached.sampleRate === audio.sampleRate) {
    return cached;
  }

  const sampleRate = audio.sampleRate;
  const seconds = layer === 'thunder' || layer === 'ocean' ? 14 : LOOP_SECONDS;
  const length = Math.max(sampleRate * seconds, 44100);
  const buffer = audio.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let lastBrown = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      const phase = (i / length) * Math.PI * 2;

      // Full 7-pole Paul Kellet pink noise
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;

      lastBrown = (lastBrown + 0.02 * white) / 1.02;
      const brown = lastBrown * 3.15;

      switch (layer) {
        case 'brown':
          out[i] = brown;
          break;
        case 'pink':
          out[i] = pink * 1.15;
          break;
        case 'rain':
          out[i] = pink * 0.95 + brown * 0.18;
          break;
        case 'heavy_rain':
          out[i] = pink * 1.05 + brown * 0.42;
          break;
        case 'thunder': {
          const swell = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(phase + ch * 0.35), 2.4);
          out[i] = brown * 1.25 * swell;
          break;
        }
        case 'forest': {
          const breeze = 0.72 + 0.28 * Math.sin(phase * 2 + ch * 0.8);
          out[i] = pink * 0.88 * breeze;
          break;
        }
        case 'wind': {
          const gust = 0.48 + 0.52 * Math.sin(phase + ch * 0.95);
          out[i] = (pink * 0.65 + brown * 0.35) * (0.45 + 0.55 * gust);
          break;
        }
        case 'ocean': {
          const wave = 0.26 + 0.74 * Math.pow(0.5 + 0.5 * Math.sin(phase - 0.4 + ch * 0.22), 2.2);
          out[i] = (brown * 0.82 + pink * 0.52) * wave;
          break;
        }
        case 'hearth':
          out[i] = brown * 0.85 + pink * 0.22;
          break;
        case 'cafe':
          out[i] = brown * 0.55 + pink * 0.48;
          break;
        case 'library':
          out[i] = brown * 0.62 + pink * 0.25;
          break;
        case 'fan': {
          // Pure silky air rush without 60Hz tonal buzz
          const blade = 1 + 0.06 * Math.sin((i / sampleRate) * Math.PI * 2 * 11.5);
          out[i] = (brown * 0.75 + pink * 0.22) * blade;
          break;
        }
      }
    }

    // Raised-cosine 2048-sample overlap crossfade for zero-click seamless looping
    const fadeSamples = Math.min(2048, Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const a = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
      const tailIdx = length - fadeSamples + i;
      const mixed = out[i] * a + out[tailIdx] * (1 - a);
      out[i] = mixed;
      out[tailIdx] = mixed;
    }
  }

  bufferCache.set(layer, buffer);
  return buffer;
}

/** Schedule randomized live acoustic micro-events and return a cleanup callback. */
function scheduleMicroEvents(
  minDelayMs: number,
  maxDelayMs: number,
  callback: () => void
): () => void {
  let stopped = false;
  let timer = 0;
  const tick = () => {
    if (stopped) return;
    const delay = minDelayMs + Math.random() * Math.max(0, maxDelayMs - minDelayMs);
    timer = window.setTimeout(() => {
      if (stopped) return;
      callback();
      tick();
    }, delay);
  };
  tick();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}

/** Synthesize a single organic Minnaert raindrop bubble ping into the room graph. */
function triggerMinnaertRaindrop(audio: AudioContext, dest: AudioNode, intensity = 1): void {
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  const pan = audio.createStereoPanner();

  const baseFreq = 520 + Math.random() * 1230;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.86, now + 0.055);

  const peak = (0.018 + Math.random() * 0.028) * intensity;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(peak, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0005, now + 0.065);

  pan.pan.setValueAtTime(Math.random() * 1.1 - 0.55, now);

  osc.connect(g);
  g.connect(pan);
  pan.connect(dest);
  if (reverbNode) pan.connect(reverbNode);

  osc.start(now);
  osc.stop(now + 0.075);
}

/** Synthesize one fireplace wood sap pop / ember crackle. */
function triggerHearthCrackle(audio: AudioContext, dest: AudioNode): void {
  const now = audio.currentTime;
  const len = Math.max(64, Math.floor(audio.sampleRate * (0.01 + Math.random() * 0.012)));
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.6);
  }
  const src = audio.createBufferSource();
  src.buffer = buf;

  const hp = audio.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(1800 + Math.random() * 3000, now);

  const pan = audio.createStereoPanner();
  pan.pan.setValueAtTime(Math.random() * 0.9 - 0.45, now);

  const g = audio.createGain();
  g.gain.setValueAtTime(0.04 + Math.random() * 0.14, now);

  src.connect(hp);
  hp.connect(pan);
  pan.connect(g);
  g.connect(dest);
  if (reverbNode) g.connect(reverbNode);

  src.start(now);
}

/** Synthesize a distant rolling thunderclap sweeping downward in frequency. */
function triggerDistantThunder(audio: AudioContext, dest: AudioNode): void {
  const now = audio.currentTime;
  const dur = 3.6 + Math.random() * 1.6;
  const src = audio.createBufferSource();
  src.buffer = buildLayerBuffer(audio, 'thunder');
  src.loop = true;

  const lp = audio.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(175, now);
  lp.frequency.exponentialRampToValueAtTime(45, now + dur);

  const pan = audio.createStereoPanner();
  pan.pan.setValueAtTime(Math.random() * 0.7 - 0.35, now);

  const g = audio.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.32 + Math.random() * 0.22, now + 0.55);
  g.gain.linearRampToValueAtTime(0.18, now + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);

  src.connect(lp);
  lp.connect(pan);
  pan.connect(g);
  g.connect(dest);
  if (reverbNode) g.connect(reverbNode);

  src.start(now);
  src.stop(now + dur + 0.1);
}

/** Synthesize an ultra-soft distant two-note songbird chirp in the forest canopy. */
function triggerForestBird(audio: AudioContext, dest: AudioNode): void {
  const now = audio.currentTime;
  const pan = audio.createStereoPanner();
  pan.pan.setValueAtTime(Math.random() * 1.1 - 0.55, now);
  pan.connect(dest);
  if (reverbNode) pan.connect(reverbNode);

  const base = 2200 + Math.random() * 1200;
  for (let n = 0; n < 2; n++) {
    const start = now + n * 0.13;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base * (n === 0 ? 1 : 1.14), start);
    osc.frequency.exponentialRampToValueAtTime(base * (n === 0 ? 1.22 : 0.94), start + 0.09);

    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(0.025 + Math.random() * 0.018, start + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0005, start + 0.1);

    osc.connect(g);
    g.connect(pan);
    osc.start(start);
    osc.stop(start + 0.12);
  }
}

/** Synthesize a soft cafe ceramic cup clink OR gentle espresso steam whoosh. */
function triggerCafeAccent(audio: AudioContext, dest: AudioNode): void {
  const now = audio.currentTime;
  const pan = audio.createStereoPanner();
  pan.pan.setValueAtTime(Math.random() * 0.8 - 0.4, now);
  pan.connect(dest);
  if (reverbNode) pan.connect(reverbNode);

  if (Math.random() < 0.55) {
    // Ceramic spoon/saucer clink
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2100 + Math.random() * 900, now);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.025, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.12);
    osc.connect(g);
    g.connect(pan);
    osc.start(now);
    osc.stop(now + 0.14);
  } else {
    // Gentle filtered steam hiss
    const src = audio.createBufferSource();
    src.buffer = getShortBurstBuffer(audio);
    const bp = audio.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.Q.setValueAtTime(1.2, now);
    const g = audio.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.72);
    src.connect(bp);
    bp.connect(g);
    g.connect(pan);
    src.start(now);
    src.stop(now + 0.75);
  }
}

/** Synthesize a soft paper page turn rustle for Quiet Library. */
function triggerLibraryPageTurn(audio: AudioContext, dest: AudioNode): void {
  const now = audio.currentTime;
  const src = audio.createBufferSource();
  src.buffer = getShortBurstBuffer(audio);

  const bp = audio.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1400 + Math.random() * 1100, now);
  bp.Q.setValueAtTime(1.3, now);

  const pan = audio.createStereoPanner();
  pan.pan.setValueAtTime(Math.random() * 0.8 - 0.4, now);

  const g = audio.createGain();
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.045, now + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);

  src.connect(bp);
  bp.connect(pan);
  pan.connect(g);
  g.connect(dest);
  if (reverbNode) g.connect(reverbNode);

  src.start(now);
  src.stop(now + 0.24);
}

/** Attach Voss-McCartney organic modulation to filter frequency + stereo pan. */
function attachVossModulation(
  audio: AudioContext,
  filter: BiquadFilterNode,
  baseFreq: number,
  freqSpan: number,
  panNode?: StereoPannerNode,
  panSpan = 0.22,
  intervalMs = 260
): () => void {
  const voss = new VossMcCartneyModulator(5);
  const timer = window.setInterval(() => {
    const v = voss.next();
    const t = audio.currentTime;
    filter.frequency.setTargetAtTime(Math.max(40, baseFreq + v * freqSpan), t, 0.45);
    if (panNode) {
      panNode.pan.setTargetAtTime(Math.max(-0.45, Math.min(0.45, v * panSpan)), t, 0.7);
    }
  }, intervalMs);
  return () => window.clearInterval(timer);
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
  gain.gain.setTargetAtTime(clamp01(initialGain) * 0.55, audio.currentTime, 0.14);
  gain.connect(destination);

  const extras: AudioNode[] = [];
  const oscillators: OscillatorNode[] = [];
  const cleanups: Array<() => void> = [];

  const pan = audio.createStereoPanner();
  pan.connect(gain);
  extras.push(pan);

  switch (layer) {
    case 'brown': {
      const lowWarm = audio.createBiquadFilter();
      lowWarm.type = 'lowshelf';
      lowWarm.frequency.setValueAtTime(110, audio.currentTime);
      lowWarm.gain.setValueAtTime(4.5, audio.currentTime);

      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240, audio.currentTime);
      lp.Q.setValueAtTime(0.5, audio.currentTime);

      const lpVelvet = audio.createBiquadFilter();
      lpVelvet.type = 'lowpass';
      lpVelvet.frequency.setValueAtTime(320, audio.currentTime);
      lpVelvet.Q.setValueAtTime(0.5, audio.currentTime);

      source.connect(lowWarm);
      lowWarm.connect(lp);
      lp.connect(lpVelvet);
      lpVelvet.connect(pan);
      extras.push(lowWarm, lp, lpVelvet);
      cleanups.push(attachVossModulation(audio, lp, 240, 30, pan, 0.08, 480));
      break;
    }
    case 'pink': {
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(85, audio.currentTime);

      const lowWarm = audio.createBiquadFilter();
      lowWarm.type = 'lowshelf';
      lowWarm.frequency.setValueAtTime(155, audio.currentTime);
      lowWarm.gain.setValueAtTime(3.2, audio.currentTime);

      const dip = audio.createBiquadFilter();
      dip.type = 'peaking';
      dip.frequency.setValueAtTime(2800, audio.currentTime);
      dip.Q.setValueAtTime(0.9, audio.currentTime);
      dip.gain.setValueAtTime(-4.5, audio.currentTime);

      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1900, audio.currentTime);
      lp.Q.setValueAtTime(0.5, audio.currentTime);

      const hs = audio.createBiquadFilter();
      hs.type = 'highshelf';
      hs.frequency.setValueAtTime(2400, audio.currentTime);
      hs.gain.setValueAtTime(-3.0, audio.currentTime);

      source.connect(hp);
      hp.connect(lowWarm);
      lowWarm.connect(dip);
      dip.connect(lp);
      lp.connect(hs);
      hs.connect(pan);
      extras.push(hp, lowWarm, dip, lp, hs);
      cleanups.push(attachVossModulation(audio, lp, 1850, 180, pan, 0.08, 440));
      break;
    }
    case 'fan': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(210, audio.currentTime);
      bp.Q.setValueAtTime(0.65, audio.currentTime);
      source.connect(bp);
      bp.connect(pan);
      extras.push(bp);
      break;
    }
    case 'rain': {
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(240, audio.currentTime);
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2150, audio.currentTime);
      lp.Q.setValueAtTime(0.5, audio.currentTime);

      source.connect(hp);
      hp.connect(lp);
      lp.connect(pan);
      extras.push(hp, lp);
      cleanups.push(attachVossModulation(audio, lp, 2150, 420, pan, 0.18, 260));
      cleanups.push(
        scheduleMicroEvents(220, 620, () => triggerMinnaertRaindrop(audio, gain, 1.0))
      );
      break;
    }
    case 'heavy_rain': {
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(160, audio.currentTime);
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3000, audio.currentTime);

      source.connect(hp);
      hp.connect(lp);
      lp.connect(pan);
      extras.push(hp, lp);
      cleanups.push(attachVossModulation(audio, lp, 3000, 520, pan, 0.15, 220));
      cleanups.push(
        scheduleMicroEvents(110, 340, () => triggerMinnaertRaindrop(audio, gain, 1.25))
      );
      break;
    }
    case 'thunder': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(125, audio.currentTime);
      lp.Q.setValueAtTime(0.75, audio.currentTime);
      source.connect(lp);
      lp.connect(pan);
      extras.push(lp);
      cleanups.push(attachVossModulation(audio, lp, 125, 28, pan, 0.2, 420));
      cleanups.push(
        scheduleMicroEvents(8000, 17000, () => triggerDistantThunder(audio, gain))
      );
      break;
    }
    case 'forest': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1050, audio.currentTime);
      bp.Q.setValueAtTime(0.55, audio.currentTime);
      source.connect(bp);
      bp.connect(pan);
      extras.push(bp);
      cleanups.push(attachVossModulation(audio, bp, 1050, 340, pan, 0.24, 300));
      cleanups.push(
        scheduleMicroEvents(4500, 11000, () => triggerForestBird(audio, gain))
      );
      break;
    }
    case 'wind': {
      const bp1 = audio.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(300, audio.currentTime);
      bp1.Q.setValueAtTime(1.2, audio.currentTime);

      const bp2 = audio.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(560, audio.currentTime);
      bp2.Q.setValueAtTime(1.4, audio.currentTime);

      source.connect(bp1);
      source.connect(bp2);
      bp1.connect(pan);
      bp2.connect(pan);
      extras.push(bp1, bp2);
      cleanups.push(attachVossModulation(audio, bp1, 300, 120, pan, 0.3, 240));
      cleanups.push(attachVossModulation(audio, bp2, 560, 180, undefined, 0, 310));
      break;
    }
    case 'ocean': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(760, audio.currentTime);
      lp.Q.setValueAtTime(0.55, audio.currentTime);
      source.connect(lp);
      lp.connect(pan);
      extras.push(lp);
      cleanups.push(attachVossModulation(audio, lp, 760, 380, pan, 0.22, 300));
      break;
    }
    case 'cafe': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, audio.currentTime);
      bp.Q.setValueAtTime(0.45, audio.currentTime);
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1500, audio.currentTime);

      source.connect(bp);
      bp.connect(lp);
      lp.connect(pan);
      extras.push(bp, lp);
      cleanups.push(attachVossModulation(audio, bp, 640, 140, pan, 0.16, 320));
      cleanups.push(
        scheduleMicroEvents(3500, 9000, () => triggerCafeAccent(audio, gain))
      );
      break;
    }
    case 'library': {
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, audio.currentTime);
      bp.Q.setValueAtTime(0.42, audio.currentTime);
      source.connect(bp);
      bp.connect(pan);
      extras.push(bp);
      cleanups.push(
        scheduleMicroEvents(5000, 13000, () => triggerLibraryPageTurn(audio, gain))
      );
      break;
    }
    case 'hearth': {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, audio.currentTime);
      lp.Q.setValueAtTime(0.55, audio.currentTime);
      source.connect(lp);
      lp.connect(pan);
      extras.push(lp);
      cleanups.push(attachVossModulation(audio, lp, 320, 95, pan, 0.15, 220));
      cleanups.push(
        scheduleMicroEvents(85, 420, () => triggerHearthCrackle(audio, gain))
      );
      break;
    }
  }

  source.start();
  return { source, gain, extras, oscillators, cleanups };
}

function loadSampleBuffer(audio: AudioContext, id: AmbientLayerId): Promise<AudioBuffer | null> {
  const cached = sampleBufferCache.get(id);
  if (cached) return Promise.resolve(cached);
  const inflight = sampleLoadPromises.get(id);
  if (inflight) return inflight;
  const url = AMBIENT_SAMPLE_URLS[id];
  if (!url || typeof fetch !== 'function') return Promise.resolve(null);

  const p = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((arr) => audio.decodeAudioData(arr))
    .then((decoded) => {
      sampleBufferCache.set(id, decoded);
      sampleLoadPromises.delete(id);
      return decoded;
    })
    .catch(() => {
      sampleLoadPromises.delete(id);
      return null;
    });
  sampleLoadPromises.set(id, p);
  return p;
}

function startSampleLayerNode(
  audio: AudioContext,
  _layer: AmbientLayerId,
  buffer: AudioBuffer,
  destination: AudioNode,
  initialGain: number
): ActiveLayerNodes {
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, audio.currentTime);
  gain.gain.setTargetAtTime(clamp01(initialGain) * 0.68, audio.currentTime, 0.32);
  gain.connect(destination);

  // Studio-mastered .ogg loops bypass synthetic white-noise reverbNode to stay clean and natural.
  source.connect(gain);
  source.start();
  return { source, gain, extras: [], oscillators: [], cleanups: [] };
}

function loadVinylBuffer(audio: AudioContext): Promise<AudioBuffer | null> {
  if (vinylBuffer) return Promise.resolve(vinylBuffer);
  if (vinylLoadPromise) return vinylLoadPromise;
  if (typeof fetch !== 'function') return Promise.resolve(null);
  vinylLoadPromise = fetch(LOFI_VINYL_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((arr) => audio.decodeAudioData(arr))
    .then((decoded) => {
      vinylBuffer = decoded;
      vinylLoadPromise = null;
      return decoded;
    })
    .catch(() => {
      vinylLoadPromise = null;
      return null;
    });
  return vinylLoadPromise;
}

function syncLofiVinyl(shouldPlayVinyl: boolean): void {
  vinylRequested = shouldPlayVinyl;
  if (!ctx || !limiter) return;
  const audio = ctx;
  const dest = limiter;
  const now = audio.currentTime;

  if (!shouldPlayVinyl) {
    if (vinylNode) {
      const dead = vinylNode;
      vinylNode = null;
      try {
        dead.gain.gain.cancelScheduledValues(now);
        dead.gain.gain.setTargetAtTime(0, now, 0.08);
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          dead.source.stop();
          dead.source.disconnect();
          dead.gain.disconnect();
        } catch {
          // ignore
        }
      }, 260);
    }
    return;
  }

  if (vinylNode) {
    vinylNode.gain.gain.cancelScheduledValues(now);
    vinylNode.gain.gain.setTargetAtTime(0.14, now, 0.16);
    return;
  }

  const startWith = (buf: AudioBuffer) => {
    if (!vinylRequested || !ctx || !limiter || vinylNode) return;
    const src = audio.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = audio.createGain();
    g.gain.setValueAtTime(0, audio.currentTime);
    g.gain.setTargetAtTime(0.14, audio.currentTime, 0.25);
    src.connect(g);
    g.connect(dest);
    src.start();
    vinylNode = { source: src, gain: g };
  };

  if (vinylBuffer) {
    startWith(vinylBuffer);
  } else {
    void loadVinylBuffer(audio).then((decoded) => {
      if (decoded) startWith(decoded);
    });
  }
}

function teardownLayerNode(node: ActiveLayerNodes, delayed: boolean): void {
  for (const cleanup of node.cleanups) {
    try {
      cleanup();
    } catch {
      // ignore
    }
  }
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
    syncLofiVinyl(false);
    for (const [id, node] of activeLayers.entries()) {
      layerGenerations.set(id, (layerGenerations.get(id) ?? 0) + 1);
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

  for (const [id, node] of activeLayers.entries()) {
    if (!(id in sanitized)) {
      layerGenerations.set(id, (layerGenerations.get(id) ?? 0) + 1);
      teardownLayerNode(node, true);
      activeLayers.delete(id);
    }
  }

  for (const id of activeIds) {
    const targetVol = sanitized[id] ?? 0;
    const existing = activeLayers.get(id);
    if (existing) {
      existing.gain.gain.cancelScheduledValues(t);
      existing.gain.gain.setTargetAtTime(targetVol * 0.65, t, 0.08);
    } else if (AMBIENT_SAMPLE_URLS[id]) {
      const cachedSample = sampleBufferCache.get(id);
      if (cachedSample) {
        const created = startSampleLayerNode(audio, id, cachedSample, limiter, targetVol);
        activeLayers.set(id, created);
      } else {
        const gen = (layerGenerations.get(id) ?? 0) + 1;
        layerGenerations.set(id, gen);
        void loadSampleBuffer(audio, id).then((decoded) => {
          if (!mixerPlaying || !limiter) return;
          if ((layerGenerations.get(id) ?? 0) !== gen) return;
          const liveVol = mixerLayers[id];
          if (typeof liveVol !== 'number' || liveVol <= 0.001) return;
          if (activeLayers.has(id)) return;
          const nextNode = decoded
            ? startSampleLayerNode(audio, id, decoded, limiter, liveVol)
            : createLayerGraph(audio, id, limiter, liveVol);
          activeLayers.set(id, nextNode);
        });
      }
    } else {
      const created = createLayerGraph(audio, id, limiter, targetVol);
      activeLayers.set(id, created);
    }
  }

  masterGain.gain.cancelScheduledValues(t);
  masterGain.gain.setTargetAtTime(master * 0.5, t, 0.1);
  syncLofiVinyl(mixerWarmthMode === 'lofi');
  return true;
}

/** Smoothly fades out and tears down all active ambient layers. */
export function getWarmthMode(): AmbientWarmthMode {
  return mixerWarmthMode;
}

export function setWarmthMode(mode: AmbientWarmthMode): void {
  mixerWarmthMode = mode === 'natural' ? 'natural' : 'lofi';
  if (ctx && warmBody && fatigueDip && warmShelf) {
    const now = ctx.currentTime;
    const bodyGain = mixerWarmthMode === 'lofi' ? 1.8 : 0;
    const dipGain = mixerWarmthMode === 'lofi' ? -1.8 : 0;
    const shelfGain = mixerWarmthMode === 'lofi' ? -3.2 : 0;
    warmBody.gain.cancelScheduledValues(now);
    warmBody.gain.setTargetAtTime(bodyGain, now, 0.08);
    fatigueDip.gain.cancelScheduledValues(now);
    fatigueDip.gain.setTargetAtTime(dipGain, now, 0.08);
    warmShelf.gain.cancelScheduledValues(now);
    warmShelf.gain.setTargetAtTime(shelfGain, now, 0.08);
  }
  syncLofiVinyl(mixerPlaying && mixerWarmthMode === 'lofi');
}

export const ambientEngine = {
  setWarmthMode,
  getWarmthMode,
  sync: syncAmbientEngine,
  stopAll: stopAllAmbient,
  getSnapshot: getAmbientMixerSnapshot,
};

export function stopAllAmbient(): void {
  activeTrack = null;
  mixerPlaying = false;
  syncLofiVinyl(false);
  for (const [id, node] of activeLayers.entries()) {
    layerGenerations.set(id, (layerGenerations.get(id) ?? 0) + 1);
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
