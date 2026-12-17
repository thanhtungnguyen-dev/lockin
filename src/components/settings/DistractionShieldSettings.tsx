import { Check, Eye, Lock, Plus, RefreshCw, ShieldAlert, ShieldCheck, Unlock, X } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_DISTRACTION_CATEGORIES,
  DEFAULT_ALLOWED_APPS,
  DEFAULT_ALLOWED_SITES,
  DISTRACTION_CATEGORIES,
  evaluateWindowGuard,
  normalizeAppEntry,
  normalizeSiteEntry,
  parseDistractionKeywords,
  parseNormalizedUrl,
  STUDY_APP_PRESETS,
  STUDY_SITE_PRESETS,
} from '../../lib/distraction-blocker';
import type { AppLanguage } from '../../lib/i18n';
import '../../styles/distraction-shield.css';
import type { DistractionCategoryId, Settings, WindowGuardMode } from '../../types';
import { ToggleSwitch } from '../ToggleSwitch';

interface DistractionShieldSettingsProps {
  settings: Settings;
  lang: AppLanguage;
  isFocusActive: boolean;
  onUpdateSettings: (partial: Partial<Settings>) => void;
}

const GRACE_OPTIONS = [3, 5, 10] as const;

export const DistractionShieldSettings = memo(function DistractionShieldSettings({
  settings,
  lang,
  isFocusActive,
  onUpdateSettings,
}: DistractionShieldSettingsProps) {
  const en = lang === 'en';
  const enabled = settings.windowGuardEnabled !== false;
  const mode: WindowGuardMode = settings.windowGuardMode ?? 'nudge';
  const graceSec = settings.windowGuardGraceSec ?? 5;
  const allowYoutubeStudy = settings.windowGuardAllowYoutubeStudy !== false;
  const smartYoutubeFilter = settings.windowGuardSmartYoutube !== false;
  const closeTab = Boolean(settings.windowGuardCloseTab);
  const lockDuringFocus = Boolean(settings.windowGuardLockDuringFocus);
  const rulesLocked = isFocusActive && lockDuringFocus;

  const allowedApps = useMemo(
    () => (settings.windowGuardAllowedApps ? settings.windowGuardAllowedApps : [...DEFAULT_ALLOWED_APPS]),
    [settings.windowGuardAllowedApps]
  );
  const allowedSites = useMemo(
    () => (settings.windowGuardAllowedSites ? settings.windowGuardAllowedSites : [...DEFAULT_ALLOWED_SITES]),
    [settings.windowGuardAllowedSites]
  );
  const blockedSites = useMemo(
    () => (settings.windowGuardBlockedSites ? settings.windowGuardBlockedSites : []),
    [settings.windowGuardBlockedSites]
  );
  const enabledCategories = useMemo<DistractionCategoryId[]>(
    () =>
      settings.windowGuardCategories && settings.windowGuardCategories.length > 0
        ? settings.windowGuardCategories
        : [...ALL_DISTRACTION_CATEGORIES],
    [settings.windowGuardCategories]
  );

  const [newAppInput, setNewAppInput] = useState('');
  const [newSiteInput, setNewSiteInput] = useState('');
  const [newBlockedSiteInput, setNewBlockedSiteInput] = useState('');
  const [testerInput, setTesterInput] = useState('');
  const [inspectorActive, setInspectorActive] = useState(false);
  const [liveWindow, setLiveWindow] = useState<{ proc: string; title: string; url: string } | null>(null);
  const [scanningApps, setScanningApps] = useState(false);
  const [runningApps, setRunningApps] = useState<Array<{ proc: string; title: string }>>([]);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!inspectorActive || !window.desktop?.setWindowGuardInspector || !window.desktop?.onActiveWindow) {
      window.desktop?.setWindowGuardInspector?.(false);
      return;
    }
    window.desktop.setWindowGuardInspector(true);
    const unsub = window.desktop.onActiveWindow((info) => {
      setLiveWindow({ proc: info.proc || '', title: info.title || '', url: info.url || '' });
    });
    return () => {
      unsub();
      window.desktop?.setWindowGuardInspector?.(false);
    };
  }, [inspectorActive]);

  const stopEmergencyHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const startEmergencyHold = () => {
    stopEmergencyHold();
    const startMs = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - startMs) / 3000) * 100));
      setHoldProgress(pct);
      if (pct >= 100) {
        stopEmergencyHold();
        onUpdateSettings({ windowGuardLockDuringFocus: false });
      }
    }, 60);
  };

  const addAllowedApp = (raw: string) => {
    if (rulesLocked) return;
    const clean = normalizeAppEntry(raw);
    if (!clean || allowedApps.includes(clean)) return;
    onUpdateSettings({ windowGuardAllowedApps: [...allowedApps, clean] });
  };

  const removeAllowedApp = (appName: string) => {
    if (rulesLocked) return;
    onUpdateSettings({ windowGuardAllowedApps: allowedApps.filter((a) => a !== appName) });
  };

  const applyAppPreset = (presetApps: readonly string[]) => {
    if (rulesLocked) return;
    const merged = Array.from(new Set([...allowedApps, ...presetApps.map((a) => normalizeAppEntry(a)).filter(Boolean)]));
    onUpdateSettings({ windowGuardAllowedApps: merged });
  };

  const addAllowedSite = (raw: string) => {
    if (rulesLocked) return;
    const clean = normalizeSiteEntry(raw);
    if (!clean || allowedSites.includes(clean)) return;
    onUpdateSettings({ windowGuardAllowedSites: [...allowedSites, clean] });
  };

  const removeAllowedSite = (site: string) => {
    if (rulesLocked) return;
    onUpdateSettings({ windowGuardAllowedSites: allowedSites.filter((s) => s !== site) });
  };

  const applySitePreset = (presetSites: readonly string[]) => {
    if (rulesLocked) return;
    const merged = Array.from(new Set([...allowedSites, ...presetSites.map((s) => normalizeSiteEntry(s)).filter(Boolean)]));
    onUpdateSettings({ windowGuardAllowedSites: merged });
  };

  const addBlockedSite = (raw: string) => {
    if (rulesLocked) return;
    const clean = normalizeSiteEntry(raw);
    if (!clean || blockedSites.includes(clean)) return;
    onUpdateSettings({ windowGuardBlockedSites: [...blockedSites, clean] });
  };

  const removeBlockedSite = (site: string) => {
    if (rulesLocked) return;
    onUpdateSettings({ windowGuardBlockedSites: blockedSites.filter((s) => s !== site) });
  };

  const toggleCategory = (catId: DistractionCategoryId) => {
    if (rulesLocked) return;
    const has = enabledCategories.includes(catId);
    const next = has
      ? enabledCategories.filter((c) => c !== catId)
      : [...enabledCategories, catId];
    if (next.length === 0) return;
    onUpdateSettings({ windowGuardCategories: next });
  };

  const handleScanRunningApps = async () => {
    if (!window.desktop?.listRunningApps) return;
    setScanningApps(true);
    try {
      const list = await window.desktop.listRunningApps();
      setRunningApps(Array.isArray(list) ? list : []);
    } catch {
      setRunningApps([]);
    } finally {
      setScanningApps(false);
    }
  };

  const testVerdict = useMemo(() => {
    const q = testerInput.trim();
    if (!q) return null;
    const looksLikeSite = q.includes('.') || q.includes('/') || q.startsWith('http');
    return evaluateWindowGuard(
      looksLikeSite
        ? { proc: 'chrome', title: q, url: q.startsWith('http') ? q : `https://${q}` }
        : { proc: q, title: q, url: '' },
      {
        mode,
        allowedApps,
        allowedSites,
        blockedSites,
        enabledCategories,
        allowYoutubeStudy,
        smartYoutubeFilter,
        customKeywords: parseDistractionKeywords(settings.windowGuardKeywords),
        lang,
      }
    );
  }, [
    testerInput,
    mode,
    allowedApps,
    allowedSites,
    blockedSites,
    enabledCategories,
    allowYoutubeStudy,
    smartYoutubeFilter,
    settings.windowGuardKeywords,
    lang,
  ]);

  const liveVerdict = useMemo(() => {
    if (!liveWindow) return null;
    return evaluateWindowGuard(liveWindow, {
      mode,
      allowedApps,
      allowedSites,
      blockedSites,
      enabledCategories,
      allowYoutubeStudy,
      smartYoutubeFilter,
      customKeywords: parseDistractionKeywords(settings.windowGuardKeywords),
      lang,
    });
  }, [
    liveWindow,
    mode,
    allowedApps,
    allowedSites,
    blockedSites,
    enabledCategories,
    allowYoutubeStudy,
    smartYoutubeFilter,
    settings.windowGuardKeywords,
    lang,
  ]);

  const modes: ReadonlyArray<{ id: WindowGuardMode; titleVi: string; titleEn: string; descVi: string; descEn: string; badge?: string }> = [
    {
      id: 'nudge',
      titleVi: 'Nhắc nhẹ',
      titleEn: 'Nudge',
      descVi: 'Chỉ hiện cảnh báo trên Dynamic Island khi mở app/web xao nhãng.',
      descEn: 'Soft warning with live timer on Dynamic Island.',
    },
    {
      id: 'strict_blocklist',
      titleVi: 'Khóa danh sách đen',
      titleEn: 'Strict Blocklist',
      descVi: 'Tự thu nhỏ ngay TikTok, Facebook, Game & từ khóa chặn sau giây đếm ngược.',
      descEn: 'Auto-minimizes blocked sites/apps after the grace countdown.',
    },
    {
      id: 'strict_allowlist',
      titleVi: 'Chỉ cho phép (Whitelist)',
      titleEn: 'Strict Allowlist',
      badge: en ? 'Sharpest' : 'Kỷ luật cao',
      descVi: 'KHÓA CỨNG mọi web & app ngoài danh sách cho phép khi đang Focus.',
      descEn: 'Auto-minimizes EVERYTHING except your allowed study apps & websites.',
    },
  ];

  return (
    <section className="settings-card" aria-labelledby="sec-window-guard" data-testid="settings-window-guard-card">
      <div className="settings-card-head">
        <ShieldCheck size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-window-guard">
          {en ? 'Hard Lockdown Distraction Shield' : 'Lá chắn Tập trung (Khóa cứng App & Web)'}
        </h3>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-window-guard" className="settings-label">
            {en ? 'Enable Distraction Shield during Focus sessions' : 'Bật Lá chắn Tập trung khi đang chạy phiên Focus'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Monitors Chrome, Edge, Brave, Cốc Cốc, Firefox URLs & desktop apps locally every second — zero webcam needed.'
              : 'Quét URL trình duyệt (Chrome, Edge, Brave, Cốc Cốc, Firefox) & app mỗi giây — không cần webcam.'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-window-guard"
          checked={enabled}
          label={en ? 'Enable Distraction Shield' : 'Bật Lá chắn Tập trung'}
          onChange={(next) => {
            if (!rulesLocked || next) onUpdateSettings({ windowGuardEnabled: next });
          }}
        />
      </div>

      {rulesLocked && (
        <div className="shield-lock-banner" role="status" data-testid="shield-lock-banner">
          <span>
            <Lock size={13} strokeWidth={2.2} style={{ verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
            {en
              ? 'Rules are locked until this Focus session ends.'
              : 'Quy tắc đang khóa cứng cho tới hết phiên Focus.'}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onPointerDown={startEmergencyHold}
            onPointerUp={stopEmergencyHold}
            onPointerLeave={stopEmergencyHold}
            onPointerCancel={stopEmergencyHold}
            aria-label={en ? 'Hold 3 seconds to unlock rules' : 'Giữ 3 giây để mở khóa quy tắc'}
          >
            <Unlock size={13} strokeWidth={2} aria-hidden="true" />
            <span>
              {holdProgress > 0
                ? `${holdProgress}%`
                : en
                  ? 'Hold 3s to unlock'
                  : 'Giữ 3s mở khóa'}
            </span>
          </button>
        </div>
      )}

      {enabled && (
        <>
          <div className="shield-section-block">
            <span className="settings-label">
              {en ? 'Enforcement mode' : 'Chế độ bảo vệ'}
            </span>
            <div className="shield-mode-grid" role="radiogroup" aria-label={en ? 'Enforcement mode' : 'Chế độ bảo vệ'}>
              {modes.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={rulesLocked}
                    data-testid={`shield-mode-${m.id}`}
                    className={`shield-mode-card${active ? ' is-active' : ''}`}
                    onClick={() => onUpdateSettings({ windowGuardMode: m.id })}
                  >
                    <span className="shield-mode-title">
                      <span>{en ? m.titleEn : m.titleVi}</span>
                      {m.badge && <span className="shield-mode-badge">{m.badge}</span>}
                    </span>
                    <span className="shield-mode-desc">{en ? m.descEn : m.descVi}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {mode !== 'nudge' && (
            <>
              <div className="settings-row" style={{ marginTop: 10 }}>
                <div className="settings-row-info">
                  <span className="settings-label" id="shield-grace-label">
                    {en ? 'Grace warning before enforcing' : 'Đếm ngược trước khi tự xử lý'}
                  </span>
                  <p className="settings-hint">
                    {en
                      ? 'Time to close an unintended tab before LockIn takes action.'
                      : 'Thời gian chờ trên Dynamic Island để bạn tự quay lại trước khi khóa.'}
                  </p>
                </div>
                <div className="segmented-track" role="radiogroup" aria-labelledby="shield-grace-label">
                  {GRACE_OPTIONS.map((sec) => {
                    const active = graceSec === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={rulesLocked}
                        className={`segmented-btn${active ? ' is-active' : ''}`}
                        onClick={() => onUpdateSettings({ windowGuardGraceSec: sec })}
                      >
                        <span className="segmented-label">{sec}s</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="settings-row">
                <div className="settings-row-info">
                  <label htmlFor="toggle-shield-close-tab" className="settings-label">
                    {en ? 'Close distracting browser tab directly (Ctrl+W)' : 'Đóng thẳng tab sao nhãng (Ctrl+W)'}
                  </label>
                  <p className="settings-hint">
                    {en
                      ? 'Default OFF: safely minimizes the window. Turn ON to close the distracting tab automatically.'
                      : 'Mặc định TẮT (chỉ thu nhỏ cửa sổ an toàn). Bật nếu muốn tự đóng thẳng tab trình duyệt sao nhãng.'}
                  </p>
                </div>
                <ToggleSwitch
                  id="toggle-shield-close-tab"
                  checked={closeTab}
                  label={en ? 'Close distracting tab directly' : 'Đóng thẳng tab sao nhãng'}
                  onChange={(next) => {
                    if (!rulesLocked) onUpdateSettings({ windowGuardCloseTab: next });
                  }}
                />
              </div>
            </>
          )}

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-shield-lock-focus" className="settings-label">
                {en ? 'Lock shield rules during active Focus (Anti-Cheat)' : 'Khóa cứng quy tắc khi đang Focus (Chống tắt lén)'}
              </label>
              <p className="settings-hint">
                {en
                  ? 'Prevents disabling or loosening allowlists while the timer is running.'
                  : 'Không cho tắt lá chắn hoặc nới danh sách cho phép giữa phiên học (trừ khi giữ nút 3 giây).'}
              </p>
            </div>
            <ToggleSwitch
              id="toggle-shield-lock-focus"
              checked={lockDuringFocus}
              label={en ? 'Lock shield rules during Focus' : 'Khóa cứng quy tắc khi đang Focus'}
              onChange={(next) => {
                if (!rulesLocked || next) onUpdateSettings({ windowGuardLockDuringFocus: next });
              }}
            />
          </div>

          {/* Allowed Desktop Apps */}
          <div className="shield-section-block">
            <div className="shield-subsection-head">
              <div>
                <span className="settings-label">
                  {en ? 'Allowed desktop apps' : 'Ứng dụng Desktop cho phép (Allow)'}
                </span>
                <p className="settings-hint">
                  {en
                    ? 'Processes like VS Code, Notion, Obsidian, Anki, Word, Excel are safe by default.'
                    : 'Các app học tập & trình duyệt được phép mở khi đang bật Khóa cứng.'}
                </p>
              </div>
              {window.desktop?.listRunningApps && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={rulesLocked || scanningApps}
                  onClick={handleScanRunningApps}
                  data-testid="shield-scan-apps-btn"
                >
                  <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                  <span>{scanningApps ? (en ? 'Scanning…' : 'Đang quét…') : en ? 'Scan open apps' : 'Quét app đang mở'}</span>
                </button>
              )}
            </div>

            {runningApps.length > 0 && (
              <div className="shield-scanner-list" role="region" aria-label={en ? 'Running apps' : 'App đang mở'}>
                {runningApps.map((app) => {
                  const norm = normalizeAppEntry(app.proc);
                  const alreadyAllowed = allowedApps.includes(norm);
                  return (
                    <button
                      key={app.proc}
                      type="button"
                      className="btn btn-sm"
                      disabled={rulesLocked || alreadyAllowed}
                      onClick={() => addAllowedApp(app.proc)}
                      title={app.title}
                    >
                      {alreadyAllowed ? (
                        <Check size={12} strokeWidth={2.4} aria-hidden="true" />
                      ) : (
                        <Plus size={12} strokeWidth={2.2} aria-hidden="true" />
                      )}
                      <span>{app.proc}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="shield-presets-row">
              {STUDY_APP_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={rulesLocked}
                  onClick={() => applyAppPreset(p.apps)}
                >
                  <Plus size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>{en ? p.labelEn : p.labelVi}</span>
                </button>
              ))}
            </div>

            <div className="shield-chip-pool">
              {allowedApps.map((app) => (
                <span key={app} className="shield-chip">
                  <span>{app}</span>
                  <button
                    type="button"
                    className="shield-chip-remove"
                    disabled={rulesLocked}
                    onClick={() => removeAllowedApp(app)}
                    aria-label={en ? `Remove allowed app ${app}` : `Xóa app ${app}`}
                  >
                    <X size={12} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>

            <div className="shield-add-row">
              <input
                type="text"
                className="field-input"
                aria-label={en ? 'Add allowed desktop app' : 'Thêm ứng dụng cho phép'}
                placeholder={en ? 'Process name, e.g. figma, blender, pycharm64' : 'Tên tiến trình, vd: figma, blender, pycharm64'}
                value={newAppInput}
                disabled={rulesLocked}
                onChange={(e) => setNewAppInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addAllowedApp(newAppInput);
                    setNewAppInput('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={rulesLocked || !newAppInput.trim()}
                onClick={() => {
                  addAllowedApp(newAppInput);
                  setNewAppInput('');
                }}
              >
                <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? 'Add app' : 'Thêm app'}</span>
              </button>
            </div>
          </div>

          {/* Allowed Websites */}
          <div className="shield-section-block">
            <div className="settings-row" style={{ marginBottom: 8 }}>
              <div className="settings-row-info">
                <label htmlFor="toggle-shield-yt-study" className="settings-label">
                  {en ? 'Allow YouTube study videos (still blocks Shorts)' : 'Cho phép YouTube học tập (vẫn chặn YouTube Shorts)'}
                </label>
              </div>
              <ToggleSwitch
                id="toggle-shield-yt-study"
                checked={allowYoutubeStudy}
                label={en ? 'Allow YouTube study videos' : 'Cho phép YouTube học tập'}
                onChange={(next) => {
                  if (!rulesLocked) onUpdateSettings({ windowGuardAllowYoutubeStudy: next });
                }}
              />
            </div>

            {allowYoutubeStudy && (
              <div className="settings-row" style={{ marginBottom: 10 }}>
                <div className="settings-row-info">
                  <label htmlFor="toggle-shield-smart-yt" className="settings-label">
                    {en ? 'Smart YouTube entertainment filter' : 'Lọc thông minh video giải trí trên YouTube'}
                  </label>
                  <p className="settings-hint">
                    {en
                      ? 'Allows lectures & tutorials while catching Official MV, Gameplay, Reaction, Vlog, Drama.'
                      : 'Giữ video bài giảng/học tập, tự bắt MV ca nhạc, Gameplay, Reaction, Vlog, Phim.'}
                  </p>
                </div>
                <ToggleSwitch
                  id="toggle-shield-smart-yt"
                  checked={smartYoutubeFilter}
                  label={en ? 'Smart YouTube entertainment filter' : 'Lọc thông minh video giải trí trên YouTube'}
                  onChange={(next) => {
                    if (!rulesLocked) onUpdateSettings({ windowGuardSmartYoutube: next });
                  }}
                />
              </div>
            )}

            <div className="shield-subsection-head" style={{ marginTop: 8 }}>
              <div>
                <span className="settings-label">
                  {en ? 'Distraction categories' : 'Nhóm trang & app cần nhắc nhở'}
                </span>
                <p className="settings-hint">
                  {en ? 'Toggle categories you want LockIn to detect during Focus.' : 'Chọn các nhóm dễ gây sao nhãng cần quét trong giờ Focus.'}
                </p>
              </div>
            </div>
            <div className="shield-cat-grid" role="group" aria-label={en ? 'Distraction categories' : 'Nhóm sao nhãng'}>
              {DISTRACTION_CATEGORIES.map((cat) => {
                const active = enabledCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    disabled={rulesLocked}
                    data-testid={`shield-cat-${cat.id}`}
                    className={`shield-cat-chip${active ? ' is-active' : ''}`}
                    onClick={() => toggleCategory(cat.id)}
                    title={en ? cat.examplesEn : cat.examplesVi}
                  >
                    <span className="shield-cat-name">{en ? cat.labelEn : cat.labelVi}</span>
                    <span className="shield-cat-ex">{en ? cat.examplesEn : cat.examplesVi}</span>
                  </button>
                );
              })}
            </div>

            <span className="settings-label">
              {en ? 'Allowed websites (Allowlist)' : 'Trang web cho phép (Allow)'}
            </span>

            <div className="shield-presets-row">
              {STUDY_SITE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={rulesLocked}
                  onClick={() => applySitePreset(p.sites)}
                >
                  <Plus size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>{en ? p.labelEn : p.labelVi}</span>
                </button>
              ))}
            </div>

            <div className="shield-chip-pool">
              {allowedSites.map((site) => (
                <span key={site} className="shield-chip">
                  <span>{site}</span>
                  <button
                    type="button"
                    className="shield-chip-remove"
                    disabled={rulesLocked}
                    onClick={() => removeAllowedSite(site)}
                    aria-label={en ? `Remove allowed website ${site}` : `Xóa trang ${site}`}
                  >
                    <X size={12} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>

            <div className="shield-add-row">
              <input
                type="text"
                className="field-input"
                aria-label={en ? 'Add allowed website domain' : 'Thêm trang web cho phép'}
                placeholder={en ? 'Domain, e.g. canvas.instructure.com, coursera.org' : 'Tên miền, vd: courses.uit.edu.vn, leetcode.com'}
                value={newSiteInput}
                disabled={rulesLocked}
                onChange={(e) => setNewSiteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addAllowedSite(newSiteInput);
                    setNewSiteInput('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={rulesLocked || !newSiteInput.trim()}
                onClick={() => {
                  addAllowedSite(newSiteInput);
                  setNewSiteInput('');
                }}
              >
                <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? 'Add site' : 'Thêm web'}</span>
              </button>
            </div>
          </div>

          {/* Extra Blocked Keywords */}
          <div className="settings-row shield-section-block">
            <div className="settings-row-info">
              <label htmlFor="input-window-guard-kw" className="settings-label">
                {en ? 'Extra blocked keywords' : 'Từ khóa chặn thêm'}
              </label>
              <p className="settings-hint">
                {en
                  ? 'Comma-separated URLs or titles (e.g. youtube, bilibili, truyen)'
                  : 'Ngăn cách bằng dấu phẩy, hỗ trợ tiếng Việt có dấu (vd: youtube, truyện, bóng đá)'}
              </p>
            </div>
            <input
              id="input-window-guard-kw"
              type="text"
              className="field-input mcp-input"
              disabled={rulesLocked}
              value={settings.windowGuardKeywords ?? ''}
              placeholder="shopee, bilibili"
              onChange={(e) => onUpdateSettings({ windowGuardKeywords: e.target.value })}
            />
          </div>

          {/* Blocked Websites (Explicit Blocklist) */}
          <div className="shield-section-block">
            <span className="settings-label">
              {en ? 'Always-blocked websites (Blocklist)' : 'Danh sách Web chặn riêng (Blocklist)'}
            </span>
            <p className="settings-hint">
              {en
                ? 'Block specific domains or paths (e.g. youtube.com/shorts, bilibili.com, facebook.com).'
                : 'Chặn đích danh tên miền hoặc đường dẫn cụ thể (vd: bilibili.com, truyenqq.vn).'}
            </p>
            {blockedSites.length > 0 && (
              <div className="shield-chip-pool">
                {blockedSites.map((site) => (
                  <span key={site} className="shield-chip is-blocked">
                    <span>{site}</span>
                    <button
                      type="button"
                      className="shield-chip-remove"
                      disabled={rulesLocked}
                      onClick={() => removeBlockedSite(site)}
                      aria-label={en ? `Remove blocked website ${site}` : `Xóa web chặn ${site}`}
                    >
                      <X size={12} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="shield-add-row">
              <input
                type="text"
                className="field-input"
                aria-label={en ? 'Add blocked website domain' : 'Thêm trang web cần chặn'}
                placeholder={en ? 'e.g. bilibili.com, reddit.com' : 'vd: bilibili.com, tiktok.com'}
                value={newBlockedSiteInput}
                disabled={rulesLocked}
                onChange={(e) => setNewBlockedSiteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addBlockedSite(newBlockedSiteInput);
                    setNewBlockedSiteInput('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={rulesLocked || !newBlockedSiteInput.trim()}
                onClick={() => {
                  addBlockedSite(newBlockedSiteInput);
                  setNewBlockedSiteInput('');
                }}
              >
                <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? 'Block site' : 'Chặn web'}</span>
              </button>
            </div>
          </div>

          {/* Live URL Inspector & Rule Tester */}
          <div className="shield-section-block">
            {window.desktop?.setWindowGuardInspector && (
              <div className="shield-inspector-card" data-testid="shield-live-inspector">
                <div className="shield-subsection-head" style={{ marginBottom: 6 }}>
                  <div>
                    <span className="settings-label">
                      {en ? 'Live URL Inspector (Verify browser detection)' : 'Kiểm tra URL trực tiếp (Live URL Inspector)'}
                    </span>
                    <p className="settings-hint">
                      {en
                        ? 'Turn on and switch to Chrome/Edge to see the exact URL LockIn reads in real time.'
                        : 'Bật lên rồi chuyển sang Chrome/Edge để xem LockIn có đọc đúng URL & đánh giá tức thì không.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm${inspectorActive ? ' btn-primary' : ''}`}
                    onClick={() => setInspectorActive((v) => !v)}
                  >
                    <Eye size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{inspectorActive ? (en ? 'Scanning… (Stop)' : 'Đang quét… (Dừng)') : en ? 'Start Live Scan' : 'Bật kiểm tra URL'}</span>
                  </button>
                </div>
                {inspectorActive && (
                  <div className="shield-inspector-body">
                    {liveWindow ? (
                      <>
                        <div className="shield-inspector-meta">
                          <span><strong>App:</strong> {liveWindow.proc || '—'}</span>
                          <span><strong>URL:</strong> {liveWindow.url || (en ? '(none — desktop app or hidden bar)' : '(chưa đọc được / app desktop)')}</span>
                          <span><strong>Title:</strong> {liveWindow.title || '—'}</span>
                        </div>
                        {liveVerdict && (
                          <div className={`shield-verdict ${liveVerdict.blocked ? 'is-block' : 'is-allow'}`} role="status">
                            {liveVerdict.blocked ? <ShieldAlert size={15} /> : <ShieldCheck size={15} />}
                            <span>
                              {liveVerdict.blocked
                                ? `${en ? 'BLOCKED' : 'BỊ NHẮC / CHẶN'} — ${liveVerdict.reason}`
                                : en ? 'SAFE / ALLOWED' : 'AN TOÀN / ĐƯỢC PHÉP'}
                            </span>
                          </div>
                        )}
                        {(() => {
                          const { host } = parseNormalizedUrl(liveWindow.url);
                          if (!host) return null;
                          return (
                            <div className="shield-presets-row" style={{ marginTop: 4 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={rulesLocked}
                                onClick={() => addAllowedSite(host)}
                              >
                                <Plus size={12} /> <span>{en ? `Allow ${host}` : `Cho phép ${host}`}</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={rulesLocked}
                                onClick={() => addBlockedSite(host)}
                              >
                                <Plus size={12} /> <span>{en ? `Block ${host}` : `Chặn ${host}`}</span>
                              </button>
                            </div>
                          );
                        })()}
                      </>
                    ) : (
                      <p className="settings-hint">{en ? 'Waiting for foreground window change…' : 'Đang chờ bạn chuyển sang cửa sổ trình duyệt…'}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            <label htmlFor="shield-rule-tester" className="settings-label" style={{ marginTop: 10, display: 'block' }}>
              {en ? 'Live rule tester' : 'Kiểm tra nhanh quy tắc'}
            </label>
            <div className="shield-tester-box">
              <input
                id="shield-rule-tester"
                type="text"
                className="field-input"
                placeholder={en ? 'Type a URL or app to test (e.g. facebook.com, github.com, discord)' : 'Nhập URL hoặc tên app để kiểm tra (vd: facebook.com, github.com, discord)'}
                value={testerInput}
                onChange={(e) => setTesterInput(e.target.value)}
              />
              {testVerdict && (
                <div className={`shield-verdict ${testVerdict.blocked ? 'is-block' : 'is-allow'}`} role="status">
                  {testVerdict.blocked ? (
                    <ShieldAlert size={15} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={15} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>
                    {testVerdict.blocked
                      ? `${en ? 'BLOCKED' : 'BỊ KHÓA'} — ${testVerdict.reason}`
                      : en
                        ? 'ALLOWED during Focus'
                        : 'ĐƯỢC PHÉP mở khi Focus'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
});
