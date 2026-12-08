import { memo, useEffect, useRef, useState } from 'react';
import {
  createLoopbackAudioMonitor,
  extractThumbnailPalette,
  extractYouTubeVideoId,
  type LoopbackAudioMonitor,
  type LoopbackFailure,
} from '../lib/music-vfx';
import {
  computeMusicMotion,
  DEFAULT_MUSIC_PALETTE4,
  MusicAnalyzer,
  type MusicFrame,
  type MusicMotion,
  type MusicPalette,
} from '../lib/music-analysis';
import { createMusicRenderer, type MusicRenderer, type RenderInput } from '../lib/music-renderers';
import { clearMusicBus, publishMusicFrame } from '../lib/music-bus';
import { musicIntensityFor, resolveEffectGate, type EffectTier } from '../lib/effect-settings';
import { capDpr, getVfxEngine } from '../lib/vfx-engine';
import type { MusicVfxIntensity, MusicVfxMode, PerformanceProfile } from '../types';

export interface MusicReactiveBgProps {
  active: boolean;
  youtubeUrl?: string;
  mode: MusicVfxMode;
  vfxIntensity: MusicVfxIntensity;
  shakeEnabled: boolean;
  tier: EffectTier;
  performanceProfile: PerformanceProfile;
  exam: boolean;
  reducedMotion: boolean;
  /** Pet beat sync can be switched off independently of the background. */
  petBeatSync?: boolean;
}

type AudioStatus = 'pending' | 'live' | 'breathing';

const ROOT_VARS = [
  '--music-shake-x',
  '--music-shake-y',
  '--music-rot',
  '--music-scale',
  '--music-bass',
  '--music-chroma',
  '--music-bob-y',
  '--music-bob-rot',
  '--music-glow',
  '--music-lift',
] as const;

/**
 * Elements that read the per-frame vars. Writing them on `:root` would invalidate the style of
 * the whole document every frame (inherited custom properties); scoping them to these small
 * subtrees keeps the per-frame style recalc tiny.
 */
const MUSIC_VAR_TARGETS = '.global-bg-layer, .focus-ring-stage, .focus-pet, .music-reactive-bg';

function resetRootMusicVars() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.musicVibing = 'false';
  const els: HTMLElement[] = [root, ...document.querySelectorAll<HTMLElement>(MUSIC_VAR_TARGETS)];
  for (const el of els) for (const v of ROOT_VARS) el.style.removeProperty(v);
}

/** Writes per-frame CSS vars on the consuming elements, only when a rounded value changed. */
class ScopedVarWriter {
  private readonly last = new Map<string, string>();
  private targets: HTMLElement[] = [];
  private known = new Set<HTMLElement>();

  /** Re-query targets (cheap; called a few times per second). New elements get every var. */
  refresh() {
    const next = [...document.querySelectorAll<HTMLElement>(MUSIC_VAR_TARGETS)];
    const fresh = next.filter((el) => !this.known.has(el));
    this.targets = next;
    this.known = new Set(next);
    for (const el of fresh) for (const [name, v] of this.last) el.style.setProperty(name, v);
  }

  set(name: string, value: number, unit: string, precision: number) {
    const q = Math.round(value * precision) / precision;
    const text = unit ? `${q}${unit}` : String(q);
    if (this.last.get(name) === text) return;
    this.last.set(name, text);
    for (const el of this.targets) el.style.setProperty(name, text);
  }
}

export const MusicReactiveBg = memo(function MusicReactiveBg({
  active,
  youtubeUrl = '',
  mode,
  vfxIntensity,
  shakeEnabled,
  tier,
  performanceProfile,
  exam,
  reducedMotion,
  petBeatSync = true,
}: MusicReactiveBgProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [palette, setPalette] = useState<MusicPalette>(DEFAULT_MUSIC_PALETTE4);
  const paletteRef = useRef<MusicPalette>(DEFAULT_MUSIC_PALETTE4);
  paletteRef.current = palette;
  const [audio, setAudio] = useState<AudioStatus>('pending');
  const [audioReason, setAudioReason] = useState<LoopbackFailure | null>(null);

  const gate = resolveEffectGate({ tier, exam, reducedMotion });
  const intensity = musicIntensityFor(gate, vfxIntensity);
  const videoId = extractYouTubeVideoId(youtubeUrl);
  const enabled = active && mode !== 'off' && gate.enabled && intensity > 0;
  // Minimal tier and reduced motion keep a static palette tint, no animation loop.
  const animated = enabled && gate.allowContinuousMotion;

  useEffect(() => {
    if (!enabled || !videoId) {
      setPalette(DEFAULT_MUSIC_PALETTE4);
      return;
    }
    let cancelled = false;
    void extractThumbnailPalette(videoId).then((cols) => {
      if (!cancelled) setPalette(cols);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, videoId]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement.style;
    root.setProperty('--music-c1', palette[0]);
    root.setProperty('--music-c2', palette[1]);
    root.setProperty('--music-c3', palette[2]);
    root.setProperty('--music-c4', palette[3]);
  }, [palette]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!animated || !canvas) {
      resetRootMusicVars();
      clearMusicBus();
      return;
    }
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) return;
    const engine = getVfxEngine();
    const renderer: MusicRenderer | null = createMusicRenderer(mode);
    if (!renderer) return;

    let disposed = false;
    let monitor: LoopbackAudioMonitor | null = null;
    let spectrum: Uint8Array<ArrayBuffer> = new Uint8Array(1024);
    setAudio('pending');
    setAudioReason(null);
    void createLoopbackAudioMonitor((reason) => {
      if (disposed) return;
      setAudio('breathing');
      setAudioReason(reason);
    }).then((m) => {
      if (disposed) {
        m?.dispose();
        return;
      }
      monitor = m;
      if (m) {
        spectrum = new Uint8Array(m.bins);
        setAudio('live');
      } else {
        setAudio('breathing');
      }
    });

    const analyzer = new MusicAnalyzer(2048 / 2);
    const motion: MusicMotion = { shakeX: 0, shakeY: 0, rotateDeg: 0, scale: 1 };
    const rootEl = document.documentElement;
    const vars = new ScopedVarWriter();
    vars.refresh();
    const batterySaver = performanceProfile === 'battery_saver';

    const softAmbientMode = mode === 'aurora' || mode === 'bokeh' || mode === 'raindrop';
    let width = 0;
    let height = 0;
    let dprCap = engine.quality.dprCap;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const modeCap = softAmbientMode ? 0.75 : 1;
      const dpr = Math.min(1.5, modeCap, capDpr(window.devicePixelRatio || 1, Math.min(1.5, batterySaver ? 1 : dprCap)));
      canvas.width = Math.max(1, Math.ceil(width * dpr));
      canvas.height = Math.max(1, Math.ceil(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const input: RenderInput = {
      ctx,
      width,
      height,
      t: 0,
      dt: 0,
      frame: analyzer.frame,
      palette: paletteRef.current,
      quality: engine.quality,
      intensity,
      alpha: 1,
    };
    let frameNo = 0;
    let accDt = 0;
    let vibing = false;

    const unsubscribe = engine.subscribe('background', (f) => {
      frameNo += 1;
      accDt += f.dt;
      // Battery saver: draw at 30 fps.
      if (batterySaver && frameNo % 2 === 1) return;
      if (frameNo % 20 === 0) vars.refresh();
      const dt = accDt;
      accDt = 0;
      if (f.quality.dprCap !== dprCap) {
        dprCap = f.quality.dprCap;
        resize();
      }
      const t = f.now / 1000;
      let frame: MusicFrame;
      if (monitor) {
        monitor.sampleSpectrum(spectrum);
        frame = analyzer.analyze(spectrum, monitor.sampleRate, monitor.fftSize, dt, f.now);
      } else {
        frame = analyzer.breathe(t, dt, f.now);
      }
      publishMusicFrame(frame, petBeatSync ? intensity : 0);

      computeMusicMotion(frame, t, intensity, shakeEnabled && gate.allowShake, motion);
      const nowVibing = frame.awake > 0.45 && (frame.source === 'breathing' || frame.loudness > 0.04);
      if (nowVibing !== vibing) {
        vibing = nowVibing;
        rootEl.dataset.musicVibing = String(vibing);
      }
      vars.set('--music-shake-x', motion.shakeX, 'px', 20);
      vars.set('--music-shake-y', motion.shakeY, 'px', 20);
      vars.set('--music-rot', motion.rotateDeg, 'deg', 200);
      vars.set('--music-scale', motion.scale, '', 2000);
      vars.set('--music-bass', frame.bass, '', 100);
      vars.set('--music-chroma', frame.treble * frame.awake * 0.9, '', 50);
      vars.set('--music-glow', frame.glow, '', 100);
      vars.set('--music-lift', frame.lift, '', 50);
      // Legacy pet vars (CSS fallback when the rig is not mounted).
      const bob = petBeatSync ? frame.pulse * 2.4 * intensity * frame.awake : 0;
      vars.set('--music-bob-y', bob, 'px', 10);
      vars.set('--music-bob-rot', petBeatSync ? Math.sin(t * 2.1) * (0.6 + frame.mid * 1.8) * intensity : 0, 'deg', 10);

      input.width = width;
      input.height = height;
      input.t = t;
      input.dt = dt;
      input.frame = frame;
      input.palette = paletteRef.current;
      input.quality = f.quality;
      input.intensity = intensity;
      ctx.clearRect(0, 0, width, height);
      engine.reportParticles(renderer.draw(input));
      const host = hostRef.current;
      if (host && host.dataset.section !== frame.section) host.dataset.section = frame.section;
    });

    return () => {
      disposed = true;
      unsubscribe();
      ro.disconnect();
      renderer.dispose?.();
      monitor?.dispose();
      resetRootMusicVars();
      clearMusicBus();
    };
  }, [animated, mode, shakeEnabled, intensity, performanceProfile, petBeatSync, gate.allowShake]);

  if (!enabled) return null;

  const showCrt = animated && (mode === 'crt' || mode === 'cinema');
  return (
    <div
      ref={hostRef}
      className="music-reactive-bg"
      data-mode={mode}
      data-audio={animated ? audio : 'static'}
      data-audio-reason={audioReason ?? undefined}
      data-testid="music-reactive-bg"
      aria-hidden="true"
    >
      <div className="music-tint-wash" />
      {animated && <canvas ref={canvasRef} className="music-reactive-canvas" />}
      {showCrt && <div className="music-crt-overlay" />}
    </div>
  );
});
