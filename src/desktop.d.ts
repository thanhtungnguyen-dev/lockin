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
  updateMiniClock?: (payload: MiniClockPayload) => void;
  enterMiniClock?: () => Promise<boolean> | void;
  onMiniClockAction?: (cb: (action: 'toggle-pause' | 'restore-fullscreen') => void) => () => void;
  saveAutoBackup?: (dateKey: string, jsonString: string) => Promise<{ ok: boolean; count: number }>;
  listAutoBackups?: () => Promise<AutoBackupEntry[]>;
  readAutoBackup?: (fileName: string) => Promise<string | null>;
  onGlobalAction?: (cb: (action: DesktopGlobalAction) => void) => () => void;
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
