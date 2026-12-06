import { memo, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Gauge, RotateCcw, Sparkles } from 'lucide-react';
import {
  DEFAULT_EFFECT_SETTINGS,
  EFFECT_TIERS,
  type EffectSettings,
  type EffectTier,
} from '../lib/effect-settings';
import { MusicAnalyzer } from '../lib/music-analysis';
import { createMusicRenderer, type RenderInput } from '../lib/music-renderers';
import { capDpr, getVfxEngine, type VfxSnapshot } from '../lib/vfx-engine';
import { useVfxFrame } from '../lib/vfx-react';
import { MOTION_SPRING } from '../motion';
import { ToggleSwitch } from './ToggleSwitch';
import type { AppLanguage, MusicVfxIntensity, MusicVfxMode, Settings } from '../types';

const PREVIEW_PALETTE: [string, string, string, string] = ['#8b8ff8', '#ee82c0', '#58c4ec', '#b49cfb'];

const MODES: ReadonlyArray<{ id: MusicVfxMode; vi: string; en: string; hintVi: string; hintEn: string }> = [
  { id: 'aurora', vi: 'Aurora', en: 'Aurora', hintVi: 'Dải sáng mềm', hintEn: 'Soft ribbons' },
  { id: 'wave', vi: 'Silk Wave', en: 'Silk Wave', hintVi: 'Sóng lụa mảnh', hintEn: 'Fine silk lines' },
  { id: 'bokeh', vi: 'Bokeh', en: 'Bokeh', hintVi: 'Đốm sáng lấp lánh', hintEn: 'Glowing discs' },
  { id: 'raindrop', vi: 'Raindrop', en: 'Raindrop', hintVi: 'Giọt mưa trên kính', hintEn: 'Rain on glass' },
  { id: 'crt', vi: 'Lo-fi CRT', en: 'Lo-fi CRT', hintVi: 'Hạt phim, scanline', hintEn: 'Grain & scanlines' },
  { id: 'cinema', vi: 'Ultra Mix', en: 'Ultra Mix', hintVi: 'Pha trộn 2 chế độ', hintEn: 'Blends two modes' },
  { id: 'off', vi: 'Tắt', en: 'Off', hintVi: 'Không hiệu ứng nhạc', hintEn: 'No music effects' },
];

const TIER_LABEL: Record<EffectTier, { vi: string; en: string }> = {
  minimal: { vi: 'Tối giản', en: 'Minimal' },
  balanced: { vi: 'Cân bằng', en: 'Balanced' },
  enhanced: { vi: 'Nâng cao', en: 'Enhanced' },
  ultra: { vi: 'Ultra', en: 'Ultra' },
};

/**
 * Live preview of a music mode driven by a synthetic 112 BPM drum loop through the real
 * analyzer, so the preview shows exactly how the mode reacts to beats.
 */
const MusicVfxPreview = memo(function MusicVfxPreview({
  mode,
  intensity,
  label,
}: {
  mode: MusicVfxMode;
  intensity: number;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = Boolean(useReducedMotion());
  const state = useRef<{
    analyzer: MusicAnalyzer;
    spectrum: Uint8Array<ArrayBuffer>;
    renderer: ReturnType<typeof createMusicRenderer>;
    input: RenderInput | null;
    w: number;
    h: number;
  } | null>(null);

  useEffect(() => {
    state.current = {
      analyzer: new MusicAnalyzer(1024),
      spectrum: new Uint8Array(1024),
      renderer: createMusicRenderer(mode),
      input: null,
      w: 0,
      h: 0,
    };
    const canvas = ref.current;
    if (!canvas) return;
    const fit = () => {
      const st = state.current;
      if (!st) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = capDpr(window.devicePixelRatio || 1, 1.5);
      st.w = rect.width;
      st.h = rect.height;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [mode]);

  useVfxFrame(
    'scene',
    (f) => {
      const st = state.current;
      const canvas = ref.current;
      if (!st || !st.renderer || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const t = f.now / 1000;
      const period = 60 / 112;
      const since = t % period;
      const kick = Math.exp(-since / 0.07);
      const hat = Math.exp(-((t + period / 2) % (period / 2)) / 0.03);
      const sp = st.spectrum;
      for (let i = 0; i < sp.length; i++) {
        const base = 30 + 18 * Math.sin(i * 0.07 + t * 0.6);
        sp[i] = Math.min(255, base + (i < 7 ? 210 * kick : i > 260 ? 70 * hat : 40 * kick));
      }
      const frame = st.analyzer.analyze(sp, 48000, 2048, f.dt, f.now);
      if (!st.input) {
        st.input = {
          ctx, width: st.w, height: st.h, t, dt: f.dt, frame, palette: PREVIEW_PALETTE,
          quality: f.quality, intensity, alpha: 1,
        };
      }
      const input = st.input;
      input.ctx = ctx;
      input.width = st.w;
      input.height = st.h;
      input.t = t;
      input.dt = f.dt;
      input.frame = frame;
      input.quality = f.quality;
      input.intensity = intensity;
      ctx.clearRect(0, 0, st.w, st.h);
      st.renderer.draw(input);
    },
    !reduced && mode !== 'off',
  );

  return (
    <div className="vfx-preview" data-testid="vfx-preview" data-mode={mode}>
      <canvas ref={ref} aria-hidden="true" />
      <span className="vfx-preview-label">{label}</span>
    </div>
  );
});

function PerformanceReport({ en }: { en: boolean }) {
  const [snap, setSnap] = useState<VfxSnapshot | null>(null);
  return (
    <div className="settings-row settings-row-stack">
      <div className="settings-row-info">
        <span className="settings-label">{en ? 'Performance report' : 'Báo cáo hiệu năng'}</span>
        <p className="settings-hint">
          {en
            ? 'Frame timings from the last ~10 seconds of animated effects on this machine.'
            : 'Thời gian khung hình trong ~10 giây hiệu ứng gần nhất trên máy này.'}
        </p>
      </div>
      <button type="button" className="btn btn-sm" onClick={() => setSnap(getVfxEngine().snapshot())}>
        <Gauge size={15} strokeWidth={2} aria-hidden="true" />
        {en ? 'Measure now' : 'Đo ngay'}
      </button>
      {snap && (
        <dl className="vfx-report" data-testid="vfx-report">
          <div>
            <dt>FPS</dt>
            <dd>{snap.frameP50 > 0 ? Math.round(snap.fps) : '–'}</dd>
          </div>
          <div>
            <dt>{en ? 'Frame p50' : 'Khung p50'}</dt>
            <dd>{snap.frameP50 > 0 ? `${snap.frameP50.toFixed(1)} ms` : '–'}</dd>
          </div>
          <div>
            <dt>{en ? 'Frame p95' : 'Khung p95'}</dt>
            <dd>{snap.frameP95 > 0 ? `${snap.frameP95.toFixed(1)} ms` : '–'}</dd>
          </div>
          <div>
            <dt>{en ? 'Quality level' : 'Mức chất lượng'}</dt>
            <dd>
              {snap.level === 0 ? (en ? 'Full' : 'Đầy đủ') : `−${snap.level}`}
            </dd>
          </div>
          <div>
            <dt>{en ? 'Verdict' : 'Kết luận'}</dt>
            <dd>
              {snap.frameP95 === 0
                ? en ? 'No effects running' : 'Chưa có hiệu ứng chạy'
                : snap.frameP95 <= 17.5
                  ? en ? 'Smooth at Ultra' : 'Mượt ở Ultra'
                  : snap.frameP95 <= 25
                    ? en ? 'Try Enhanced' : 'Nên dùng Nâng cao'
                    : en ? 'Try Balanced' : 'Nên dùng Cân bằng'}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}

export function VisualEffectsSettings({
  settings,
  lang,
  onUpdateSettings,
}: {
  settings: Settings;
  lang: AppLanguage;
  onUpdateSettings: (partial: Partial<Settings>) => void;
}) {
  const en = lang === 'en';
  const prefersReduced = useReducedMotion();
  const effects = settings.effects ?? DEFAULT_EFFECT_SETTINGS;
  const setEffects = (patch: Partial<EffectSettings>) => onUpdateSettings({ effects: { ...effects, ...patch } });
  const previewMode = settings.musicVfxMode === 'off' ? 'aurora' : settings.musicVfxMode;
  const previewIntensity =
    (effects.tier === 'minimal' ? 0.3 : effects.tier === 'balanced' ? 0.65 : effects.tier === 'enhanced' ? 0.85 : 1) *
    (settings.musicVfxIntensity === 'subtle' ? 0.6 : settings.musicVfxIntensity === 'normal' ? 0.85 : 1.1);
  const modeInfo = MODES.find((m) => m.id === previewMode) ?? MODES[0];

  const toggles: ReadonlyArray<{ key: keyof EffectSettings; vi: string; en: string; hintVi: string; hintEn: string }> = [
    { key: 'petBeatSync', vi: 'Mochi nhún theo nhạc', en: 'Mochi moves to the beat', hintVi: 'Gật đầu, vẫy tai, đuôi theo nhịp', hintEn: 'Nods, ear flicks and tail sway' },
    { key: 'celebration', vi: 'Hiệu ứng ăn mừng', en: 'Celebration effects', hintVi: 'Pháo sáng toàn màn hình khi xong phiên', hintEn: 'Full-screen burst after a session' },
    { key: 'rewardOrbs', vi: 'Quả cầu XP bay', en: 'Flying XP orbs', hintVi: 'XP bay về thanh hạng', hintEn: 'XP flies to the rank pill' },
    { key: 'rankHolo', vi: 'Huy hiệu hạng holo', en: 'Holo rank badges', hintVi: 'Ánh kim, hạt sáng, nghiêng theo chuột', hintEn: 'Foil sheen, particles, tilt' },
    { key: 'autoQuality', vi: 'Tự giảm khi máy chậm', en: 'Auto-lower when slow', hintVi: 'Giữ 60 fps, phục hồi từ từ', hintEn: 'Keeps 60 fps, recovers slowly' },
    { key: 'debugHud', vi: 'Hiện FPS (debug)', en: 'Show FPS (debug)', hintVi: 'Bảng nhỏ góc phải dưới', hintEn: 'Small overlay bottom-right' },
  ];

  return (
    <section className="settings-card" aria-labelledby="sec-vfx" data-testid="settings-visual-effects">
      <div className="settings-card-head">
        <Sparkles size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-vfx">{en ? 'Visual effects' : 'Hiệu ứng hình ảnh'}</h3>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label">{en ? 'Effect intensity' : 'Cường độ hiệu ứng'}</span>
          <p className="settings-hint">
            {en
              ? 'Minimal is near-static. Exam mode always turns every effect off.'
              : 'Tối giản gần như đứng yên. Chế độ Thi luôn tắt mọi hiệu ứng.'}
          </p>
        </div>
        <div className="segmented-track" role="radiogroup" aria-label={en ? 'Effect intensity' : 'Cường độ hiệu ứng'}>
          {EFFECT_TIERS.map((tier) => {
            const active = effects.tier === tier;
            return (
              <button
                key={tier}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => setEffects({ tier })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-vfx-tier-pill"
                    className="segmented-pill"
                    transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{en ? TIER_LABEL[tier].en : TIER_LABEL[tier].vi}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="settings-row settings-row-stack">
        <div className="settings-row-info">
          <span className="settings-label">{en ? 'Music effects' : 'Hiệu ứng theo nhạc'}</span>
          <p className="settings-hint">
            {en
              ? 'Reacts to the music you play in Focus. Only tints your background — never replaces it.'
              : 'Phản ứng theo nhạc bạn mở trong Focus. Chỉ phủ màu lên nền — không thay ảnh nền của bạn.'}
          </p>
        </div>
        <MusicVfxPreview
          mode={previewMode}
          intensity={previewIntensity}
          label={`${en ? modeInfo.en : modeInfo.vi} · ${en ? 'live preview' : 'xem trước'}`}
        />
        <div className="vfx-mode-grid" role="radiogroup" aria-label={en ? 'Music effect mode' : 'Chế độ hiệu ứng nhạc'}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={settings.musicVfxMode === m.id}
              className="vfx-mode-btn"
              data-testid={`vfx-mode-${m.id}`}
              onClick={() => onUpdateSettings({ musicVfxMode: m.id })}
            >
              <span>{en ? m.en : m.vi}</span>
              <small>{en ? m.hintEn : m.hintVi}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label">{en ? 'Music effect strength' : 'Độ mạnh hiệu ứng nhạc'}</span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-label={en ? 'Music effect strength' : 'Độ mạnh hiệu ứng nhạc'}>
          {(['subtle', 'normal', 'vivid'] as MusicVfxIntensity[]).map((v) => {
            const active = settings.musicVfxIntensity === v;
            const label = v === 'subtle' ? (en ? 'Subtle' : 'Nhẹ') : v === 'normal' ? (en ? 'Normal' : 'Vừa') : en ? 'Vivid' : 'Rực rỡ';
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ musicVfxIntensity: v })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-vfx-music-pill"
                    className="segmented-pill"
                    transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-vfx-shake" className="settings-label">
            {en ? 'Beat shake' : 'Rung nhẹ theo nhịp'}
          </label>
          <p className="settings-hint">
            {en ? 'At most 2 px — off in Exam mode and with reduced motion.' : 'Tối đa 2 px — tắt khi Thi hoặc giảm chuyển động.'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-vfx-shake"
          checked={settings.musicVfxShake}
          label={en ? 'Beat shake' : 'Rung nhẹ theo nhịp'}
          onChange={(next) => onUpdateSettings({ musicVfxShake: next })}
        />
      </div>

      <div className="vfx-toggle-grid">
        {toggles.map((t) => (
          <div className="settings-row" key={t.key}>
            <div className="settings-row-info">
              <label htmlFor={`toggle-vfx-${t.key}`} className="settings-label">
                {en ? t.en : t.vi}
              </label>
              <p className="settings-hint">{en ? t.hintEn : t.hintVi}</p>
            </div>
            <ToggleSwitch
              id={`toggle-vfx-${t.key}`}
              checked={Boolean(effects[t.key])}
              label={en ? t.en : t.vi}
              onChange={(next) => setEffects({ [t.key]: next })}
            />
          </div>
        ))}
      </div>

      <PerformanceReport en={en} />

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label">{en ? 'Reset effects' : 'Khôi phục hiệu ứng'}</span>
          <p className="settings-hint">
            {en ? 'Back to Ultra with every effect on. Your background stays as is.' : 'Về Ultra, bật lại mọi hiệu ứng. Ảnh nền giữ nguyên.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          data-testid="vfx-reset"
          onClick={() =>
            onUpdateSettings({
              effects: { ...DEFAULT_EFFECT_SETTINGS },
              musicVfxMode: 'cinema',
              musicVfxIntensity: 'vivid',
              musicVfxShake: true,
            })
          }
        >
          <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
          {en ? 'Reset to default' : 'Về mặc định'}
        </button>
      </div>
    </section>
  );
}
