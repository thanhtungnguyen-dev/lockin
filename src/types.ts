import type { EffectSettings } from './lib/effect-settings';
import type { TzSetting } from './lib/time';
import type { LearningState } from './lib/learning-host';

export type ColumnId =
  | 'backlog'
  | 'today'
  | 'r1'
  | 'r3'
  | 'r7'
  | 'r14'
  | 'r30'
  | 'done';

export type AppLanguage = 'vi' | 'en';

export type NavView = 'board' | 'learning' | 'calendar' | 'focus' | 'rank' | 'settings';

export type ReviewResult = 'remember' | 'forget' | 'easy' | 'move';

export interface CardHistoryEntry {
  date: string;
  result: ReviewResult;
}

export type CardPriority = 'top' | 'high' | 'low';

export interface Card {
  id: string;
  title: string;
  note?: string;
  tag?: string;
  /** Plan priority: Quan trọng nhất / Quan trọng / Dư thời gian thì làm. */
  priority?: CardPriority;
  column: ColumnId;
  stage: number; // 0..5
  dueAt?: string; // yyyy-mm-dd
  cameFrom?: ColumnId;
  isReview?: boolean;
  createdAt: string;
  history: CardHistoryEntry[];
}

export type FocusPresetKey = '25/5' | '50/10' | '90/15' | 'custom';

export type ThemeMode = 'light' | 'dark' | 'auto';
export type BackgroundKind = 'original' | 'solid' | 'gradient' | 'image' | 'video';
export type BackgroundFit = 'cover' | 'stretch';
export type GlassPresetId = 'original' | 'soft' | 'frosted' | 'crystal' | 'midnight' | 'dark_glass' | 'custom';
export type StudyProfileId = 'mixed' | 'digital' | 'paper' | 'video_lecture' | 'custom';
export type RankEffectIntensity = 'off' | 'minimal' | 'balanced' | 'enhanced';
export type PerformanceProfile = 'ultra' | 'balanced' | 'battery_saver';
export type ReducedMotionPref = 'system' | 'reduce';
export type AmbientLayerId =
  | 'rain'
  | 'heavy_rain'
  | 'thunder'
  | 'forest'
  | 'wind'
  | 'ocean'
  | 'hearth'
  | 'cafe'
  | 'library'
  | 'brown'
  | 'pink'
  | 'fan';
export type AmbientPresetId =
  | 'rainy_night'
  | 'deep_focus'
  | 'cozy_cafe'
  | 'forest_escape'
  | 'midnight_coding'
  | 'quiet_library'
  | 'ocean_retreat'
  | 'stormy_evening'
  | 'zen_mode';

export interface SavedAmbientMix {
  id: string;
  name: string;
  layers: Partial<Record<AmbientLayerId, number>>;
  masterVolume: number;
}

export interface AmbientSettings {
  masterVolume: number;
  playing: boolean;
  layers: Partial<Record<AmbientLayerId, number>>;
  activePresetId: AmbientPresetId | null;
  savedMixes: SavedAmbientMix[];
  startWithFocus: boolean;
  pauseDuringBreaks: boolean;
  continueAfterFocus: boolean;
  autoRestoreOnLaunch: boolean;
}

export interface StudySceneSnapshot {
  name?: string;
  themeMode: ThemeMode;
  background: Pick<
    BackgroundSettings,
    'kind' | 'fit' | 'solidColor' | 'gradientId' | 'assetKey' | 'brightness' | 'dimming' | 'blurPx'
  >;
  glass: GlassSettings;
  ambientLayers: Partial<Record<AmbientLayerId, number>>;
  ambientPresetId: AmbientPresetId | null;
  ambientMasterVolume: number;
  studyProfile: StudyProfileId;
  rankEffectIntensity: RankEffectIntensity;
  performanceProfile: PerformanceProfile;
}

export interface StudyScene {
  id: string;
  name: string;
  nameEn?: string;
  builtIn: boolean;
  createdAt?: string;
  snapshot: StudySceneSnapshot;
}
export type RankId =
  | 'rookie'
  | 'spark'
  | 'grinder'
  | 'locked_in'
  | 'iron_will'
  | 'flow'
  | 'deep_focus'
  | 'elite'
  | 'ascendant'
  | 'master'
  | 'grandmaster'
  | 'legend'
  | 'mythic'
  | 'immortal'
  | 'zenith';

export interface RecentBackground {
  assetKey: string;
  kind: 'image' | 'video';
  name: string;
  mime: string;
  width?: number;
  height?: number;
  avgLuminance?: number;
  addedAt: string;
}

export interface BackgroundSettings {
  kind: BackgroundKind;
  fit: BackgroundFit;
  solidColor: string;
  gradientId: string;
  assetKey: string | null;
  assetName?: string;
  assetMime?: string;
  assetWidth?: number;
  assetHeight?: number;
  avgLuminance?: number;
  brightness: number;
  dimming: number;
  blurPx: number;
  paused: boolean;
  recent: RecentBackground[];
}

export interface GlassSettings {
  preset: GlassPresetId;
  transparency: number;
  blurPx: number;
  dimming: number;
  tintStrength: number;
  borderVisibility: number;
  intensity: number;
  highlights: boolean;
  readabilityProtection: boolean;
}

export type WindowGuardMode = 'nudge' | 'strict_blocklist' | 'strict_allowlist';
export type DistractionCategoryId =
  | 'short_video'
  | 'social'
  | 'entertainment'
  | 'shopping'
  | 'news_forum'
  | 'games';

export type MusicVfxMode = 'off' | 'aurora' | 'wave' | 'bokeh' | 'raindrop' | 'crt' | 'cinema';
export type MusicVfxIntensity = 'subtle' | 'normal' | 'vivid';

export interface Settings {
  language: AppLanguage;
  tz: TzSetting;
  notifications: boolean;
  sound: boolean;
  volume: number; // 0..1
  reminderTime: string; // '08:00'
  eveningReminder: boolean;
  eveningReminderTime: string; // '20:00'
  focusPreset: FocusPresetKey;
  customFocus: number;
  customBreak: number;
  youtubeUrl: string;
  musicVfxMode: MusicVfxMode;
  musicVfxIntensity: MusicVfxIntensity;
  musicVfxShake: boolean;
  /** Hiệu ứng hình ảnh: tier tổng + bật/tắt từng nhóm (v1.2). */
  effects: EffectSettings;
  closeToTray: boolean;
  launchAtStartup: boolean;
  launchMinimizedToTray: boolean;
  focusPetEnabled: boolean;
  focusGuardEnabled: boolean;
  /** Schema version for Focus Guard safe defaults migration (v2). */
  focusGuardVersion: 2;
  /** One-time notice banner shown after migrating legacy Focus Guard settings to v2 safe defaults. */
  focusGuardMigratedNotice?: boolean;
  /** Active study profile governing Focus Guard rule defaults & head/gaze tolerances. */
  studyProfile: StudyProfileId;
  /** Independent Focus Guard 2.0 rule: phone detection (default ON). */
  phoneDetectionEnabled: boolean;
  /** Independent Focus Guard 2.0 rule: left-desk / away detection (default ON). */
  awayDetectionEnabled: boolean;
  /** Independent Focus Guard 2.0 rule: sideways / up looking-away detection (default ON). */
  lookingAwayEnabled: boolean;
  /** Independent Focus Guard 2.0 rule: head-down monitoring (default OFF to protect paper/book study). */
  headDownMonitoringEnabled: boolean;
  focusGuardThresholdSec: number;
  /** Ngưỡng giây cầm điện thoại liên tục trước khi nhắc (mặc định 15s). */
  phoneThresholdSec: number;
  /** Giọng nói nhắc nhở & khen ngợi (thu sẵn, offline). */
  voiceEnabled: boolean;
  /** Phát hiện buồn ngủ / gật gù khi Giám sát tập trung đang chạy (tắt mặc định từ v2). */
  drowsinessEnabled: boolean;
  /** Cảnh báo mất tập trung dạng chặn toàn màn hình, buộc người dùng xác nhận quay lại. */
  strictFocusWarnings: boolean;
  /** Giới hạn số thẻ ôn lặp lại vào mục Hôm nay mỗi ngày (0 = không giới hạn). */
  dailyReviewCap: number;
  /** Giao diện: sáng, tối, hoặc tự động theo giờ (tối 20:00–06:00). */
  theme: ThemeMode;
  /** Chế độ giao diện chuẩn LockIn (đồng bộ với `theme`). */
  themeMode: ThemeMode;
  /** Cài đặt nền toàn ứng dụng (màu, gradient, ảnh, video). */
  background: BackgroundSettings;
  /** Cài đặt vật liệu kính mờ (glassmorphism) cho bề mặt ứng dụng. */
  glass: GlassSettings;
  /** Cường độ hiệu ứng thị giác cho hệ thống Hạng LockIn. */
  rankEffectIntensity: RankEffectIntensity;
  /** Cài đặt Ambient Studio đa lớp (100% Web Audio offline). */
  ambient: AmbientSettings;
  /** Danh sách Study Scenes tùy chỉnh do người dùng tạo. */
  studyScenes: StudyScene[];
  /** ID của Study Scene đang áp dụng (built-in hoặc custom). */
  activeSceneId: string | null;
  /** Bản chụp trước khi áp dụng Study Scene để khôi phục 1 chạm. */
  previousSceneSnapshot: StudySceneSnapshot | null;
  /** Hồ sơ hiệu năng đồ họa & pin. */
  performanceProfile: PerformanceProfile;
  /** Tùy chọn giảm chuyển động (theo hệ thống hoặc luôn bật). */
  reducedMotionPref: ReducedMotionPref;
  /** Điều khiển bằng cử chỉ tay khi đang có phiên Focus hoặc mở phòng Focus. */
  gestureControlEnabled: boolean;
  /** Đảo nhận diện tay trái/phải (camera trả về hình đã lật gương). */
  gestureSwapHands: boolean;
  /** Ô xem camera nhỏ ở góc, vẽ khuôn mặt / bàn tay đang được theo dõi. */
  showCameraPreview: boolean;
  /** Phóng phòng Focus toàn màn hình khi bắt đầu tập trung. */
  focusFullscreen: boolean;
  /** Nhắc nhở tư thế ngồi chuẩn công thái học (gù lưng / nghiêng đầu). */
  postureGuardEnabled: boolean;
  /** Ngưỡng giây ngồi sai tư thế liên tục trước khi nhắc (mặc định 45s). */
  postureThresholdSec: number;
  /** Phát giọng nói khởi động ngắn khi bắt đầu phiên Focus. */
  sessionKickoffVoice: boolean;
  /** Optional custom display name for the user's account profile. */
  profileName?: string;
  /** Optional compact base64 data URL (<= 220 KB) for the user's custom account avatar. */
  profileAvatar?: string | null;
  /** Floating Dynamic Island preferences (see lib/mini-clock-status.ts). */
  miniClock?: Partial<import('./lib/mini-clock-status').MiniClockPrefs>;
  /** Desktop: warn or hard-block when switching to distracting apps/sites during active Focus. */
  windowGuardEnabled?: boolean;
  /** Desktop Hard Lockdown mode: nudge, strict_blocklist, or strict_allowlist. */
  windowGuardMode?: WindowGuardMode;
  /** Seconds of grace warning before hard-minimizing a blocked window (3, 5, or 10). */
  windowGuardGraceSec?: number;
  /** Desktop app process names always allowed during Focus (strict modes). */
  windowGuardAllowedApps?: string[];
  /** Browser domains or domain/path prefixes always allowed during Focus (strict modes). */
  windowGuardAllowedSites?: string[];
  /** Allow regular YouTube study videos while still blocking Shorts/Reels. */
  windowGuardAllowYoutubeStudy?: boolean;
  /** Lock shield rules while a Focus session is active (anti-cheat). */
  windowGuardLockDuringFocus?: boolean;
  /** Optional comma-separated custom blocked keywords for Window Distraction Guard. */
  windowGuardKeywords?: string;
  /** Enabled distraction categories for URL & app filtering. */
  windowGuardCategories?: DistractionCategoryId[];
  /** Explicit blocked domains/URL prefixes (Blocklist). */
  windowGuardBlockedSites?: string[];
  /** Smart YouTube filter: allow study/lecture videos while catching MV/gaming/reaction/vlog entertainment. */
  windowGuardSmartYoutube?: boolean;
  /** In strict modes, send Ctrl+W to close the distracting browser tab instead of only minimizing the window. */
  windowGuardCloseTab?: boolean;
  /** Serene 4-4-4 breathing guide ring during first 2 minutes of a Focus break. */
  breathingPulseEnabled?: boolean;
  /** Desktop global Windows hotkeys (Ctrl+Alt+P/I/N). */
  globalShortcuts?: {
    enabled: boolean;
    toggleFocus: string;
    toggleIsland: string;
    quickNote: string;
  };
}

export interface FocusSessionQuality {
  score: number; // 0..100
  focusedSec: number;
  totalSec: number;
  phoneAlerts: number;
  lookingAwayAlerts: number;
  awayAlerts: number;
  drowsyAlerts: number;
  postureAlerts: number;
}

export interface FocusSession {
  manuallyPaused?: boolean;
  id: string;
  phase: 'focus' | 'break';
  status: 'active' | 'paused' | 'break-offer' | 'done' | 'cancelled';
  focusMinutes: number;
  breakMinutes: number;
  startedAt: number;
  endsAt: number;
  remainingMs?: number;
  taskId?: string;
  creditedSec: number;
  /** Times the strict warning's "urgent, pause" escape hatch was used in this session. */
  emergencyExits?: number;
  completedFocusDay?: string; // yyyy-mm-dd in user's configured timezone when focus phase completes
  quality?: FocusSessionQuality;
  /** Optional 1-line reflection note saved after finishing a focus session. */
  reflection?: string;
}

export interface ExamCountdown {
  id: string;
  title: string;
  examDate: string; // yyyy-mm-dd
  subject?: string;
  targetBlocks?: number;
  completedBlocks?: number;
  targetCards?: number;
  createdAt: string;
}

export interface ReviewLogDay {
  remember: number;
  forget: number;
  easy: number;
}

export interface DailyQualityAggregate {
  scoreSum: number;
  count: number;
}

export type PlanStatus = 'backlog' | 'ready' | 'in_progress' | 'in_review' | 'done';

export interface PlanChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

/** An item on the Plan board (kanban), separate from spaced-repetition cards. */
export interface PlanItem {
  id: string;
  /** Running display number (#n). */
  number: number;
  title: string;
  note?: string;
  tag?: string;
  priority?: CardPriority;
  status: PlanStatus;
  /** Estimate in hours (optional). */
  estimate?: number;
  /** Real focused seconds credited from linked Focus sessions. */
  focusedSec?: number;
  checklist?: PlanChecklistItem[];
  createdAt: string;
  doneAt?: string;
}

export interface AppState {
  rewards?: import('./lib/collection').Rewards;
  /** Quỹ thời gian giải trí (thiếu ở dữ liệu cũ → coi như quỹ rỗng). */
  leisure?: import('./lib/leisure').LeisureState;
  cards: Card[];
  plan: {
    items: PlanItem[];
    nextNumber: number;
  };
  settings: Settings;
  focus: {
    sessions: FocusSession[];
    daily: Record<string, number>; // seconds
    goalMinutes: number;
    dailyQuality?: Record<string, DailyQualityAggregate>;
  };
  stats: {
    reviewLog: Record<string, ReviewLogDay>;
    celebratedAllDone?: string;
    celebratedGoal?: string;
    celebratedRanks?: RankId[];
    notified: Record<string, true>;
  };
  learning: LearningState;
  exams?: ExamCountdown[];
}

/** State read from a backup file: backups made before the Plan or Learning tab remain importable. */
export type ImportableState = Omit<AppState, 'plan' | 'learning' | 'exams'> & {
  plan?: AppState['plan'];
  learning?: AppState['learning'];
  exams?: ExamCountdown[];
};

export interface ToastMessage {
  id: string;
  text: string;
  hue: number;
  /** Optional inline action (e.g. "Xem" opens the weekly report). */
  action?: { label: string; run: () => void };
  /** Mochi nudge style: bold title line above the text and Mochi's face instead of the dot. */
  title?: string;
  mood?: import('./lib/app-logo-mood').AppLogoMood;
}

export interface ColumnMeta {
  id: ColumnId;
  title: string;
  shortTitle: string;
  description: string;
  round?: number;
  days?: number;
  stageIndex?: number;
  hue: number;
  isRepetition: boolean;
  group: 'today-work' | 'spaced-schedule';
}

export type SettingsCategory =
  | 'account'
  | 'background'
  | 'island'
  | 'effects'
  | 'focus'
  | 'audio'
  | 'shortcuts'
  | 'notifications'
  | 'data';
