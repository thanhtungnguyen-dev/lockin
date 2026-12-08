/**
 * Settings -> Focus & Audio -> "Dynamic Island Studio":
 * Live interactive preview + full customization (style, size, accent, verse, waveform, status line).
 */
import { Music, Pause, PictureInPicture2, Play, SkipBack, SkipForward, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';
import {
  MINI_CLOCK_CUSTOM_MAX,
  miniClockStatusLine,
  resolveMiniClockPrefs,
  type IslandAccentId,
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
      return '#f8fafc';
    case 'amber':
      return '#f59e0b';
    case 'cyan':
      return '#38bdf8';
    case 'lavender':
      return '#a78bfa';
    default:
      return '#fb923c';
  }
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

  useEffect(() => {
    if (prefs.statusMode !== 'fun' || reduced) return;
    const t = window.setInterval(() => setSeed((n) => n + 1), 3200);
    return () => window.clearInterval(t);
  }, [prefs.statusMode, reduced]);

  const save = (patch: Partial<MiniClockPrefs>) =>
    onUpdateSettings({ miniClock: { ...prefs, ...patch } });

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
  const previewStyle = {
    '--mcp-accent': accentHex(prefs.accent),
    '--mcp-alpha': String(Math.round((0.9 - Math.max(0, Math.min(1, g.transparency)) * 0.48) * 100) / 100),
    '--mcp-tint': String(g.tintStrength),
    '--mcp-border': String(g.borderVisibility),
  } as CSSProperties;

  return (
    <section className="settings-card" aria-labelledby="sec-mini-clock" data-testid="settings-mini-clock">
      <div className="settings-card-head">
        <PictureInPicture2 size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-mini-clock">{en ? 'Dynamic Island Studio' : 'Dynamic Island Studio'}</h3>
      </div>

      <div
        className="mcp-stage"
        data-theme={theme}
        data-highlights={g.highlights ? 'true' : 'false'}
        style={previewStyle}
      >
        <div
          className={`mcp-island${previewExpanded ? ' is-expanded' : ''}`}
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
