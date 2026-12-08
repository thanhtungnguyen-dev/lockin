/**
 * Settings -> Focus & Audio -> "Dynamic Island Studio":
 * Live interactive preview + full customization (style, size, accent, custom wallpaper, transparency, verse, waveform, status line).
 */
import { ImagePlus, Music, Pause, PictureInPicture2, Play, SkipBack, SkipForward, Sparkles, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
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
import {
  MOTION_EASE,
  MOTION_ISLAND_COLLAPSE_SPRING,
  MOTION_ISLAND_SPRING,
  MOTION_SPRING,
} from '../motion';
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
  const [stageWidth, setStageWidth] = useState(440);
  const [measuredCompact, setMeasuredCompact] = useState<{ w: number; h: number } | null>(null);
  const [measuredExpandedH, setMeasuredExpandedH] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const islandRef = useRef<HTMLDivElement | null>(null);
  const compactRef = useRef<HTMLDivElement | null>(null);
  const expRef = useRef<HTMLDivElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefs.statusMode !== 'fun' || reduced) return;
    const t = window.setInterval(() => setSeed((n) => n + 1), 3200);
    return () => window.clearInterval(t);
  }, [prefs.statusMode, reduced]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setStageWidth((prev) => (prev === w ? prev : w));
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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
    ? prefs.bgTransparent
      ? `linear-gradient(180deg, rgba(6, 9, 16, 0.24) 0%, rgba(6, 9, 16, 0.44) 100%), url("${prefs.bgImage}")`
      : `linear-gradient(180deg, rgba(6, 9, 16, 0.32) 0%, rgba(6, 9, 16, 0.48) 100%), url("${prefs.bgImage}")`
    : prefs.bgPreset !== 'none'
      ? BG_GRADIENTS[prefs.bgPreset]
      : undefined;

  const maxAllowedW = Math.max(240, stageWidth - 24);
  const presetExpandedW = prefs.size === 'compact' ? 380 : prefs.size === 'wide' ? 444 : 416;
  const expandedW = Math.min(presetExpandedW, maxAllowedW);

  useLayoutEffect(() => {
    const cEl = compactRef.current;
    if (cEl) {
      const w = Math.ceil(cEl.offsetWidth) + 2;
      const h = Math.ceil(cEl.offsetHeight) + 2;
      if (w > 2 && h > 2) {
        setMeasuredCompact((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
      }
    }
    const eEl = expRef.current;
    if (eEl) {
      const h = Math.ceil(eEl.offsetHeight) + 2;
      if (h > 2) {
        setMeasuredExpandedH((prev) => (prev === h ? prev : h));
      }
    }
  }, [
    prefs.size,
    prefs.showAvatar,
    prefs.showCompactLyrics,
    prefs.showWaveform,
    expandedW,
    line,
    lang,
    settings.profileAvatar,
  ]);

  const fallbackCompactW = Math.max(
    108,
    Math.min(
      332,
      maxAllowedW,
      74
        + (prefs.showAvatar ? 34 : 0)
        + (prefs.showCompactLyrics ? 156 : 0)
        + (prefs.showWaveform ? 26 : 0)
        + (prefs.showCompactLyrics || prefs.showWaveform ? 14 : 0),
    ),
  );
  const compactW = Math.max(108, Math.min(332, maxAllowedW, measuredCompact?.w ?? fallbackCompactW));
  const compactH = Math.max(36, measuredCompact?.h ?? 36);
  const expandedH = Math.max(118, measuredExpandedH ?? (prefs.showAvatar ? 132 : 128));
  const compactRadius = Math.round(compactH / 2);

  const islandTransition = reduced
    ? { duration: 0.01 }
    : previewExpanded
      ? MOTION_ISLAND_SPRING
      : MOTION_ISLAND_COLLAPSE_SPRING;

  const darkAlphaTop = Math.max(0.32, Math.min(0.94, 0.94 - prefs.transparency * 0.52)).toFixed(2);
  const darkAlphaBot = Math.max(0.24, Math.min(0.90, 0.90 - prefs.transparency * 0.58)).toFixed(2);
  const liqAlpha1 = Math.max(0.50, Math.min(0.84, 0.84 - prefs.transparency * 0.32)).toFixed(2);
  const liqAlpha2 = Math.max(0.32, Math.min(0.68, 0.68 - prefs.transparency * 0.34)).toFixed(2);
  const liqAlpha3 = Math.max(0.24, Math.min(0.56, 0.56 - prefs.transparency * 0.30)).toFixed(2);
  const obsAlpha = Math.max(0.80, Math.min(0.98, 0.98 - prefs.transparency * 0.16)).toFixed(2);
  const bgOpacity = prefs.bgTransparent
    ? Math.max(0.22, Math.min(0.70, 0.72 - prefs.transparency * 0.46)).toFixed(2)
    : '0.90';
  const bgVeilAlpha = prefs.bgTransparent
    ? Math.max(0.24, Math.min(0.56, 0.56 - prefs.transparency * 0.30)).toFixed(2)
    : '0.84';

  const previewStyle = {
    '--mcp-accent': accentHex(prefs.accent),
    '--mcp-dark-top': darkAlphaTop,
    '--mcp-dark-bot': darkAlphaBot,
    '--mcp-liq-1': liqAlpha1,
    '--mcp-liq-2': liqAlpha2,
    '--mcp-liq-3': liqAlpha3,
    '--mcp-obs-alpha': obsAlpha,
    '--mcp-bg-opacity': bgOpacity,
    '--mcp-bg-veil': bgVeilAlpha,
    '--mcp-tint': String(g.tintStrength),
    '--mcp-border': String(g.borderVisibility),
  } as CSSProperties;

  const handleIslandMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = islandRef.current;
    if (!el || reduced) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const mx = ((e.clientX - rect.left) / rect.width) * 100;
    const my = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    el.style.setProperty('--my', `${my.toFixed(1)}%`);
  };

  const handleIslandKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setPreviewExpanded((v) => !v);
    } else if (e.key === 'Escape' && previewExpanded) {
      e.preventDefault();
      setPreviewExpanded(false);
    }
  };

  return (
    <section className="settings-card" aria-labelledby="sec-mini-clock" data-testid="settings-mini-clock">
      <div className="settings-card-head">
        <PictureInPicture2 size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-mini-clock">Dynamic Island Studio</h3>
      </div>

      <div
        ref={stageRef}
        className="mcp-stage"
        data-theme={theme}
        data-highlights={g.highlights ? 'true' : 'false'}
        style={previewStyle}
      >
        <motion.div
          ref={islandRef}
          role="button"
          tabIndex={0}
          aria-expanded={previewExpanded}
          className={`mcp-island${previewExpanded ? ' is-expanded' : ''}${hasCustomBg ? ' has-bg' : ''}${hasCustomBg && prefs.bgTransparent ? ' is-bg-transparent' : ''}`}
          data-style={prefs.style}
          data-size={prefs.size}
          aria-label={en ? 'Dynamic Island interactive preview' : 'Xem trước Dynamic Island tương tác'}
          initial={false}
          animate={{
            width: previewExpanded ? expandedW : compactW,
            height: previewExpanded ? expandedH : compactH,
            borderRadius: previewExpanded ? 24 : compactRadius,
          }}
          transition={islandTransition}
          onMouseEnter={() => {
            if (prefs.hoverExpand) setPreviewExpanded(true);
          }}
          onMouseLeave={() => {
            if (prefs.hoverExpand) setPreviewExpanded(false);
          }}
          onMouseMove={handleIslandMouseMove}
          onClick={() => {
            if (!prefs.hoverExpand) setPreviewExpanded((v) => !v);
          }}
          onKeyDown={handleIslandKeyDown}
        >
          {previewBgCss && (
            <motion.span
              className="mcp-island-bg"
              style={{ backgroundImage: previewBgCss }}
              initial={false}
              animate={{ scale: previewExpanded ? 1 : 1.06 }}
              transition={islandTransition}
              aria-hidden="true"
            />
          )}

          <div className="mcp-layer-anchor" aria-hidden={previewExpanded}>
            <motion.div
              className="mcp-compact-layer"
              initial={false}
              animate={{
                opacity: previewExpanded ? 0 : 1,
                scale: previewExpanded ? 0.92 : 1,
                y: previewExpanded ? -3 : 0,
                filter: previewExpanded ? 'blur(4px)' : 'blur(0px)',
              }}
              transition={
                reduced
                  ? { duration: 0.01 }
                  : previewExpanded
                    ? { duration: 0.16, ease: MOTION_EASE }
                    : { duration: 0.24, delay: 0.06, ease: MOTION_EASE }
              }
              style={{ pointerEvents: previewExpanded ? 'none' : 'auto' }}
            >
              <div ref={compactRef} className="mcp-compact-row">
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
            </motion.div>
          </div>

          <div className="mcp-layer-anchor" aria-hidden={!previewExpanded}>
            <motion.div
              className="mcp-exp-layer"
              initial={false}
              animate={{
                opacity: previewExpanded ? 1 : 0,
                scale: previewExpanded ? 1 : 0.94,
                y: previewExpanded ? 0 : -8,
                filter: previewExpanded ? 'blur(0px)' : 'blur(5px)',
              }}
              transition={
                reduced
                  ? { duration: 0.01 }
                  : previewExpanded
                    ? { duration: 0.28, delay: 0.07, ease: MOTION_EASE }
                    : { duration: 0.15, ease: MOTION_EASE }
              }
              style={{ pointerEvents: previewExpanded ? 'auto' : 'none' }}
            >
              <div
                ref={expRef}
                className="mcp-exp-wrap"
                style={{ width: Math.max(220, expandedW - 2) }}
              >
                <div className="mcp-exp-top">
                  <div className="mcp-exp-left">
                    {prefs.showAvatar && (
                      <span className="mcp-ring" aria-hidden="true">
                        <svg viewBox="0 0 36 36">
                          <circle className="mcp-ring-bg" cx="18" cy="18" r="15.5" />
                          <circle className="mcp-ring-fg" cx="18" cy="18" r="15.5" />
                        </svg>
                        <span className="mcp-avatar">
                          {settings.profileAvatar ? (
                            <img src={settings.profileAvatar} alt="" width={26} height={26} />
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
            </motion.div>
          </div>
        </motion.div>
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
            aria-label={en ? 'Upload Dynamic Island wallpaper' : 'Tải ảnh nền Dynamic Island'}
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

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-bg-transparent" className="settings-label">
            {en ? 'Glass-transparent wallpaper' : 'Ảnh nền trong suốt như kính'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Blend your wallpaper as frosted glass scaled by transparency'
              : 'Làm mờ ảnh nền trong suốt như kính theo thanh độ trong suốt'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-island-bg-transparent"
          checked={prefs.bgTransparent}
          label={en ? 'Glass-transparent wallpaper' : 'Ảnh nền trong suốt như kính'}
          onChange={(next) => save({ bgTransparent: next })}
        />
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
