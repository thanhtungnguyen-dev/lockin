import {
  COLUMN_MAP,
  getEasyTarget,
  getNextRepetitionTarget,
  isRepetitionColumn,
} from './columns';
import { focusElapsedSeconds, resolvePresetDurations } from './lib/focus';
import { sanitizeAvatarDataUrl, sanitizeProfileName } from './lib/avatar';
import {
  creditSession,
  extendLeisure,
  finishLeisure,
  freshLeisure,
  normalizeLeisure,
  refundBreak,
  settleGoalBonus,
  spendForBreak,
  startLeisure,
  stopLeisure,
} from './lib/leisure';
import { addDays } from './lib/time';
import { DEFAULT_REVIEW_CAP, reviewCapRemaining } from './lib/review-cap';
import { freshRewards, readRewards, award, acquire, openChest, settleDay } from './lib/collection';
import { addMochiBond, claimDailyCheckin, FOCUS_BOND_XP } from './lib/daily-ritual';
import { isActiveDay, totalReviewsForDay } from './lib/stats';
import { createSeedPlan, creditPlanFocus, movePlanItem, newPlanId } from './lib/plan';
import { normalizeExams } from './lib/exam-countdown';
import { isPerformanceProfile } from './lib/performance';
import { DEFAULT_EFFECT_SETTINGS, normalizeEffectSettings } from './lib/effect-settings';
import { computeCanonicalLifetimeFocusSec, getRankProgress } from './lib/rank';
import { isStudyProfileId } from './lib/study-profiles';
import {
  adjustMissionTx,
  attachPlanItemToLearningTx,
  completeMissionWithFeedbackTx,
  createEmptyLearningState,
  createManualGoalTx,
  createPlanLinkFromMissionTx,
  deferMissionTx,
  deleteGoalTx,
  editMissionChecklistTx,
  normalizeLearningState,
  planAndAcceptMissionTx,
  prunePlanLinksForDeletedPlanItem,
  setActiveGoalTx,
  toggleMissionStepTx,
  unlinkPlanLinkTx,
  updateGoalNotesTx,
  updateGoalStatusTx,
  type CompleteMissionWithFeedbackInput,
  type ManualGoalInput,
} from './lib/learning-host';
import type { ChecklistAction } from './domain/learning/mission-checklist';
import type { GoalStatus, LearnerMood, MissionAdjustment } from './domain/learning/types';
import type {
  AmbientSettings,
  BackgroundSettings,
  CardPriority,
  AppLanguage,
  AppState,
  Card,
  ColumnId,
  DailyQualityAggregate,
  ExamCountdown,
  FocusPresetKey,
  FocusSession,
  FocusSessionQuality,
  GlassSettings,
  ImportableState,
  PlanItem,
  PlanStatus,
  RankEffectIntensity,
  RankId,
  ReducedMotionPref,
  ReviewResult,
  Settings,
  ThemeMode,
} from './types';

export const STORAGE_KEY = 'ontap:v2';
const LEGACY_STORAGE_KEY = 'spaced-board:v1';

export function createDefaultBackgroundSettings(): BackgroundSettings {
  return {
    kind: 'original',
    fit: 'cover',
    solidColor: '#f6efe4',
    gradientId: 'warm-cream',
    assetKey: null,
    brightness: 1,
    dimming: 0.12,
    blurPx: 0,
    paused: false,
    recent: [],
  };
}

export function createDefaultGlassSettings(): GlassSettings {
  return {
    preset: 'original',
    transparency: 0.28,
    blurPx: 14,
    dimming: 0.14,
    tintStrength: 0.35,
    borderVisibility: 0.65,
    intensity: 0.7,
    highlights: true,
    readabilityProtection: true,
  };
}

export function createDefaultAmbientSettings(): AmbientSettings {
  return {
    masterVolume: 0.55,
    playing: false,
    layers: {},
    activePresetId: null,
    savedMixes: [],
    startWithFocus: false,
    pauseDuringBreaks: false,
    continueAfterFocus: false,
    autoRestoreOnLaunch: false,
  };
}

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'auto';
}

function isRankEffectIntensity(value: unknown): value is RankEffectIntensity {
  return value === 'off' || value === 'minimal' || value === 'balanced' || value === 'enhanced';
}

function isReducedMotionPref(value: unknown): value is ReducedMotionPref {
  return value === 'system' || value === 'reduce';
}

export interface MergeSettingsOptions {
  /** When true, legacy persisted settings lacking `focusGuardVersion: 2` migrate once to safe v2 defaults. */
  migrateLegacyFocusGuard?: boolean;
  /** When true (loading a save / backup), saves without `effects` derive the tier from legacy rank intensity. */
  migrateEffects?: boolean;
}

export function mergeSettingsWithDefaults(
  base: Settings,
  partial?: Partial<Settings> | null,
  options?: MergeSettingsOptions
): Settings {
  if (!partial || typeof partial !== 'object') {
    return {
      ...base,
      background: {
        ...base.background,
        recent: Array.isArray(base.background.recent) ? base.background.recent : [],
      },
      glass: { ...base.glass },
      ambient: {
        ...base.ambient,
        layers: { ...(base.ambient.layers ?? {}) },
        savedMixes: Array.isArray(base.ambient.savedMixes) ? base.ambient.savedMixes : [],
      },
      studyScenes: Array.isArray(base.studyScenes) ? base.studyScenes : [],
    };
  }

  const nextTheme: ThemeMode =
    isThemeMode(partial.themeMode) && partial.themeMode !== base.themeMode
      ? partial.themeMode
      : isThemeMode(partial.theme) && partial.theme !== base.theme
        ? partial.theme
        : isThemeMode(partial.themeMode)
          ? partial.themeMode
          : isThemeMode(partial.theme)
            ? partial.theme
            : isThemeMode(base.themeMode)
              ? base.themeMode
              : isThemeMode(base.theme)
                ? base.theme
                : 'light';

  const rawBg =
    partial.background && typeof partial.background === 'object' ? partial.background : undefined;
  const rawGlass =
    partial.glass && typeof partial.glass === 'object' ? partial.glass : undefined;
  const rawAmbient =
    partial.ambient && typeof partial.ambient === 'object' ? partial.ambient : undefined;

  const merged: Settings = {
    ...base,
    ...partial,
    theme: nextTheme,
    themeMode: nextTheme,
    studyProfile: isStudyProfileId(partial.studyProfile) ? partial.studyProfile : base.studyProfile,
    rankEffectIntensity: isRankEffectIntensity(partial.rankEffectIntensity)
      ? partial.rankEffectIntensity
      : base.rankEffectIntensity,
    performanceProfile: isPerformanceProfile(partial.performanceProfile)
      ? partial.performanceProfile
      : isPerformanceProfile(base.performanceProfile)
        ? base.performanceProfile
        : 'ultra',
    reducedMotionPref: isReducedMotionPref(partial.reducedMotionPref)
      ? partial.reducedMotionPref
      : base.reducedMotionPref,
    focusPetEnabled: typeof partial.focusPetEnabled === 'boolean'
      ? partial.focusPetEnabled
      : base.focusPetEnabled,
    musicVfxMode:
      partial.musicVfxMode === 'off' ||
      partial.musicVfxMode === 'aurora' ||
      partial.musicVfxMode === 'wave' ||
      partial.musicVfxMode === 'bokeh' ||
      partial.musicVfxMode === 'raindrop' ||
      partial.musicVfxMode === 'crt' ||
      partial.musicVfxMode === 'cinema'
        ? partial.musicVfxMode
        : base.musicVfxMode,
    musicVfxIntensity:
      partial.musicVfxIntensity === 'subtle' ||
      partial.musicVfxIntensity === 'normal' ||
      partial.musicVfxIntensity === 'vivid'
        ? partial.musicVfxIntensity
        : base.musicVfxIntensity,
    musicVfxShake:
      typeof partial.musicVfxShake === 'boolean'
        ? partial.musicVfxShake
        : base.musicVfxShake,
    effects:
      'effects' in partial
        ? normalizeEffectSettings(partial.effects)
        : options?.migrateEffects
          ? normalizeEffectSettings(undefined, { rankEffectIntensity: partial.rankEffectIntensity })
          : normalizeEffectSettings(base.effects),
    focusGuardVersion: 2,
    background: {
      ...base.background,
      ...(rawBg ?? {}),
      recent: Array.isArray(rawBg?.recent)
        ? rawBg.recent
        : Array.isArray(base.background.recent)
          ? base.background.recent
          : [],
    },
    glass: {
      ...base.glass,
      ...(rawGlass ?? {}),
    },
    ambient: {
      ...base.ambient,
      ...(rawAmbient ?? {}),
      masterVolume:
        typeof rawAmbient?.masterVolume === 'number' && Number.isFinite(rawAmbient.masterVolume)
          ? Math.max(0, Math.min(1, rawAmbient.masterVolume))
          : base.ambient.masterVolume,
      layers:
        rawAmbient?.layers && typeof rawAmbient.layers === 'object'
          ? { ...rawAmbient.layers }
          : { ...(base.ambient.layers ?? {}) },
      savedMixes: Array.isArray(rawAmbient?.savedMixes)
        ? rawAmbient.savedMixes
        : Array.isArray(base.ambient.savedMixes)
          ? base.ambient.savedMixes
          : [],
    },
    studyScenes: Array.isArray(partial.studyScenes)
      ? partial.studyScenes
      : Array.isArray(base.studyScenes)
        ? base.studyScenes
        : [],
    activeSceneId:
      partial.activeSceneId !== undefined ? partial.activeSceneId : base.activeSceneId,
    previousSceneSnapshot:
      partial.previousSceneSnapshot !== undefined
        ? partial.previousSceneSnapshot
        : base.previousSceneSnapshot,
    profileName:
      partial.profileName !== undefined
        ? sanitizeProfileName(partial.profileName)
        : sanitizeProfileName(base.profileName),
    profileAvatar:
      partial.profileAvatar !== undefined
        ? sanitizeAvatarDataUrl(partial.profileAvatar)
        : sanitizeAvatarDataUrl(base.profileAvatar),
  };

  if (options?.migrateLegacyFocusGuard && partial.focusGuardVersion !== 2) {
    return {
      ...merged,
      focusGuardVersion: 2,
      focusGuardMigratedNotice: true,
      studyProfile: 'mixed',
      phoneDetectionEnabled: true,
      awayDetectionEnabled: true,
      lookingAwayEnabled: true,
      headDownMonitoringEnabled: false,
      drowsinessEnabled: false,
      postureGuardEnabled: false,
    };
  }

  return merged;
}

export function createDefaultSettings(language: AppLanguage = 'en'): Settings {
  return {
    language,
    tz: { mode: 'auto' },
    notifications: true,
    sound: true,
    volume: 0.7,
    reminderTime: '08:00',
    eveningReminder: true,
    eveningReminderTime: '20:00',
    focusPreset: '25/5',
    customFocus: 45,
    customBreak: 10,
    youtubeUrl: '',
    musicVfxMode: 'cinema',
    musicVfxIntensity: 'vivid',
    musicVfxShake: true,
    effects: { ...DEFAULT_EFFECT_SETTINGS },
    closeToTray: true,
    launchAtStartup: true,
    launchMinimizedToTray: false,
    focusPetEnabled: true,
    focusGuardEnabled: true,
    focusGuardVersion: 2,
    studyProfile: 'mixed',
    phoneDetectionEnabled: true,
    awayDetectionEnabled: true,
    lookingAwayEnabled: true,
    headDownMonitoringEnabled: false,
    focusGuardThresholdSec: 90,
    phoneThresholdSec: 15,
    voiceEnabled: true,
    drowsinessEnabled: false,
    strictFocusWarnings: true,
    dailyReviewCap: DEFAULT_REVIEW_CAP,
    theme: 'light',
    themeMode: 'light',
    background: createDefaultBackgroundSettings(),
    glass: createDefaultGlassSettings(),
    rankEffectIntensity: 'enhanced',
    ambient: createDefaultAmbientSettings(),
    studyScenes: [],
    activeSceneId: null,
    previousSceneSnapshot: null,
    performanceProfile: 'ultra',
    reducedMotionPref: 'system',
    gestureControlEnabled: false,
    gestureSwapHands: false,
    showCameraPreview: true,
    focusFullscreen: true,
    postureGuardEnabled: false,
    postureThresholdSec: 45,
    sessionKickoffVoice: true,
    profileName: '',
    profileAvatar: null,
  };
}

export function createSeedCards(today: string, lang: AppLanguage = 'en'): Card[] {
  if (lang === 'en') {
    return [
      {
        id: 'card-1',
        title: 'Optimize React rendering with useMemo and useCallback',
        note: 'Distinguish when memoization genuinely cuts re-render cost across component trees.',
        tag: 'Frontend',
        column: 'backlog',
        stage: 0,
        createdAt: addDays(today, -5),
        history: [],
      },
      {
        id: 'card-2',
        title: 'Trie data structure for instant search autocomplete',
        note: 'Prefix lookup runs in O(L) where L is the query length.',
        tag: 'Algorithms',
        column: 'backlog',
        stage: 0,
        createdAt: addDays(today, -4),
        history: [],
      },
      {
        id: 'card-3',
        title: 'Designing OKLCH color systems with WCAG contrast',
        note: 'Keep perceptual lightness consistent across hues so badges stay crisp and readable.',
        tag: 'UI/UX',
        column: 'backlog',
        stage: 0,
        createdAt: addDays(today, -2),
        history: [],
      },
      {
        id: 'card-4',
        title: 'Optimistic Locking vs. Pessimistic Locking',
        note: 'Use a version column when write contention is low.',
        tag: 'Backend',
        column: 'today',
        stage: 0,
        createdAt: addDays(today, -3),
        history: [{ date: addDays(today, -1), result: 'move' }],
      },
      {
        id: 'card-5',
        title: '20 high-frequency phrasal verbs for tech interviews',
        note: 'Break down, follow up, narrow down, trade off, scale up.',
        tag: 'English',
        column: 'r1',
        stage: 1,
        dueAt: today,
        createdAt: addDays(today, -1),
        history: [{ date: addDays(today, -1), result: 'remember' }],
      },
      {
        id: 'card-6',
        title: 'JavaScript Event Loop and Microtask Queue',
        note: 'Promise.then callbacks always drain before setTimeout(0) after each macrotask.',
        tag: 'JavaScript',
        column: 'r3',
        stage: 2,
        dueAt: today,
        createdAt: addDays(today, -4),
        history: [
          { date: addDays(today, -4), result: 'remember' },
          { date: addDays(today, -3), result: 'remember' },
        ],
      },
      {
        id: 'card-7',
        title: 'B-Tree Indexing strategies in PostgreSQL',
        note: 'Column order in a composite index directly governs selectivity.',
        tag: 'Database',
        column: 'r3',
        stage: 2,
        dueAt: addDays(today, 2),
        createdAt: addDays(today, -3),
        history: [
          { date: addDays(today, -3), result: 'remember' },
          { date: addDays(today, -1), result: 'remember' },
        ],
      },
      {
        id: 'card-8',
        title: 'Active Recall paired with Spaced Repetition',
        note: 'Retrieving an answer before peeking strengthens long-term memory traces.',
        tag: 'Learning',
        column: 'r7',
        stage: 3,
        dueAt: addDays(today, 5),
        createdAt: addDays(today, -8),
        history: [
          { date: addDays(today, -8), result: 'remember' },
          { date: addDays(today, -6), result: 'remember' },
          { date: addDays(today, -2), result: 'remember' },
        ],
      },
      {
        id: 'card-9',
        title: 'Big-O recurrence analysis with the Master Theorem',
        note: 'Compare n^(log_b(a)) against f(n) to identify the dominant branch.',
        tag: 'Algorithms',
        column: 'r14',
        stage: 4,
        dueAt: addDays(today, 11),
        createdAt: addDays(today, -15),
        history: [
          { date: addDays(today, -15), result: 'remember' },
          { date: addDays(today, -14), result: 'remember' },
          { date: addDays(today, -10), result: 'remember' },
          { date: addDays(today, -3), result: 'remember' },
        ],
      },
      {
        id: 'card-10',
        title: 'HTTP/2 Multiplexing vs. HTTP/3 QUIC',
        note: 'QUIC runs over UDP to eliminate transport-level head-of-line blocking.',
        tag: 'Networking',
        column: 'r30',
        stage: 5,
        dueAt: addDays(today, 24),
        createdAt: addDays(today, -30),
        history: [
          { date: addDays(today, -30), result: 'remember' },
          { date: addDays(today, -29), result: 'remember' },
          { date: addDays(today, -25), result: 'remember' },
          { date: addDays(today, -18), result: 'remember' },
          { date: addDays(today, -6), result: 'remember' },
        ],
      },
      {
        id: 'card-11',
        title: 'Responsive CSS Grid auto-fit with minmax()',
        note: 'Use minmax(min(100%, 280px), 1fr) to prevent narrow container overflow.',
        tag: 'CSS',
        column: 'done',
        stage: 5,
        createdAt: addDays(today, -40),
        history: [
          { date: addDays(today, -40), result: 'remember' },
          { date: addDays(today, -10), result: 'remember' },
        ],
      },
    ];
  }
  return [
    {
      id: 'card-1',
      title: 'Tối ưu React render với useMemo và useCallback',
      note: 'Phân biệt khi nào memo hóa thực sự giúp giảm chi phí render lại cây component.',
      tag: 'Frontend',
      column: 'backlog',
      stage: 0,
      createdAt: addDays(today, -5),
      history: [],
    },
    {
      id: 'card-2',
      title: 'Cấu trúc dữ liệu Trie cho gợi ý tìm kiếm',
      note: 'Độ phức tạp tìm prefix O(L) với L là độ dài từ khóa.',
      tag: 'Thuật toán',
      column: 'backlog',
      stage: 0,
      createdAt: addDays(today, -4),
      history: [],
    },
    {
      id: 'card-3',
      title: 'Thiết kế hệ màu OKLCH với độ tương phản chuẩn WCAG',
      note: 'Giữ lightness ổn định giữa các hue để badge chữ luôn dễ đọc.',
      tag: 'UI/UX',
      column: 'backlog',
      stage: 0,
      createdAt: addDays(today, -2),
      history: [],
    },
    {
      id: 'card-4',
      title: 'Phân biệt Optimistic Lock và Pessimistic Lock',
      note: 'Dùng version column cho bài toán ít xung đột ghi.',
      tag: 'Backend',
      column: 'today',
      stage: 0,
      createdAt: addDays(today, -3),
      history: [{ date: addDays(today, -1), result: 'move' }],
    },
    {
      id: 'card-5',
      title: '20 cụm động từ tiếng Anh hay gặp trong phỏng vấn',
      note: 'Break down, follow up, narrow down, trade off, scale up.',
      tag: 'Tiếng Anh',
      column: 'r1',
      stage: 1,
      dueAt: today,
      createdAt: addDays(today, -1),
      history: [{ date: addDays(today, -1), result: 'remember' }],
    },
    {
      id: 'card-6',
      title: 'Mô hình Event Loop và Microtask Queue trong JS',
      note: 'Promise.then luôn chạy trước setTimeout(0) sau mỗi macrotask.',
      tag: 'JavaScript',
      column: 'r3',
      stage: 2,
      dueAt: today,
      createdAt: addDays(today, -4),
      history: [
        { date: addDays(today, -4), result: 'remember' },
        { date: addDays(today, -3), result: 'remember' },
      ],
    },
    {
      id: 'card-7',
      title: 'Kỹ thuật Indexing B-Tree trong PostgreSQL',
      note: 'Thứ tự cột trong composite index ảnh hưởng trực tiếp tới selectivity.',
      tag: 'Database',
      column: 'r3',
      stage: 2,
      dueAt: addDays(today, 2),
      createdAt: addDays(today, -3),
      history: [
        { date: addDays(today, -3), result: 'remember' },
        { date: addDays(today, -1), result: 'remember' },
      ],
    },
    {
      id: 'card-8',
      title: 'Nguyên lý Active Recall kết hợp Spaced Repetition',
      note: 'Tự nhớ lại trước khi xem đáp án giúp củng cố liên kết thần kinh mạnh hơn.',
      tag: 'Học tập',
      column: 'r7',
      stage: 3,
      dueAt: addDays(today, 5),
      createdAt: addDays(today, -8),
      history: [
        { date: addDays(today, -8), result: 'remember' },
        { date: addDays(today, -6), result: 'remember' },
        { date: addDays(today, -2), result: 'remember' },
      ],
    },
    {
      id: 'card-9',
      title: 'Cách tính Big-O cho đệ quy bằng Master Theorem',
      note: 'So sánh n^(log_b(a)) với f(n) để xác định nhánh trội.',
      tag: 'Thuật toán',
      column: 'r14',
      stage: 4,
      dueAt: addDays(today, 11),
      createdAt: addDays(today, -15),
      history: [
        { date: addDays(today, -15), result: 'remember' },
        { date: addDays(today, -14), result: 'remember' },
        { date: addDays(today, -10), result: 'remember' },
        { date: addDays(today, -3), result: 'remember' },
      ],
    },
    {
      id: 'card-10',
      title: 'HTTP/2 Multiplexing và Server Push vs HTTP/3 QUIC',
      note: 'QUIC chạy trên UDP giúp loại bỏ head-of-line blocking ở tầng transport.',
      tag: 'Mạng',
      column: 'r30',
      stage: 5,
      dueAt: addDays(today, 24),
      createdAt: addDays(today, -30),
      history: [
        { date: addDays(today, -30), result: 'remember' },
        { date: addDays(today, -29), result: 'remember' },
        { date: addDays(today, -25), result: 'remember' },
        { date: addDays(today, -18), result: 'remember' },
        { date: addDays(today, -6), result: 'remember' },
      ],
    },
    {
      id: 'card-11',
      title: 'Cách viết CSS Grid auto-fit với minmax() linh hoạt',
      note: 'Dùng minmax(min(100%, 280px), 1fr) để không tràn khung.',
      tag: 'CSS',
      column: 'done',
      stage: 5,
      createdAt: addDays(today, -40),
      history: [
        { date: addDays(today, -40), result: 'remember' },
        { date: addDays(today, -10), result: 'remember' },
      ],
    },
  ];
}

export function createEmptyState(lang: AppLanguage = 'en'): AppState {
  return {
    cards: [],
    plan: { items: [], nextNumber: 1 },
    settings: createDefaultSettings(lang),
    focus: {
      sessions: [],
      daily: {},
      goalMinutes: 180,
    },
    stats: {
      reviewLog: {},
      notified: {},
    },
    learning: createEmptyLearningState(),
  };
}

export function createSeedState(today: string, lang: AppLanguage = 'en'): AppState {
  const y1 = addDays(today, -1);
  const y2 = addDays(today, -2);
  const seedPlan = createSeedPlan(today, lang);
  return {
    cards: createSeedCards(today, lang),
    plan: { items: seedPlan, nextNumber: seedPlan.length + 1 },
    settings: createDefaultSettings(lang),
    focus: {
      sessions: [],
      daily: {
        [y2]: 65 * 60,
        [y1]: 50 * 60,
      },
      goalMinutes: 180,
    },
    stats: {
      reviewLog: {
        [y2]: { remember: 3, forget: 0, easy: 1 },
        [y1]: { remember: 2, forget: 1, easy: 0 },
      },
      notified: {},
    },
    learning: createEmptyLearningState(),
  };
}

/** Normalizes persisted plan items without injecting demo items into fresh profiles. */
function normalizePlan(raw: Partial<AppState['plan']> | undefined): AppState['plan'] {
  if (!raw || !Array.isArray(raw.items)) {
    return { items: [], nextNumber: 1 };
  }
  const maxNum = raw.items.reduce((m, i) => Math.max(m, i.number ?? 0), 0);
  return {
    items: raw.items,
    nextNumber: Math.max(typeof raw.nextNumber === 'number' ? raw.nextNumber : 1, maxNum + 1),
  };
}

function detectDefaultLanguage(): AppLanguage {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en';
  }
  return 'en';
}

export function loadState(): AppState {
  const defaultSettings = createDefaultSettings(detectDefaultLanguage());

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (Array.isArray(parsed.cards)) {
        const daily = parsed.focus?.daily ?? {};
        let celebratedRanks = Array.isArray(parsed.stats?.celebratedRanks)
          ? parsed.stats.celebratedRanks
          : undefined;
        if (celebratedRanks === undefined) {
          const lifetimeSec = computeCanonicalLifetimeFocusSec(daily);
          if (lifetimeSec > 0) {
            celebratedRanks = getRankProgress(lifetimeSec).unlockedRankIds;
          }
        }
        return {
          rewards: readRewards(parsed.rewards),
          leisure: normalizeLeisure(parsed.leisure),
          cards: parsed.cards,
          plan: normalizePlan(parsed.plan),
          settings: mergeSettingsWithDefaults(defaultSettings, parsed.settings, {
            migrateLegacyFocusGuard: true,
          migrateEffects: true,
          }),
          focus: {
            sessions: Array.isArray(parsed.focus?.sessions) ? parsed.focus.sessions : [],
            daily,
            goalMinutes:
              typeof parsed.focus?.goalMinutes === 'number' ? parsed.focus.goalMinutes : 180,
            dailyQuality: parsed.focus?.dailyQuality ?? {},
          },
          stats: {
            reviewLog: parsed.stats?.reviewLog ?? {},
            celebratedAllDone: parsed.stats?.celebratedAllDone,
            celebratedGoal: parsed.stats?.celebratedGoal,
            ...(celebratedRanks !== undefined ? { celebratedRanks } : {}),
            notified: parsed.stats?.notified ?? {},
          },
          learning: normalizeLearningState(parsed.learning),
          exams: normalizeExams(parsed.exams),
        };
      }
    }

    // Migrate v1 cards if present
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as { cards?: Card[] };
      if (Array.isArray(legacy.cards) && legacy.cards.length > 0) {
        const base = createEmptyState();
        return {
          ...base,
          cards: legacy.cards,
        };
      }
    }
  } catch {
    // Fallback to clean empty state
  }

  return createEmptyState(defaultSettings.language);
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export type AppAction =
  | { type: 'ADD_CARD'; title: string; tag?: string; note?: string; column?: ColumnId; today: string }
  | { type: 'ADD_CARDS_BULK'; cards: { title: string; note?: string; tag?: string }[]; column?: ColumnId; today: string }
  | { type: 'UPDATE_CARD'; id: string; title: string; tag?: string; note?: string; priority?: CardPriority | null }
  | { type: 'DELETE_CARD'; id: string }
  | { type: 'MOVE_CARD_LIVE'; cardId: string; targetColumn: ColumnId; overCardId?: string }
  | { type: 'COMMIT_CARD_DROP'; cardId: string; targetColumn: ColumnId; overCardId?: string; today: string }
  | { type: 'REMEMBER_CARD'; cardId: string; today: string }
  | { type: 'EASY_CARD'; cardId: string; today: string }
  | { type: 'FORGET_CARD'; cardId: string; today: string }
  | { type: 'FOCUS_EMERGENCY_PAUSE'; now: number }
  | { type: 'RETURN_DUE_CARD'; cardId: string; today: string }
  | { type: 'UPDATE_SETTINGS'; partial: Partial<Settings> }
  | { type: 'SET_GOAL'; goalMinutes: number }
  | { type: 'FOCUS_START'; preset: FocusPresetKey; taskId?: string; now: number; quickFive?:boolean }
  | { type: 'FOCUS_PAUSE'; now: number; automatic?: boolean }
  | { type: 'COLLECTION_OPEN'; roll: number; pick: number; expected: number }
  | { type: 'COLLECTION_BUY'; id: string; today: string }
  | { type: 'COLLECTION_DAY'; today: string }
  | { type: 'COLLECTION_CHECKIN'; today: string; streak: number }
  | { type: 'COLLECTION_PREF'; pref: 'exam'|'floating'; value: boolean }
  | { type: 'COLLECTION_PACK'; pack: 'playful'|'wood'|'off' }
  | { type: 'FOCUS_RESUME'; now: number }
  | { type: 'FOCUS_STOP'; now: number; today: string; quality?: FocusSessionQuality }
  | { type: 'FOCUS_TICK_END'; now: number; today: string; quality?: FocusSessionQuality }
  | { type: 'FOCUS_SET_REFLECTION'; sessionId: string; reflection: string }
  | { type: 'EXAM_ADD'; exam: Omit<ExamCountdown, 'id' | 'createdAt'>; today: string }
  | { type: 'EXAM_UPDATE'; id: string; patch: Partial<Omit<ExamCountdown, 'id' | 'createdAt'>> }
  | { type: 'EXAM_DELETE'; id: string }
  | { type: 'FOCUS_START_BREAK'; now: number }
  | { type: 'FOCUS_SKIP_BREAK' }
  | { type: 'LEISURE_START'; sec: number; now: number; today: string }
  | { type: 'LEISURE_EXTEND'; sec: number; now: number }
  | { type: 'LEISURE_STOP'; now: number }
  | { type: 'LEISURE_FINISH'; now: number }
  | { type: 'MARK_NOTIFIED'; key: string; today: string }
  | { type: 'MARK_CELEBRATED'; kind: 'allDone' | 'goal'; today: string }
  | { type: 'MARK_RANK_CELEBRATED'; rankIds: RankId[] }
  | { type: 'IMPORT_STATE'; state: ImportableState }
  | { type: 'RESTORE_SNAPSHOT'; cards: Card[]; plan?: AppState['plan'] }
  | {
      type: 'PLAN_ADD';
      title: string;
      status: PlanStatus;
      tag?: string;
      priority?: CardPriority;
      today: string;
    }
  | {
      type: 'PLAN_UPDATE';
      id: string;
      patch: Partial<Pick<PlanItem, 'title' | 'note' | 'tag' | 'estimate' | 'checklist'>> & {
        priority?: CardPriority | null;
      };
    }
  | { type: 'PLAN_MOVE'; id: string; status: PlanStatus; overId?: string; today: string }
  | { type: 'PLAN_DELETE'; id: string }
  | { type: 'PLAN_TOGGLE_CHECK'; id: string; checkId: string }
  | { type: 'LEARNING_CREATE_GOAL'; input: ManualGoalInput }
  | { type: 'LEARNING_SET_ACTIVE_GOAL'; goalId: string }
  | { type: 'LEARNING_UPDATE_GOAL_STATUS'; goalId: string; status: GoalStatus; today: string }
  | { type: 'LEARNING_UPDATE_NOTES'; goalId: string; notes: string }
  | { type: 'LEARNING_DELETE_GOAL'; goalId: string }
  | {
      type: 'LEARNING_PLAN_MISSION';
      goalId?: string;
      today: string;
      intent?: 'recommended' | 'extra';
      mood?: LearnerMood;
    }
  | { type: 'LEARNING_TOGGLE_STEP'; missionId: string; stepId: string; completed: boolean }
  | { type: 'LEARNING_EDIT_CHECKLIST'; missionId: string; action: ChecklistAction }
  | { type: 'LEARNING_COMPLETE_WITH_FEEDBACK'; input: CompleteMissionWithFeedbackInput }
  | { type: 'LEARNING_DEFER_MISSION'; missionId: string; today: string }
  | {
      type: 'LEARNING_ADJUST_MISSION';
      missionId: string;
      adjustment: MissionAdjustment;
      today: string;
    }
  | { type: 'LEARNING_CREATE_PLAN_LINK'; missionId: string; today: string }
  | { type: 'LEARNING_ATTACH_PLAN_ITEM'; planItemId: string; goalId: string; missionId?: string }
  | { type: 'LEARNING_UNLINK_PLAN_ITEM'; planItemId: string }
  | { type: 'RESET_ALL'; today: string; language?: AppLanguage };

function applyColumnSchedule(card: Card, targetColumn: ColumnId, today: string): Card {
  const meta = COLUMN_MAP[targetColumn];
  if (isRepetitionColumn(targetColumn) && meta.days !== undefined) {
    return {
      ...card,
      column: targetColumn,
      dueAt: addDays(today, meta.days),
      stage: meta.stageIndex ?? card.stage,
      isReview: false,
      cameFrom: undefined,
    };
  }
  if (targetColumn === 'done') {
    const { dueAt: _d, cameFrom: _cf, isReview: _ir, ...rest } = card;
    return {
      ...rest,
      column: 'done',
      stage: 5,
      isReview: false,
    };
  }
  const { dueAt: _d, cameFrom: _cf, isReview: _ir, ...rest } = card;
  return {
    ...rest,
    column: targetColumn,
    isReview: false,
  };
}

function reorderInArray(
  cards: Card[],
  cardId: string,
  targetColumn: ColumnId,
  overCardId?: string,
  transform?: (c: Card) => Card
): Card[] {
  const activeIdx = cards.findIndex((c) => c.id === cardId);
  if (activeIdx === -1) return cards;

  const updatedCard = transform
    ? transform(cards[activeIdx])
    : { ...cards[activeIdx], column: targetColumn };
  const withoutActive = cards.filter((c) => c.id !== cardId);

  if (overCardId && overCardId !== cardId) {
    const overIdx = withoutActive.findIndex((c) => c.id === overCardId);
    if (overIdx !== -1) {
      const next = [...withoutActive];
      next.splice(overIdx, 0, updatedCard);
      return next;
    }
  }

  let lastColIdx = -1;
  for (let i = withoutActive.length - 1; i >= 0; i--) {
    if (withoutActive[i].column === targetColumn) {
      lastColIdx = i;
      break;
    }
  }
  if (lastColIdx !== -1) {
    const next = [...withoutActive];
    next.splice(lastColIdx + 1, 0, updatedCard);
    return next;
  }
  return [...withoutActive, updatedCard];
}

function bumpReviewLog(
  reviewLog: AppState['stats']['reviewLog'],
  today: string,
  kind: 'remember' | 'forget' | 'easy'
): AppState['stats']['reviewLog'] {
  const prev = reviewLog[today] ?? { remember: 0, forget: 0, easy: 0 };
  return {
    ...reviewLog,
    [today]: {
      ...prev,
      [kind]: prev[kind] + 1,
    },
  };
}

function pruneNotified(notified: Record<string, true>, today: string): Record<string, true> {
  const cutoff = addDays(today, -60);
  const next: Record<string, true> = {};
  for (const [k, v] of Object.entries(notified)) {
    const parts = k.split(':');
    const datePart = parts[parts.length - 1];
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && datePart < cutoff) {
      continue;
    }
    next[k] = v;
  }
  return next;
}

function bumpDailyQuality(
  prev: Record<string, DailyQualityAggregate> | undefined,
  today: string,
  quality: FocusSessionQuality | undefined
): Record<string, DailyQualityAggregate> | undefined {
  if (!quality || !Number.isFinite(quality.score)) return prev;
  const clamped = Math.max(0, Math.min(100, Math.round(quality.score)));
  const current = prev?.[today] ?? { scoreSum: 0, count: 0 };
  return {
    ...(prev ?? {}),
    [today]: {
      scoreSum: current.scoreSum + clamped,
      count: current.count + 1,
    },
  };
}

function pruneSessions(sessions: FocusSession[]): FocusSession[] {
  return sessions.slice(0, 300);
}

export function appReducer(state: AppState, action: AppAction): AppState {
  const wallet = state.rewards ?? freshRewards();
  const fund = state.leisure ?? freshLeisure();
  switch (action.type) {
    case 'LEISURE_START': {
      // Không rút quỹ khi đang có phiên Focus / nghỉ mở.
      if (state.focus.sessions.some((x) => x.status === 'active' || x.status === 'paused' || x.status === 'break-offer')) {
        return state;
      }
      const leisure = startLeisure(fund, { sec: action.sec, day: action.today, now: action.now });
      return leisure === fund ? state : { ...state, leisure };
    }
    case 'LEISURE_EXTEND': {
      const leisure = extendLeisure(fund, action.sec, action.now);
      return leisure === fund ? state : { ...state, leisure };
    }
    case 'LEISURE_STOP': {
      const leisure = stopLeisure(fund, action.now);
      return leisure === fund ? state : { ...state, leisure };
    }
    case 'LEISURE_FINISH': {
      const leisure = finishLeisure(fund, action.now);
      return leisure === fund ? state : { ...state, leisure };
    }
    case 'COLLECTION_OPEN': return action.expected === wallet.opened ? {...state,rewards:openChest(wallet,action.roll,action.pick)} : state;
    case 'COLLECTION_BUY': return {...state,rewards:acquire(wallet,action.id,action.today)};
    case 'COLLECTION_DAY': {
      const rewards=settleDay(wallet,action.today,day=>isActiveDay(state,day));
      return rewards===state.rewards?state:{...state,rewards};
    }
    case 'COLLECTION_CHECKIN': {
      const rewards = claimDailyCheckin(wallet, action.today, action.streak);
      return rewards === wallet ? state : { ...state, rewards };
    }
    case 'COLLECTION_PREF': return {...state,rewards:{...wallet,[action.pref]:action.value}};
    case 'COLLECTION_PACK': return {...state,rewards:{...wallet,pack:action.pack}};
    case 'ADD_CARD': {
      const targetColumn = action.column ?? 'backlog';
      const newCard = applyColumnSchedule(
        {
          id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: action.title.trim(),
          tag: action.tag?.trim() || undefined,
          note: action.note?.trim() || undefined,
          column: targetColumn,
          stage: 0,
          createdAt: action.today,
          history: [],
        },
        targetColumn,
        action.today
      );
      return { ...state, cards: [newCard, ...state.cards] };
    }

    case 'ADD_CARDS_BULK': {
      const targetColumn = action.column ?? 'today';
      const baseTs = Date.now();
      const created: Card[] = [];
      for (const rawCard of action.cards.slice(0, 500)) {
        const title = rawCard.title.trim();
        if (!title) continue;
        const uid =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().slice(0, 8)
            : `${baseTs}-${created.length}-${Math.random().toString(36).slice(2, 6)}`;
        created.push(
          applyColumnSchedule(
            {
              id: `card-${uid}`,
              title,
              tag: rawCard.tag?.trim() || undefined,
              note: rawCard.note?.trim() || undefined,
              column: targetColumn,
              stage: 0,
              createdAt: action.today,
              history: [],
            },
            targetColumn,
            action.today
          )
        );
      }
      if (created.length === 0) return state;
      return { ...state, cards: [...created, ...state.cards] };
    }

    case 'UPDATE_CARD': {
      return {
        ...state,
        cards: state.cards.map((c) =>
          c.id === action.id
            ? {
                ...c,
                title: action.title.trim() || c.title,
                tag: action.tag?.trim() || undefined,
                note: action.note?.trim() || undefined,
                // undefined = keep, null = clear
                priority:
                  action.priority === undefined ? c.priority : action.priority ?? undefined,
              }
            : c
        ),
      };
    }

    case 'DELETE_CARD': {
      return {
        ...state,
        cards: state.cards.filter((c) => c.id !== action.id),
      };
    }

    case 'MOVE_CARD_LIVE': {
      const existing = state.cards.find((c) => c.id === action.cardId);
      if (!existing) return state;
      return {
        ...state,
        cards: reorderInArray(state.cards, action.cardId, action.targetColumn, action.overCardId),
      };
    }

    case 'COMMIT_CARD_DROP': {
      const existing = state.cards.find((c) => c.id === action.cardId);
      if (!existing) return state;
      return {
        ...state,
        cards: reorderInArray(
          state.cards,
          action.cardId,
          action.targetColumn,
          action.overCardId,
          (c) => {
            const scheduled = applyColumnSchedule(c, action.targetColumn, action.today);
            return {
              ...scheduled,
              history: [...scheduled.history, { date: action.today, result: 'move' }],
            };
          }
        ),
      };
    }

    case 'REMEMBER_CARD':
    case 'EASY_CARD':
    case 'FORGET_CARD': {
      const existing = state.cards.find((c) => c.id === action.cardId);
      if (!existing) return state;

      let targetCol: ColumnId;
      let result: ReviewResult;
      let logKind: 'remember' | 'forget' | 'easy';

      if (action.type === 'REMEMBER_CARD') {
        targetCol = getNextRepetitionTarget(existing);
        result = 'remember';
        logKind = 'remember';
      } else if (action.type === 'EASY_CARD') {
        targetCol = getEasyTarget(existing);
        result = 'easy';
        logKind = 'easy';
      } else {
        targetCol = 'r1';
        result = 'forget';
        logKind = 'forget';
      }

      const updated = applyColumnSchedule(existing, targetCol, action.today);
      updated.history = [...updated.history, { date: action.today, result }];

      return {
        ...state,
        rewards: award(wallet,action.today,result==='forget'?'miss':'correct'),
        cards: [updated, ...state.cards.filter((c) => c.id !== action.cardId)],
        stats: {
          ...state.stats,
          reviewLog: bumpReviewLog(state.stats.reviewLog, action.today, logKind),
        },
      };
    }

    case 'RETURN_DUE_CARD': {
      const existing = state.cards.find((c) => c.id === action.cardId);
      if (!existing) return state;
      if (!isRepetitionColumn(existing.column)) return state;
      if (!existing.dueAt || existing.dueAt > action.today) return state;
      // Daily review cap: no more review cards enter Today once today's load is at the cap.
      const inToday = state.cards.filter((c) => c.column === 'today' && c.isReview).length;
      const reviewedToday = totalReviewsForDay(state.stats.reviewLog[action.today]);
      if (reviewCapRemaining(state.settings.dailyReviewCap, inToday, reviewedToday) <= 0) return state;

      const updated: Card = {
        ...existing,
        cameFrom: existing.column,
        column: 'today',
        isReview: true,
      };
      return {
        ...state,
        cards: [updated, ...state.cards.filter((c) => c.id !== action.cardId)],
      };
    }

    case 'UPDATE_SETTINGS': {
      return {
        ...state,
        settings: mergeSettingsWithDefaults(state.settings, action.partial),
      };
    }

    case 'SET_GOAL': {
      const clamped = Math.max(15, Math.min(720, action.goalMinutes));
      return {
        ...state,
        focus: {
          ...state.focus,
          goalMinutes: clamped,
        },
      };
    }

    case 'FOCUS_START': {
      const hasOpen = state.focus.sessions.some(
        (s) => s.status === 'active' || s.status === 'paused' || s.status === 'break-offer'
      );
      if (hasOpen) return state;

      const { focusMinutes, breakMinutes } = action.quickFive ? {focusMinutes:5,breakMinutes:1} : resolvePresetDurations(
        action.preset,
        state.settings
      );
      // Bắt đầu Focus khi đang giải trí: dừng lượt giải trí, phần còn lại quay về quỹ.
      const leisureAfterStart = fund.run ? stopLeisure(fund, action.now) : state.leisure;
      const session: FocusSession = {
        id: `focus-${action.now}-${Math.random().toString(36).slice(2, 6)}`,
        phase: 'focus',
        status: 'active',
        focusMinutes,
        breakMinutes,
        startedAt: action.now,
        endsAt: action.now + focusMinutes * 60_000,
        taskId: action.taskId || undefined,
        creditedSec: 0,
      };
      return {
        ...state,
        ...(leisureAfterStart !== state.leisure ? { leisure: leisureAfterStart } : {}),
        focus: {
          ...state.focus,
          sessions: pruneSessions([session, ...state.focus.sessions]),
        },
      };
    }

    case 'FOCUS_EMERGENCY_PAUSE': {
      return {
        ...state,
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((s) =>
            s.status === 'active' || s.status === 'paused'
              ? {
                  ...s,
                  status: 'paused',
                  remainingMs:
                    s.status === 'active' ? Math.max(0, s.endsAt - action.now) : s.remainingMs,
                  emergencyExits: (s.emergencyExits ?? 0) + 1,
                }
              : s
          ),
        },
      };
    }

    case 'FOCUS_PAUSE': {
      return {
        ...state,
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((s) =>
            s.status === 'active'
              ? {
                  ...s,
                  status: 'paused',
                  manuallyPaused: s.manuallyPaused || !action.automatic,
                  remainingMs: Math.max(0, s.endsAt - action.now),
                }
              : s
          ),
        },
      };
    }

    case 'FOCUS_RESUME': {
      return {
        ...state,
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((s) =>
            s.status === 'paused'
              ? {
                  ...s,
                  status: 'active',
                  endsAt: action.now + (s.remainingMs ?? 0),
                  remainingMs: undefined,
                }
              : s
          ),
        },
      };
    }

    case 'FOCUS_STOP': {
      const target = state.focus.sessions.find(
        (s) => s.status === 'active' || s.status === 'paused' || s.status === 'break-offer'
      );
      if (!target) return state;

      let daily = state.focus.daily;
      let dailyQuality = state.focus.dailyQuality;
      let creditedFocus = false;
      let addedSec = 0;
      let planItems = state.plan.items;
      if (target.phase === 'focus' && (target.status === 'active' || target.status === 'paused')) {
        const elapsed = focusElapsedSeconds(target, action.now);
        const uncredited = Math.max(0, elapsed - target.creditedSec);
        if (elapsed >= 60 && uncredited > 0) {
          creditedFocus = true;
          addedSec = uncredited;
          daily = {
            ...daily,
            [action.today]: (daily[action.today] ?? 0) + uncredited,
          };
          dailyQuality = bumpDailyQuality(dailyQuality, action.today, action.quality);
          planItems = creditPlanFocus(state.plan.items, target.taskId, uncredited);
        }
      }

      let leisure = state.leisure;
      if (creditedFocus) {
        leisure = settleGoalBonus(fund, action.today, daily[action.today] ?? 0, state.focus.goalMinutes, action.now);
      }
      if (target.phase === 'break' && target.status === 'active') {
        // Kết thúc giờ nghỉ sớm: phần nghỉ chưa dùng quay lại quỹ.
        leisure = refundBreak(leisure ?? fund, target.id, (target.endsAt - action.now) / 1000);
      }

      return {
        ...state,
        ...(leisure !== state.leisure ? { leisure } : {}),
        plan: planItems === state.plan.items ? state.plan : { ...state.plan, items: planItems },
        focus: {
          ...state.focus,
          daily,
          dailyQuality,
          sessions: state.focus.sessions.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  status: 'cancelled',
                  ...(creditedFocus ? { creditedSec: s.creditedSec + addedSec } : {}),
                  ...(creditedFocus && action.quality ? { quality: action.quality } : {}),
                }
              : s
          ),
        },
      };
    }

    case 'FOCUS_TICK_END': {
      const target = state.focus.sessions.find(
        (s) => s.status === 'active' && action.now >= s.endsAt
      );
      if (!target) return state;

      if (target.phase === 'focus') {
        const totalSec = target.focusMinutes * 60;
        const uncredited = Math.max(0, totalSec - target.creditedSec);
        const daily =
          uncredited > 0
            ? {
                ...state.focus.daily,
                [action.today]: (state.focus.daily[action.today] ?? 0) + uncredited,
              }
            : state.focus.daily;
        const dailyQuality = bumpDailyQuality(
          state.focus.dailyQuality,
          action.today,
          action.quality
        );

        const planItems = creditPlanFocus(state.plan.items, target.taskId, uncredited);
        const leisure = settleGoalBonus(
          creditSession(fund, {
            sessionId: target.id,
            focusMinutes: target.focusMinutes,
            breakMinutes: target.breakMinutes,
            day: action.today,
            now: action.now,
          }),
          action.today,
          daily[action.today] ?? 0,
          state.focus.goalMinutes,
          action.now
        );
        return {
          ...state,
          leisure,
          rewards: addMochiBond(award(wallet,action.today,'focus',target.focusMinutes,target.manuallyPaused),FOCUS_BOND_XP),
          plan: planItems === state.plan.items ? state.plan : { ...state.plan, items: planItems },
          focus: {
            ...state.focus,
            daily,
            dailyQuality,
            sessions: state.focus.sessions.map((s) =>
              s.id === target.id
                ? {
                    ...s,
                    status: 'break-offer',
                    creditedSec: totalSec,
                    completedFocusDay: action.today,
                    ...(action.quality ? { quality: action.quality } : {}),
                  }
                : s
            ),
          },
        };
      }

      // Break ended
      return {
        ...state,
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((s) =>
            s.id === target.id ? { ...s, status: 'done' } : s
          ),
        },
      };
    }

    case 'FOCUS_START_BREAK': {
      const target = state.focus.sessions.find((s) => s.status === 'break-offer');
      if (!target) return state;
      // Phút nghỉ đã vào quỹ khi xong phiên; nghỉ ngay thì rút lại đúng số đó.
      const leisure = spendForBreak(fund, {
        sessionId: target.id,
        breakSec: target.breakMinutes * 60,
        day: target.completedFocusDay ?? new Date(action.now).toISOString().slice(0, 10),
        now: action.now,
      });
      return {
        ...state,
        ...(leisure !== fund ? { leisure } : {}),
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  phase: 'break',
                  status: 'active',
                  startedAt: action.now,
                  endsAt: action.now + target.breakMinutes * 60_000,
                }
              : s
          ),
        },
      };
    }

    case 'FOCUS_SKIP_BREAK': {
      return {
        ...state,
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((s) =>
            s.status === 'break-offer' ? { ...s, status: 'done' } : s
          ),
        },
      };
    }

    case 'MARK_NOTIFIED': {
      if (state.stats.notified[action.key]) return state;
      const pruned = pruneNotified(
        { ...state.stats.notified, [action.key]: true },
        action.today
      );
      return {
        ...state,
        stats: {
          ...state.stats,
          notified: pruned,
        },
      };
    }

    case 'MARK_CELEBRATED': {
      return {
        ...state,
        stats: {
          ...state.stats,
          celebratedAllDone:
            action.kind === 'allDone' ? action.today : state.stats.celebratedAllDone,
          celebratedGoal:
            action.kind === 'goal' ? action.today : state.stats.celebratedGoal,
        },
      };
    }

    case 'MARK_RANK_CELEBRATED': {
      if (action.rankIds.length === 0) return state;
      const existing = state.stats.celebratedRanks ?? [];
      const merged = [...existing];
      let changed = false;
      for (const id of action.rankIds) {
        if (!merged.includes(id)) {
          merged.push(id);
          changed = true;
        }
      }
      if (!changed) return state;
      return {
        ...state,
        rewards: {...wallet,gems:wallet.gems+25*(merged.length-existing.length)},
        stats: {
          ...state.stats,
          celebratedRanks: merged,
        },
      };
    }

    case 'PLAN_ADD': {
      const title = action.title.trim();
      if (!title) return state;
      const item: PlanItem = {
        id: newPlanId(),
        number: state.plan.nextNumber,
        title,
        tag: action.tag?.trim() || undefined,
        priority: action.priority,
        status: action.status,
        createdAt: action.today,
        doneAt: action.status === 'done' ? action.today : undefined,
      };
      // New items go to the top of their column (like GitHub Projects' "+" button).
      const firstIdx = state.plan.items.findIndex((i) => i.status === action.status);
      const items =
        firstIdx < 0
          ? [...state.plan.items, item]
          : [...state.plan.items.slice(0, firstIdx), item, ...state.plan.items.slice(firstIdx)];
      return { ...state, plan: { items, nextNumber: state.plan.nextNumber + 1 } };
    }

    case 'PLAN_UPDATE': {
      const { priority, ...rest } = action.patch;
      return {
        ...state,
        plan: {
          ...state.plan,
          items: state.plan.items.map((i) => {
            if (i.id !== action.id) return i;
            const next: PlanItem = { ...i, ...rest };
            if (rest.title !== undefined) next.title = rest.title.trim() || i.title;
            if (rest.tag !== undefined) next.tag = rest.tag.trim() || undefined;
            if (rest.note !== undefined) next.note = rest.note.trim() || undefined;
            if (rest.estimate !== undefined)
              next.estimate =
                Number.isFinite(rest.estimate) && rest.estimate > 0 ? rest.estimate : undefined;
            if (priority !== undefined) next.priority = priority ?? undefined;
            return next;
          }),
        },
      };
    }

    case 'PLAN_MOVE': {
      const items = movePlanItem(state.plan.items, action.id, action.status, action.overId, action.today);
      return items === state.plan.items ? state : { ...state, plan: { ...state.plan, items } };
    }

    case 'PLAN_DELETE':
      return {
        ...state,
        plan: { ...state.plan, items: state.plan.items.filter((i) => i.id !== action.id) },
        learning: prunePlanLinksForDeletedPlanItem(state.learning, action.id),
      };

    case 'PLAN_TOGGLE_CHECK':
      return {
        ...state,
        plan: {
          ...state.plan,
          items: state.plan.items.map((i) =>
            i.id === action.id
              ? {
                  ...i,
                  checklist: (i.checklist ?? []).map((c) =>
                    c.id === action.checkId ? { ...c, done: !c.done } : c
                  ),
                }
              : i
          ),
        },
      };

    case 'LEARNING_CREATE_GOAL':
      return createManualGoalTx(state, action.input);

    case 'LEARNING_SET_ACTIVE_GOAL':
      return setActiveGoalTx(state, action.goalId);

    case 'LEARNING_UPDATE_GOAL_STATUS':
      return updateGoalStatusTx(state, action.goalId, action.status, action.today);

    case 'LEARNING_UPDATE_NOTES':
      return updateGoalNotesTx(state, action.goalId, action.notes);

    case 'LEARNING_DELETE_GOAL':
      return deleteGoalTx(state, action.goalId);

    case 'LEARNING_PLAN_MISSION':
      return planAndAcceptMissionTx(state, {
        goalId: action.goalId,
        today: action.today,
        intent: action.intent,
        mood: action.mood,
      });

    case 'LEARNING_TOGGLE_STEP':
      return toggleMissionStepTx(state, action.missionId, action.stepId, action.completed);

    case 'LEARNING_EDIT_CHECKLIST':
      return editMissionChecklistTx(state, action.missionId, action.action);

    case 'LEARNING_COMPLETE_WITH_FEEDBACK':
      return completeMissionWithFeedbackTx(state, action.input);

    case 'LEARNING_DEFER_MISSION':
      return deferMissionTx(state, action.missionId, action.today);

    case 'LEARNING_ADJUST_MISSION':
      return adjustMissionTx(state, action.missionId, action.adjustment, action.today);

    case 'LEARNING_CREATE_PLAN_LINK':
      return createPlanLinkFromMissionTx(state, action.missionId, action.today);

    case 'LEARNING_ATTACH_PLAN_ITEM':
      return attachPlanItemToLearningTx(
        state,
        action.planItemId,
        action.goalId,
        action.missionId
      );

    case 'LEARNING_UNLINK_PLAN_ITEM':
      return unlinkPlanLinkTx(state, action.planItemId);

    case 'IMPORT_STATE': {
      const defaults = createDefaultSettings(action.state.settings?.language ?? state.settings.language);
      const importedDaily = action.state.focus?.daily ?? {};
      let celebratedRanks = Array.isArray(action.state.stats?.celebratedRanks)
        ? action.state.stats.celebratedRanks
        : undefined;
      if (celebratedRanks === undefined) {
        const lifetimeSec = computeCanonicalLifetimeFocusSec(importedDaily);
        if (lifetimeSec > 0) {
          celebratedRanks = getRankProgress(lifetimeSec).unlockedRankIds;
        }
      }
      return {
        rewards: readRewards(action.state.rewards),
        // Bản sao lưu cũ không có quỹ → giữ quỹ hiện tại; không bao giờ chạy tiếp đồng hồ từ file.
        leisure: action.state.leisure
          ? { ...normalizeLeisure(action.state.leisure), run: null }
          : state.leisure,
        cards: action.state.cards,
        plan: action.state.plan ?? state.plan,
        settings: mergeSettingsWithDefaults(defaults, action.state.settings, {
          migrateLegacyFocusGuard: true,
          migrateEffects: true,
        }),
        focus: {
          // Never resume a timer from a file: running sessions from the backup are closed out,
          // otherwise a stale endsAt would instantly fire a fake "session complete".
          sessions: pruneSessions(
            (action.state.focus?.sessions ?? []).map((sess) =>
              sess.status === 'active' || sess.status === 'paused' || sess.status === 'break-offer'
                ? { ...sess, status: 'cancelled' as const }
                : sess
            )
          ),
          daily: importedDaily,
          goalMinutes:
            typeof action.state.focus?.goalMinutes === 'number'
              ? Math.max(15, Math.min(720, action.state.focus.goalMinutes))
              : 180,
          dailyQuality: action.state.focus?.dailyQuality ?? {},
        },
        stats: {
          reviewLog: action.state.stats?.reviewLog ?? {},
          celebratedAllDone: action.state.stats?.celebratedAllDone,
          celebratedGoal: action.state.stats?.celebratedGoal,
          ...(celebratedRanks !== undefined ? { celebratedRanks } : {}),
          notified: action.state.stats?.notified ?? {},
        },
        learning: action.state.learning
          ? normalizeLearningState(action.state.learning)
          : state.learning,
        exams: normalizeExams(action.state.exams ?? state.exams),
      };
    }

    case 'FOCUS_SET_REFLECTION': {
      const clean = action.reflection.trim().slice(0, 160);
      return {
        ...state,
        focus: {
          ...state.focus,
          sessions: state.focus.sessions.map((sess) =>
            sess.id === action.sessionId
              ? { ...sess, reflection: clean || undefined }
              : sess
          ),
        },
      };
    }

    case 'EXAM_ADD': {
      const title = action.exam.title.trim().slice(0, 80);
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(action.exam.examDate)) return state;
      const uid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().slice(0, 8)
          : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nextExam: ExamCountdown = {
        id: `exam-${uid}`,
        title,
        examDate: action.exam.examDate,
        ...(action.exam.subject?.trim() ? { subject: action.exam.subject.trim().slice(0, 40) } : {}),
        targetBlocks: Math.max(1, Math.min(200, Math.round(action.exam.targetBlocks ?? 10))),
        ...(action.exam.completedBlocks ? { completedBlocks: Math.max(0, Math.round(action.exam.completedBlocks)) } : {}),
        ...(action.exam.targetCards ? { targetCards: Math.max(1, Math.min(2000, Math.round(action.exam.targetCards))) } : {}),
        createdAt: action.today,
      };
      const merged = normalizeExams([...(state.exams ?? []), nextExam]);
      return { ...state, exams: merged };
    }

    case 'EXAM_UPDATE': {
      const current = state.exams ?? [];
      const updated = current.map((ex) =>
        ex.id === action.id
          ? {
              ...ex,
              ...action.patch,
              title: (action.patch.title ?? ex.title).trim().slice(0, 80) || ex.title,
            }
          : ex
      );
      return { ...state, exams: normalizeExams(updated) };
    }

    case 'EXAM_DELETE': {
      const current = state.exams ?? [];
      return { ...state, exams: current.filter((ex) => ex.id !== action.id) };
    }

    case 'RESTORE_SNAPSHOT': {
      return {
        ...state,
        cards: action.cards,
        ...(action.plan ? { plan: action.plan } : {}),
      };
    }

    case 'RESET_ALL': {
      return createEmptyState(action.language ?? state.settings.language);
    }

    default:
      return state;
  }
}
