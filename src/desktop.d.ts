export type DesktopNavView = 'board' | 'calendar' | 'focus' | 'settings';

export interface DesktopNotifyPayload {
  title: string;
  body: string;
  tag?: string;
  mood?: string;
  targetView?: 'board' | 'focus';
  silent?: boolean;
  /** When true, suppress native OS toast while the desktop window is visible & focused. */
  onlyWhenBackground?: boolean;
}

export interface MiniClockPayload {
  pet?:boolean;
  active: boolean;
  timeText: string;
  progress: number;
  phase: 'focus' | 'break';
  status: 'active' | 'paused' | 'break-offer';
  guard: 'off' | 'watching' | 'distracted';
  lang: 'vi' | 'en';
  /** Personal status line under the time; empty hides the line. */
  statusText?: string;
  /** Show the avatar inside the ring. */
  showAvatar?: boolean;
  /**
   * Avatar data URL, or null for the default Mochi face. Sent only when it changes
   * (undefined = keep the last one) so a 200 KB picture is not re-sent every second.
   */
  avatar?: string | null;
  /** Initials shown when there is no picture and no Mochi. */
  initials?: string;
  theme?: 'light' | 'dark';
  /** Glass look from Settings -> Background & glass (0..1 each). */
  glass?: { transparency: number; tint: number; border: number; highlights: boolean };
  /** Active YouTube/Spotify music & live synced lyric telemetry for the Dynamic Island. */
  music?: {
    active: boolean;
    playing: boolean;
    title: string;
    artist: string;
    thumbnail: string;
    lyric: string;
    nextLyric: string;
    lyricMode: 'synced' | 'paced' | 'instrumental';
  };
  /** Dynamic Island customization settings. */
  island?: {
    style: 'dark_glass' | 'liquid_clear' | 'obsidian' | 'aurora_edge';
    layout?: 'alcove_split' | 'music_stage' | 'cinema_bar';
    anchor?: 'top_center' | 'below_tabs' | 'bottom_center' | 'bottom_right';
    reactionsEnabled?: boolean;
    reactionStyle?: 'lively' | 'minimal' | 'milestones';
    reactionFrequency?: 'frequent' | 'balanced' | 'low';
    reactionCompactSecondary?: boolean;
    ledMode?: 'off' | 'rainbow' | 'siri' | 'cyber' | 'aurora' | 'sunset' | 'comet';
    ledSpeed?: 'slow' | 'normal' | 'fast';
    ledGlow?: 'subtle' | 'normal' | 'vivid';
    size: 'compact' | 'standard' | 'wide';
    accent: 'auto' | 'ice' | 'amber' | 'cyan' | 'lavender';
    transparency: number;
    bgPreset: 'none' | 'midnight_glass' | 'sakura_mist' | 'aurora_borealis' | 'sunset_ember';
    bgImage?: string | null;
    bgTransparent?: boolean;
    hideInScreenshots?: boolean;
    showCompactLyrics: boolean;
    showWaveform: boolean;
    hoverExpand: boolean;
    hoverDelay?: boolean;
    alwaysOnMinimize: boolean;
    visibilityMode?: 'always' | 'auto_slim' | 'event_only';
    hideOnFullscreen?: boolean;
    calmMode?: boolean;
    smartGhost?: boolean;
  };
  /** Active distraction alert when user switches to a blocked site/app during Focus. */
  distractionAlert?: string;
  /** Normalized domain/path or app name for the distraction alert. */
  distractionDomain?: string;
  /** Escalation level (1 = gentle notice, 2 = urgent red alert, 3 = enforced block). */
  distractionLevel?: 1 | 2 | 3;
  /** Whether the user can 1-click allow this distracted target from the Dynamic Island. */
  distractionCanAllow?: boolean;
  /** Target value (domain or process name) for 1-click allow/snooze. */
  distractionAllowValue?: string;
  /** Target kind for 1-click allow/snooze. */
  distractionAllowKind?: 'app' | 'site';
  /** Epoch ms when the user switched to the current distracting window. */
  distractionSince?: number;
  /** Remaining grace seconds before hard-minimizing a blocked window. */
  distractionCountdownSec?: number;
  /** Expressive Dynamic Island reaction pop-up (animated Like, milestone, shield lock). */
  reaction?: {
    id: string;
    kind:
      | 'focus_complete'
      | 'focus_start'
      | 'focus_patrol'
      | 'idle_curious'
      | 'halfway'
      | 'last_minute'
      | 'shield_blocked'
      | 'paused_reminder'
      | 'break_done'
      | 'streak_up'
      | 'music_vibe';
    title: string;
    subtitle?: string;
    durationMs?: number;
    forceShow?: boolean;
    cta?: { label: string; action: 'start_break' | 'start_next_focus' | 'resume_focus' | 'open_focus' };
    secondaryCta?: { label: string; action: 'start_break' | 'start_next_focus' | 'resume_focus' | 'open_focus' };
  } | null;
}

export interface AutoBackupEntry {
  fileName: string;
  dateKey: string;
  sizeBytes: number;
  updatedAt: string;
}

export type DesktopGlobalAction = 'quick-add'|'streak-focus';

export interface StartupStatusResult {
  ok?: boolean;
  openAtLogin: boolean;
  minimized: boolean;
  isPackaged: boolean;
  storeManaged?: boolean;
  error?: string;
}

export interface MediaAssetEntry {
  fileName: string;
  sizeBytes: number;
}

export interface DesktopBridge {
  setStreakBrand?:(stage:string,streak:number)=>void;
  setAppLogoIcon?: (dataUrl: string, tooltip?: string) => void;
  streakReminder?: (
    stage: string,
    language: string,
    payload?: { title?: string; body?: string; mood?: string }
  ) => void;
  isDesktop: true;
  isWindowsStore?: boolean;
  notify: (payload: DesktopNotifyPayload) => Promise<void> | void;
  setLaunchAtStartup: (
    payload: boolean | { enabled: boolean; minimized?: boolean }
  ) => Promise<StartupStatusResult> | void;
  getStartupStatus?: () => Promise<StartupStatusResult>;
  /** Sync the native window-controls overlay colour with the app theme. */
  setTitleBarTheme?: (
    payload: { dark?: boolean; transparent?: boolean } | 'light' | 'dark'
  ) => Promise<boolean> | void;
  saveMediaAsset?: (payload: {
    ext: string;
    bytes: ArrayBuffer | Uint8Array;
  }) => Promise<{ ok: boolean; assetKey?: string; error?: string }>;
  deleteMediaAsset?: (assetKey: string) => Promise<{ ok: boolean }>;
  listMediaAssets?: () => Promise<MediaAssetEntry[]>;
  getMediaBaseUrl?: () => Promise<string>;
  /** Bring the app window to the front and flash the taskbar until it is focused. */
  focusWindow?: () => Promise<boolean> | void;
  setCloseToTray: (enabled: boolean) => Promise<void> | void;
  setFocusFullscreen?: (enabled: boolean) => Promise<boolean> | void;
  onFullscreenChange?: (cb: (on: boolean) => void) => () => void;
  /** Fires with `true` when the window is minimized or hidden to tray, `false` when it comes back. */
  onWindowVisibility?: (cb: (hidden: boolean) => void) => () => void;
  onNavigate?: (cb: (view: DesktopNavView) => void) => () => void;
  onSystemPowerEvent?: (cb: (event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen') => void) => () => void;
  onTrayFocusAction?: (cb: (action: 'toggle_pause' | 'start_25' | 'start_50' | 'toggle_quiet') => void) => () => void;
  setTaskbarProgress?: (progress: number, mode?: 'none' | 'normal' | 'indeterminate' | 'error' | 'paused') => void;
  updateMiniClock?: (payload: MiniClockPayload) => void;
  enterMiniClock?: () => Promise<boolean> | void;
  fetchLyrics?: (query: {
    track: string;
    artist: string;
    q: string;
    durationSec?: number;
  }) => Promise<unknown[]>;
  fetchYoutubeCaptions?: (
    videoIdOrOpts: string | { videoId: string; langHint?: 'vi' | 'en' }
  ) => Promise<{
    lang: string;
    isAuto: boolean;
    lines: Array<{ timeSec: number; text: string }>;
  } | null>;
  pollYoutubePlayback?: () => Promise<{
    currentTime: number;
    duration: number;
    paused: boolean;
    readyState: number;
    playbackRate: number;
    adShowing: boolean;
    videoId: string;
    title: string;
    author: string;
    liveCaption?: string;
  } | null>;
  seekYoutubeTo?: (sec: number) => Promise<boolean>;
  fetchYoutubeChapters?: (videoId: string) => Promise<{
    chapters: Array<{ startSec: number; endSec: number; title: string }>;
    durationSec?: number;
    title?: string;
    author?: string;
  } | null>;
  fetchNeteaseLyrics?: (query: string) => Promise<
    Array<{
      trackName?: string;
      artistName?: string;
      duration?: number;
      syncedLyrics?: string;
    }>
  >;
  fetchKugouLyrics?: (
    query: string | { q: string; durationSec?: number }
  ) => Promise<
    Array<{
      trackName?: string;
      artistName?: string;
      duration?: number;
      syncedLyrics?: string;
    }>
  >;
  onMiniClockAction?: (
    cb: (
      action:
        | 'toggle-pause'
        | 'restore-fullscreen'
        | 'music-toggle'
        | 'music-next'
        | 'music-prev'
        | { action: 'music-sync-playing'; playing: boolean }
        | {
            action: 'reaction-action';
            reactionAction: 'start_break' | 'start_next_focus' | 'resume_focus' | 'open_focus';
          }
        | {
            action: 'distraction-action';
            kind: 'snooze' | 'allow';
            target?: string;
            targetKind?: 'app' | 'site';
          }
    ) => void
  ) => () => void;
  onMiniClockQuickNote?: (
    cb: (payload: string | { text: string; target?: 'plan' | 'memory' }) => void
  ) => () => void;
  updateGlobalShortcuts?: (cfg: {
    enabled: boolean;
    toggleFocus: string;
    toggleIsland: string;
    quickNote: string;
  }) => Promise<{ toggleFocus: boolean; toggleIsland: boolean; quickNote: boolean }>;
  saveAutoBackup?: (dateKey: string, jsonString: string) => Promise<{ ok: boolean; count: number }>;
  listAutoBackups?: () => Promise<AutoBackupEntry[]>;
  readAutoBackup?: (fileName: string) => Promise<string | null>;
  onGlobalAction?: (cb: (action: DesktopGlobalAction) => void) => () => void;
  setWindowGuard?: (enabled: boolean) => void;
  setWindowGuardInspector?: (enabled: boolean) => void;
  onActiveWindow?: (cb: (info: { proc: string; title: string; url?: string; hwnd?: number }) => void) => () => void;
  enforceDistractionBlock?: (payload: {
    hwnd: number;
    label: string;
    bringLockInToFront?: boolean;
    closeTab?: boolean;
    isBrowser?: boolean;
  }) => Promise<{ ok: boolean; minimized: boolean; closedTab?: boolean }>;
  listRunningApps?: () => Promise<Array<{ proc: string; title: string }>>;
  getSyncConfig?: () => Promise<{ folderPath: string }>;
  pickSyncFolder?: () => Promise<{ ok: boolean; folderPath: string }>;
  pushSyncFile?: (
    payload: string | { jsonString: string; lastSyncAt?: number; force?: boolean }
  ) => Promise<{
    ok: boolean;
    path?: string;
    updatedAt?: string;
    mtimeMs?: number;
    remoteUpdatedAt?: string;
    remoteMtimeMs?: number;
    error?: string;
  }>;
  pullSyncFile?: () => Promise<{
    ok: boolean;
    content?: string;
    updatedAt?: string;
    mtimeMs?: number;
    error?: string;
  }>;
  checkAppUpdate?: () => Promise<{
    ok: boolean;
    currentVersion: string;
    storeManaged?: boolean;
    latestVersion?: string;
    releaseUrl?: string;
    releaseNotes?: string;
  }>;
  openExternalUrl?: (url: string) => Promise<boolean>;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
    __ontapDebug?: {
      offsetMs: number;
      advanceDays: (days: number) => void;
      advanceMinutes: (minutes: number) => void;
      reset: () => void;
    };
  }
}

export {};
