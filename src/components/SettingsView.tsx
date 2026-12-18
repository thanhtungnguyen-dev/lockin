import { REVIEW_CAP_OPTIONS } from '../lib/review-cap';
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import {
  Bell,
  ChevronDown,
  Clock,
  Database,
  Hand,
  Keyboard,
  Palette,
  PictureInPicture2,
  ShieldCheck,
  Sparkles,
  Timer,
  Volume2,
  Waves,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  downloadBackupFile,
  exportBackupJson,
  parseAndValidateBackup,
  parseBulkCardsImport,
  type BulkCardDraft,
} from '../lib/backup';
import { checkLatestRelease, type UpdateCheckResult } from '../lib/sync-and-update';
import type { AutoBackupEntry, StartupStatusResult } from '../desktop';
import { FOCUS_PRESETS, GOAL_PRESET_MINUTES } from '../lib/focus';
import {
  formatDateLabel,
  formatGoalHoursChip,
  getAutoTzLabelLang,
  getStrings,
  type AppLanguage,
} from '../lib/i18n';
import { getWebNotificationPermission, requestNotificationPermission } from '../lib/notify';
import { ensureAudio, playCelebrate, playEasy, playFocusNudge } from '../lib/sound';
import { getUpcomingReviews } from '../lib/stats';
import { applyStudyProfile, STUDY_PROFILES } from '../lib/study-profiles';
import {
  applyStudySceneToSettings,
  createCustomScene,
  deleteCustomScene,
  duplicateStudyScene,
  renameCustomScene,
  restorePreviousScene,
} from '../lib/study-scenes';
import { useNow } from '../hooks/useNow';
import { formatClock, formatGmt, getZonedParts, TZ_OPTIONS, type TzSetting } from '../lib/time';
import { speak } from '../lib/voice';
import { AmbientStudio } from './AmbientStudio';
import { AppearanceStudio } from './AppearanceStudio';
import { GestureRuleList } from './GestureGuide';
import { StudyScenesPanel } from './StudyScenesPanel';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import { ToggleSwitch } from './ToggleSwitch';
import { GlassSelect, type GlassSelectItem } from './GlassSelect';
import { MiniClockSettings } from './MiniClockSettings';
import type { IslandReactionKind } from '../lib/mini-clock-status';
import { VisualEffectsSettings } from './VisualEffectsSettings';
import { processAvatarFile } from '../lib/avatar';
import { getAppLogoAssetUrl } from '../lib/app-logo-mood';
import { DEFAULT_GLOBAL_SHORTCUTS } from '../lib/shortcuts';
import type {
  AppState,
  FocusPresetKey,
  ImportableState,
  PerformanceProfile,
  Settings,
  SettingsCategory,
  StudyProfileId,
} from '../types';

const SettingsAccountTab = lazy(() =>
  import('./settings/SettingsAccountTab').then((m) => ({ default: m.SettingsAccountTab }))
);
const SettingsShortcutsTab = lazy(() =>
  import('./settings/SettingsShortcutsTab').then((m) => ({ default: m.SettingsShortcutsTab }))
);
const SettingsDataTab = lazy(() =>
  import('./settings/SettingsDataTab').then((m) => ({ default: m.SettingsDataTab }))
);
const DistractionShieldSettings = lazy(() =>
  import('./settings/DistractionShieldSettings').then((m) => ({ default: m.DistractionShieldSettings }))
);

interface SettingsViewProps {
  state: AppState;
  todayKey: string;
  isDesktop: boolean;
  resolvedTheme?: 'light' | 'dark';
  onUpdateSettings: (partial: Partial<Settings>) => void;
  onSetGoal: (minutes: number) => void;
  onTestNotify: () => void;
  onResetAll: () => void;
  onImportState?: (nextState: ImportableState) => void;
  onExportBackup?: () => void;
  onBulkAddCards?: (items: BulkCardDraft[]) => void;
  onOpenRank?: () => void;
  onReplayTour?: () => void;
  requestedCategory?: { category: SettingsCategory; nonce: number } | null;
  isFocusActive?: boolean;
  onPreviewReaction?: (kind: IslandReactionKind) => void;
}

const SettingsClockDigits = memo(function SettingsClockDigits({ tz }: { tz: TzSetting }) {
  const now = useNow(1000);
  return <>{formatClock(getZonedParts(now, tz))}</>;
});

const SettingsClockPreview = memo(function SettingsClockPreview({
  tz,
  lang,
  todayKey,
}: {
  tz: TzSetting;
  lang: AppLanguage;
  todayKey: string;
}) {
  const dateLabel = useMemo(() => formatDateLabel(todayKey, lang), [todayKey, lang]);
  const gmtLabel = useMemo(() => formatGmt(getZonedParts(Date.now(), tz).offsetMinutes), [tz, todayKey]);
  return (
    <div className="settings-preview-box">
      <span>{lang === 'en' ? 'Clock preview:' : 'Xem trước đồng hồ:'}</span>
      <strong className="tabular-nums">
        <SettingsClockDigits tz={tz} /> · {dateLabel} ({gmtLabel})
      </strong>
    </div>
  );
});

export const SettingsView = memo(function SettingsView({
  state,
  todayKey,
  isDesktop,
  resolvedTheme: resolvedThemeProp,
  onUpdateSettings,
  onSetGoal,
  onTestNotify,
  onResetAll,
  onImportState,
  onExportBackup,
  onBulkAddCards,
  onOpenRank: _onOpenRank,
  onReplayTour,
  requestedCategory,
  isFocusActive = false,
  onPreviewReaction,
}: SettingsViewProps) {
  const prefersReduced = useReducedMotion();
  const [confirmReset, setConfirmReset] = useState(false);
  const [gesturesExpanded, setGesturesExpanded] = useState(false);
  const [pendingImport, setPendingImport] = useState<ImportableState | null>(null);
  const [webPerm, setWebPerm] = useState(getWebNotificationPermission);
  const [importError, setImportError] = useState<string | null>(null);
  const [autoBackups, setAutoBackups] = useState<AutoBackupEntry[]>([]);
  const [autoBackupsLoading, setAutoBackupsLoading] = useState(false);
  const [syncFolderPath, setSyncFolderPath] = useState('');
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncConflictRemoteAt, setSyncConflictRemoteAt] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const syncWebInputRef = useRef<HTMLInputElement | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [shortcutStatus, setShortcutStatus] = useState<{
    toggleFocus: boolean;
    toggleIsland: boolean;
    quickNote: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isDesktop || !window.desktop?.getSyncConfig) return;
    void window.desktop.getSyncConfig().then((cfg) => {
      if (cfg?.folderPath) setSyncFolderPath(cfg.folderPath);
    }).catch(() => {});
  }, [isDesktop]);

  const handlePickSyncFolder = async () => {
    const res = await window.desktop?.pickSyncFolder?.();
    if (res?.ok && res.folderPath) {
      setSyncFolderPath(res.folderPath);
      setSyncStatus(lang === 'en' ? 'Sync folder saved.' : 'Đã lưu thư mục đồng bộ.');
    }
  };

  const SYNC_LAST_AT_KEY = 'lockin_last_sync_at';

  const handlePushSync = async (force = false) => {
    setSyncBusy(true);
    setSyncStatus(null);
    setSyncConflictRemoteAt(null);
    try {
      const json = exportBackupJson(state);
      if (isDesktop && window.desktop?.pushSyncFile) {
        const lastSyncAt = Number(localStorage.getItem(SYNC_LAST_AT_KEY) || 0) || 0;
        const res = await window.desktop.pushSyncFile({ jsonString: json, lastSyncAt, force });
        if (res?.ok) {
          try {
            localStorage.setItem(SYNC_LAST_AT_KEY, String(res.mtimeMs || Date.now()));
          } catch {
            // Ignore storage errors
          }
          setSyncStatus(
            lang === 'en'
              ? 'Pushed lockin-sync.json to sync folder.'
              : 'Đã đẩy lockin-sync.json lên thư mục đồng bộ.'
          );
        } else if (res?.error === 'remote_newer') {
          setSyncConflictRemoteAt(res.remoteUpdatedAt || new Date().toISOString());
          setSyncStatus(null);
        } else {
          setSyncStatus(
            lang === 'en'
              ? 'Please pick a sync folder first.'
              : 'Hãy chọn thư mục đồng bộ trước.'
          );
        }
      } else {
        downloadBackupFile(state, 'lockin-sync.json');
        setSyncStatus(
          lang === 'en'
            ? 'Downloaded lockin-sync.json — save it into your OneDrive/Google Drive folder.'
            : 'Đã tải lockin-sync.json — hãy lưu vào thư mục OneDrive/Google Drive.'
        );
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePullSync = async () => {
    if (!isDesktop || !window.desktop?.pullSyncFile) {
      syncWebInputRef.current?.click();
      return;
    }
    setSyncBusy(true);
    setSyncStatus(null);
    setSyncConflictRemoteAt(null);
    try {
      const res = await window.desktop.pullSyncFile();
      if (!res?.ok || !res.content) {
        setSyncStatus(
          lang === 'en'
            ? 'No lockin-sync.json found in sync folder yet.'
            : 'Chưa thấy tệp lockin-sync.json trong thư mục đồng bộ.'
        );
        return;
      }
      const parsed = parseAndValidateBackup(res.content);
      if (!parsed.ok) {
        setSyncStatus(s.settings.backupErrorInvalidSchema);
        return;
      }
      onImportState?.(parsed.state);
      try {
        localStorage.setItem(SYNC_LAST_AT_KEY, String(res.mtimeMs || Date.now()));
      } catch {
        // Ignore storage errors
      }
      setSyncStatus(
        lang === 'en' ? 'Synced state restored!' : 'Đã khôi phục dữ liệu đồng bộ!'
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const handleWebSyncFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseAndValidateBackup(raw);
      if (!parsed.ok) {
        setSyncStatus(s.settings.backupErrorInvalidSchema);
        return;
      }
      onImportState?.(parsed.state);
      setSyncStatus(lang === 'en' ? 'Synced state restored!' : 'Đã khôi phục dữ liệu đồng bộ!');
    } catch {
      setSyncStatus(s.settings.backupErrorReadFailed);
    }
  };

  const handleCheckUpdate = async () => {
    setUpdateChecking(true);
    try {
      const res = await checkLatestRelease('1.2.1');
      setUpdateInfo(res);
    } finally {
      setUpdateChecking(false);
    }
  };
  const [startupStatus, setStartupStatus] = useState<StartupStatusResult | null>(null);
  const [bulkText, setBulkText] = useState('');
  const [bulkImportedCount, setBulkImportedCount] = useState<number | null>(null);
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('island');
  const normalizeSettingsTab = useCallback((cat: SettingsCategory): SettingsCategory => {
    if (cat === 'account') return 'shortcuts';
    return cat;
  }, []);
  const handleSelectCategory = useCallback((cat: SettingsCategory) => {
    setActiveCategory(cat);
    const scroller = document.querySelector('.win-content-surface');
    if (scroller && scroller.scrollTop > 40) scroller.scrollTop = 0;
  }, []);
  useEffect(() => {
    if (!requestedCategory) return;
    setActiveCategory(normalizeSettingsTab(requestedCategory.category));
    const scroller = document.querySelector('.win-content-surface');
    if (scroller) scroller.scrollTop = 0;
  }, [requestedCategory, normalizeSettingsTab]);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const { settings } = state;
  const lang: AppLanguage = settings.language ?? 'vi';
  const s = getStrings(lang);
  const resolvedTheme: 'light' | 'dark' =
    resolvedThemeProp ??
    (settings.themeMode === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    if (!isDesktop || !window.desktop?.getStartupStatus) return;
    let cancelled = false;
    window.desktop
      .getStartupStatus()
      .then((res) => {
        if (!cancelled && res) setStartupStatus(res);
      })
      .catch(() => {
        // Ignore IPC errors
      });
    return () => {
      cancelled = true;
    };
  }, [isDesktop]);
  const phoneThresholdSec =
    (settings as { phoneThresholdSec?: number }).phoneThresholdSec ?? 15;

  const parsedBulkCards = useMemo(() => parseBulkCardsImport(bulkText), [bulkText]);

  const loadAutoBackups = useCallback(async () => {
    if (!isDesktop || !window.desktop?.listAutoBackups) return;
    setAutoBackupsLoading(true);
    try {
      const list = await window.desktop.listAutoBackups();
      setAutoBackups(Array.isArray(list) ? list : []);
    } catch {
      setAutoBackups([]);
    } finally {
      setAutoBackupsLoading(false);
    }
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop || !window.desktop?.listAutoBackups) return;
    let cancelled = false;
    window.desktop
      .listAutoBackups()
      .then((list) => {
        if (!cancelled) setAutoBackups(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setAutoBackups([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  const handleRestoreAutoBackup = async (fileName: string) => {
    if (!window.desktop?.readAutoBackup) return;
    setImportError(null);
    try {
      const raw = await window.desktop.readAutoBackup(fileName);
      if (!raw) {
        setImportError(s.settings.backupErrorReadFailed);
        return;
      }
      const parsed = parseAndValidateBackup(raw);
      if (!parsed.ok) {
        setImportError(
          parsed.error === 'invalid_json'
            ? s.settings.backupErrorInvalidJson
            : s.settings.backupErrorInvalidSchema
        );
        return;
      }
      setPendingImport(parsed.state);
    } catch {
      setImportError(s.settings.backupErrorReadFailed);
    }
  };

  const handleBulkFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBulkImportedCount(null);
    try {
      const text = await file.text();
      setBulkText(text);
    } catch {
      // Ignore unreadable file
    }
  };

  const handleBulkImportSubmit = () => {
    if (!onBulkAddCards || parsedBulkCards.length === 0) return;
    const count = parsedBulkCards.length;
    onBulkAddCards(parsedBulkCards);
    setBulkText('');
    setBulkImportedCount(count);
  };

  const handleExportClick = () => {
    setImportError(null);
    downloadBackupFile(state, todayKey);
    onExportBackup?.();
  };

  const handleImportFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const raw = await file.text();
      const parsed = parseAndValidateBackup(raw);
      if (!parsed.ok) {
        setImportError(
          parsed.error === 'invalid_json'
            ? s.settings.backupErrorInvalidJson
            : s.settings.backupErrorInvalidSchema
        );
        return;
      }
      // Replacing all data is destructive: ask first (same pattern as the reset button).
      setPendingImport(parsed.state);
    } catch {
      setImportError(s.settings.backupErrorReadFailed);
    }
  };
  const autoLabel = useMemo(() => getAutoTzLabelLang(Date.now(), lang), [lang]);
  const upcoming7 = useMemo(
    () => getUpcomingReviews(state.cards, todayKey, 7),
    [state.cards, todayKey]
  );

  const tzSelectValue = settings.tz.mode === 'auto' ? 'auto' : String(settings.tz.minutes);

  const tzSelectItems = useMemo<GlassSelectItem[]>(
    () => [
      { value: 'auto', label: autoLabel },
      ...TZ_OPTIONS.map((opt) => ({
        value: String(opt.minutes),
        label: `${formatGmt(opt.minutes)} — ${opt.cities}`,
      })),
    ],
    [autoLabel]
  );

  const reviewCapItems = useMemo<GlassSelectItem[]>(
    () =>
      REVIEW_CAP_OPTIONS.map((n) => ({
        value: String(n),
        label: n === 0 ? s.settings.reviewCapNone : String(n),
      })),
    [s.settings.reviewCapNone]
  );

  const handleToggleNotify = async (next: boolean) => {
    if (next && !isDesktop) {
      const perm = await requestNotificationPermission();
      setWebPerm(perm);
    }
    onUpdateSettings({ notifications: next });
  };

  const permHint = isDesktop
    ? s.settings.notifyDesktopReady
    : webPerm === 'granted'
      ? s.settings.notifyPermGranted
      : webPerm === 'denied'
        ? s.settings.notifyPermDenied
        : s.settings.notifyPermPrompt;

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const dataUrl = await processAvatarFile(file, 256);
      onUpdateSettings({ profileAvatar: dataUrl });
    } catch {
      setAvatarError(
        lang === 'en'
          ? 'Please pick a valid PNG, JPG, WebP, or GIF image.'
          : 'Vui lòng chọn ảnh PNG, JPG, WebP hoặc GIF hợp lệ.'
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const categoryGroups = useMemo(
    () => [
      {
        id: 'experience',
        heading: lang === 'en' ? 'Experience' : 'Trải nghiệm',
        items: [
          {
            id: 'background' as const,
            label: lang === 'en' ? 'Appearance & Scenes' : 'Giao diện & Cảnh học',
            desc:
              lang === 'en'
                ? 'Customize light/dark mode, wallpaper, frosted glass material, and quick Study Scenes.'
                : 'Tùy chỉnh chế độ sáng/tối, hình nền, chất liệu kính mờ và lưu nhanh Cảnh học.',
            Icon: Palette,
          },
          {
            id: 'island' as const,
            label: 'Dynamic Island',
            desc:
              lang === 'en'
                ? 'Floating desktop pill: layout, Mochi reactions, glass transparency, and auto-hide behavior.'
                : 'Viên thuốc nổi trên màn hình: bố cục, biểu cảm Mochi, độ trong suốt và hành vi ẩn/hiện.',
            Icon: PictureInPicture2,
          },
          {
            id: 'audio' as const,
            label: lang === 'en' ? 'Audio & Ambience' : 'Âm thanh & Nhạc nền',
            desc:
              lang === 'en'
                ? 'Alert sounds, offline voice coach, music player, and 12 anti-fatigue ambient soundscapes.'
                : 'Âm báo, giọng nói hướng dẫn, trình phát nhạc và 12 lớp âm thanh thiên nhiên chống mỏi tai.',
            Icon: Volume2,
          },
          {
            id: 'effects' as const,
            label: lang === 'en' ? 'Effects & Performance' : 'Hiệu ứng & Hiệu năng',
            desc:
              lang === 'en'
                ? 'Tune visual effect intensity, reduced motion preferences, and CPU/battery profiles.'
                : 'Điều chỉnh mức độ hiệu ứng hình ảnh, giảm chuyển động và hồ sơ tối ưu CPU/pin.',
            Icon: Sparkles,
          },
        ],
      },
      {
        id: 'focus',
        heading: lang === 'en' ? 'Focus' : 'Tập trung',
        items: [
          {
            id: 'focus' as const,
            label: lang === 'en' ? 'Focus Room & AI Guard' : 'Phòng tập trung & Camera AI',
            desc:
              lang === 'en'
                ? 'Daily study goal, Pomodoro intervals, on-device AI Focus Guard, hand gestures, and posture alerts.'
                : 'Mục tiêu hằng ngày, chu kỳ Pomodoro, giám sát Camera AI nội bộ, cử chỉ tay và tư thế ngồi.',
            Icon: Timer,
          },
          {
            id: 'notifications' as const,
            label: lang === 'en' ? 'Blocker & Alerts' : 'Chặn xao nhãng & Thông báo',
            desc:
              lang === 'en'
                ? 'Block distracting apps and websites during focus sessions and configure study reminders.'
                : 'Chặn ứng dụng/trang web gây xao nhãng khi học và cài đặt lịch nhắc nhở ôn tập.',
            Icon: Bell,
          },
        ],
      },
      {
        id: 'system',
        heading: lang === 'en' ? 'System' : 'Hệ thống',
        items: [
          {
            id: 'shortcuts' as const,
            label: lang === 'en' ? 'Shortcuts & Profile' : 'Phím tắt & Hồ sơ',
            desc:
              lang === 'en'
                ? 'Display name, custom profile avatar, and global Windows keyboard shortcuts.'
                : 'Tên hiển thị, ảnh đại diện cá nhân và phím tắt toàn cục trên Windows.',
            Icon: Keyboard,
          },
          {
            id: 'data' as const,
            label: lang === 'en' ? 'Backup & System' : 'Sao lưu & Hệ thống',
            desc:
              lang === 'en'
                ? 'Timezone, daily review cap, startup behavior, cloud folder sync, and JSON backups.'
                : 'Múi giờ, giới hạn thẻ ôn mỗi ngày, khởi động cùng máy, đồng bộ đám mây và sao lưu JSON.',
            Icon: Database,
          },
        ],
      },
    ],
    [lang]
  );

  const sectionMetaMap = useMemo(() => {
    const map = new Map<SettingsCategory, (typeof categoryGroups)[number]['items'][number]>();
    for (const group of categoryGroups) {
      for (const item of group.items) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [categoryGroups]);

  const renderSectionHeader = (cat: SettingsCategory) => {
    const meta = sectionMetaMap.get(cat);
    if (!meta) return null;
    const { Icon, label, desc } = meta;
    return (
      <header className="settings-section-header">
        <div className="settings-section-badge" aria-hidden="true">
          <Icon size={18} strokeWidth={2} />
        </div>
        <div className="settings-section-copy">
          <h3>{label}</h3>
          <p>{desc}</p>
        </div>
      </header>
    );
  };

  const globalShortcutCfg = settings.globalShortcuts ?? {
    enabled: true,
    toggleFocus: 'CommandOrControl+Alt+P',
    toggleIsland: 'CommandOrControl+Alt+I',
    quickNote: 'CommandOrControl+Alt+N',
  };

  const updateGlobalHotkeyCfg = async (
    patch: Partial<{ enabled: boolean; toggleFocus: string; toggleIsland: string; quickNote: string }>
  ) => {
    const next = { ...globalShortcutCfg, ...patch };
    onUpdateSettings({ globalShortcuts: next });
    if (isDesktop && window.desktop?.updateGlobalShortcuts) {
      try {
        const res = await window.desktop.updateGlobalShortcuts(next);
        setShortcutStatus(res);
      } catch {
        // Ignore
      }
    }
  };

  const panelMotion = prefersReduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.12 } }
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -6 },
        transition: { duration: 0.18, ease: MOTION_EASE },
      };

  const defaultAvatarUrl = getAppLogoAssetUrl('neutral');

  return (
    <div className="settings-page">
      <div className="settings-container">
        <header className="settings-page-header">
          <h2>{s.settings.title}</h2>
          <p>{s.settings.subtitle}</p>
        </header>

        <div className="settings-studio">
          <nav
            className="settings-sidebar"
            role="tablist"
            aria-label={s.settings.title}
          >
            {categoryGroups.map((group) => (
              <div key={group.id} className="settings-nav-group" role="group" aria-label={group.heading}>
                <div className="settings-nav-heading">{group.heading}</div>
                {group.items.map(({ id, label, Icon }) => {
                  const active = activeCategory === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`settings-tab-${id}`}
                      className={`settings-tab-btn${active ? ' is-active' : ''}`}
                      onClick={() => handleSelectCategory(id)}
                    >
                      {active && (
                        <motion.span
                          layoutId="settings-active-pill"
                          className="settings-tab-pill"
                          transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                          aria-hidden="true"
                        />
                      )}
                      <Icon size={16} strokeWidth={2} className="settings-tab-icon" aria-hidden="true" />
                      <span className="settings-tab-label">{label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="settings-panel-stage">
            <AnimatePresence mode="wait" initial={false}>
              {activeCategory === 'background' && (
                <motion.div key="background" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('background')}
                  {/* Appearance Studio (Theme, Background & Glass) */}
                  <section
                    className="settings-card"
                    aria-labelledby="sec-appearance"
                    data-testid="settings-appearance-card"
                  >
                    <div className="settings-card-head">
                      <Palette size={17} strokeWidth={2} aria-hidden="true" />
                      <h3 id="sec-appearance">{s.appearance.themeLabel}</h3>
                    </div>
                    <AppearanceStudio
                      themeMode={settings.themeMode}
                      background={settings.background}
                      glass={settings.glass}
                      resolvedTheme={resolvedTheme}
                      language={lang}
                      onUpdateSettings={onUpdateSettings}
                    />
                  </section>

                  {/* Study Scenes */}
                  <section
                    className="settings-card"
          aria-labelledby="sec-study-scenes"
          data-testid="settings-study-scenes-card"
        >
          <div className="settings-card-head">
            <Sparkles size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-study-scenes">{s.studyScenes.title}</h3>
          </div>
          <StudyScenesPanel
            settings={settings}
            language={lang}
            onApplyScene={(scene) => onUpdateSettings(applyStudySceneToSettings(settings, scene))}
            onRestorePrevious={() => {
              const restored = restorePreviousScene(settings);
              if (restored) onUpdateSettings(restored);
            }}
            onSaveCurrentScene={(name) =>
              onUpdateSettings({
                studyScenes: [...settings.studyScenes, createCustomScene(settings, name)],
              })
            }
            onRenameScene={(id, name) =>
              onUpdateSettings({
                studyScenes: renameCustomScene(settings.studyScenes, id, name),
              })
            }
            onDuplicateScene={(scene) =>
              onUpdateSettings({
                studyScenes: duplicateStudyScene(settings.studyScenes, scene),
              })
            }
            onDeleteScene={(id) =>
              onUpdateSettings({
                studyScenes: deleteCustomScene(settings.studyScenes, id),
                activeSceneId: settings.activeSceneId === id ? null : settings.activeSceneId,
              })
            }
          />
        </section>
                </motion.div>
              )}

              {activeCategory === 'effects' && (
                <motion.div key="effects" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('effects')}
                  <VisualEffectsSettings settings={settings} lang={lang} onUpdateSettings={onUpdateSettings} />

                  {/* Performance Profiles */}
                  <section
          className="settings-card"
          aria-labelledby="sec-performance"
          data-testid="settings-performance-card"
        >
          <div className="settings-card-head">
            <Zap size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-performance">{s.performance.title}</h3>
          </div>
          <p className="settings-hint">{s.performance.subtitle}</p>
          <div className="perf-profile-grid" role="radiogroup" aria-label={s.performance.title}>
            {(['ultra', 'balanced', 'battery_saver'] as PerformanceProfile[]).map((profileId) => {
              const active = (settings.performanceProfile ?? 'balanced') === profileId;
              const copy = s.performance.profiles[profileId];
              return (
                <button
                  key={profileId}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`perf-profile-${profileId}`}
                  className={`perf-profile-card${active ? ' is-active' : ''}`}
                  onClick={() => onUpdateSettings({ performanceProfile: profileId })}
                >
                  <div className="perf-profile-head">
                    <span className="perf-profile-title">{copy.title}</span>
                    {copy.badge && <span className="perf-profile-badge">{copy.badge}</span>}
                  </div>
                  <p className="perf-profile-desc">{copy.desc}</p>
                </button>
              );
            })}
          </div>
        </section>
                </motion.div>
              )}

              {activeCategory === 'data' && (
                <motion.div key="data" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('data')}
                  {/* Time & Review Cap */}
                  <section className="settings-card" aria-labelledby="sec-time">
          <div className="settings-card-head">
            <Clock size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-time">{s.settings.secTimezone}</h3>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="tz-select" className="settings-label">
                {s.settings.tzLabel}
              </label>
              <p className="settings-hint">{s.settings.tzDesc}</p>
            </div>
            <GlassSelect
              id="tz-select"
              className="field-select settings-select"
              value={tzSelectValue}
              ariaLabel={s.settings.tzLabel}
              items={tzSelectItems}
              onChange={(val) => {
                if (val === 'auto') {
                  onUpdateSettings({ tz: { mode: 'auto' } });
                } else {
                  onUpdateSettings({ tz: { mode: 'offset', minutes: Number(val) } });
                }
              }}
            />
          </div>

          <SettingsClockPreview tz={settings.tz} lang={lang} todayKey={todayKey} />
          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="review-cap-select" className="settings-label">
                {s.settings.reviewCapLabel}
              </label>
              <p className="settings-hint">{s.settings.reviewCapDesc}</p>
            </div>
            <GlassSelect
              id="review-cap-select"
              className="field-select settings-select"
              value={String(settings.dailyReviewCap)}
              ariaLabel={s.settings.reviewCapLabel}
              items={reviewCapItems}
              onChange={(val) => onUpdateSettings({ dailyReviewCap: Number(val) })}
            />
          </div>
        </section>

                  <Suspense fallback={null}>
                    <SettingsDataTab
                      lang={lang}
                      s={s}
                      isDesktop={isDesktop}
                      settings={settings}
                      startupStatus={startupStatus}
                      setStartupStatus={setStartupStatus}
                      onUpdateSettings={onUpdateSettings}
                      syncFolderPath={syncFolderPath}
                      syncStatus={syncStatus}
                      syncConflictRemoteAt={syncConflictRemoteAt}
                      syncBusy={syncBusy}
                      syncWebInputRef={syncWebInputRef}
                      onPickSyncFolder={handlePickSyncFolder}
                      onPushSync={() => {
                        void handlePushSync(false);
                      }}
                      onForcePushSync={() => {
                        void handlePushSync(true);
                      }}
                      onPullSync={handlePullSync}
                      onWebSyncFile={handleWebSyncFile}
                      updateInfo={updateInfo}
                      updateChecking={updateChecking}
                      onCheckUpdate={handleCheckUpdate}
                      onReplayTour={onReplayTour}
                      onExportClick={handleExportClick}
                      importError={importError}
                      pendingImport={pendingImport}
                      setPendingImport={setPendingImport}
                      onImportState={onImportState}
                      fileInputRef={fileInputRef}
                      onImportFileChange={handleImportFileChange}
                      autoBackups={autoBackups}
                      autoBackupsLoading={autoBackupsLoading}
                      onLoadAutoBackups={loadAutoBackups}
                      onRestoreAutoBackup={handleRestoreAutoBackup}
                      bulkFileInputRef={bulkFileInputRef}
                      onBulkFileChange={handleBulkFileChange}
                      bulkText={bulkText}
                      setBulkText={setBulkText}
                      setBulkImportedCount={setBulkImportedCount}
                      bulkImportedCount={bulkImportedCount}
                      parsedBulkCards={parsedBulkCards}
                      onBulkAddCards={onBulkAddCards}
                      onBulkImportSubmit={handleBulkImportSubmit}
                      confirmReset={confirmReset}
                      setConfirmReset={setConfirmReset}
                      onResetAll={onResetAll}
                    />
                  </Suspense>
                </motion.div>
              )}

              {activeCategory === 'notifications' && (
                <motion.div key="notifications" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('notifications')}
                  {isDesktop && (
                    <Suspense fallback={null}>
                      <DistractionShieldSettings
                        settings={settings}
                        lang={lang}
                        isFocusActive={isFocusActive}
                        onUpdateSettings={onUpdateSettings}
                      />
                    </Suspense>
                  )}

        {/* 2. Notifications */}
        <section className="settings-card" aria-labelledby="sec-notify">
          <div className="settings-card-head">
            <Bell size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-notify">{s.settings.secNotify}</h3>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-notify" className="settings-label">
                {s.settings.notifyLabel}
              </label>
              <p className="settings-hint">{permHint}</p>
            </div>
            <ToggleSwitch
              id="toggle-notify"
              checked={settings.notifications}
              label={s.settings.notifyLabel}
              onChange={handleToggleNotify}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="morning-reminder-time" className="settings-label">
                {s.settings.morningLabel}
              </label>
              <p className="settings-hint">{s.settings.morningDesc}</p>
            </div>
            <input
              id="morning-reminder-time"
              type="time"
              className="field-input settings-time-input"
              value={settings.reminderTime}
              onChange={(e) => onUpdateSettings({ reminderTime: e.target.value || '08:00' })}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-evening" className="settings-label">
                {s.settings.eveningLabel}
              </label>
              <p className="settings-hint">{s.settings.eveningDesc}</p>
            </div>
            <div className="settings-inline-pair">
              <label htmlFor="evening-reminder-time" className="sr-only">
                {s.settings.eveningLabel}
              </label>
              <input
                id="evening-reminder-time"
                type="time"
                className="field-input settings-time-input"
                value={settings.eveningReminderTime}
                disabled={!settings.eveningReminder}
                onChange={(e) =>
                  onUpdateSettings({ eveningReminderTime: e.target.value || '20:00' })
                }
              />
              <ToggleSwitch
                id="toggle-evening"
                checked={settings.eveningReminder}
                label={s.settings.eveningLabel}
                onChange={(next) => onUpdateSettings({ eveningReminder: next })}
              />
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label">
                {lang === 'en' ? 'Test notification' : 'Kiểm tra thông báo'}
              </span>
              <p className="settings-hint">
                {lang === 'en'
                  ? 'Send a sample notification right away.'
                  : 'Gửi một thông báo thử ngay lập tức.'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                if (!isDesktop) {
                  const perm = await requestNotificationPermission();
                  setWebPerm(perm);
                }
                onTestNotify();
              }}
            >
              {s.settings.testNotifyBtn}
            </button>
          </div>

          <div className="settings-upcoming-box">
            <h4 className="settings-upcoming-title">
              {lang === 'en'
                ? '7-day review schedule (by round)'
                : 'Lịch thông báo 7 ngày tới (theo từng lần ôn)'}
            </h4>
            <ul className="upcoming-list">
              {upcoming7.map((day) => (
                <li key={day.dateKey} className="upcoming-row">
                  <div className="upcoming-date-col">
                    <span>
                      {day.isToday ? s.calendar.todayBtn : formatDateLabel(day.dateKey, lang)}
                    </span>
                    <span className="upcoming-total tabular-nums">
                      {lang === 'en'
                        ? `${day.total} ${day.total === 1 ? 'card' : 'cards'}`
                        : `${day.total} ${s.summary.cardsUnit}`}
                    </span>
                  </div>
                  {day.groups.length > 0 && (
                    <div className="upcoming-rounds">
                      {day.groups.map((g) => (
                        <span
                          key={g.colId}
                          className="upcoming-round-chip tabular-nums"
                          style={{ '--col-hue': g.hue } as CSSProperties}
                        >
                          {lang === 'en'
                            ? `R${g.round} (${g.days}d): ${g.count}`
                            : `Lần ${g.round} (${g.days}d): ${g.count} thẻ`}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
                </motion.div>
              )}

              {activeCategory === 'island' && (
                <motion.div key="island" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('island')}
                  <MiniClockSettings
                    settings={settings}
                    lang={lang}
                    theme={resolvedTheme ?? 'dark'}
                    onUpdateSettings={onUpdateSettings}
                    onPreviewReaction={onPreviewReaction}
                  />
                </motion.div>
              )}

              {activeCategory === 'audio' && (
                <motion.div key="audio" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('audio')}
                  {/* Audio & Voice */}
                  <section className="settings-card" aria-labelledby="sec-sound">
          <div className="settings-card-head">
            <Volume2 size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-sound">{s.settings.secAudio}</h3>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-sound" className="settings-label">
                {s.settings.soundLabel}
              </label>
              <p className="settings-hint">{s.settings.soundDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-sound"
              checked={settings.sound}
              label={s.settings.soundLabel}
              onChange={(next) => onUpdateSettings({ sound: next })}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="sound-volume" className="settings-label tabular-nums">
                {s.settings.volumeLabel} ({Math.round(settings.volume * 100)}%)
              </label>
              <p className="settings-hint">{s.settings.volumeDesc}</p>
            </div>
            <input
              id="sound-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label">{s.settings.previewLabel}</span>
              <p className="settings-hint">{s.settings.previewDesc}</p>
            </div>
            <div className="settings-chip-group">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  ensureAudio();
                  playEasy();
                }}
              >
                {s.settings.previewReview}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  ensureAudio();
                  playFocusNudge();
                }}
              >
                {s.settings.previewNudge}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  ensureAudio();
                  playCelebrate();
                }}
              >
                {s.settings.previewCelebrate}
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-voice" className="settings-label">
                {s.settings.voiceLabel}
              </label>
              <p className="settings-hint">{s.settings.voiceDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-voice"
              checked={settings.voiceEnabled}
              label={s.settings.voiceLabel}
              onChange={(next) => onUpdateSettings({ voiceEnabled: next })}
            />
          </div>

          <div className={`settings-row${!settings.voiceEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <label htmlFor="toggle-kickoff-voice" className="settings-label">
                {s.settings.kickoffVoiceLabel}
              </label>
              <p className="settings-hint">{s.settings.kickoffVoiceDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-kickoff-voice"
              checked={settings.sessionKickoffVoice}
              disabled={!settings.voiceEnabled}
              label={s.settings.kickoffVoiceLabel}
              onChange={(next) => onUpdateSettings({ sessionKickoffVoice: next })}
            />
          </div>

          <div className={`settings-row${!settings.voiceEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <span className="settings-label">{s.settings.voiceTestBtn}</span>
              <p className="settings-hint">
                {lang === 'en'
                  ? 'Each click plays a random line in the active language.'
                  : 'Mỗi lần bấm sẽ chọn ngẫu nhiên một câu theo ngôn ngữ đang chọn.'}
              </p>
            </div>
            <div className="settings-chip-group">
              <button
                type="button"
                className="btn btn-sm"
                disabled={!settings.voiceEnabled}
                onClick={() => speak('phone', { force: true, language: lang })}
              >
                {lang === 'en' ? 'Nudge' : 'Nhắc nhở'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!settings.voiceEnabled}
                onClick={() => speak('drowsy', { force: true, language: lang })}
              >
                {lang === 'en' ? 'Drowsy' : 'Buồn ngủ'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!settings.voiceEnabled}
                onClick={() => speak('focus_complete', { force: true, language: lang })}
              >
                {lang === 'en' ? 'Praise' : 'Khen ngợi'}
              </button>
            </div>
          </div>
        </section>


        {/* Ambient Studio */}
        <section
          className="settings-card"
          aria-labelledby="sec-ambient-studio"
          data-testid="settings-ambient-card"
        >
          <div className="settings-card-head">
            <Waves size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-ambient-studio">{s.ambientStudio.title}</h3>
          </div>
          <AmbientStudio
            ambient={settings.ambient}
            language={lang}
            onUpdateAmbient={(next) => onUpdateSettings({ ambient: next })}
          />
        </section>

        {/* 4. Focus & Local AI Camera */}
                </motion.div>
              )}

              {activeCategory === 'focus' && (
                <motion.div key="focus" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('focus')}
        <section className="settings-card" aria-labelledby="sec-focus">
          <div className="settings-card-head">
            <Timer size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-focus">{s.settings.secFocus}</h3>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label">{s.settings.goalLabel}</span>
              <p className="settings-hint">{s.settings.goalDesc}</p>
            </div>
            <div className="segmented-track">
              {GOAL_PRESET_MINUTES.map((mins) => {
                const isActive = state.focus.goalMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    className={`segmented-btn${isActive ? ' is-active' : ''}`}
                    onClick={() => onSetGoal(mins)}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="settings-goal-pill"
                        className="segmented-pill"
                        transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label tabular-nums">
                      {formatGoalHoursChip(mins, lang)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label">
                {lang === 'en' ? 'Default Focus preset' : 'Preset Focus mặc định'}
              </span>
            </div>
            <div className="segmented-track">
              {(['25/5', '50/10', '90/15', 'custom'] as FocusPresetKey[]).map((k) => {
                const isActive = settings.focusPreset === k;
                return (
                  <button
                    key={k}
                    type="button"
                    className={`segmented-btn${isActive ? ' is-active' : ''}`}
                    onClick={() => onUpdateSettings({ focusPreset: k })}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="settings-preset-pill"
                        className="segmented-pill"
                        transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label tabular-nums">
                      {k === 'custom'
                        ? s.focus.presetCustom
                        : lang === 'en'
                          ? `${FOCUS_PRESETS[k].focusMinutes} / ${FOCUS_PRESETS[k].breakMinutes}m`
                          : FOCUS_PRESETS[k].label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-focus-pet" className="settings-label">
                {s.settings.focusPetLabel}
              </label>
              <p className="settings-hint">{s.settings.focusPetDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-focus-pet"
              checked={settings.focusPetEnabled}
              label={s.settings.focusPetLabel}
              onChange={(next) => onUpdateSettings({ focusPetEnabled: next })}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-focus-guard" className="settings-label">
                {s.settings.guardLabel}
              </label>
              <p className="settings-hint">{s.settings.guardDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-focus-guard"
              checked={settings.focusGuardEnabled}
              label={s.settings.guardLabel}
              onChange={(next) => onUpdateSettings({ focusGuardEnabled: next })}
            />
          </div>

          {settings.focusGuardMigratedNotice && (
            <div className="fg-migration-banner" role="status" data-testid="fg-migration-banner">
              <p className="fg-migration-text">{s.focusGuard2.migrationNotice}</p>
              <button
                type="button"
                className="btn btn-sm"
                data-testid="fg-migration-dismiss"
                onClick={() => onUpdateSettings({ focusGuardMigratedNotice: false })}
              >
                {s.focusGuard2.migrationDismissBtn}
              </button>
            </div>
          )}

          <div className={`settings-block${!settings.focusGuardEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <span className="settings-label">{s.focusGuard2.profilesLabel}</span>
              <p className="settings-hint">{s.focusGuard2.sectionDesc}</p>
            </div>
            <div className="study-profile-grid" role="radiogroup" aria-label={s.focusGuard2.profilesLabel}>
              {(Object.keys(STUDY_PROFILES) as StudyProfileId[]).map((profileId) => {
                const isActive = settings.studyProfile === profileId;
                const copy = s.focusGuard2.profiles[profileId];
                return (
                  <button
                    key={profileId}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    disabled={!settings.focusGuardEnabled}
                    className={`study-profile-card${isActive ? ' is-active' : ''}`}
                    data-testid={`study-profile-${profileId}`}
                    onClick={() => onUpdateSettings(applyStudyProfile(settings, profileId))}
                  >
                    <span className="study-profile-title">{copy.title}</span>
                    <span className="study-profile-desc">{copy.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`settings-block${!settings.focusGuardEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <span className="settings-label">{s.focusGuard2.rulesLabel}</span>
            </div>
            <div className="fg-rule-matrix">
              {(
                [
                  {
                    id: 'phone',
                    settingKey: 'phoneDetectionEnabled',
                    checked: settings.phoneDetectionEnabled,
                    defaultOn: true,
                  },
                  {
                    id: 'away',
                    settingKey: 'awayDetectionEnabled',
                    checked: settings.awayDetectionEnabled,
                    defaultOn: true,
                  },
                  {
                    id: 'lookingAway',
                    settingKey: 'lookingAwayEnabled',
                    checked: settings.lookingAwayEnabled,
                    defaultOn: true,
                  },
                  {
                    id: 'headDown',
                    settingKey: 'headDownMonitoringEnabled',
                    checked: settings.headDownMonitoringEnabled,
                    defaultOn: false,
                  },
                  {
                    id: 'drowsiness',
                    settingKey: 'drowsinessEnabled',
                    checked: settings.drowsinessEnabled,
                    defaultOn: false,
                  },
                  {
                    id: 'posture',
                    settingKey: 'postureGuardEnabled',
                    checked: settings.postureGuardEnabled,
                    defaultOn: false,
                  },
                ] as const
              ).map((rule) => {
                const copy = s.focusGuard2.rules[rule.id];
                return (
                  <div key={rule.id} className="fg-rule-row">
                    <div className="fg-rule-info">
                      <div className="fg-rule-title-row">
                        <label htmlFor={`rule-toggle-${rule.id}`} className="settings-label">
                          {copy.title}
                        </label>
                        <span
                          className={`fg-rule-badge ${rule.defaultOn ? 'is-default-on' : 'is-opt-in'}`}
                        >
                          {rule.defaultOn
                            ? s.focusGuard2.defaultOnBadge
                            : s.focusGuard2.defaultOffBadge}
                        </span>
                      </div>
                      <p className="settings-hint">{copy.desc}</p>
                    </div>
                    <div data-testid={`rule-toggle-${rule.id}`}>
                      <ToggleSwitch
                        id={`rule-toggle-${rule.id}`}
                        checked={rule.checked}
                        disabled={!settings.focusGuardEnabled}
                        label={copy.title}
                        onChange={(next) =>
                          onUpdateSettings({
                            studyProfile: 'custom',
                            [rule.settingKey]: next,
                          } as Partial<Settings>)
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="fg-paper-note">
              <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
              <div>
                <strong className="fg-paper-note-title">{s.focusGuard2.paperCalloutTitle}</strong>
                <p className="settings-hint">{s.focusGuard2.paperCalloutDesc}</p>
              </div>
            </div>
          </div>

          <div className={`settings-row${!settings.focusGuardEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <span className="settings-label">{s.settings.guardThresholdLabel}</span>
              <p className="settings-hint">{s.settings.guardThresholdDesc}</p>
            </div>
            <div className="segmented-track">
              {([60, 90, 120] as const).map((sec) => {
                const isActive = settings.focusGuardThresholdSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!settings.focusGuardEnabled}
                    className={`segmented-btn${isActive ? ' is-active' : ''}`}
                    onClick={() => onUpdateSettings({ focusGuardThresholdSec: sec })}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="settings-guard-pill"
                        className="segmented-pill"
                        transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label tabular-nums">
                      {s.settings.guardThresholdOpt(sec)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`settings-row${!settings.focusGuardEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <span className="settings-label">{s.settings.phoneThresholdLabel}</span>
              <p className="settings-hint">{s.settings.phoneThresholdDesc}</p>
            </div>
            <div className="segmented-track">
              {([10, 15, 30] as const).map((sec) => {
                const isActive = phoneThresholdSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!settings.focusGuardEnabled}
                    className={`segmented-btn${isActive ? ' is-active' : ''}`}
                    data-testid={`phone-threshold-${sec}`}
                    onClick={() =>
                      onUpdateSettings({ phoneThresholdSec: sec } as Partial<Settings>)
                    }
                  >
                    {isActive && (
                      <motion.span
                        layoutId="settings-phone-threshold-pill"
                        className="segmented-pill"
                        transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label tabular-nums">
                      {s.settings.phoneThresholdOpt(sec)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`settings-row${!settings.focusGuardEnabled ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <label htmlFor="toggle-strict-warning" className="settings-label">
                {s.settings.strictWarningLabel}
              </label>
              <p className="settings-hint">{s.settings.strictWarningDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-strict-warning"
              checked={settings.strictFocusWarnings}
              disabled={!settings.focusGuardEnabled}
              label={s.settings.strictWarningLabel}
              onChange={(next) => onUpdateSettings({ strictFocusWarnings: next })}
            />
          </div>

          <div
            className={`settings-row${!settings.focusGuardEnabled || !settings.postureGuardEnabled ? ' is-disabled' : ''}`}
          >
            <div className="settings-row-info">
              <span className="settings-label">{s.settings.postureThresholdLabel}</span>
              <p className="settings-hint">{s.settings.postureThresholdDesc}</p>
            </div>
            <div className="segmented-track">
              {([30, 45, 60] as const).map((sec) => {
                const isActive = settings.postureThresholdSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!settings.focusGuardEnabled || !settings.postureGuardEnabled}
                    className={`segmented-btn${isActive ? ' is-active' : ''}`}
                    data-testid={`posture-threshold-${sec}`}
                    onClick={() => onUpdateSettings({ postureThresholdSec: sec })}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="settings-posture-pill"
                        className="segmented-pill"
                        transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label tabular-nums">
                      {s.settings.postureThresholdOpt(sec)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="gesture-collapsible">
            <button
              type="button"
              className="gesture-collapsible-trigger"
              aria-expanded={gesturesExpanded}
              data-testid="gesture-collapsible-trigger"
              onClick={() => setGesturesExpanded((v) => !v)}
            >
              <span className="gesture-collapsible-left">
                <Hand size={15} strokeWidth={1.9} aria-hidden="true" />
                <span className="settings-label">
                  {lang === 'en' ? 'Hand gestures (Optional)' : 'Cử chỉ tay (Tùy chọn)'}
                </span>
              </span>
              <span className="gesture-collapsible-right">
                <span
                  className={`gesture-collapsible-status${settings.gestureControlEnabled ? ' is-on' : ''}`}
                >
                  {settings.gestureControlEnabled
                    ? lang === 'en'
                      ? 'On'
                      : 'Đang bật'
                    : lang === 'en'
                      ? 'Off'
                      : 'Đang tắt'}
                </span>
                <motion.span
                  className="gesture-collapsible-chevron"
                  animate={{ rotate: gesturesExpanded ? 180 : 0 }}
                  transition={prefersReduced ? { duration: 0.08 } : { duration: 0.2, ease: MOTION_EASE }}
                  aria-hidden="true"
                >
                  <ChevronDown size={15} strokeWidth={2} />
                </motion.span>
              </span>
            </button>

            <AnimatePresence initial={false}>
              {gesturesExpanded && (
                <motion.div
                  key="gesture-collapsible-body"
                  className="gesture-collapsible-body"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  transition={prefersReduced ? { duration: 0.1 } : { duration: 0.2, ease: MOTION_EASE }}
                >
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <label htmlFor="toggle-gestures" className="settings-label">
                        {s.settings.gestureLabel}
                      </label>
                      <p className="settings-hint">
                        {s.settings.gestureDesc}{' '}
                        <strong>
                          {lang === 'en'
                            ? '(Optional · Keep OFF to save ~150 MB RAM)'
                            : '(Tùy chọn nâng cao · Tắt để tiết kiệm ~150 MB RAM)'}
                        </strong>
                      </p>
                      <GestureRuleList language={lang} />
                    </div>
                    <ToggleSwitch
                      id="toggle-gestures"
                      checked={settings.gestureControlEnabled}
                      label={s.settings.gestureLabel}
                      onChange={(next) => onUpdateSettings({ gestureControlEnabled: next })}
                    />
                  </div>

                  <div className={`settings-row${!settings.gestureControlEnabled ? ' is-disabled' : ''}`}>
                    <div className="settings-row-info">
                      <label htmlFor="toggle-gesture-swap" className="settings-label">
                        {s.settings.gestureSwapLabel}
                      </label>
                      <p className="settings-hint">{s.settings.gestureSwapDesc}</p>
                    </div>
                    <ToggleSwitch
                      id="toggle-gesture-swap"
                      checked={settings.gestureSwapHands}
                      disabled={!settings.gestureControlEnabled}
                      label={s.settings.gestureSwapLabel}
                      onChange={(next) => onUpdateSettings({ gestureSwapHands: next })}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-camera-preview" className="settings-label">
                {lang === 'en' ? 'Camera tracking preview' : 'Ô xem camera theo dõi'}
              </label>
              <p className="settings-hint">
                {lang === 'en'
                  ? 'Appears automatically when a Focus session starts and hides when it ends. Shows the tracked face, eyes, hands and phone. The × hides it for that session only. On-device only.'
                  : 'Tự hiện khi bắt đầu phiên Focus và tự tắt khi kết thúc. Vẽ khuôn mặt, mắt, bàn tay, điện thoại đang được nhận diện. Nút × chỉ ẩn trong phiên đó. Chỉ xử lý trên máy.'}
              </p>
            </div>
            <ToggleSwitch
              id="toggle-camera-preview"
              checked={settings.showCameraPreview}
              label={lang === 'en' ? 'Camera tracking preview' : 'Ô xem camera theo dõi'}
              onChange={(next) => onUpdateSettings({ showCameraPreview: next })}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-focus-fullscreen" className="settings-label">
                {lang === 'en' ? 'Fullscreen while focusing' : 'Toàn màn hình khi tập trung'}
              </label>
              <p className="settings-hint">
                {lang === 'en'
                  ? 'Starting Focus zooms the Focus room to fullscreen and hides the app chrome. Alt+Tab still switches to other apps. Esc exits for that session; Minimize, break or stop restores the window.'
                  : 'Bắt đầu Focus sẽ phóng phòng Focus ra toàn màn hình và ẩn thanh tiêu đề, thanh điều hướng. Vẫn Alt+Tab sang app khác bình thường. Esc để thoát trong phiên đó; Thu nhỏ, nghỉ hoặc kết thúc sẽ trả cửa sổ về như cũ.'}
              </p>
            </div>
            <ToggleSwitch
              id="toggle-focus-fullscreen"
              checked={settings.focusFullscreen}
              label={lang === 'en' ? 'Fullscreen while focusing' : 'Toàn màn hình khi tập trung'}
              onChange={(next) => onUpdateSettings({ focusFullscreen: next })}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-breathing-pulse" className="settings-label">
                {lang === 'en' ? '4-4-4 Break Breathing Guide' : 'Nhịp thở phục hồi 4-4-4 khi nghỉ'}
              </label>
              <p className="settings-hint">
                {lang === 'en'
                  ? 'Shows a gentle inhale/hold/exhale ring during the first 2 minutes of a Focus break (0 MB extra RAM).'
                  : 'Hiện vòng nhịp hít-giữ-thở dịu nhẹ trong 2 phút đầu giờ nghỉ (tốn 0 MB RAM).'}
              </p>
            </div>
            <ToggleSwitch
              id="toggle-breathing-pulse"
              checked={settings.breathingPulseEnabled !== false}
              label={lang === 'en' ? '4-4-4 Break Breathing Guide' : 'Nhịp thở phục hồi 4-4-4 khi nghỉ'}
              onChange={(next) => onUpdateSettings({ breathingPulseEnabled: next })}
            />
          </div>
        </section>
                </motion.div>
              )}

              {activeCategory === 'shortcuts' && (
                <motion.div key="shortcuts" className="settings-panel-group" {...panelMotion}>
                  {renderSectionHeader('shortcuts')}
                  <Suspense fallback={null}>
                    <SettingsAccountTab
                      lang={lang}
                      s={s}
                      settings={settings}
                      defaultAvatarUrl={defaultAvatarUrl}
                      avatarBusy={avatarBusy}
                      avatarError={avatarError}
                      avatarInputRef={avatarInputRef}
                      onAvatarUpload={handleAvatarUpload}
                      onUpdateSettings={onUpdateSettings}
                    />
                  </Suspense>

                  <Suspense fallback={null}>
                    <SettingsShortcutsTab
                      lang={lang}
                      globalShortcutCfg={globalShortcutCfg ?? DEFAULT_GLOBAL_SHORTCUTS}
                      shortcutStatus={shortcutStatus}
                      onUpdateGlobalHotkeyCfg={updateGlobalHotkeyCfg}
                    />
                  </Suspense>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
});
