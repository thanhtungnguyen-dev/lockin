/**
 * Settings → Focus & Audio → "Đồng hồ nổi": avatar on/off and the personal status line,
 * with a live preview that matches electron/mini-clock.html.
 */
import { PictureInPicture2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';
import {
  MINI_CLOCK_CUSTOM_MAX,
  miniClockStatusLine,
  resolveMiniClockPrefs,
  type MiniClockPrefs,
  type MiniClockStatusMode,
} from '../lib/mini-clock-status';
import { MOTION_SPRING } from '../motion';
import type { AppLanguage, Settings } from '../types';
import { ToggleSwitch } from './ToggleSwitch';

const MODES: MiniClockStatusMode[] = ['fun', 'calm', 'custom', 'off'];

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

  // Rotate the preview line so you can see a few of the playful ones.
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
  const initials = name ? name.split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase() : '';
  const g = settings.glass;
  const previewStyle = {
    '--mcp-alpha': String(Math.round((0.92 - Math.max(0, Math.min(1, g.transparency)) * 0.42) * 100) / 100),
    '--mcp-tint': String(g.tintStrength),
    '--mcp-border': String(g.borderVisibility),
  } as CSSProperties;

  return (
    <section className="settings-card" aria-labelledby="sec-mini-clock" data-testid="settings-mini-clock">
      <div className="settings-card-head">
        <PictureInPicture2 size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-mini-clock">{en ? 'Floating clock' : 'Đồng hồ nổi'}</h3>
      </div>

      <div className="mcp-stage" data-theme={theme} data-highlights={g.highlights ? 'true' : 'false'} style={previewStyle}>
        <div className="mcp-pill" aria-label={en ? 'Floating clock preview' : 'Xem trước đồng hồ nổi'} role="img">
          <span className="mcp-ring" aria-hidden="true">
            <svg viewBox="0 0 58 58">
              <circle className="mcp-ring-bg" cx="29" cy="29" r="26.5" />
              <circle className="mcp-ring-fg" cx="29" cy="29" r="26.5" />
            </svg>
            {prefs.showAvatar && (
              <span className="mcp-avatar">
                {settings.profileAvatar ? (
                  <img src={settings.profileAvatar} alt="" width={44} height={44} />
                ) : initials ? (
                  initials
                ) : (
                  <svg viewBox="0 0 36 36" aria-hidden="true">
                    <path d="M5 17 3 4l11 7q4-2 8 0L33 4l-2 13q6 16-13 17Q0 33 5 17" fill="#ffe5b6" stroke="#aa6857" strokeWidth="2" />
                    <g fill="#493445"><circle cx="12" cy="21" r="2" /><circle cx="24" cy="21" r="2" /><path d="m16 25 4 0-2 3z" /></g>
                    <g fill="#ffb5a4"><ellipse cx="8" cy="25" rx="3" ry="1.5" /><ellipse cx="28" cy="25" rx="3" ry="1.5" /></g>
                  </svg>
                )}
              </span>
            )}
          </span>
          <span className="mcp-text">
            <span className="mcp-time-row">
              <span className="mcp-time">18:42</span>
              <span className="mcp-chip">Focus</span>
            </span>
            {line && (
              <motion.span
                key={line}
                className="mcp-status"
                initial={reduced ? false : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                {line}
              </motion.span>
            )}
          </span>
        </div>
      </div>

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
          <span className="settings-label" id="mini-status-label">{en ? 'Status line' : 'Dòng trạng thái'}</span>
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
