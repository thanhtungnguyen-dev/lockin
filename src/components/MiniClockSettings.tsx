/**
 * Settings -> Focus & Audio -> "Dynamic Island Studio":
 * Live interactive preview + full customization (style, size, accent, custom wallpaper, transparency, verse, waveform, status line).
 */
import { ImagePlus, Music, Pause, PictureInPicture2, Play, SkipBack, SkipForward, Sparkles, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import {
  MINI_CLOCK_CUSTOM_MAX,
  miniClockStatusLine,
  resolveMiniClockPrefs,
  type IslandAccentId,
  type IslandBgPresetId,
  type IslandSizeId,
  type IslandStyleId,
  type MiniClockPrefs,
  type MiniClockStatusMode,
} from '../lib/mini-clock-status';
import { MOTION_SPRING } from '../motion';
import type { AppLanguage, Settings } from '../types';
import { ToggleSwitch } from './ToggleSwitch';

const MODES: MiniClockStatusMode[] = ['fun', 'calm', 'custom', 'off'];
const STYLES: IslandStyleId[] = ['dark_glass', 'liquid_clear', 'obsidian', 'aurora_edge'];
const SIZES: IslandSizeId[] = ['compact', 'standard', 'wide'];
const ACCENTS: IslandAccentId[] = ['auto', 'ice', 'amber', 'cyan', 'lavender'];
const BG_PRESETS: IslandBgPresetId[] = ['none', 'midnight_glass', 'sakura_mist', 'aurora_borealis', 'sunset_ember'];

const BG_GRADIENTS: Record<Exclude<IslandBgPresetId, 'none'>, string> = {
  midnight_glass: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 52%, #090d16 100%)',
  sakura_mist: 'linear-gradient(135deg, #3b1d38 0%, #702459 48%, #26142c 100%)',
  aurora_borealis: 'linear-gradient(135deg, #064e3b 0%, #0f172a 52%, #1d4ed8 100%)',
  sunset_ember: 'linear-gradient(135deg, #431407 0%, #9a3412 48%, #1c1917 100%)',
};

function bgPresetLabel(b: IslandBgPresetId, en: boolean) {
  switch (b) {
    case 'midnight_glass':
      return en ? 'Midnight' : 'Đêm sâu';
    case 'sakura_mist':
      return 'Sakura';
    case 'aurora_borealis':
      return 'Aurora';
    case 'sunset_ember':
      return en ? 'Sunset' : 'Hoàng hôn';
    default:
      return en ? 'None' : 'Không';
  }
}

function modeLabel(m: MiniClockStatusMode, en: boolean) {
  switch (m) {
    case 'fun':
      return en ? 'Playful' : 'Vui nhộn';
    case 'calm':
      return en ? 'Simple' : 'Ngắn gọn';
    case 'custom':
      return en ? 'My own' : 'Tự viết';
    default:
      return en ? 'Off' : 'Tắt';
  }
}

function styleLabel(s: IslandStyleId, en: boolean) {
  switch (s) {
    case 'liquid_clear':
      return en ? 'Liquid Clear' : 'Trong suốt';
    case 'obsidian':
      return 'Obsidian';
    case 'aurora_edge':
      return 'Aurora Edge';
    default:
      return 'Dark Glass';
  }
}

function sizeLabel(sz: IslandSizeId, en: boolean) {
  switch (sz) {
    case 'compact':
      return en ? 'Compact' : 'Gọn';
    case 'wide':
      return en ? 'Wide' : 'Rộng';
    default:
      return en ? 'Standard' : 'Vừa';
  }
}

function accentLabel(a: IslandAccentId, en: boolean) {
  switch (a) {
    case 'ice':
      return en ? 'Ice' : 'Băng';
    case 'amber':
      return en ? 'Amber' : 'Hổ phách';
    case 'cyan':
      return 'Cyan';
    case 'lavender':
      return en ? 'Lavender' : 'Tím dịu';
    default:
      return en ? 'Auto' : 'Tự động';
  }
}

function accentHex(a: IslandAccentId): string {
  switch (a) {
    case 'ice':
      return '#38bdf8';
    case 'amber':
      return '#f59e0b';
    case 'cyan':
      return '#06b6d4';
    case 'lavender':
      return '#a78bfa';
    default:
      return '#fb923c';
  }
}

async function compressIslandWallpaper(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const w = 880;
        const h = 440;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const scale = Math.max(w / Math.max(1, img.naturalWidth), h / Math.max(1, img.naturalHeight));
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        const webp = canvas.toDataURL('image/webp', 0.84);
        if (webp.length <= 240_000) {
          resolve(webp);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(null);
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function MiniClockSettings({
  settings,
  lang,
  theme,
  onUpdateSettings,
}: {
  settings: Settings;
  lang: AppLanguage;
  theme: 'light' | 'dark';
  onUpdateSettings: (partial: Partial<Settings>) => void;
}) {
  const en = lang === 'en';
  const reduced = useReducedMotion();
  const prefs = resolveMiniClockPrefs(settings.miniClock);
  const [draft, setDraft] = useState(prefs.customStatus);
  const [seed, setSeed] = useState(0);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefs.statusMode !== 'fun' || reduced) return;
    const t = window.setInterval(() => setSeed((n) => n + 1), 3200);
    return () => window.clearInterval(t);
  }, [prefs.statusMode, reduced]);

  const save = (patch: Partial<MiniClockPrefs>) =>
    onUpdateSettings({ miniClock: { ...prefs, ...patch } });

  const handleUploadBg = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await compressIslandWallpaper(file);
    if (dataUrl) {
      save({ bgImage: dataUrl, bgPreset: 'none' });
    }
  };

  const name = settings.profileName?.trim() ?? '';
  const line = miniClockStatusLine({
    prefs: { ...prefs, customStatus: draft },
    name,
    phase: 'focus',
    status: 'active',
    lang,
    seed,
  });
  const initials = name
    ? name.split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase()
    : '';
  const g = settings.glass;
  const hasCustomBg = Boolean(prefs.bgImage || (prefs.bgPreset && prefs.bgPreset !== 'none'));
  const previewBgCss = prefs.bgImage
    ? `linear-gradient(rgba(8, 10, 16, 0.36), rgba(8, 10, 16, 0.44)), url("${prefs.bgImage}")`
    : prefs.bgPreset !== 'none'
      ? BG_GRADIENTS[prefs.bgPreset]
      : undefined;

  const alpha = Math.max(0.14, Math.min(0.86, 0.86 - prefs.transparency * 0.7)).toFixed(2);
  const previewStyle = {
    '--mcp-accent': accentHex(prefs.accent),
    '--mcp-alpha': alpha,
    '--mcp-tint': String(g.tintStrength),
    '--mcp-border': String(g.borderVisibility),
  } as CSSProperties;

  return (
    <section className="settings-card" aria-labelledby="sec-mini-clock" data-testid="settings-mini-clock">
      <div className="settings-card-head">
        <PictureInPicture2 size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-mini-clock">Dynamic Island Studio</h3>
      </div>

      <div
        className="mcp-stage"
        data-theme={theme}
        data-highlights={g.highlights ? 'true' : 'false'}
        style={previewStyle}
      >
        <div
          className={`mcp-island${previewExpanded ? ' is-expanded' : ''}${hasCustomBg ? ' has-bg' : ''}`}
          data-style={prefs.style}
          data-size={prefs.size}
          aria-label={en ? 'Dynamic Island interactive preview' : 'Xem trước Dynamic Island tương tác'}
          onMouseEnter={() => {
            if (prefs.hoverExpand) setPreviewExpanded(true);
          }}
          onMouseLeave={() => {
            if (prefs.hoverExpand) setPreviewExpanded(false);
          }}
          onClick={() => {
            if (!prefs.hoverExpand) setPreviewExpanded((v) => !v);
          }}
        >
          {previewBgCss && (
            <span
              className="mcp-island-bg"
              style={{ backgroundImage: previewBgCss }}
              aria-hidden="true"
            />
          )}
          {!previewExpanded ? (
            <div className="mcp-compact-row">
              <div className="mcp-compact-left">
                {prefs.showAvatar && (
                  <span className="mcp-ring-sm" aria-hidden="true">
                    <svg viewBox="0 0 28 28">
                      <circle className="mcp-ring-bg" cx="14" cy="14" r="11.5" />
                      <circle className="mcp-ring-fg" cx="14" cy="14" r="11.5" />
                    </svg>
                    <span className="mcp-avatar-sm">
                      {settings.profileAvatar ? (
                        <img src={settings.profileAvatar} alt="" width={20} height={20} />
                      ) : (
                        initials || 'M'
                      )}
                    </span>
                  </span>
                )}
                <span className="mcp-time-sm">24:35</span>
              </div>
              {(prefs.showCompactLyrics || prefs.showWaveform) && (
                <div className="mcp-compact-right">
                  {prefs.showCompactLyrics && (
                    <span className="mcp-compact-verse">♪ Habataitara modoranai...</span>
                  )}
                  {prefs.showWaveform && (
                    <span className="mcp-wave" aria-hidden="true">
                      <span /><span /><span /><span /><span />
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="mcp-exp-wrap">
              <div className="mcp-exp-top">
                <div className="mcp-exp-left">
                  {prefs.showAvatar && (
                    <span className="mcp-ring" aria-hidden="true">
                      <svg viewBox="0 0 42 42">
                        <circle className="mcp-ring-bg" cx="21" cy="21" r="18" />
                        <circle className="mcp-ring-fg" cx="21" cy="21" r="18" />
                      </svg>
                      <span className="mcp-avatar">
                        {settings.profileAvatar ? (
                          <img src={settings.profileAvatar} alt="" width={32} height={32} />
                        ) : (
                          initials || 'M'
                        )}
                      </span>
                    </span>
                  )}
                  <div className="mcp-text">
                    <span className="mcp-time">24:35</span>
                    <span className="mcp-status">{line || (en ? 'Deep Focus' : 'Tập trung sâu')}</span>
                  </div>
                </div>
                <div className="mcp-exp-btns" aria-hidden="true">
                  <span className="mcp-circle-btn is-accent"><Pause size={11} /></span>
                  <span className="mcp-circle-btn"><Sparkles size={11} /></span>
                </div>
              </div>
              <div className="mcp-exp-music">
                <span className="mcp-album"><Music size={13} /></span>
                <span className="mcp-track">
                  <strong>Blue Bird</strong>
                  <small>Ikimonogakari</small>
                </span>
                <span className="mcp-exp-btns" aria-hidden="true">
                  <span className="mcp-circle-btn"><SkipBack size={10} /></span>
                  <span className="mcp-circle-btn"><Play size={10} /></span>
                  <span className="mcp-circle-btn"><SkipForward size={10} /></span>
                </span>
              </div>
              <div className="mcp-exp-verse">
                <span>Habataitara modoranai to itte</span>
                <small>Mezashita no wa aoi aoi ano sora</small>
              </div>
            </div>
          )}
        </div>
        <span className="mcp-stage-hint">
          {prefs.hoverExpand
            ? en
              ? 'Hover to preview expanded Dynamic Island'
              : 'Rê chuột vào để xem thử Dynamic Island mở rộng'
            : en
              ? 'Click to toggle preview'
              : 'Bấm vào để xem thử mở rộng'}
        </span>
      </div>

      {/* Island Material Style */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-style-label">
            {en ? 'Glass style' : 'Chất liệu kính'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-style-label">
          {STYLES.map((st) => {
            const active = prefs.style === st;
            return (
              <button
                key={st}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ style: st })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-style-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{styleLabel(st, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Island Transparency Slider */}
      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="island-transparency" className="settings-label">
            {en ? 'Island transparency' : 'Độ trong suốt Dynamic Island'}
          </label>
          <p className="settings-hint tabular-nums">{Math.round(prefs.transparency * 100)}%</p>
        </div>
        <input
          id="island-transparency"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={prefs.transparency}
          onChange={(e) => save({ transparency: Number(e.target.value) })}
        />
      </div>

      {/* Island Wallpaper & Custom Image */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-bg-label">
            {en ? 'Dynamic Island wallpaper' : 'Hình nền Dynamic Island'}
          </span>
          <p className="settings-hint">
            {prefs.bgImage
              ? en
                ? 'Custom image active'
                : 'Đang dùng ảnh nền riêng'
              : en
                ? 'Choose a gradient or upload your own image'
                : 'Chọn nền có sẵn hoặc tải ảnh riêng cho Dynamic Island'}
          </p>
        </div>
        <div className="backup-actions-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => bgFileInputRef.current?.click()}
          >
            <ImagePlus size={13} strokeWidth={2} aria-hidden="true" />
            <span>{en ? 'Upload image' : 'Chọn ảnh'}</span>
          </button>
          {prefs.bgImage && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => save({ bgImage: null })}
            >
              <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
              <span>{en ? 'Clear' : 'Xóa ảnh'}</span>
            </button>
          )}
          <input
            ref={bgFileInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleUploadBg}
          />
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-bg-preset-label">
            {en ? 'Wallpaper presets' : 'Mẫu nền nhanh'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-bg-preset-label">
          {BG_PRESETS.map((bp) => {
            const active = !prefs.bgImage && prefs.bgPreset === bp;
            return (
              <button
                key={bp}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ bgPreset: bp, bgImage: null })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-bg-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{bgPresetLabel(bp, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Island Size */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-size-label">
            {en ? 'Expanded size' : 'Kích thước mở rộng'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-size-label">
          {SIZES.map((sz) => {
            const active = prefs.size === sz;
            return (
              <button
                key={sz}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ size: sz })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-size-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{sizeLabel(sz, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Island Accent */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-accent-label">
            {en ? 'Glow accent' : 'Màu nhấn & Sóng nhạc'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-accent-label">
          {ACCENTS.map((ac) => {
            const active = prefs.accent === ac;
            return (
              <button
                key={ac}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ accent: ac })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-accent-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{accentLabel(ac, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles */}
      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-mini-avatar" className="settings-label">
            {en ? 'Show my avatar' : 'Hiện avatar của tôi'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-mini-avatar"
          checked={prefs.showAvatar}
          label={en ? 'Show my avatar' : 'Hiện avatar của tôi'}
          onChange={(next) => save({ showAvatar: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-verse" className="settings-label">
            {en ? 'Show verse snippet on compact pill' : 'Hiện đoạn lời nhạc khi thu gọn'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-verse"
          checked={prefs.showCompactLyrics}
          label={en ? 'Show verse snippet on compact pill' : 'Hiện đoạn lời nhạc khi thu gọn'}
          onChange={(next) => save({ showCompactLyrics: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-wave" className="settings-label">
            {en ? 'Show music waveform' : 'Hiện sóng nhạc 5 vạch'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-wave"
          checked={prefs.showWaveform}
          label={en ? 'Show music waveform' : 'Hiện sóng nhạc 5 vạch'}
          onChange={(next) => save({ showWaveform: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-hover" className="settings-label">
            {en ? 'Expand on mouse hover' : 'Tự mở rộng khi rê chuột'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-hover"
          checked={prefs.hoverExpand}
          label={en ? 'Expand on mouse hover' : 'Tự mở rộng khi rê chuột'}
          onChange={(next) => save({ hoverExpand: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-always" className="settings-label">
            {en ? 'Always show when minimized' : 'Luôn hiện khi thu nhỏ cửa sổ'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-always"
          checked={prefs.alwaysOnMinimize}
          label={en ? 'Always show when minimized' : 'Luôn hiện khi thu nhỏ cửa sổ'}
          onChange={(next) => save({ alwaysOnMinimize: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="mini-status-label">
            {en ? 'Status line' : 'Dòng trạng thái'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="mini-status-label">
          {MODES.map((m) => {
            const active = prefs.statusMode === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ statusMode: m })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-mini-status-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{modeLabel(m, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {prefs.statusMode === 'custom' && (
        <div className="settings-row">
          <div className="settings-row-info">
            <label htmlFor="mini-custom-status" className="settings-label">
              {en ? 'Your line' : 'Câu của bạn'}
            </label>
          </div>
          <input
            id="mini-custom-status"
            className="field-input mcp-input"
            type="text"
            maxLength={MINI_CLOCK_CUSTOM_MAX}
            value={draft}
            placeholder={en ? 'Deep work, back at 3pm' : 'Đang chạy deadline, 3h quay lại'}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => save({ customStatus: draft.trim() })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        </div>
      )}
    </section>
  );
}
