/**
 * Studio-grade procedural Web Audio engine for Ôn Tập.
 *
 * Signal path:
 *   Voice (fundamental + harmonic overtones -> per-voice brightness filter)
 *     -> Master Gain -> Warmth Lowpass (5.6 kHz) -> DynamicsCompressor (soft limiter) -> Destination
 *
 * Guarantees click-free exponential envelopes and zero clipping at any volume
 * or when multiple rapid interactions overlap.
 */

let ctx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let soundEnabled = true;
let soundVolume = 0.7;

const SILENCE = 0.0001;

interface VoiceOptions {
  freq: number;
  startOffset?: number;
  duration: number;
  gainPeak: number;
  type?: OscillatorType;
  attack?: number;
  detune?: number;
  /** Optional pitch slide start frequency for tactile wood/snap transients. */
  startFreq?: number;
  /** Time in seconds for pitch slide from startFreq to freq. */
  pitchSlideSec?: number;
  /** Initial lowpass cutoff in Hz (sweeps down to endCutoff for acoustic decay). */
  cutoff?: number;
  endCutoff?: number;
  /** Optional additive harmonic overtones relative to fundamental. */
  harmonics?: Array<{
    ratio: number;
    gainRatio: number;
    type?: OscillatorType;
    decayRatio?: number;
    detune?: number;
  }>;
}

export function configureSound(enabled: boolean, volume: number): void {
  soundEnabled = enabled;
  soundVolume = Math.max(0, Math.min(1, volume));
  if (ctx && masterBus) {
    const now = ctx.currentTime;
    const target = soundEnabled ? soundVolume : 0;
    try {
      masterBus.gain.cancelScheduledValues(now);
      masterBus.gain.setTargetAtTime(target, now, 0.015);
    } catch {
      masterBus.gain.value = target;
    }
  }
}

function getMasterBus(audio: AudioContext): GainNode {
  if (masterBus && masterBus.context === audio) {
    return masterBus;
  }

  const master = audio.createGain();
  master.gain.setValueAtTime(soundEnabled ? soundVolume : 0, audio.currentTime);

  const warmth = audio.createBiquadFilter();
  warmth.type = 'lowpass';
  warmth.frequency.setValueAtTime(5600, audio.currentTime);
  warmth.Q.setValueAtTime(0.55, audio.currentTime);

  const compressor = audio.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, audio.currentTime);
  compressor.knee.setValueAtTime(18, audio.currentTime);
  compressor.ratio.setValueAtTime(4.5, audio.currentTime);
  compressor.attack.setValueAtTime(0.004, audio.currentTime);
  compressor.release.setValueAtTime(0.14, audio.currentTime);

  master.connect(warmth);
  warmth.connect(compressor);
  compressor.connect(audio.destination);

  masterBus = master;
  return master;
}

export function ensureAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    ctx = new AudioCtx();
    masterBus = null;
  }
  getMasterBus(ctx);
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function playVoice(opts: VoiceOptions): void {
  if (!soundEnabled || soundVolume <= 0) return;
  const audio = ensureAudio();
  if (!audio) return;

  if(collectionPack==='wood') opts={...opts,type:'triangle',cutoff:1700,harmonics:[],duration:opts.duration*.7};
  const destination = getMasterBus(audio);
  const t0 = audio.currentTime + (opts.startOffset ?? 0);
  const attack = Math.max(0.004, opts.attack ?? 0.011);
  const duration = Math.max(attack + 0.03, opts.duration);
  const stopAt = t0 + duration + 0.035;

  const voiceFilter = audio.createBiquadFilter();
  voiceFilter.type = 'lowpass';
  const startCutoff = Math.min(14000, Math.max(400, opts.cutoff ?? 3600));
  const endCutoff = Math.min(startCutoff, Math.max(320, opts.endCutoff ?? startCutoff * 0.48));
  voiceFilter.frequency.setValueAtTime(startCutoff, t0);
  voiceFilter.frequency.exponentialRampToValueAtTime(endCutoff, t0 + duration);
  voiceFilter.Q.setValueAtTime(0.65, t0);
  voiceFilter.connect(destination);

  const spawnPartial = (
    freq: number,
    peak: number,
    type: OscillatorType,
    partialDuration: number,
    detune: number,
    startFreq?: number,
    pitchSlideSec?: number
  ) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;

    if (startFreq && pitchSlideSec && startFreq > 0) {
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq, t0 + pitchSlideSec);
    } else {
      osc.frequency.setValueAtTime(freq, t0);
    }
    if (detune) {
      osc.detune.setValueAtTime(detune, t0);
    }

    const safePeak = Math.max(SILENCE * 2, peak);
    const partialEnd = t0 + Math.max(attack + 0.02, partialDuration);
    gain.gain.setValueAtTime(SILENCE, t0);
    gain.gain.exponentialRampToValueAtTime(safePeak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(SILENCE, partialEnd);

    osc.connect(gain);
    gain.connect(voiceFilter);
    osc.start(t0);
    osc.stop(partialEnd + 0.025);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  };

  spawnPartial(
    opts.freq,
    opts.gainPeak,
    opts.type ?? 'sine',
    duration,
    opts.detune ?? 0,
    opts.startFreq,
    opts.pitchSlideSec
  );

  if (opts.harmonics) {
    for (const h of opts.harmonics) {
      spawnPartial(
        opts.freq * h.ratio,
        opts.gainPeak * h.gainRatio,
        h.type ?? 'sine',
        duration * (h.decayRatio ?? 0.55),
        (opts.detune ?? 0) + (h.detune ?? 0)
      );
    }
  }

  // Clean up per-voice filter shortly after longest partial stops
  const cleanupMs = Math.max(40, Math.ceil((stopAt - audio.currentTime) * 1000) + 40);
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      try {
        voiceFilter.disconnect();
      } catch {
        // Already disconnected
      }
    }, cleanupMs);
  }
}

/** Crisp warm marimba/kalimba double-tap for "Nhớ". */
export function playTick(): void {
  playVoice({
    freq: 659.25, // E5
    startOffset: 0,
    duration: 0.17,
    gainPeak: 0.17,
    type: 'sine',
    attack: 0.006,
    cutoff: 3200,
    endCutoff: 1100,
    harmonics: [
      { ratio: 2, gainRatio: 0.24, type: 'triangle', decayRatio: 0.45 },
      { ratio: 4, gainRatio: 0.07, type: 'sine', decayRatio: 0.2 },
    ],
  });
  playVoice({
    freq: 880, // A5
    startOffset: 0.052,
    duration: 0.23,
    gainPeak: 0.19,
    type: 'sine',
    attack: 0.006,
    cutoff: 3600,
    endCutoff: 1200,
    harmonics: [
      { ratio: 2, gainRatio: 0.22, type: 'triangle', decayRatio: 0.48 },
      { ratio: 1.5, gainRatio: 0.08, type: 'sine', decayRatio: 0.35 },
    ],
  });
}

/** Warm ascending marimba/kalimba confirmation for "Nhớ" card review. */
export function playRemember(): void {
  playTick();
}

/** Brighter ascending 3-note chime for "Dễ" (clearly distinct from Nhớ). */
export function playEasy(): void {
  const triad = [
    { freq: 659.25, offset: 0, dur: 0.18, peak: 0.15 }, // E5
    { freq: 830.61, offset: 0.055, dur: 0.21, peak: 0.17 }, // G#5
    { freq: 1108.73, offset: 0.11, dur: 0.34, peak: 0.19 }, // C#6 (bright sunlit leap)
  ];
  for (const n of triad) {
    playVoice({
      freq: n.freq,
      startOffset: n.offset,
      duration: n.dur,
      gainPeak: n.peak,
      type: 'sine',
      attack: 0.006,
      cutoff: 4800,
      endCutoff: 1800,
      harmonics: [
        { ratio: 2, gainRatio: 0.25, type: 'triangle', decayRatio: 0.55 },
        { ratio: 1.5, gainRatio: 0.09, type: 'sine', decayRatio: 0.4 },
      ],
    });
  }
}

/** Gentle muted wooden double-tap for "Quên" (warm, reassuring, never harsh). */
export function playSoft(): void {
  playVoice({
    freq: 349.23, // F4
    startOffset: 0,
    duration: 0.17,
    gainPeak: 0.16,
    type: 'sine',
    attack: 0.008,
    cutoff: 1450,
    endCutoff: 620,
    harmonics: [
      { ratio: 2, gainRatio: 0.14, type: 'triangle', decayRatio: 0.35 },
    ],
  });
  playVoice({
    freq: 293.66, // D4
    startOffset: 0.075,
    duration: 0.23,
    gainPeak: 0.14,
    type: 'sine',
    attack: 0.01,
    cutoff: 1250,
    endCutoff: 520,
    harmonics: [
      { ratio: 2, gainRatio: 0.11, type: 'triangle', decayRatio: 0.32 },
    ],
  });
}

/** Light tactile card snap for adding or dropping a card. */
export function playPop(): void {
  playVoice({
    freq: 587.33, // D5
    startFreq: 420,
    pitchSlideSec: 0.022,
    startOffset: 0,
    duration: 0.095,
    gainPeak: 0.15,
    type: 'sine',
    attack: 0.004,
    cutoff: 2600,
    endCutoff: 950,
    harmonics: [
      { ratio: 2.5, gainRatio: 0.12, type: 'triangle', decayRatio: 0.25 },
    ],
  });
}

/**
 * Crisp rising-pitch tactile marimba/bell chime for checklist step completions.
 * Lifts pitch by 0..5 semitones (1..6 step ladder) based on `combo`.
 * Honors sound toggle & master volume; safe no-op outside browser AudioContext.
 */
export function playStepSpark(combo = 1): void {
  const safeCombo = Number.isFinite(combo) ? Math.max(1, Math.min(6, Math.round(combo))) : 1;
  const semitoneShift = safeCombo - 1;
  const baseFreq = 659.25 * Math.pow(2, semitoneShift / 12); // E5 .. A5 ladder
  playVoice({
    freq: baseFreq,
    startOffset: 0,
    duration: 0.14,
    gainPeak: 0.14,
    type: 'sine',
    attack: 0.004,
    cutoff: 4000,
    endCutoff: 1400,
    harmonics: [
      { ratio: 2, gainRatio: 0.24, type: 'triangle', decayRatio: 0.45 },
      { ratio: 3, gainRatio: 0.08, type: 'sine', decayRatio: 0.25 },
    ],
  });
}

/** Rich warm 3-note electric-piano / singing-bowl chord for Focus / break end. */
export function playChime(): void {
  const chord = [
    { freq: 587.33, offset: 0, dur: 0.92, peak: 0.16, detune: -2 }, // D5
    { freq: 739.99, offset: 0.055, dur: 0.98, peak: 0.14, detune: 2 }, // F#5
    { freq: 880.0, offset: 0.11, dur: 1.1, peak: 0.16, detune: 0 }, // A5
  ];
  for (const n of chord) {
    playVoice({
      freq: n.freq,
      startOffset: n.offset,
      duration: n.dur,
      gainPeak: n.peak,
      type: 'sine',
      attack: 0.014,
      detune: n.detune,
      cutoff: 3400,
      endCutoff: 1100,
      harmonics: [
        { ratio: 2, gainRatio: 0.22, type: 'sine', decayRatio: 0.58 },
        { ratio: 3, gainRatio: 0.07, type: 'triangle', decayRatio: 0.32 },
      ],
    });
  }
}

/**
 * Unmistakable yet calm 2-pulse warm wooden bell/marimba cadence for the ML
 * 90-second distraction reminder: G4 -> D5, 220ms pause, G4 -> E5.
 * Voiced with clear mid-high wooden resonance so it cuts through background
 * YouTube music without startling the user.
 */
export function playFocusNudge(): void {
  const pulses = [
    // Pulse 1: G4 -> D5 (attentive open fifth)
    { freq: 392.0, offset: 0, dur: 0.24, peak: 0.22 },
    { freq: 587.33, offset: 0.1, dur: 0.32, peak: 0.24 },
    // 220ms rhythmic breath, then Pulse 2: G4 -> E5 (warm resolving sixth)
    { freq: 392.0, offset: 0.42, dur: 0.24, peak: 0.22 },
    { freq: 659.25, offset: 0.52, dur: 0.46, peak: 0.25 },
  ];

  for (const note of pulses) {
    playVoice({
      freq: note.freq,
      startOffset: note.offset,
      duration: note.dur,
      gainPeak: note.peak,
      type: 'sine',
      attack: 0.007,
      cutoff: 4200,
      endCutoff: 1450,
      harmonics: [
        { ratio: 2, gainRatio: 0.3, type: 'triangle', decayRatio: 0.52 },
        { ratio: 3, gainRatio: 0.12, type: 'sine', decayRatio: 0.3 },
        { ratio: 4, gainRatio: 0.06, type: 'sine', decayRatio: 0.18 },
      ],
    });
  }
}

/** Radiant graduating arpeggio when a card masters into "Đã thuộc". */
export function playMastered(): void {
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5]; // C5 E5 G5 B5 C6
  notes.forEach((freq, idx) => {
    playVoice({
      freq,
      startOffset: idx * 0.072,
      duration: 0.48 + idx * 0.06,
      gainPeak: 0.15,
      type: 'sine',
      attack: 0.009,
      cutoff: 4600,
      endCutoff: 1500,
      harmonics: [
        { ratio: 2, gainRatio: 0.22, type: 'triangle', decayRatio: 0.5 },
        { ratio: 1.5, gainRatio: 0.08, type: 'sine', decayRatio: 0.38 },
      ],
    });
  });
}

/** Warm D-major9 singing bell chord for completing a Focus session. */
export function playFocusComplete(): void {
  const notes = [587.33, 739.99, 880.0, 1174.66, 1318.51]; // D5 F#5 A5 D6 E6
  notes.forEach((freq, idx) => {
    playVoice({
      freq,
      startOffset: idx * 0.095,
      duration: 0.78,
      gainPeak: idx === 4 ? 0.11 : 0.15,
      type: 'sine',
      attack: 0.012,
      cutoff: 4000,
      endCutoff: 1300,
      harmonics: [
        { ratio: 2, gainRatio: 0.2, type: 'sine', decayRatio: 0.52 },
        { ratio: 3, gainRatio: 0.06, type: 'triangle', decayRatio: 0.28 },
      ],
    });
  });
}

/** Uplifting C-major9 fanfare for hitting the Daily Focus Goal. */
export function playGoalFanfare(): void {
  if(soundEnabled && typeof window!=='undefined') window.dispatchEvent(new Event('lockin-fanfare'));
  playCelebrate();
}

/**
 * Lush, uplifting C-major9 harmonic arpeggio + warm chord + gentle high shimmer
 * for completing all Today cards, hitting daily goal, or major milestones.
 */
export function playCelebrate(): void {
  // Cmaj9 ascending arpeggio: C5 -> E5 -> G5 -> B5 -> D6
  const arp = [523.25, 659.25, 783.99, 987.77, 1174.66];
  arp.forEach((freq, idx) => {
    playVoice({
      freq,
      startOffset: idx * 0.095,
      duration: 0.68,
      gainPeak: 0.155,
      type: 'sine',
      attack: 0.01,
      cutoff: 4600,
      endCutoff: 1500,
      harmonics: [
        { ratio: 2, gainRatio: 0.22, type: 'triangle', decayRatio: 0.52 },
        { ratio: 1.5, gainRatio: 0.08, type: 'sine', decayRatio: 0.4 },
      ],
    });
  });

  // Warm sustained Cmaj9 resolving pad chord at 0.50s
  const padStart = 0.5;
  const pad = [
    { freq: 523.25, detune: -3, peak: 0.1 }, // C5
    { freq: 659.25, detune: 2, peak: 0.09 }, // E5
    { freq: 783.99, detune: -2, peak: 0.09 }, // G5
    { freq: 987.77, detune: 3, peak: 0.075 }, // B5
    { freq: 1174.66, detune: 0, peak: 0.075 }, // D6
  ];
  for (const voice of pad) {
    playVoice({
      freq: voice.freq,
      startOffset: padStart,
      duration: 1.05,
      gainPeak: voice.peak,
      type: 'sine',
      attack: 0.025,
      detune: voice.detune,
      cutoff: 3600,
      endCutoff: 1200,
      harmonics: [
        { ratio: 2, gainRatio: 0.14, type: 'sine', decayRatio: 0.55 },
      ],
    });
  }

  // Gentle high crystalline shimmer tail
  const shimmer = [1318.51, 1567.98, 1975.53, 2093.0]; // E6 G6 B6 C7
  shimmer.forEach((freq, idx) => {
    playVoice({
      freq,
      startOffset: 0.72 + idx * 0.115,
      duration: 0.42,
      gainPeak: 0.055,
      type: 'sine',
      attack: 0.012,
      detune: (idx % 2 === 0 ? 1 : -1) * 4,
      cutoff: 5400,
      endCutoff: 2400,
    });
  });
}

let collectionPack: 'playful'|'wood'|'off' = 'playful';
export function setSoundPack(pack: typeof collectionPack) { collectionPack=pack; }
export function playCollectSound(kind: 'pop'|'shake'|'chime'|'legend'|'whoosh', chain=0) {
  if(collectionPack==='off') return;
  const frequencies=kind==='shake'?[90,100,120,140]:kind==='legend'?[440,554,659,880]:kind==='whoosh'?[190]:kind==='chime'?[440+40*Math.min(chain,8),660+40*Math.min(chain,8)]:[330];
  frequencies.forEach((freq,i)=>playVoice({freq,startOffset:i*(kind==='shake'?.25:.08),duration:kind==='whoosh'?.22:.14,
    gainPeak:.14,type:collectionPack==='wood'?'triangle':'sine',startFreq:kind==='whoosh'?1100:freq*1.2,pitchSlideSec:.08}));
}

/** Friends leaderboard "rank slam": a short rising swoosh, then a deep body thud with a bright tick on top. */
export function playRankLift(): void {
  playVoice({ freq: 620, startFreq: 180, pitchSlideSec: 0.32, startOffset: 0, duration: 0.36, gainPeak: 0.07, type: 'triangle', attack: 0.04, cutoff: 2400, endCutoff: 900 });
}

export function playRankSlam(): void {
  playVoice({ freq: 46, startFreq: 150, pitchSlideSec: 0.16, startOffset: 0, duration: 0.42, gainPeak: 0.3, type: 'sine', attack: 0.004, cutoff: 900, endCutoff: 160 });
  playVoice({ freq: 92, startFreq: 240, pitchSlideSec: 0.09, startOffset: 0, duration: 0.2, gainPeak: 0.12, type: 'triangle', attack: 0.002, cutoff: 1400, endCutoff: 300 });
  playVoice({ freq: 2093, startOffset: 0.012, duration: 0.09, gainPeak: 0.04, type: 'sine', attack: 0.002, cutoff: 6000, endCutoff: 3000 });
}
