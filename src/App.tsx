import { lazy, startTransition, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { COLUMN_MAP, getEasyTarget, getNextRepetitionTarget, isRepetitionColumn } from './columns';
import { Board } from './components/Board';
import { getDropToastLabel } from './lib/drop-labels';
import { FocusMini } from './components/FocusMini';
import { DailyWelcomeBanner } from './components/DailyWelcomeBanner';
import { checkinReward, hasClaimedCheckin, pickMomentumLaunch, pickTopPlanTask, type MomentumLaunch } from './lib/daily-ritual';
import { GlobalBackground } from './components/GlobalBackground';
import { BoardSwitcher, type BoardKind } from './components/BoardSwitcher';
import { BulkImportModal } from './components/BulkImportModal';
import { PlanBoard, type PlanItemPatch } from './components/PlanBoard';
import { PlanDoneAsk, type PlanDoneAskData } from './components/PlanDoneAsk';
import { buildWeeklyReport, previousWeekStart, weekStartKey } from './lib/weekly-report';
import { GestureHud, type GestureFlash } from './components/GestureHud';
import { NavRail } from './components/NavRail';
import { RewardFeedback, type RewardEvent } from './components/RewardFeedback';
import { SummaryStrip } from './components/SummaryStrip';
import { TitleBar } from './components/TitleBar';
import { ToastStack } from './components/Toast';
import {
  resetPlaybackTelemetry,
  syncPlaybackTelemetryState,
  type DynamicIslandMusicState,
} from './lib/youtube-bridge';
import { parseMusicUrl } from './lib/youtube';
import { useImmersiveFocus } from './hooks/useImmersiveFocus';
import { useFocusGuard, type FocusGuardAutoPauseEvent } from './hooks/useFocusGuard';
import { useNow } from './hooks/useNow';
import { useStableCallback } from './hooks/useStableCallback';
import { resolveGlassCssVars } from './lib/appearance';
import { syncAmbientEngine } from './lib/ambient';
import { getAppLogoAssetUrl, resolveAppLogoState } from './lib/app-logo-mood';
import {
  getReactionTimings,
  miniClockStatusLine,
  resolveMiniClockPrefs,
  type IslandReactionCta,
  type IslandReactionKind,
} from './lib/mini-clock-status';
import { buildMochiStreakNotification, buildMochiTestNotification, notificationSeed, type MochiNudgeContext } from './lib/mochi-notifications';
import { fireMiniConfetti } from './lib/celebrate';
import { focusElapsedSeconds, focusRemainingMs, getActiveFocusSession, liveFocusSeconds } from './lib/focus';
import type { DrowsinessAlert } from './lib/drowsiness';
import { measuredQualityOrUndefined } from './lib/focus-quality';
import type { FocusGuardAlert } from './lib/focus-guard';
import type { GestureAction } from './lib/gestures';
import {
  formatDuration,
  formatGoal,
  getColumnLabels,
  getStrings,
  type AppLanguage,
} from './lib/i18n';
import {
  getWarningLevel,
  getWarningVoiceCategory,
  mergeWarning,
  shouldPauseTimer,
  formatWarningDuration,
  WARNING_VOICE_BOOST,
  WARNING_VOICE_EVERY_N_REPEATS,
  type ActiveFocusWarning,
  type FocusWarningKind,
} from './lib/focus-warning';
import { notify } from './lib/notify';
import { configureMicroSfx } from './lib/micro-sfx';
import { capRankIntensity, resolvePerformanceCapabilities } from './lib/performance';
import { getPostureCopy, type PostureAlert } from './lib/posture';
import {
  configureSound,
  ensureAudio,
  playCelebrate,
  playChime,
  playEasy,
  playFocusComplete,
  playFocusNudge,
  playGoalFanfare,
  playMastered,
  playPop,
  playRemember,
  playSoft,
} from './lib/sound';
import { exportBackupJson, type BulkCardDraft } from './lib/backup';
import { applyStudySceneToSettings, BUILT_IN_SCENES } from './lib/study-scenes';
import { buildEcosystemPulse, type EcosystemNextStep } from './lib/ecosystem';
import { getPlanColumnText, PLAN_COLUMNS } from './lib/plan';
import { planDueReturns } from './lib/review-cap';
import { getPrioritySummary } from './lib/priority';
import {
  computeCanonicalLifetimeFocusSec,
  detectRankUp,
  getRankProgress,
  RANK_TIERS,
  type RankTier,
} from './lib/rank';
import { getRankVfxSpec } from './lib/rank-vfx';
import {
  ALL_DISTRACTION_CATEGORIES,
  DEFAULT_ALLOWED_APPS,
  DEFAULT_ALLOWED_SITES,
  evaluateWindowGuard,
  isBrowserProcess,
  normalizeAppEntry,
  normalizeSiteEntry,
  parseDistractionKeywords,
} from './lib/distraction-blocker';
import type { FocusShieldEvent } from './components/FocusShieldOverlay';
import type { CelebrationMode, CelebrationRankSurge } from './components/CelebrationOverlay';
import { FlyingXP, StreakMoment } from './components/RewardMotion';
import { PetStyleContext } from './lib/pet-context';
import { setSoundPack, playCollectSound } from './lib/sound';
import { isActiveDay, calculateRetentionRate, calculateStreak, totalReviewsForDay } from './lib/stats';
import { resolveFocusGuardRules } from './lib/study-profiles';
import { configureVoice, speak, stopVoice } from './lib/voice';
import { REASON_VOICE } from './lib/voice-scripts';
import {
  dateKeyFrom,
  formatCountdown,
  formatHm,
  getZonedParts,
} from './lib/time';
import { DUE_RETURN_STAGGER_MS, SUBVIEW_TRANSITION, VIEW_EXIT_TRANSITION, VIEW_TRANSITION } from './motion';
import { appReducer, loadState, saveState } from './store';
import { DEFAULT_EFFECT_SETTINGS } from './lib/effect-settings';
import { isFeatureOn } from './lib/features';
import { rivalDemoChange, rivalRankChange, type RankChange } from './lib/friends-leaderboard';
import { weekStart as rewardsWeekStart } from './lib/collection';
import { getVfxEngine } from './lib/vfx-engine';
import { VfxDebugHud, VfxQualityNotice } from './components/VfxDebugHud';
import type {
  AppState,
  Card,
  CardPriority,
  ImportableState,
  PlanItem,
  PlanStatus,
  SettingsCategory,
  ColumnId,
  FocusPresetKey,
  FocusSessionQuality,
  NavView,
  RankEffectIntensity,
  RankId,
  Settings,
  ToastMessage,
} from './types';

// Heavy, rarely-needed surfaces load on first open (and stay mounted afterwards so exit animations run).
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const WeeklyReportModal = lazy(() =>
  import('./components/WeeklyReportModal').then((m) => ({ default: m.WeeklyReportModal }))
);
const QuickReviewModal = lazy(() =>
  import('./components/QuickReviewModal').then((m) => ({ default: m.QuickReviewModal }))
);

const LearningView = lazy(() =>
  import('./components/LearningView').then((m) => ({ default: m.LearningView }))
);
const CalendarView = lazy(() =>
  import('./components/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const RankProfileView = lazy(() =>
  import('./components/RankProfileView').then((m) => ({ default: m.RankProfileView }))
);
const RankUpOverlay = lazy(() =>
  import('./components/RankUpOverlay').then((m) => ({ default: m.RankUpOverlay }))
);
const FriendsRankUp = lazy(() =>
  import('./components/FriendsRankUp').then((m) => ({ default: m.FriendsRankUp }))
);
const DailyLeaderboard = lazy(() =>
  import('./components/DailyLeaderboard').then((m) => ({ default: m.DailyLeaderboard }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const OnboardingTour = lazy(() =>
  import('./components/OnboardingTour').then((m) => ({ default: m.OnboardingTour }))
);
const ShortcutsModal = lazy(() =>
  import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal }))
);
const FocusRoom = lazy(() =>
  import('./components/FocusRoom').then((m) => ({ default: m.FocusRoom }))
);
const CollectionStudio = lazy(() =>
  import('./components/CollectionStudio').then((m) => ({ default: m.CollectionStudio }))
);
const MusicReactiveBg = lazy(() =>
  import('./components/MusicReactiveBg').then((m) => ({ default: m.MusicReactiveBg }))
);
const CelebrationOverlay = lazy(() =>
  import('./components/CelebrationOverlay').then((m) => ({ default: m.CelebrationOverlay }))
);
const FocusWarningOverlay = lazy(() =>
  import('./components/FocusWarningOverlay').then((m) => ({ default: m.FocusWarningOverlay }))
);
const FocusShieldOverlay = lazy(() =>
  import('./components/FocusShieldOverlay').then((m) => ({ default: m.FocusShieldOverlay }))
);
const CameraPreview = lazy(() =>
  import('./components/CameraPreview').then((m) => ({ default: m.CameraPreview }))
);

/**
 * Smoothness: the first visit to a lazy view used to stall 120-250 ms while its chunk downloaded,
 * parsed and compiled. Warm those chunks one by one while the app is idle after start-up, so the
 * first click only pays for rendering. The daily leaderboard and its rank slam are warmed too.
 */
const IDLE_PRELOADS: Array<() => Promise<unknown>> = [
  () => import('./components/FocusRoom'),
  () => import('./components/LearningView'),
  () => import('./components/CalendarView'),
  () => import('./components/RankProfileView'),
  () => import('./components/SettingsView'),
  () => import('./components/CommandPalette'),
  () => import('./components/CollectionStudio'),
];

const VIEW_PREFETCHERS: Partial<Record<NavView, () => Promise<unknown>>> = {
  focus: () => import('./components/FocusRoom'),
  learning: () => import('./components/LearningView'),
  calendar: () => import('./components/CalendarView'),
  rank: () => import('./components/RankProfileView'),
  settings: () => import('./components/SettingsView'),
};

function prefetchNavView(view: NavView): void {
  const loader = VIEW_PREFETCHERS[view];
  if (loader) void loader().catch(() => {});
}

function preloadViewsWhenIdle(): () => void {
  if (typeof window === 'undefined') return () => {};
  let cancelled = false;
  let handle: number = 0;
  const hasIdle = typeof window.requestIdleCallback === 'function';
  const idle = (cb: () => void) =>
    hasIdle ? window.requestIdleCallback(cb, { timeout: 4000 }) : globalThis.setTimeout(cb, 600);
  const next = (i: number) => {
    if (cancelled || i >= IDLE_PRELOADS.length) return;
    handle = idle(() => {
      void IDLE_PRELOADS[i]().catch(() => {}).finally(() => next(i + 1));
    });
  };
  const start = window.setTimeout(() => next(0), 1500);
  return () => {
    cancelled = true;
    window.clearTimeout(start);
    if (hasIdle) window.cancelIdleCallback(handle);
    else globalThis.clearTimeout(handle);
  };
}

const NAV_ORDER: NavView[] = ['board', 'learning', 'calendar', 'focus', 'rank', 'settings'];

export function App() {
  const prefersReduced = useReducedMotion();
  const [state, dispatch] = useReducer(appReducer, undefined, loadState);
  const [activeView, setActiveView] = useState<NavView>('board');
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [focusRoomOpen, setFocusRoomOpen] = useState(true);
  const [focusRoomEver, setFocusRoomEver] = useState(true);
  if (focusRoomOpen && !focusRoomEver) {
    setFocusRoomEver(true);
  }
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // The camera preview's × hides it for the current focus session only; the next session shows it again.
  const [previewDismissedFor, setPreviewDismissedFor] = useState<string | null>(null);
  // Plan is the default board on every launch; Ghi nhớ (spaced repetition) is one flip away.
  const [boardKind, setBoardKind] = useState<BoardKind>('plan');
  const [zenRequestNonce, setZenRequestNonce] = useState(0);
  const [intentionOverride, setIntentionOverride] = useState<{ text: string; nonce: number } | null>(null);
  const powerPausedRef = useRef(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [rewardEvent, setRewardEvent] = useState<RewardEvent | null>(null);
  const [focusWarning, setFocusWarning] = useState<ActiveFocusWarning | null>(null);
  const focusWarningRef = useRef<ActiveFocusWarning | null>(null);
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const [cmdEver, setCmdEver] = useState(false);
  const [quickEver, setQuickEver] = useState(false);
  const [weeklyReport, setWeeklyReport] = useState<{ open: boolean; week?: string }>({ open: false });
  const [weeklyEver, setWeeklyEver] = useState(false);
  if (weeklyReport.open && !weeklyEver) setWeeklyEver(true);
  const [planAsk, setPlanAsk] = useState<PlanDoneAskData | null>(null);
  const [focusPreselect, setFocusPreselect] = useState<{ id: string; nonce: number } | null>(null);
  const [celebrateMode, setCelebrateMode] = useState<CelebrationMode>('all-done');
  const [celebratePraise, setCelebratePraise] = useState<string | undefined>(undefined);
  const [celebrateFocus, setCelebrateFocus] = useState<{ focusMinutes: number; breakMinutes: number } | null>(null);
  const [celebrateQuality, setCelebrateQuality] = useState<FocusSessionQuality | null>(null);
  const [friendsRankUp, setFriendsRankUp] = useState<RankChange | null>(null);
  const [rankOverlay, setRankOverlay] = useState<{
    open: boolean;
    fromRank: RankTier;
    toRank: RankTier;
    isPreview: boolean;
  } | null>(null);
  const [rankOverlayEver, setRankOverlayEver] = useState(false);
  if (rankOverlay?.open && !rankOverlayEver) setRankOverlayEver(true);
  const [quickReviewOpen, setQuickReviewOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsTabRequest, setSettingsTabRequest] = useState<{ category: SettingsCategory; nonce: number } | null>(null);
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    try {
      if (localStorage.getItem('lockin_tour_done_v1') === '1') return false;
      return (
        state.cards.length === 0 &&
        state.focus.sessions.length === 0 &&
        state.plan.items.length === 0
      );
    } catch {
      return false;
    }
  });
  const handleCompleteTour = useCallback(() => {
    try {
      localStorage.setItem('lockin_tour_done_v1', '1');
    } catch {
      // Ignore storage errors
    }
    setTourOpen(false);
    setFocusRoomOpen(true);
  }, []);
  const handleReplayTour = useCallback(() => {
    setTourOpen(true);
  }, []);
  const [pendingLearningPrefillPlanId, setPendingLearningPrefillPlanId] = useState('');
  if (cmdOpen && !cmdEver) setCmdEver(true);
  if (quickReviewOpen && !quickEver) setQuickEver(true);
  const [gestureFlash, setGestureFlash] = useState<GestureFlash | null>(null);
  const reviewComboRef = useRef(0);
  const undoStackRef = useRef<Array<{ cards: Card[]; plan: AppState['plan'] }>>([]);
  const latestStateRef = useRef({ cards: state.cards, plan: state.plan });
  useLayoutEffect(() => {
    latestStateRef.current = { cards: state.cards, plan: state.plan };
  });
  const pushUndoSnapshot = useCallback(() => {
    undoStackRef.current = [
      ...undoStackRef.current.slice(-9),
      { cards: latestStateRef.current.cards, plan: latestStateRef.current.plan },
    ];
  }, []);
  const gestureFlashTimerRef = useRef<number | null>(null);
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    state.settings.themeMode === 'auto'
      ? systemPrefersDark
        ? 'dark'
        : 'light'
      : state.settings.themeMode === 'dark'
        ? 'dark'
        : 'light';
  const hasCustomBg = state.settings.background.kind !== 'original';
  const isGlassActive = state.settings.glass.preset !== 'original';
  const perfCaps = useMemo(
    () =>
      resolvePerformanceCapabilities(
        state.settings.performanceProfile,
        Boolean(prefersReduced),
        state.settings.rankEffectIntensity
      ),
    [state.settings.performanceProfile, prefersReduced, state.settings.rankEffectIntensity]
  );

  // Apply resolved theme, custom background flag, glass preset CSS vars, perf profile, and Electron titlebar overlay
  useEffect(() => {
    const root = document.documentElement;
    const prevTheme = root.dataset.theme;
    let timer: number | undefined;
    if (prevTheme && prevTheme !== resolvedTheme) {
      root.classList.add('theme-switching');
      timer = window.setTimeout(() => root.classList.remove('theme-switching'), 450);
    }
    root.dataset.theme = resolvedTheme;
    root.dataset.hasBg = hasCustomBg ? 'true' : 'false';
    root.dataset.glassPreset = state.settings.glass.preset;
    root.dataset.perf = state.settings.performanceProfile ?? 'balanced';
    const glassVars = resolveGlassCssVars(state.settings.glass, resolvedTheme, hasCustomBg, perfCaps);
    for (const [key, value] of Object.entries(glassVars)) {
      root.style.setProperty(key, value);
    }
    void Promise.resolve(
      window.desktop?.setTitleBarTheme?.({
        dark: resolvedTheme === 'dark',
        transparent: hasCustomBg,
      })
    ).catch(() => {});
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [resolvedTheme, hasCustomBg, state.settings.glass, state.settings.performanceProfile, perfCaps]);

  const language: AppLanguage = state.settings.language ?? 'vi';
  const s = useMemo(() => getStrings(language), [language]);
  const sRef = useRef(s);
  const languageRef = useRef(language);
  useLayoutEffect(() => {
    sRef.current = s;
    languageRef.current = language;
  });

  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const rewardTimerRef = useRef<number | null>(null);
  const sentGuardsRef = useRef<Set<string>>(new Set());
  const lastScheduledNotifAtRef = useRef<number>(0);
  const lastTzChangeAtRef = useRef<number>(0);
  const prevTzRef = useRef(state.settings.tz);

  const isDesktop = typeof window !== 'undefined' && Boolean(window.desktop?.isDesktop);
  const [isMainWindowHidden, setIsMainWindowHidden] = useState(false);
  const activeSession = getActiveFocusSession(state.focus.sessions);
  const leisureRun = state.leisure?.run ?? null;
  const now = useNow(activeSession?.status === 'active' || leisureRun ? 1000 : isMainWindowHidden ? 30000 : 15000);
  const nowRef = useRef(now);
  useLayoutEffect(() => {
    nowRef.current = now;
  });
  const zonedParts = useMemo(() => getZonedParts(now, state.settings.tz), [now, state.settings.tz]);
  const todayKey = useMemo(() => dateKeyFrom(now, state.settings.tz), [now, state.settings.tz]);
  const currentHm = formatHm(zonedParts);
  const exam=state.rewards?.exam ?? false;
  useEffect(() => preloadViewsWhenIdle(), []);
  const liveFever=Boolean(state.rewards?.fever || (activeSession?.status==='active' &&
    activeSession.phase==='focus' && !activeSession.manuallyPaused && focusElapsedSeconds(activeSession,now)>=45*60));
  const [rankSection,setRankSection]=useState<'profile'|'shop'|'board'>('profile');
  const soundPack=state.rewards?.pack ?? 'playful';
  const _floating=state.rewards?.floating ?? true;
  void _floating;
  const quietMotion=Boolean(prefersReduced) || state.settings.reducedMotionPref==='reduce' ||
    ['minimal','off'].includes(perfCaps.effectiveRankIntensity) || state.settings.performanceProfile==='battery_saver';
  const effects=state.settings.effects ?? DEFAULT_EFFECT_SETTINGS;
  // Exam mode stops the shared VFX loop entirely; auto-quality off locks full quality.
  useEffect(()=>{getVfxEngine().setPaused('exam',exam);},[exam]);
  useEffect(() => window.desktop?.onWindowVisibility?.((hidden) => {
    setIsMainWindowHidden(Boolean(hidden));
    getVfxEngine().setPaused('minimized', hidden);
  }), []);
  useEffect(()=>{getVfxEngine().setQualityLocked(!effects.autoQuality);},[effects.autoQuality]);
  useEffect(()=>{dispatch({type:'COLLECTION_DAY',today:todayKey});},[todayKey]);
  useEffect(()=>{
    const root=document.documentElement;
    root.dataset.collectMotion=String(!quietMotion && !exam);
    root.dataset.exam=String(exam);
    root.dataset.fever=String(liveFever);
  },[quietMotion,exam,liveFever]);

  // Sync document title & html lang attribute
  useEffect(() => {
    document.title = s.app.docTitle;
    document.documentElement.lang = language;
  }, [s.app.docTitle, language]);

  // Debounced state persistence (250ms) with synchronous flush on hide/unload/unmount
  const latestAppStateRef = useRef(state);
  const saveTimerRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    latestAppStateRef.current = state;
  });
  const flushSaveState = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    saveState(latestAppStateRef.current);
  }, []);

  useEffect(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      saveState(latestAppStateRef.current);
    }, 250);
  }, [state]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSaveState();
    };
    window.addEventListener('beforeunload', flushSaveState);
    window.addEventListener('pagehide', flushSaveState);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushSaveState);
      window.removeEventListener('pagehide', flushSaveState);
      document.removeEventListener('visibilitychange', onVisibility);
      flushSaveState();
    };
  }, [flushSaveState]);

  // Create the AudioContext while idle: building it lazily on the first card drop/click took
  // ~0.5 s and showed up as a hitch right when the card lands.
  useEffect(() => {
    const id = window.setTimeout(() => ensureAudio(), 1500);
    return () => window.clearTimeout(id);
  }, []);

  // Theme: light / dark / auto (dark 20:00–06:00 in the app time zone). Cross-fades via a short class.
  // Configure sound engine
  useEffect(() => {
    setSoundPack(soundPack);
    const enabled = state.settings.sound && soundPack !== 'off' && !exam;
    configureSound(enabled, state.settings.volume);
    configureMicroSfx(enabled, state.settings.volume);
  }, [state.settings.sound, state.settings.volume, soundPack, exam]);

  // Configure voice engine (own toggle, shares the volume slider & active language)
  useEffect(() => {
    configureVoice(state.settings.voiceEnabled && !exam, state.settings.volume, language);
  }, [state.settings.voiceEnabled, state.settings.volume, language, exam]);

  // Centralized persistent Ambient Studio Web Audio engine (survives view/FocusRoom navigation)
  const ambientMountCheckedRef = useRef(false);
  useEffect(() => {
    const amb = state.settings.ambient;
    if (!ambientMountCheckedRef.current) {
      ambientMountCheckedRef.current = true;
      if (amb.playing && !amb.autoRestoreOnLaunch) {
        dispatch({
          type: 'UPDATE_SETTINGS',
          partial: { ambient: { ...amb, playing: false } },
        });
        syncAmbientEngine({ ...amb, playing: false });
        return;
      }
    }
    syncAmbientEngine(exam ? {...amb,playing:false} : amb);
  }, [state.settings.ambient,exam]);

  // Camera for gestures only runs while the window is visible
  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const settingsRef = useRef(state.settings);
  useLayoutEffect(() => {
    settingsRef.current = state.settings;
  }, [state.settings]);
  // Desktop class + IPC sync + notification click navigation + global hotkeys
  useEffect(() => {
    if (!isDesktop) return;
    document.documentElement.classList.add('is-desktop');
    const unsub = window.desktop?.onNavigate?.((view) => {
      if (view === 'focus') {
        setFocusRoomOpen(true);
      } else {
        setFocusRoomOpen(false);
        setActiveView(view);
      }
    });
    const unsubGlobal = window.desktop?.onGlobalAction?.((action) => {
      if (action === 'streak-focus') {
        setFocusRoomOpen(true);
        dispatch({type:'FOCUS_START',preset:'custom',now:Date.now(),quickFive:true});
      }
      if (action === 'quick-add') {
        setFocusRoomOpen(false);
        setActiveView('board');
        setCmdOpen(true);
      }
    });
    const desktopBridge =
      (window as unknown as {
        lockinDesktop?: {
          onSystemPowerEvent?: (
            cb: (event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen') => void
          ) => () => void;
          onTrayFocusAction?: (
            cb: (action: 'toggle_pause' | 'start_25' | 'start_50' | 'toggle_quiet') => void
          ) => () => void;
        };
      }).lockinDesktop ??
      (window.desktop as unknown as {
        onSystemPowerEvent?: (
          cb: (event: 'suspend' | 'resume' | 'lock-screen' | 'unlock-screen') => void
        ) => () => void;
        onTrayFocusAction?: (
          cb: (action: 'toggle_pause' | 'start_25' | 'start_50' | 'toggle_quiet') => void
        ) => () => void;
      });
    const unsubPower = desktopBridge?.onSystemPowerEvent?.((event) => {
      const sess = activeSessionRef.current;
      if (event === 'lock-screen' || event === 'suspend') {
        if (sess && sess.status === 'active') {
          powerPausedRef.current = true;
          dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current });
        }
      } else if (event === 'unlock-screen' || event === 'resume') {
        if (powerPausedRef.current && sess && sess.status === 'paused') {
          powerPausedRef.current = false;
          const en = languageRef.current === 'en';
          pushToastRef.current(
            en
              ? 'Focus timer auto-paused while away. Ready to continue?'
              : 'Đã tự tạm dừng khi bạn rời máy. Tiếp tục phiên Focus nhé?',
            COLUMN_MAP.today.hue,
            {
              label: en ? 'Resume' : 'Tiếp tục',
              run: () => dispatch({ type: 'FOCUS_RESUME', now: nowRef.current }),
            }
          );
        }
      }
    });
    const unsubTrayFocus = desktopBridge?.onTrayFocusAction?.((action) => {
      if (action === 'start_25') {
        handleFocusStartRef.current?.('25/5');
        setFocusRoomOpen(true);
      } else if (action === 'start_50') {
        handleFocusStartRef.current?.('50/10');
        setFocusRoomOpen(true);
      } else if (action === 'toggle_pause') {
        const sess = activeSessionRef.current;
        if (sess?.status === 'active') {
          dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current });
        } else if (sess?.status === 'paused') {
          dispatch({ type: 'FOCUS_RESUME', now: nowRef.current });
        } else {
          handleFocusStartRef.current?.(lastPresetRef.current);
          setFocusRoomOpen(true);
        }
      } else if (action === 'toggle_quiet') {
        const cur = settingsRef.current;
        const nextQuiet = cur.sound !== false;
        dispatch({
          type: 'UPDATE_SETTINGS',
          partial: {
            sound: !nextQuiet,
            ...(nextQuiet ? { ambient: { ...cur.ambient, playing: false } } : {}),
            miniClock: { ...cur.miniClock, calmMode: nextQuiet },
          },
        });
        const en = languageRef.current === 'en';
        pushToastRef.current(
          nextQuiet
            ? en
              ? 'Quiet mode ON'
              : 'Đã bật Chế độ Yên tĩnh'
            : en
              ? 'Quiet mode OFF'
              : 'Đã tắt Chế độ Yên tĩnh',
          COLUMN_MAP.backlog.hue
        );
      }
    });
    return () => {
      document.documentElement.classList.remove('is-desktop');
      unsub?.();
      unsubGlobal?.();
      unsubPower?.();
      unsubTrayFocus?.();
    };
  }, [isDesktop]);

  // Automatic rolling local JSON backups on Desktop (debounced 10s, initial after 2s)
  const autoBackupInitRef = useRef(false);
  useEffect(() => {
    if (!isDesktop || !window.desktop?.saveAutoBackup) return;
    const delay = autoBackupInitRef.current ? 10_000 : 2_000;
    autoBackupInitRef.current = true;
    const timer = window.setTimeout(() => {
      void window.desktop?.saveAutoBackup?.(todayKey, exportBackupJson(state));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isDesktop, state, todayKey]);

  useEffect(() => {
    if (!isDesktop) return;
    void window.desktop?.setLaunchAtStartup?.({
      enabled: state.settings.launchAtStartup,
      minimized: state.settings.launchMinimizedToTray,
    });
  }, [isDesktop, state.settings.launchAtStartup, state.settings.launchMinimizedToTray]);

  useEffect(() => {
    if (!isDesktop) return;
    window.desktop?.setCloseToTray(state.settings.closeToTray);
  }, [isDesktop, state.settings.closeToTray]);

  const dismissReward = useCallback(() => {
    if (rewardTimerRef.current !== null) {
      window.clearTimeout(rewardTimerRef.current);
      rewardTimerRef.current = null;
    }
    setRewardEvent(null);
  }, []);

  const showReward = useCallback(
    (payload: Omit<RewardEvent, 'id'>) => {
      if (rewardTimerRef.current !== null) {
        window.clearTimeout(rewardTimerRef.current);
      }
      const id = `reward-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setRewardEvent({ ...payload, id });
      rewardTimerRef.current = window.setTimeout(() => {
        setRewardEvent((cur) => (cur?.id === id ? null : cur));
        rewardTimerRef.current = null;
      }, payload.durationMs);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const t = toastTimersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, hue: number, action?: ToastMessage['action'], extra?: Pick<ToastMessage, 'title' | 'mood'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      // Same message again (e.g. cards returning one by one) replaces the old toast instead of stacking.
      setToasts((prev) => [...prev.filter((t) => t.text !== text).slice(-2), { id, text, hue, action, ...extra }]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, action ? (extra?.title ? 12000 : 9000) : 3400);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const toastTimers = toastTimersRef.current;
    const rewardTimer = rewardTimerRef;
    return () => {
      toastTimers.forEach((timer) => window.clearTimeout(timer));
      toastTimers.clear();
      if (rewardTimer.current !== null) {
        window.clearTimeout(rewardTimer.current);
      }
    };
  }, []);

  const sendOnceNotification = useCallback(
    (key: string, title: string, body: string) => {
      if (!state.settings.notifications) return;
      if (state.stats.notified[key] || sentGuardsRef.current.has(key)) return;
      if (activeView === 'settings') return;
      const currentNow = nowRef.current;
      if (lastTzChangeAtRef.current > 0 && currentNow - lastTzChangeAtRef.current < 5000) {
        return;
      }
      if (
        lastScheduledNotifAtRef.current > 0 &&
        currentNow - lastScheduledNotifAtRef.current < 10 * 60 * 1000
      ) {
        return;
      }
      sentGuardsRef.current.add(key);
      lastScheduledNotifAtRef.current = currentNow;
      dispatch({ type: 'MARK_NOTIFIED', key, today: todayKey });
      notify(
        {
          title,
          body,
          tag: key,
          targetView: 'board',
          silent: false,
          onlyWhenBackground: true,
        },
        true
      );
    },
    [state.settings.notifications, state.stats.notified, todayKey, activeView]
  );

  // Return due cards to "Hôm nay" / "Today" one-by-one staggered + grouped due notification
  const dueCards = useMemo(() => {
    return state.cards.filter(
      (c) => isRepetitionColumn(c.column) && c.dueAt !== undefined && c.dueAt <= todayKey
    );
  }, [state.cards, todayKey]);

  // Daily review cap: only the oldest-due cards that fit under today's cap return to Today.
  const duePlan = useMemo(() => {
    const reviewCardsInToday = state.cards.filter((c) => c.column === 'today' && c.isReview).length;
    return planDueReturns(
      dueCards,
      state.settings.dailyReviewCap,
      reviewCardsInToday,
      totalReviewsForDay(state.stats.reviewLog[todayKey])
    );
  }, [dueCards, state.cards, state.settings.dailyReviewCap, state.stats.reviewLog, todayKey]);

  const sendOnceRef = useRef(sendOnceNotification);
  const pushToastRef = useRef(pushToast);
  useLayoutEffect(() => {
    sendOnceRef.current = sendOnceNotification;
    pushToastRef.current = pushToast;
  });

  useEffect(() => {
    const returnable = duePlan.returnable;
    if (returnable.length === 0) return;

    const notifKey = `due:${todayKey}`;
    if (!sentGuardsRef.current.has(notifKey) && !state.stats.notified[notifKey]) {
      const curS = sRef.current;
      const byRound = new Map<number, { days: number; count: number }>();
      const titles: string[] = [];
      for (const c of returnable) {
        titles.push(c.title);
        const meta = COLUMN_MAP[c.column];
        if (meta.round && meta.days) {
          const cur = byRound.get(meta.round);
          if (cur) cur.count += 1;
          else byRound.set(meta.round, { days: meta.days, count: 1 });
        }
      }
      const roundParts = [...byRound.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([round, info]) => curS.notify.dueRoundPart(round, info.days, info.count));
      const shownTitles = titles.slice(0, 3).join(', ');
      const extraCount = titles.length - 3;
      const titleSummary =
        extraCount > 0 ? curS.notify.dueExtra(shownTitles, extraCount) : shownTitles;
      const notifyBody = `${roundParts.join(' · ')} — ${titleSummary}`;

      sendOnceRef.current(notifKey, curS.notify.dueTitle(returnable.length), notifyBody);
      // sendOnce skips its guard when notifications are off; guard here too so the toast shows once.
      sentGuardsRef.current.add(notifKey);
      pushToastRef.current(curS.toast.dueReturned(returnable.length), COLUMN_MAP.today.hue);
    }

    const firstId = returnable[0].id;
    const timer = window.setTimeout(() => {
      dispatch({ type: 'RETURN_DUE_CARD', cardId: firstId, today: todayKey });
    }, DUE_RETURN_STAGGER_MS + 40);

    return () => {
      window.clearTimeout(timer);
    };
  }, [duePlan, todayKey, state.stats.notified]);

  // Today counts & stats
  const todayCards = useMemo(
    () => state.cards.filter((c) => c.column === 'today'),
    [state.cards]
  );
  const todayReviewCount = useMemo(
    () => todayCards.filter((c) => c.isReview).length,
    [todayCards]
  );
  const todayNewCount = todayCards.length - todayReviewCount;
  const reviewedToday = totalReviewsForDay(state.stats.reviewLog[todayKey]);
  const liveFocusSec = liveFocusSeconds(state, now, todayKey);
  const streak = useMemo(() => calculateStreak(state, todayKey), [state, todayKey]);
  const appLogoState = useMemo(() => resolveAppLogoState(state, todayKey), [state, todayKey]);
  const appLogoStateRef = useRef(appLogoState);
  useEffect(() => {
    appLogoStateRef.current = appLogoState;
  }, [appLogoState]);
  useEffect(() => {
    const assetUrl = getAppLogoAssetUrl(appLogoState.mood);
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconLink) {
      iconLink.type = 'image/png';
      iconLink.href = assetUrl;
    }

    if (!window.desktop?.setAppLogoIcon) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 128, 128);
        window.desktop?.setAppLogoIcon?.(canvas.toDataURL('image/png'), appLogoState.tooltip);
      }
    };
    img.src = assetUrl;
    return () => {
      cancelled = true;
    };
  }, [appLogoState.mood, appLogoState.tooltip]);
  const richStatus=activeSession ? [activeSession.phase==='break' ? (language==='en'?'Break':'Nghỉ') : activeSession.status==='paused' ? (language==='en'?'Paused':'Tạm dừng') : 'Focus',
                      state.cards.find(c=>c.id===activeSession.taskId)?.title ?? state.plan.items.find(i=>i.id===activeSession.taskId)?.title,
                      formatCountdown(focusRemainingMs(activeSession,now))].filter(Boolean).join(' · ') : (language==='en'?'Ready to study':'Sẵn sàng học');
  // Personal numbers for Mochi's reminders (kept in a ref so they don't re-fire the reminder effect).
  const nudgeContextRef = useRef<MochiNudgeContext>({});
  const nudgeGoalLeftMin = Math.ceil((state.focus.goalMinutes * 60 - (state.focus.daily[todayKey] ?? 0)) / 60);
  const nudgeLeisureMin = Math.floor((state.leisure?.balanceSec ?? 0) / 60);
  // Declared before the reminder effect below, so it always sees fresh numbers.
  useEffect(() => {
    nudgeContextRef.current = {
      goalLeftMin: nudgeGoalLeftMin,
      leisureMin: nudgeLeisureMin,
      dueCount: todayCards.length,
      streakDays: streak,
    };
  }, [nudgeGoalLeftMin, nudgeLeisureMin, todayCards.length, streak]);
  const stage=isActiveDay(state,todayKey)?'saved':zonedParts.hour>=22?'red':zonedParts.hour>=20?'worried':zonedParts.hour>=15?'watch':'neutral';
  useEffect(()=>{
    window.desktop?.setStreakBrand?.(stage,streak);
    const key='collection-streak-'+todayKey+'-'+stage;
    if(exam || activeSession || !state.settings.notifications || ['saved','neutral'].includes(stage) ||
      state.stats.notified[key] || sentGuardsRef.current.has(key) || !window.desktop?.streakReminder) return;
    sentGuardsRef.current.add(key);
    dispatch({type:'MARK_NOTIFIED',key,today:todayKey});
    const copy = buildMochiStreakNotification({
      mood: appLogoState.mood,
      consecutiveFocusDays: appLogoState.consecutiveFocusDays,
      consecutiveMissedDays: appLogoState.consecutiveMissedDays,
      stage,
      language,
      seed: notificationSeed(todayKey, stage),
      context: nudgeContextRef.current,
    });
    window.desktop.streakReminder(stage, language, copy);
    // Window already in front: the OS toast may be missed, so Mochi also says it in the app,
    // with the one-tap action (same as clicking the Windows notification).
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && document.hasFocus()) {
      pushToastRef.current(
        copy.body,
        stage === 'red' ? 25 : 55,
        {
          label: language === 'en' ? 'Focus 5 min' : 'Focus 5 phút',
          run: () => {
            setFocusRoomOpen(true);
            dispatch({ type: 'FOCUS_START', preset: 'custom', now: Date.now(), quickFive: true });
          },
        },
        { title: copy.title, mood: copy.mood },
      );
    }
    if(stage==='red') speak('streak_warning');
  },[stage,streak,todayKey,exam,activeSession,state.settings.notifications,state.stats.notified,language,appLogoState.mood,appLogoState.consecutiveFocusDays,appLogoState.consecutiveMissedDays]);
  const priorChain=useRef(state.rewards?.chain ?? 0);
  useEffect(()=>{
    const chain=state.rewards?.chain ?? 0;
    if(chain>priorChain.current && chain>=2 && !exam) playCollectSound('chime',chain);
    priorChain.current=chain;
  },[state.rewards?.chain,exam]);
  const retention = useMemo(
    () => calculateRetentionRate(state.stats.reviewLog, todayKey, 30),
    [state.stats.reviewLog, todayKey]
  );
  const prioritySummary = useMemo(
    () => getPrioritySummary([...state.cards, ...state.plan.items]),
    [state.cards, state.plan.items]
  );

  const isFocusRunning = Boolean(
    activeSession && (activeSession.status === 'active' || activeSession.status === 'paused')
  );
  const isFocusActive = Boolean(
    activeSession && activeSession.status === 'active' && activeSession.phase === 'focus'
  );

  // A warning is stale once its focus session ended / was paused by something else, or when
  // strict warnings get switched off: hide it (derived) and drop the ref so the next alert starts fresh.
  const warningStale =
    focusWarning !== null &&
    (!activeSession ||
      activeSession.phase !== 'focus' ||
      (activeSession.status === 'paused' && !focusWarning.timerPaused) ||
      (activeSession.status !== 'active' && activeSession.status !== 'paused') ||
      !state.settings.strictFocusWarnings ||
      !state.settings.focusGuardEnabled);
  const visibleFocusWarning = warningStale ? null : focusWarning;
  useEffect(() => {
    if (!warningStale) return;
    focusWarningRef.current = null;
    stopVoice();
  }, [warningStale]);

  /** Pulls a backgrounded window to the front (Electron) and sends a native notification. */
  const surfaceWarningToUser = useCallback(
    (warning: ActiveFocusWarning) => {
      if (typeof document === 'undefined') return;
      const windowAway = document.visibilityState !== 'visible' || !document.hasFocus();
      if (!windowAway) return;
      const curS = sRef.current.focusWarning;
      const lang = languageRef.current === 'en' ? 'en' : 'vi';
      const duration = formatWarningDuration(
        warning.distractedSec + (Date.now() - warning.updatedAtMs) / 1000,
        lang
      );
      const kind = warning.kind;
      notify(
        {
          title:
            kind === 'phone'
              ? curS.titlePhone
              : kind === 'away'
                ? curS.titleAway
                : kind === 'looking_away'
                  ? curS.titleLooking
                  : curS.titleDrowsy,
          body:
            kind === 'phone'
              ? curS.bodyPhone(duration)
              : kind === 'away'
                ? curS.bodyAway(duration)
                : kind === 'looking_away'
                  ? curS.bodyLooking(duration)
                  : curS.bodyDrowsy(duration),
          tag: 'focus-guard-warning',
          targetView: 'focus',
          silent: false,
        },
        state.settings.notifications
      );
      if (window.desktop?.focusWindow) {
        void Promise.resolve(window.desktop.focusWindow()).catch(() => {});
      } else {
        try {
          window.focus();
        } catch {
          // Browsers may refuse to focus a background tab.
        }
      }
    },
    [state.settings.notifications]
  );

  /** Opens or escalates the blocking warning overlay (level 3+ also pauses the timer). */
  const raiseFocusWarning = useCallback(
    (kind: FocusWarningKind, alertCount: number, distractedSec: number) => {
      const level = getWarningLevel(alertCount);
      ensureAudio();
      playFocusNudge();
      speak(getWarningVoiceCategory(kind, level), {
        delayMs: 650,
        force: level >= 2,
        volumeBoost: level >= 2 ? WARNING_VOICE_BOOST : 1,
      });

      let next = mergeWarning(
        focusWarningRef.current,
        { kind, alertCount, distractedSec, nowMs: Date.now() },
        () => `warning-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      );
      if (
        shouldPauseTimer(getWarningLevel(next.alertCount)) &&
        !next.timerPaused &&
        activeSessionRef.current?.status === 'active'
      ) {
        dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current });
        next = { ...next, timerPaused: true };
      }
      focusWarningRef.current = next;
      setFocusWarning(next);
      surfaceWarningToUser(next);
    },
    [surfaceWarningToUser]
  );

  const handleWarningRepeat = useCallback(
    (repeatIndex: number, warning: ActiveFocusWarning) => {
      ensureAudio();
      playFocusNudge();
      if (repeatIndex % WARNING_VOICE_EVERY_N_REPEATS === 0) {
        speak('warning_strong', { force: true, volumeBoost: WARNING_VOICE_BOOST });
      }
      surfaceWarningToUser(warning);
    },
    [surfaceWarningToUser]
  );

  /** Urgent exit (offered after a delay): pauses the session, closes the warning, keeps a count. */
  const handleWarningEmergencyExit = useCallback(() => {
    if (!focusWarningRef.current) return;
    dispatch({ type: 'FOCUS_EMERGENCY_PAUSE', now: nowRef.current });
    focusWarningRef.current = null;
    setFocusWarning(null);
    stopVoice();
    pushToastRef.current(sRef.current.focusWarning.emergencyToast, COLUMN_MAP.today.hue);
  }, []);

  const handleWarningRecommit = useCallback(() => {
    const warning = focusWarningRef.current;
    if (!warning) return;
    if (warning.timerPaused && activeSessionRef.current?.status === 'paused') {
      dispatch({ type: 'FOCUS_RESUME', now: nowRef.current });
    }
    focusWarningRef.current = null;
    setFocusWarning(null);
    stopVoice();
    ensureAudio();
    playSoft();
    pushToastRef.current(sRef.current.focusWarning.resumedToast, COLUMN_MAP.today.hue);
  }, []);

  const handleFocusGuardAlert = useCallback(
    (alert: FocusGuardAlert) => {
      if (state.settings.strictFocusWarnings) {
        triggerIslandReactionRef.current?.(
          'shield_blocked',
          language === 'en'
            ? alert.reason === 'phone' ? 'Put your phone down!' : 'Eyes back on study!'
            : alert.reason === 'phone' ? 'Cầm điện thoại kìa!' : 'Mất tập trung rồi nè!',
          language === 'en' ? 'Camera Focus Guard caught you' : 'Camera AI vừa bắt quả tang nhé!',
          { durationMs: 4200, forceShow: true, cta: { label: language === 'en' ? 'Focus' : 'Về Focus', action: 'open_focus' } }
        );
        raiseFocusWarning(alert.reason, alert.alertCount, alert.distractedSec);
        return;
      }
      ensureAudio();
      playFocusNudge();
      speak(REASON_VOICE[alert.reason], { delayMs: 650 });
      const curS = sRef.current;
      const secs = Math.max(1, Math.round(alert.distractedSec));
      const title =
        alert.reason === 'phone'
          ? curS.reward.nudgePhoneTitle
          : alert.reason === 'away'
            ? curS.reward.nudgeAwayTitle
            : curS.reward.nudgeLookingTitle;
      const body =
        alert.reason === 'phone'
          ? curS.reward.nudgePhoneSub(secs)
          : alert.reason === 'away'
            ? curS.reward.nudgeAwaySub(secs)
            : curS.reward.nudgeLookingSub(secs);
      const badge =
        alert.reason === 'phone'
          ? curS.focus.guardDistractedPhone
          : alert.reason === 'away'
            ? curS.focus.guardDistractedAway
            : curS.focus.guardDistractedLooking;

      triggerIslandReactionRef.current?.('shield_blocked', title, body, {
        durationMs: 4200,
        forceShow: true,
        cta: { label: language === 'en' ? 'Focus' : 'Về Focus', action: 'open_focus' },
      });

      showReward({
        kind: 'focus-nudge',
        title,
        badge,
        subtitle: body,
        hue: COLUMN_MAP.today.hue,
        durationMs: 6000,
      });
      notify(
        {
          title,
          body,
          tag: 'focus-guard-nudge',
          targetView: 'focus',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
    },
    [state.settings.notifications, state.settings.strictFocusWarnings, language, raiseFocusWarning, showReward]
  );

  const handleFocusGuardAutoPause = useCallback(
    (_event: FocusGuardAutoPauseEvent) => {
      dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current, automatic:true });
      ensureAudio();
      playSoft();
      speak('auto_pause', { delayMs: 500, force: true });
      const curS = sRef.current;
      showReward({
        kind: 'focus-nudge',
        title: curS.reward.autoPauseTitle,
        badge: curS.reward.autoPauseBadge,
        subtitle: curS.reward.autoPauseSub,
        hue: COLUMN_MAP.today.hue,
        durationMs: 6500,
      });
      notify(
        {
          title: curS.notify.autoPauseTitle,
          body: curS.notify.autoPauseBody,
          tag: 'focus-guard-nudge',
          targetView: 'focus',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
    },
    [state.settings.notifications, showReward]
  );

  const handleDrowsy = useCallback(
    (alert: DrowsinessAlert) => {
      if (state.settings.strictFocusWarnings) {
        triggerIslandReactionRef.current?.(
          'shield_blocked',
          language === 'en' ? 'Feeling drowsy?' : 'Buồn ngủ rồi kìa!',
          language === 'en' ? 'Take a breath and refocus' : 'Tỉnh táo lại hoặc nghỉ giải lao chút nhé!',
          { durationMs: 4200, forceShow: true, cta: { label: language === 'en' ? 'Focus' : 'Về Focus', action: 'open_focus' } }
        );
        raiseFocusWarning('drowsy', alert.alertCount, alert.drowsySec);
        return;
      }
      ensureAudio();
      playSoft();
      speak('drowsy', { delayMs: 450 });
      const curS = sRef.current;
      showReward({
        kind: 'focus-nudge',
        title: curS.reward.drowsyTitle,
        badge: curS.reward.drowsyBadge,
        subtitle: curS.reward.drowsySub,
        hue: 75,
        durationMs: 7000,
      });
      notify(
        {
          title: curS.notify.drowsyTitle,
          body: curS.notify.drowsyBody,
          tag: 'focus-guard-drowsy',
          targetView: 'focus',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
    },
    [state.settings.notifications, state.settings.strictFocusWarnings, language, raiseFocusWarning, showReward]
  );

  const handlePostureAlert = useCallback(
    (alert: PostureAlert) => {
      ensureAudio();
      playSoft();
      speak('posture', { delayMs: 400 });
      const copy = getPostureCopy(alert.kind, alert.durationSec, languageRef.current);
      showReward({
        kind: 'posture',
        title: copy.title,
        badge: copy.badge,
        subtitle: copy.body,
        hue: 185,
        durationMs: 6000,
      });
      notify(
        {
          title: copy.title,
          body: copy.body,
          tag: 'focus-guard-posture',
          targetView: 'focus',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
    },
    [state.settings.notifications, showReward]
  );

  const flashGesture = useCallback((action: GestureAction, label: string) => {
    if (gestureFlashTimerRef.current !== null) window.clearTimeout(gestureFlashTimerRef.current);
    setGestureFlash({ id: `g-${Date.now()}`, action, label });
    gestureFlashTimerRef.current = window.setTimeout(() => {
      setGestureFlash(null);
      gestureFlashTimerRef.current = null;
    }, 1400);
  }, []);

  const currentNavViewRef = useRef<NavView>('board');
  const activeSessionRef = useRef<ReturnType<typeof getActiveFocusSession>>(null);
  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  const getSessionQualityRef = useRef<() => FocusSessionQuality>(() => ({
    score: 100,
    focusedSec: 0,
    totalSec: 0,
    phoneAlerts: 0,
    lookingAwayAlerts: 0,
    awayAlerts: 0,
    drowsyAlerts: 0,
    postureAlerts: 0,
  }));

  const handleGesture = useCallback(
    (action: GestureAction) => {
      ensureAudio();
      const curS = sRef.current;
      if (action === 'exit') {
        const session = activeSessionRef.current;
        if (session) {
          dispatch({
            type: 'FOCUS_STOP',
            now: nowRef.current,
            today: todayKey,
            quality: measuredQualityOrUndefined(getSessionQualityRef.current()),
          });
          playSoft();
          speak('gesture_exit', { force: true, delayMs: 250 });
        } else {
          playPop();
        }
        setFocusRoomOpen(false);
        flashGesture('exit', curS.gesture.actionCloseFocus);
        return;
      }
      const cur = currentNavViewRef.current;
      const idx = NAV_ORDER.indexOf(cur);
      const nextIdx =
        action === 'back'
          ? (idx - 1 + NAV_ORDER.length) % NAV_ORDER.length
          : (idx + 1) % NAV_ORDER.length;
      const target = NAV_ORDER[nextIdx];
      playPop();
      if (target === 'focus') {
        setFocusRoomOpen(true);
      } else {
        setFocusRoomOpen(false);
        setActiveView(target);
      }
      const dirLabel = action === 'back' ? curS.gesture.actionBack : curS.gesture.actionForward;
      flashGesture(action, `${dirLabel} · ${curS.nav[target]}`);
    },
    [todayKey, flashGesture]
  );

  const gesturesActive =
    state.settings.gestureControlEnabled && pageVisible && (focusRoomOpen || isFocusActive);

  const immersiveSessionId =
    activeSession &&
    activeSession.phase === 'focus' &&
    (activeSession.status === 'active' || activeSession.status === 'paused')
      ? activeSession.id
      : null;
  const { immersive, exitImmersive, reenterImmersive } = useImmersiveFocus({
    enabled: state.settings.focusFullscreen,
    focusRoomOpen,
    sessionId: immersiveSessionId,
  });
  const reenterImmersiveRef = useRef(reenterImmersive);
  useLayoutEffect(() => {
    reenterImmersiveRef.current = reenterImmersive;
  });

  const resolvedGuardRules = useMemo(
    () => resolveFocusGuardRules(state.settings),
    [state.settings]
  );

  const focusGuardState = useFocusGuard({
    // Keep the camera watching while a level 3 warning has paused the timer, so recommit can be verified.
    isFocusActive: isFocusActive || Boolean(visibleFocusWarning?.timerPaused),
    enabled: state.settings.focusGuardEnabled,
    thresholdSec: state.settings.focusGuardThresholdSec,
    phoneThresholdSec: state.settings.phoneThresholdSec ?? 15,
    phoneDetectionEnabled: resolvedGuardRules.phoneDetectionEnabled,
    awayDetectionEnabled: resolvedGuardRules.awayDetectionEnabled,
    lookingAwayEnabled: resolvedGuardRules.lookingAwayEnabled,
    headDownMonitoringEnabled: resolvedGuardRules.headDownMonitoringEnabled,
    drowsinessEnabled: resolvedGuardRules.drowsinessEnabled,
    postureGuardEnabled: resolvedGuardRules.postureGuardEnabled,
    yawLimitDeg: resolvedGuardRules.yawLimitDeg,
    eyeLookSideLimit: resolvedGuardRules.eyeLookSideLimit,
    recoveryHoldSec: resolvedGuardRules.recoveryHoldSec,
    postureThresholdSec: state.settings.postureThresholdSec,
    sessionId: activeSession?.id,
    gesturesActive,
    gestureSwapHands: state.settings.gestureSwapHands,
    language,
    onAlert: handleFocusGuardAlert,
    onAutoPause: handleFocusGuardAutoPause,
    onDrowsy: handleDrowsy,
    onPostureAlert: handlePostureAlert,
    onGesture: handleGesture,
    registerDebug: true,
  });

  useLayoutEffect(() => {
    getSessionQualityRef.current = focusGuardState.getSessionQuality;
  });

  const miniGuardStatus: 'off' | 'watching' | 'distracted' =
    !state.settings.focusGuardEnabled
      ? 'off'
      : focusGuardState.status === 'distracted' ||
          focusGuardState.drowsy ||
          Boolean(state.settings.postureGuardEnabled && focusGuardState.postureIssue)
        ? 'distracted'
        : focusGuardState.status === 'watching'
          ? 'watching'
          : 'off';

  // Keep native always-on-top Windows Dynamic Island synced (always available on minimize, even when Focus is idle).
  const [islandMusic, setIslandMusic] = useState<DynamicIslandMusicState>({
    active: false,
    playing: false,
    title: '',
    artist: '',
    thumbnail: '',
    lyric: '',
    nextLyric: '',
    lyricMode: 'instrumental',
  });
  const activeMusicTrackKey = useMemo(() => {
    const parsed = parseMusicUrl(state.settings.youtubeUrl || '');
    if (parsed?.videoId) return parsed.videoId;
    if (parsed?.spotify) return `sp:${parsed.spotify.id}`;
    return '';
  }, [state.settings.youtubeUrl]);

  // Keep playback telemetry anchor synchronized with active/playing state and track switches.
  // Note: useFocusMusicLyrics (FocusRoom) is the single authoritative emitter for islandMusic.
  useEffect(() => {
    if (!islandMusic.active) {
      resetPlaybackTelemetry('', false);
      return;
    }
    syncPlaybackTelemetryState(islandMusic.playing, activeMusicTrackKey || undefined);
  }, [islandMusic.active, islandMusic.playing, activeMusicTrackKey]);
  const [windowDistractionAlert, setWindowDistractionAlert] = useState('');
  const [windowDistractionDomain, setWindowDistractionDomain] = useState('');
  const [windowDistractionLevel, setWindowDistractionLevel] = useState<1 | 2 | 3>(1);
  const [windowDistractionAllow, setWindowDistractionAllow] = useState<{ kind: 'app' | 'site'; value: string } | null>(null);
  const [windowDistractionSince, setWindowDistractionSince] = useState(0);
  const [windowDistractionCountdownSec, setWindowDistractionCountdownSec] = useState(0);
  const snoozedDistractionsRef = useRef<Map<string, number>>(new Map());
  const [focusShieldEvent, setFocusShieldEvent] = useState<FocusShieldEvent | null>(null);
  const blockedSessionCountRef = useRef(0);
  const halfwayReactedForRef = useRef<string | null>(null);
  const lastMinuteReactedForRef = useRef<string | null>(null);
  const pausedReminderForRef = useRef<string | null>(null);
  const pausedSinceRef = useRef<number | null>(null);
  const handleFocusStartRef = useRef<((preset: FocusPresetKey, taskId?: string) => void) | null>(null);
  const lastPresetRef = useRef<FocusPresetKey>(state.settings.focusPreset);
  useEffect(() => {
    lastPresetRef.current = state.settings.focusPreset;
  }, [state.settings.focusPreset]);
  const [islandReaction, setIslandReaction] = useState<{
    id: string;
    kind: IslandReactionKind;
    title: string;
    subtitle?: string;
    durationMs?: number;
    forceShow?: boolean;
    cta?: IslandReactionCta;
    secondaryCta?: IslandReactionCta;
  } | null>(null);
  const reactionClearTimerRef = useRef<number | null>(null);
  const windowGuardDwellRef = useRef<{
    label: string;
    domain: string;
    reason: string;
    hwnd: number;
    isBrowser: boolean;
    allowSuggestion?: { kind: 'app' | 'site'; value: string };
    since: number;
    lastNotified: number;
    level1Sent: boolean;
    enforced: boolean;
  } | null>(null);
  const isFocusRunningForWindowGuard = Boolean(
    activeSession && activeSession.status === 'active' && activeSession.phase === 'focus' && !exam
  );
  const windowGuardShouldRun = isDesktop && isFocusRunningForWindowGuard && state.settings.windowGuardEnabled !== false;

  const miniPrefs = useMemo(() => resolveMiniClockPrefs(state.settings.miniClock), [state.settings.miniClock]);

  const triggerIslandReaction = useCallback(
    (
      kind: IslandReactionKind,
      title: string,
      subtitle?: string,
      opts?: {
        durationMs?: number;
        forceShow?: boolean;
        cta?: IslandReactionCta;
        secondaryCta?: IslandReactionCta;
        forcePreview?: boolean;
      }
    ) => {
      if (exam || miniPrefs.reactionsEnabled === false) return;
      if (
        !opts?.forcePreview &&
        miniPrefs.reactionStyle === 'milestones' &&
        kind !== 'focus_complete' &&
        kind !== 'shield_blocked' &&
        kind !== 'streak_up' &&
        kind !== 'break_done'
      ) {
        return;
      }
      const durationMs = opts?.durationMs ?? 3800;
      if (reactionClearTimerRef.current !== null) {
        window.clearTimeout(reactionClearTimerRef.current);
      }
      setIslandReaction({
        id: `${kind}-${Date.now()}`,
        kind,
        title,
        subtitle,
        durationMs,
        forceShow: Boolean(opts?.forceShow),
        cta: opts?.cta,
        secondaryCta: opts?.secondaryCta,
      });
      reactionClearTimerRef.current = window.setTimeout(() => {
        reactionClearTimerRef.current = null;
        setIslandReaction(null);
      }, durationMs + 400);
    },
    [exam, miniPrefs.reactionsEnabled, miniPrefs.reactionStyle]
  );
  const triggerIslandReactionRef = useRef(triggerIslandReaction);
  useLayoutEffect(() => {
    triggerIslandReactionRef.current = triggerIslandReaction;
  }, [triggerIslandReaction]);

  useEffect(() => {
    window.desktop?.setWindowGuard?.(windowGuardShouldRun);
    if (!windowGuardShouldRun) {
      windowGuardDwellRef.current = null;
      queueMicrotask(() => {
        setWindowDistractionAlert('');
        setWindowDistractionDomain('');
        setWindowDistractionLevel(1);
        setWindowDistractionAllow(null);
        setWindowDistractionSince(0);
        setWindowDistractionCountdownSec(0);
      });
    }
  }, [windowGuardShouldRun]);

  useEffect(() => {
    if (!windowGuardShouldRun || !window.desktop?.onActiveWindow) return;
    const mode = state.settings.windowGuardMode ?? 'nudge';
    const graceSec = Math.max(2, Math.min(30, state.settings.windowGuardGraceSec ?? 5));
    const graceMs = graceSec * 1000;
    const customKws = parseDistractionKeywords(state.settings.windowGuardKeywords);
    const guardCfg = {
      mode,
      allowedApps: state.settings.windowGuardAllowedApps ?? [...DEFAULT_ALLOWED_APPS],
      allowedSites: state.settings.windowGuardAllowedSites ?? [...DEFAULT_ALLOWED_SITES],
      blockedSites: state.settings.windowGuardBlockedSites ?? [],
      enabledCategories: state.settings.windowGuardCategories ?? [...ALL_DISTRACTION_CATEGORIES],
      allowYoutubeStudy: state.settings.windowGuardAllowYoutubeStudy !== false,
      smartYoutubeFilter: state.settings.windowGuardSmartYoutube !== false,
      customKeywords: customKws,
      lang: language,
    };

    const clearAlertState = () => {
      windowGuardDwellRef.current = null;
      setWindowDistractionAlert('');
      setWindowDistractionDomain('');
      setWindowDistractionLevel(1);
      setWindowDistractionAllow(null);
      setWindowDistractionSince(0);
      setWindowDistractionCountdownSec(0);
    };

    const unsub = window.desktop.onActiveWindow((info) => {
      const decision = evaluateWindowGuard(
        { proc: info.proc, title: info.title, url: info.url || '' },
        guardCfg
      );
      if (!decision.blocked) {
        clearAlertState();
        return;
      }
      const nowMs = Date.now();
      const snoozeKey = (decision.allowSuggestion?.value || decision.label).toLowerCase();
      const snoozedUntil = snoozedDistractionsRef.current.get(snoozeKey) ?? 0;
      if (nowMs < snoozedUntil) {
        clearAlertState();
        return;
      }
      const cur = windowGuardDwellRef.current;
      const hwnd = typeof info.hwnd === 'number' && info.hwnd > 0 ? info.hwnd : 0;
      const domain = decision.matchedUrl || decision.allowSuggestion?.value || '';
      if (!cur || cur.label !== decision.label || cur.hwnd !== hwnd || cur.domain !== domain) {
        windowGuardDwellRef.current = {
          label: decision.label,
          domain,
          reason: decision.reason,
          hwnd,
          isBrowser: isBrowserProcess(info.proc),
          allowSuggestion: decision.allowSuggestion,
          since: nowMs,
          lastNotified: 0,
          level1Sent: false,
          enforced: false,
        };
        if (decision.action === 'hard_block') {
          setWindowDistractionAlert(decision.label);
          setWindowDistractionDomain(domain);
          setWindowDistractionLevel(1);
          setWindowDistractionAllow(decision.allowSuggestion ?? null);
          setWindowDistractionSince(nowMs);
          setWindowDistractionCountdownSec(graceSec);
        }
      }
    });

    const poll = window.setInterval(() => {
      const cur = windowGuardDwellRef.current;
      if (!cur) return;
      const nowMs = Date.now();
      const elapsedMs = nowMs - cur.since;

      if (mode !== 'nudge') {
        if (!cur.enforced) {
          const remSec = Math.max(0, Math.ceil((graceMs - elapsedMs) / 1000));
          setWindowDistractionCountdownSec(remSec);
          setWindowDistractionLevel(remSec <= 3 ? 2 : 1);
          if (elapsedMs >= graceMs) {
            cur.enforced = true;
            setWindowDistractionLevel(3);
            setWindowDistractionCountdownSec(0);
            if (state.settings.sound) playFocusNudge();
            blockedSessionCountRef.current += 1;
            const count = blockedSessionCountRef.current;
            if (cur.hwnd > 0 && window.desktop?.enforceDistractionBlock) {
              void window.desktop
                .enforceDistractionBlock({
                  hwnd: cur.hwnd,
                  label: cur.label,
                  bringLockInToFront: true,
                  closeTab: Boolean(state.settings.windowGuardCloseTab),
                  isBrowser: cur.isBrowser,
                })
                .catch(() => {});
            }
            setFocusShieldEvent({
              id: `shield-${nowMs}`,
              label: cur.label,
              reason: cur.reason,
              blockedCount: count,
              allowSuggestion: cur.allowSuggestion,
            });
            triggerIslandReaction(
              'shield_blocked',
              language === 'en' ? `Blocked ${cur.label}!` : `Đã chặn ${cur.label}!`,
              language === 'en'
                ? 'Shield protected your focus · Streak safe'
                : 'Lá chắn đã xử lý tab xao nhãng · Giữ chuỗi an toàn',
              { durationMs: 4200, forceShow: true }
            );
          }
        }
        return;
      }

      // Level 1: Quick notice after 1s on distracting URL/app
      if (elapsedMs >= 1000 && !cur.level1Sent) {
        cur.level1Sent = true;
        setWindowDistractionAlert(cur.label);
        setWindowDistractionDomain(cur.domain);
        setWindowDistractionLevel(1);
        setWindowDistractionAllow(cur.allowSuggestion ?? null);
        setWindowDistractionSince(cur.since);
        if (state.settings.sound) playFocusNudge();
      }

      // Level 2: Urgent escalated reminder at 12s, repeating every 15s
      if (elapsedMs >= 12_000 && (cur.lastNotified === 0 || nowMs - cur.lastNotified >= 15_000)) {
        cur.lastNotified = nowMs;
        setWindowDistractionAlert(cur.label);
        setWindowDistractionDomain(cur.domain);
        setWindowDistractionLevel(2);
        setWindowDistractionAllow(cur.allowSuggestion ?? null);
        setWindowDistractionSince(cur.since);
        if (state.settings.sound) playFocusNudge();
        triggerIslandReaction(
          'shield_blocked',
          language === 'en' ? `Caught ${cur.label}!` : `Phát hiện ${cur.label}!`,
          language === 'en'
            ? 'Focus active · Come back to LockIn!'
            : 'Đang trong giờ Focus · Quay lại học thôi!',
          { durationMs: 4200, forceShow: true }
        );
        pushToast(
          language === 'en'
            ? `Whoa! "${cur.label}" is distracting — come back to LockIn!`
            : `Ê khoan! Đang mở ${cur.label} kìa — quay lại học thôi!`,
          15,
          undefined,
          { title: 'Mochi Window Guard', mood: 'miss-5' }
        );
      }
    }, 500);

    return () => {
      unsub();
      window.clearInterval(poll);
    };
  }, [
    windowGuardShouldRun,
    state.settings.windowGuardMode,
    state.settings.windowGuardGraceSec,
    state.settings.windowGuardAllowedApps,
    state.settings.windowGuardAllowedSites,
    state.settings.windowGuardBlockedSites,
    state.settings.windowGuardCategories,
    state.settings.windowGuardAllowYoutubeStudy,
    state.settings.windowGuardSmartYoutube,
    state.settings.windowGuardCloseTab,
    state.settings.windowGuardKeywords,
    state.settings.sound,
    language,
    pushToast,
    triggerIslandReaction,
  ]);
  const musicActionRef = useRef<
    ((action: 'music-toggle' | 'music-next' | 'music-prev' | { action: 'music-sync-playing'; playing: boolean }) => void) | null
  >(null);
  const miniAvatarSentRef = useRef<string | null | undefined>(undefined);
  const miniBgSentRef = useRef<string | null | undefined>(undefined);
  const miniStatusSeed = Math.floor(now / 45_000);
  const glassSettings = state.settings.glass;
  const miniClockTick = activeSession && activeSession.status === 'active' ? now : 0;
  useEffect(() => {
    const setTaskbarProgress =
      (window as unknown as {
        lockinDesktop?: { setTaskbarProgress?: (p: number, m?: 'none' | 'normal' | 'indeterminate' | 'error' | 'paused') => void };
      }).lockinDesktop?.setTaskbarProgress ??
      (window.desktop as unknown as {
        setTaskbarProgress?: (p: number, m?: 'none' | 'normal' | 'indeterminate' | 'error' | 'paused') => void;
      })?.setTaskbarProgress;
    if (!setTaskbarProgress) return;
    if (!activeSession || activeSession.status === 'break-offer') {
      setTaskbarProgress(-1, 'none');
      return;
    }
    const isBreakPhase = activeSession.phase === 'break';
    const totalMs = (isBreakPhase ? activeSession.breakMinutes : activeSession.focusMinutes) * 60_000;
    const remMs = focusRemainingMs(activeSession, miniClockTick || nowRef.current);
    const progress = Math.max(0, Math.min(1, (totalMs - remMs) / Math.max(1, totalMs)));
    setTaskbarProgress(progress, activeSession.status === 'paused' ? 'paused' : 'normal');
  }, [activeSession, miniClockTick]);
  useEffect(() => {
    const updateMiniClock = window.desktop?.updateMiniClock;
    if (!updateMiniClock) return;
    const isSessionRunning = Boolean(
      activeSession && (activeSession.status === 'active' || activeSession.status === 'paused')
    );
    const isBreakPhase = Boolean(activeSession && activeSession.phase === 'break');
    const totalMs = isSessionRunning && activeSession
      ? (isBreakPhase ? activeSession.breakMinutes : activeSession.focusMinutes) * 60_000
      : 25 * 60_000;
    const remMs = isSessionRunning && activeSession ? focusRemainingMs(activeSession, miniClockTick || nowRef.current) : 0;
    const progress = isSessionRunning
      ? Math.max(0, Math.min(1, (totalMs - remMs) / Math.max(1, totalMs)))
      : 1;
    const status =
      activeSession?.status === 'break-offer'
        ? 'break-offer'
        : activeSession?.status === 'paused'
          ? 'paused'
          : 'active';
    const profileName = state.settings.profileName?.trim() ?? '';
    const avatar = state.settings.profileAvatar || null;
    const avatarChanged = miniAvatarSentRef.current !== avatar;
    miniAvatarSentRef.current = avatar;
    const islandBg = miniPrefs.bgImage || null;
    const islandBgChanged = miniBgSentRef.current !== islandBg;
    miniBgSentRef.current = islandBg;
    const activeTaskTitle = activeSession?.taskId
      ? (state.plan.items.find((i) => i.id === activeSession.taskId)?.title ?? '')
      : '';
    updateMiniClock({
      active: isSessionRunning,
      timeText: isSessionRunning ? formatCountdown(remMs) : 'LockIn',
      progress,
      phase: isBreakPhase ? 'break' : 'focus',
      status,
      pet: state.settings.focusPetEnabled && !exam,
      guard: miniGuardStatus,
      lang: language,
      statusText: isSessionRunning
        ? miniClockStatusLine({
            prefs: miniPrefs,
            name: profileName,
            phase: isBreakPhase ? 'break' : 'focus',
            status,
            lang: language,
            seed: miniStatusSeed,
          })
        : language === 'en'
          ? 'Ready to study'
          : 'Sẵn sàng học',
      showAvatar: miniPrefs.showAvatar,
      ...(avatarChanged ? { avatar } : {}),
      initials: profileName ? profileName.split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase() : '',
      theme: resolvedTheme,
      glass: {
        transparency: glassSettings.transparency,
        tint: glassSettings.tintStrength,
        border: glassSettings.borderVisibility,
        highlights: glassSettings.highlights,
      },
      music: islandMusic,
      island: {
        style: miniPrefs.style,
        layout: miniPrefs.layout,
        anchor: miniPrefs.anchor,
        reactionsEnabled: miniPrefs.reactionsEnabled,
        reactionStyle: miniPrefs.reactionStyle,
        reactionFrequency: miniPrefs.reactionFrequency,
        reactionCompactSecondary: miniPrefs.reactionCompactSecondary,
        ledMode: miniPrefs.ledMode,
        ledSpeed: miniPrefs.ledSpeed,
        ledGlow: miniPrefs.ledGlow,
        size: miniPrefs.size,
        accent: miniPrefs.accent,
        transparency: miniPrefs.transparency,
        bgPreset: miniPrefs.bgPreset,
        ...(islandBgChanged ? { bgImage: islandBg } : {}),
        bgTransparent: miniPrefs.bgTransparent,
        hideInScreenshots: miniPrefs.hideInScreenshots,
        showCompactLyrics: miniPrefs.showCompactLyrics,
        showWaveform: miniPrefs.showWaveform,
        hoverExpand: miniPrefs.hoverExpand,
        hoverDelay: miniPrefs.hoverDelay,
        alwaysOnMinimize: miniPrefs.alwaysOnMinimize,
        visibilityMode: miniPrefs.visibilityMode,
        hideOnFullscreen: miniPrefs.hideOnFullscreen,
        calmMode: miniPrefs.calmMode,
        smartGhost: miniPrefs.smartGhost,
      },
      distractionAlert: windowDistractionAlert,
      distractionDomain: windowDistractionDomain,
      distractionLevel: windowDistractionLevel,
      distractionCanAllow: Boolean(windowDistractionAllow?.value && !state.settings.windowGuardLockDuringFocus),
      distractionAllowValue: windowDistractionAllow?.value || '',
      distractionAllowKind: windowDistractionAllow?.kind || 'site',
      distractionSince: windowDistractionSince,
      distractionCountdownSec: windowDistractionCountdownSec,
      reaction: islandReaction,
      goal: activeTaskTitle,
      examMode: exam,
    } as Parameters<typeof updateMiniClock>[0]);
  }, [activeSession, miniClockTick, miniGuardStatus, language, exam, state.settings.focusPetEnabled,
    state.settings.profileName, state.settings.profileAvatar, state.settings.windowGuardLockDuringFocus, state.plan.items, miniPrefs, miniStatusSeed, resolvedTheme, glassSettings, islandMusic, windowDistractionAlert, windowDistractionDomain, windowDistractionLevel, windowDistractionAllow, windowDistractionSince, windowDistractionCountdownSec, islandReaction]);

  useEffect(() => {
    const onMiniAction = window.desktop?.onMiniClockAction;
    if (!onMiniAction) return;
    return onMiniAction((action) => {
      if (action === 'restore-fullscreen') {
        setFocusRoomOpen(true);
        reenterImmersiveRef.current();
        return;
      }
      if (action && typeof action === 'object' && action.action === 'music-sync-playing') {
        musicActionRef.current?.(action);
        return;
      }
      if (action === 'music-toggle' || action === 'music-next' || action === 'music-prev') {
        musicActionRef.current?.(action);
        return;
      }
      if (action && typeof action === 'object' && action.action === 'reaction-action') {
        const ra = action.reactionAction;
        const sess = activeSessionRef.current;
        if (ra === 'start_break') {
          if (sess && (sess.status === 'break-offer' || sess.phase === 'focus')) {
            dispatch({ type: 'FOCUS_START_BREAK', now: nowRef.current });
          }
        } else if (ra === 'start_next_focus') {
          handleFocusStartRef.current?.(lastPresetRef.current || '25/5');
        } else if (ra === 'resume_focus') {
          if (sess && sess.status === 'paused') {
            dispatch({ type: 'FOCUS_RESUME', now: nowRef.current });
          }
        } else if (ra === 'open_focus') {
          setFocusRoomOpen(true);
        }
        return;
      }
      if (action && typeof action === 'object' && action.action === 'distraction-action') {
        const key = (action.target || windowGuardDwellRef.current?.label || '').trim().toLowerCase();
        if (action.kind === 'snooze' && key) {
          snoozedDistractionsRef.current.set(key, Date.now() + 180_000);
        } else if (action.kind === 'allow' && action.target && !settingsRef.current.windowGuardLockDuringFocus) {
          if (action.targetKind === 'app') {
            const cleanApp = normalizeAppEntry(action.target);
            if (cleanApp) {
              const prevApps = settingsRef.current.windowGuardAllowedApps ?? [...DEFAULT_ALLOWED_APPS];
              if (!prevApps.includes(cleanApp)) {
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  partial: { windowGuardAllowedApps: [...prevApps, cleanApp] },
                });
              }
            }
          } else {
            const cleanSite = normalizeSiteEntry(action.target);
            if (cleanSite) {
              const prevSites = settingsRef.current.windowGuardAllowedSites ?? [...DEFAULT_ALLOWED_SITES];
              if (!prevSites.includes(cleanSite)) {
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  partial: { windowGuardAllowedSites: [...prevSites, cleanSite] },
                });
              }
            }
          }
        }
        windowGuardDwellRef.current = null;
        setWindowDistractionAlert('');
        setWindowDistractionDomain('');
        setWindowDistractionLevel(1);
        setWindowDistractionAllow(null);
        setWindowDistractionSince(0);
        setWindowDistractionCountdownSec(0);
        return;
      }
      if (action !== 'toggle-pause') return;
      const sess = activeSessionRef.current;
      if (!sess) return;
      if (sess.status === 'active') {
        dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current });
      } else if (sess.status === 'paused') {
        dispatch({ type: 'FOCUS_RESUME', now: nowRef.current });
      }
    });
  }, []);

  useEffect(() => {
    const onQuickNote = window.desktop?.onMiniClockQuickNote;
    if (!onQuickNote) return;
    return onQuickNote((payload) => {
      const rawText = typeof payload === 'string' ? payload : payload?.text ?? '';
      const target = typeof payload === 'object' && payload?.target === 'memory' ? 'memory' : 'plan';
      const clean = rawText.trim();
      if (!clean) return;
      if (target === 'memory') {
        const sepMatch = clean.match(/^(.+?)\s+(?:—|–|-|:|\|)\s+(.+)$/u);
        const title = sepMatch ? sepMatch[1].trim() : clean;
        const note = sepMatch ? sepMatch[2].trim() : undefined;
        dispatch({
          type: 'ADD_CARD',
          title,
          note,
          tag: 'Quick Note',
          column: 'today',
          today: todayKey,
        });
        pushToast(
          language === 'en' ? `Saved to Memory: "${title}"` : `Đã lưu vào Ghi nhớ: "${title}"`,
          150
        );
        return;
      }
      dispatch({
        type: 'PLAN_ADD',
        title: clean,
        tag: 'Quick Note',
        priority: 'high',
        status: 'ready',
        today: todayKey,
      });
      pushToast(
        language === 'en' ? `Saved to Plan: "${clean}"` : `Đã lưu vào Plan: "${clean}"`,
        150
      );
    });
  }, [todayKey, language, pushToast]);

  useEffect(() => {
    const updateShortcuts = window.desktop?.updateGlobalShortcuts;
    if (!updateShortcuts) return;
    const cfg = state.settings.globalShortcuts ?? {
      enabled: true,
      toggleFocus: 'CommandOrControl+Alt+P',
      toggleIsland: 'CommandOrControl+Alt+I',
      quickNote: 'CommandOrControl+Alt+N',
    };
    void updateShortcuts(cfg).catch(() => {});
  }, [state.settings.globalShortcuts]);

  // Morning & evening notification scheduler
  useEffect(() => {
    if (!state.settings.notifications) return;

    const morningCutoff = state.settings.eveningReminder
      ? state.settings.eveningReminderTime
      : '18:00';

    if (
      currentHm >= state.settings.reminderTime &&
      currentHm < morningCutoff &&
      todayCards.length > 0 &&
      dueCards.length === 0
    ) {
      const body =
        todayReviewCount > 0
          ? s.notify.morningBodyBoth(todayReviewCount, todayNewCount)
          : s.notify.morningBodyNew(todayNewCount);
      sendOnceNotification(`reminder:${todayKey}`, s.notify.morningTitle, body);
    }

    if (
      state.settings.eveningReminder &&
      currentHm >= state.settings.eveningReminderTime &&
      todayReviewCount > 0
    ) {
      sendOnceNotification(
        `evening:${todayKey}`,
        s.notify.eveningTitle,
        s.notify.eveningBody(todayReviewCount, streak)
      );
    }
  }, [
    state.settings.notifications,
    state.settings.reminderTime,
    state.settings.eveningReminder,
    state.settings.eveningReminderTime,
    currentHm,
    todayKey,
    todayCards.length,
    todayReviewCount,
    todayNewCount,
    dueCards.length,
    streak,
    s,
    sendOnceNotification,
  ]);

  // Focus engine tick-end check
  const focusEndHandledRef = useRef<Set<string>>(new Set());
  const planItemsRef = useRef(state.plan.items);
  useEffect(() => {
    planItemsRef.current = state.plan.items;
  }, [state.plan.items]);

  /** Asks "is this Plan item finished?" after a linked focus phase (skips items already done). */
  const queuePlanAsk = useCallback((taskId: string | undefined, minutes: number) => {
    const item = taskId ? planItemsRef.current.find((i) => i.id === taskId) : undefined;
    if (!item || item.status === 'done') return;
    setPlanAsk({ id: item.id, title: item.title, minutes: Math.max(1, Math.round(minutes)) });
  }, []);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    if (now < activeSession.endsAt) return;

    const handleKey = `${activeSession.id}:${activeSession.phase}`;
    if (focusEndHandledRef.current.has(handleKey)) return;
    focusEndHandledRef.current.add(handleKey);

    const sessionQuality =
      activeSession.phase === 'focus'
        ? measuredQualityOrUndefined(getSessionQualityRef.current(), activeSession.focusMinutes * 60)
        : undefined;
    dispatch({ type: 'FOCUS_TICK_END', now, today: todayKey, quality: sessionQuality });
    const curS = sRef.current;

    if (activeSession.phase === 'focus') {
      const goalSec = state.focus.goalMinutes * 60;
      const projectedFocusSec = Math.max(
        liveFocusSec,
        (state.focus.daily[todayKey] ?? 0) + activeSession.focusMinutes * 60
      );
      const goalGuardKey = `celebrate-goal:${todayKey}`;
      const hitsGoalNow =
        state.stats.celebratedGoal !== todayKey &&
        !sentGuardsRef.current.has(goalGuardKey) &&
        projectedFocusSec >= goalSec;
      const isPerfectFocus = Boolean(
        sessionQuality &&
          sessionQuality.score >= 95 &&
          sessionQuality.phoneAlerts === 0 &&
          sessionQuality.totalSec >= 30
      );

      setCelebrateQuality(sessionQuality ?? null);
      queuePlanAsk(activeSession.taskId, activeSession.focusMinutes);

      if (hitsGoalNow) {
        sentGuardsRef.current.add(goalGuardKey);
        dispatch({ type: 'MARK_CELEBRATED', kind: 'goal', today: todayKey });
        playGoalFanfare();
        const goalLine = speak('goal', { delayMs: 900 });
        setCelebratePraise(goalLine?.text);
        setCelebrateFocus({
          focusMinutes: activeSession.focusMinutes,
          breakMinutes: activeSession.breakMinutes,
        });
        const goalText = formatGoal(state.focus.goalMinutes, language);
        notify(
          {
            title: curS.notify.focusGoalTitle,
            body: curS.notify.focusGoalBody(activeSession.focusMinutes, goalText),
            tag: goalGuardKey,
            targetView: 'focus',
            silent: true,
            onlyWhenBackground: true,
          },
          state.settings.notifications
        );
        pushToast(curS.toast.goalReached(goalText), COLUMN_MAP.done.hue);
        setCelebrateMode('goal');
        setCelebrateOpen(true);
        triggerIslandReaction(
          'streak_up',
          language === 'en' ? `Daily goal reached! +${activeSession.focusMinutes}m` : `Đạt mục tiêu hôm nay! +${activeSession.focusMinutes}p`,
          language === 'en' ? 'Thumbs up for your consistency!' : 'Tuyệt vời! Bạn giữ nhịp quá đỉnh!',
          {
            durationMs: 6200,
            forceShow: true,
            cta: {
              label: language === 'en' ? `Break ${activeSession.breakMinutes}m` : `Nghỉ ${activeSession.breakMinutes}p`,
              action: 'start_break',
            },
            secondaryCta: {
              label: language === 'en' ? 'Next' : 'Học tiếp',
              action: 'start_next_focus',
            },
          }
        );
      } else {
        playFocusComplete();
        const praise = speak(isPerfectFocus ? 'focus_perfect' : 'focus_complete', {
          delayMs: 700,
        });
        setCelebratePraise(praise?.text);
        setCelebrateFocus({
          focusMinutes: activeSession.focusMinutes,
          breakMinutes: activeSession.breakMinutes,
        });
        setCelebrateMode('focus');
        setCelebrateOpen(true);
        triggerIslandReaction(
          'focus_complete',
          language === 'en' ? `Nice work! +${activeSession.focusMinutes}m` : `Đỉnh quá! +${activeSession.focusMinutes} phút`,
          praise?.text || (language === 'en' ? 'Ready for a quick break?' : 'Nghỉ ngơi chút nhé!'),
          {
            durationMs: 6200,
            forceShow: true,
            cta: {
              label: language === 'en' ? `Break ${activeSession.breakMinutes}m` : `Nghỉ ${activeSession.breakMinutes}p`,
              action: 'start_break',
            },
            secondaryCta: {
              label: language === 'en' ? 'Next' : 'Học tiếp',
              action: 'start_next_focus',
            },
          }
        );
        notify(
          {
            title: curS.notify.focusEndTitle,
            body: curS.notify.focusEndBody(
              activeSession.focusMinutes,
              activeSession.breakMinutes
            ),
            tag: `focus-end-${activeSession.id}`,
            targetView: 'focus',
            silent: true,
            onlyWhenBackground: true,
          },
          state.settings.notifications
        );
        pushToast(
          curS.toast.focusCompleted(activeSession.focusMinutes),
          COLUMN_MAP.done.hue
        );
      }
    } else {
      playChime();
      speak('break_end', { delayMs: 600, force: true });
      notify(
        {
          title: curS.notify.breakEndTitle,
          body: curS.notify.breakEndBody,
          tag: `break-end-${activeSession.id}`,
          targetView: 'focus',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
      pushToast(curS.toast.breakEnded, COLUMN_MAP.today.hue);
      triggerIslandReaction(
        'break_done',
        language === 'en' ? 'Break over — ready!' : 'Hết giờ nghỉ rồi!',
        language === 'en' ? 'Start your next focus round?' : 'Làm tiếp một hiệp tập trung nhé?',
        {
          durationMs: 5600,
          forceShow: true,
          cta: {
            label: language === 'en' ? 'Start now' : 'Bắt đầu ngay',
            action: 'start_next_focus',
          },
        }
      );
    }
  }, [
    activeSession,
    now,
    todayKey,
    liveFocusSec,
    state.focus.goalMinutes,
    state.focus.daily,
    state.stats.celebratedGoal,
    state.settings.notifications,
    language,
    pushToast,
    queuePlanAsk,
    triggerIslandReaction,
  ]);

  // Leisure time ran out: close the run and tell the user (also when the app was closed meanwhile).
  const leisureEndHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!leisureRun || now < leisureRun.endsAt) return;
    if (leisureEndHandledRef.current === leisureRun.entryId) return;
    leisureEndHandledRef.current = leisureRun.entryId;
    dispatch({ type: 'LEISURE_FINISH', now });
    const en = languageRef.current === 'en';
    // Only chime when it ended just now, not for a run that expired while the app was closed.
    if (now - leisureRun.endsAt < 60_000) {
      playChime();
      notify(
        {
          title: en ? 'Leisure time is up' : 'Hết giờ giải trí',
          body: en ? 'Ready for the next focus session?' : 'Sẵn sàng cho phiên Focus tiếp theo chưa?',
          tag: `leisure-end-${leisureRun.entryId}`,
          targetView: 'focus',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
    }
    pushToast(en ? 'Leisure time is up' : 'Hết giờ giải trí', COLUMN_MAP.r7.hue);
  }, [leisureRun, now, state.settings.notifications, pushToast]);

  // Daily-goal leisure bonus landed: say so once.
  const latestLeisureEntry = state.leisure?.history[0];
  const seenLeisureEntryRef = useRef<string | undefined>(latestLeisureEntry?.id);
  useEffect(() => {
    if (!latestLeisureEntry || seenLeisureEntryRef.current === latestLeisureEntry.id) return;
    seenLeisureEntryRef.current = latestLeisureEntry.id;
    if (latestLeisureEntry.kind !== 'goal' && latestLeisureEntry.kind !== 'goal2') return;
    const en = languageRef.current === 'en';
    const amount = formatDuration(latestLeisureEntry.sec, languageRef.current);
    pushToast(
      latestLeisureEntry.kind === 'goal2'
        ? en
          ? `Doubled your goal! +${amount} into the Leisure bank`
          : `Đạt x2 mục tiêu! +${amount} vào Quỹ giải trí`
        : en
          ? `Daily goal bonus: +${amount} into the Leisure bank`
          : `Thưởng mục tiêu ngày: +${amount} vào Quỹ giải trí`,
      COLUMN_MAP.r7.hue
    );
  }, [latestLeisureEntry, pushToast]);

  // Daily focus goal celebration (when reached mid-session)
  useEffect(() => {
    const goalSec = state.focus.goalMinutes * 60;
    if (liveFocusSec < goalSec) return;
    if (state.stats.celebratedGoal === todayKey) return;
    const guardKey = `celebrate-goal:${todayKey}`;
    if (sentGuardsRef.current.has(guardKey)) return;
    sentGuardsRef.current.add(guardKey);

    dispatch({ type: 'MARK_CELEBRATED', kind: 'goal', today: todayKey });
    playGoalFanfare();
    const goalLine = speak('goal', { delayMs: 900 });
    setCelebratePraise(goalLine?.text);
    setCelebrateFocus(null);
    setCelebrateQuality(measuredQualityOrUndefined(getSessionQualityRef.current()) ?? null);
    const goalText = formatGoal(state.focus.goalMinutes, language);
    const curS = sRef.current;
    notify(
      {
        title: curS.notify.goalTitle,
        body: curS.notify.goalBody(goalText),
        tag: guardKey,
        targetView: 'focus',
        silent: true,
        onlyWhenBackground: true,
      },
      state.settings.notifications
    );
    pushToast(curS.toast.goalReached(goalText), COLUMN_MAP.done.hue);
    setCelebrateMode('goal');
    setCelebrateOpen(true);
  }, [
    liveFocusSec,
    state.focus.goalMinutes,
    state.stats.celebratedGoal,
    todayKey,
    state.settings.notifications,
    language,
    pushToast,
  ]);

  // All Today tasks done celebration
  const prevTodayCountRef = useRef<number | null>(null);
  const prevTodayKeyRef = useRef<string>(todayKey);

  useEffect(() => {
    if (prevTodayKeyRef.current !== todayKey) {
      prevTodayKeyRef.current = todayKey;
      prevTodayCountRef.current = todayCards.length;
      return;
    }
    const prev = prevTodayCountRef.current;
    prevTodayCountRef.current = todayCards.length;

    if (
      prev !== null &&
      prev > 0 &&
      todayCards.length === 0 &&
      reviewedToday >= 1 &&
      state.stats.celebratedAllDone !== todayKey
    ) {
      const guardKey = `celebrate-all:${todayKey}`;
      if (sentGuardsRef.current.has(guardKey)) return;
      sentGuardsRef.current.add(guardKey);

      dispatch({ type: 'MARK_CELEBRATED', kind: 'allDone', today: todayKey });
      playCelebrate();
      const allDoneLine = speak('all_done', { delayMs: 850 });
      setCelebratePraise(allDoneLine?.text);
      setCelebrateFocus(null);
      setCelebrateQuality(null);
      const curS = sRef.current;
      notify(
        {
          title: curS.notify.allDoneTitle,
          body: curS.notify.allDoneBody,
          tag: guardKey,
          targetView: 'board',
          silent: true,
          onlyWhenBackground: true,
        },
        state.settings.notifications
      );
      setCelebrateMode('all-done');
      setCelebrateOpen(true);
    }
  }, [
    todayCards.length,
    todayKey,
    reviewedToday,
    state.stats.celebratedAllDone,
    state.settings.notifications,
  ]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.cards;
    return state.cards.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.note && c.note.toLowerCase().includes(q)) ||
        (c.tag && c.tag.toLowerCase().includes(q))
    );
  }, [state.cards, searchQuery]);

  const filteredPlanItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.plan.items;
    return state.plan.items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        (i.note && i.note.toLowerCase().includes(q)) ||
        (i.tag && i.tag.toLowerCase().includes(q)) ||
        `#${i.number}` === q
    );
  }, [state.plan.items, searchQuery]);

  // Global keyboard shortcuts: Ctrl+K (Command Palette), Ctrl+Z (Undo), and '?' (Shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (!isEditable && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.code === 'KeyK') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (e.code === 'KeyZ' && !e.shiftKey) {
        if (isEditable) {
          return;
        }
        const snap = undoStackRef.current.pop();
        if (!snap) return;
        e.preventDefault();
        ensureAudio();
        playPop();
        dispatch({ type: 'RESTORE_SNAPSHOT', cards: snap.cards, plan: snap.plan });
        pushToastRef.current(
          languageRef.current === 'en' ? 'Undone' : 'Đã hoàn tác',
          COLUMN_MAP.backlog.hue
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Plan board handlers
  const handlePlanAdd = useCallback(
    (status: PlanStatus, title: string) => {
      ensureAudio();
      pushUndoSnapshot();
      dispatch({ type: 'PLAN_ADD', title, status, today: todayKey });
      playPop();
    },
    [todayKey, pushUndoSnapshot]
  );

  const handlePlanUpdate = useCallback((id: string, patch: PlanItemPatch) => {
    dispatch({ type: 'PLAN_UPDATE', id, patch });
  }, []);

  const handlePlanMove = useCallback(
    (id: string, status: PlanStatus, overId?: string) => {
      ensureAudio();
      const before = planItemsRef.current.find((i) => i.id === id);
      pushUndoSnapshot();
      dispatch({ type: 'PLAN_MOVE', id, status, overId, today: todayKey });
      if (!before || before.status === status) return;
      if (status === 'done') {
        playMastered();
        fireMiniConfetti({ x: 0.82, y: 0.3 });
        pushToast(
          language === 'en' ? `Done: ${before.title}` : `Đã xong: ${before.title}`,
          COLUMN_MAP.done.hue
        );
      } else {
        playPop();
        // Gentle WIP warning: too many things "in progress" at once hurts focus.
        const limit = PLAN_COLUMNS.find((c) => c.id === status)?.limit;
        const count = planItemsRef.current.filter((i) => i.status === status && i.id !== id).length + 1;
        if (limit !== undefined && count > limit) {
          const colTitle = getPlanColumnText(status, language).title;
          pushToast(
            language === 'en'
              ? `${colTitle} is over its limit (${count}/${limit}) — finish something first`
              : `${colTitle} đã vượt giới hạn (${count}/${limit}) — làm xong bớt việc trước nhé`,
            25
          );
        }
      }
    },
    [todayKey, language, pushToast, pushUndoSnapshot]
  );

  const handlePlanDelete = useCallback(
    (id: string) => {
      pushUndoSnapshot();
      dispatch({ type: 'PLAN_DELETE', id });
    },
    [pushUndoSnapshot]
  );

  const handlePlanToggleCheck = useCallback(
    (id: string, checkId: string) => {
      ensureAudio();
      pushUndoSnapshot();
      playPop();
      dispatch({ type: 'PLAN_TOGGLE_CHECK', id, checkId });
    },
    [pushUndoSnapshot]
  );

  const handlePromotePlanToReview = useCallback(
    (item: PlanItem) => {
      ensureAudio();
      pushUndoSnapshot();
      const checklistText = (item.checklist ?? [])
        .map((c) => `${c.done ? '[x]' : '[ ]'} ${c.text}`)
        .join('\n');
      const noteParts = [item.note?.trim(), checklistText].filter(Boolean);
      const note = noteParts.length > 0 ? noteParts.join('\n') : undefined;
      dispatch({
        type: 'ADD_CARD',
        title: item.title,
        tag: item.tag,
        note,
        column: 'today',
        today: todayKey,
      });
      playPop();
      pushToast(
        languageRef.current === 'en'
          ? `Added to Today's review: ${item.title}`
          : `Đã tạo thẻ ôn: ${item.title}`,
        COLUMN_MAP.today.hue
      );
    },
    [todayKey, pushToast, pushUndoSnapshot]
  );

  const handleBulkAddCards = useCallback(
    (items: BulkCardDraft[]) => {
      if (items.length === 0) return;
      ensureAudio();
      pushUndoSnapshot();
      for (const item of items) {
        dispatch({
          type: 'ADD_CARD',
          title: item.title,
          tag: item.tag,
          note: item.note,
          column: 'backlog',
          today: todayKey,
        });
      }
      playPop();
      pushToast(
        languageRef.current === 'en'
          ? `Imported ${items.length} ${items.length === 1 ? 'card' : 'cards'}`
          : `Đã nhập ${items.length} thẻ mới`,
        COLUMN_MAP.done.hue
      );
    },
    [todayKey, pushToast, pushUndoSnapshot]
  );

  // Handlers
  const existingCardTitles = useMemo(
    () => new Set(state.cards.map((c) => c.title.trim().toLowerCase()).filter(Boolean)),
    [state.cards]
  );

  const handleOpenBulkImport = useCallback(() => setBulkImportOpen(true), []);
  const handleCloseBulkImport = useCallback(() => setBulkImportOpen(false), []);

  const handleBulkImportCards = useCallback(
    (cards: { title: string; note?: string; tag?: string }[]) => {
      if (cards.length === 0) return;
      dispatch({
        type: 'ADD_CARDS_BULK',
        cards,
        column: 'today',
        today: todayKey,
      });
      pushToast(
        language === 'en'
          ? `Imported ${cards.length} cards to Today.`
          : `Đã nhập ${cards.length} thẻ vào mục Hôm nay.`,
        150
      );
    },
    [todayKey, language, pushToast]
  );

  const handleAddExam = useCallback(
    (exam: Omit<import('./types').ExamCountdown, 'id' | 'createdAt'>) => {
      dispatch({ type: 'EXAM_ADD', exam, today: todayKey });
    },
    [todayKey]
  );

  const handleDeleteExam = useCallback((id: string) => {
    dispatch({ type: 'EXAM_DELETE', id });
  }, []);

  const handleSaveFocusReflection = useCallback((sessionId: string, reflection: string) => {
    dispatch({ type: 'FOCUS_SET_REFLECTION', sessionId, reflection });
  }, []);

  const handleAddCard = useCallback(
    (title: string, tag?: string) => {
      ensureAudio();
      pushUndoSnapshot();
      dispatch({ type: 'ADD_CARD', title, tag, column: 'backlog', today: todayKey });
      playPop();
      pushToast(sRef.current.toast.cardAdded, COLUMN_MAP.backlog.hue);
    },
    [todayKey, pushToast, pushUndoSnapshot]
  );

  const handleRemember = useStableCallback(
    (cardId: string) => {
      ensureAudio();
      const card = state.cards.find((c) => c.id === cardId);
      if (!card) return;
      pushUndoSnapshot();
      const target = getNextRepetitionTarget(card);
      const targetMeta = COLUMN_MAP[target];
      const targetLabels = getColumnLabels(target, language);
      const curS = sRef.current;
      const nextCombo = reviewComboRef.current + 1;
      reviewComboRef.current = nextCombo;
      dispatch({ type: 'REMEMBER_CARD', cardId, today: todayKey });

      if (target === 'done') {
        playMastered();
        fireMiniConfetti({ x: 0.5, y: 0.2 });
        speak('card_mastered', { delayMs: 350 });
        showReward({
          kind: 'mastered',
          title: curS.reward.masteredTitle,
          badge: curS.reward.masteredBadge,
          subtitle: curS.reward.masteredSub(card.title),
          hue: targetMeta.hue,
          durationMs: 4400,
          combo: nextCombo,
        });
      } else if (nextCombo >= 5 && nextCombo % 5 === 0) {
        playEasy();
        fireMiniConfetti({ x: 0.5, y: 0.22 });
        speak('review_combo', { delayMs: 250 });
        showReward({
          kind: 'easy',
          title: curS.reward.comboTitle(nextCombo),
          badge: curS.reward.comboBadge,
          subtitle: curS.reward.comboSub,
          hue: targetMeta.hue,
          durationMs: 3800,
          combo: nextCombo,
        });
      } else {
        playRemember();
        showReward({
          kind: 'remember',
          title: curS.reward.rememberTitle,
          badge: curS.reward.rememberBadge(targetMeta.round, targetLabels.shortTitle),
          subtitle: curS.reward.rememberSub(targetLabels.title),
          hue: targetMeta.hue,
          durationMs: 3200,
          combo: nextCombo,
        });
      }
      pushToast(curS.toast.movedTo(targetLabels.title), targetMeta.hue);
    }
  );

  const handleEasy = useStableCallback(
    (cardId: string) => {
      ensureAudio();
      const card = state.cards.find((c) => c.id === cardId);
      if (!card) return;
      pushUndoSnapshot();
      const target = getEasyTarget(card);
      const targetMeta = COLUMN_MAP[target];
      const targetLabels = getColumnLabels(target, language);
      const curS = sRef.current;
      const nextCombo = reviewComboRef.current + 1;
      reviewComboRef.current = nextCombo;
      dispatch({ type: 'EASY_CARD', cardId, today: todayKey });

      if (target === 'done') {
        playMastered();
        fireMiniConfetti({ x: 0.5, y: 0.2 });
        speak('card_mastered', { delayMs: 350 });
        showReward({
          kind: 'mastered',
          title: curS.reward.masteredTitle,
          badge: curS.reward.masteredEasyBadge,
          subtitle: curS.reward.masteredSub(card.title),
          hue: targetMeta.hue,
          durationMs: 4400,
          combo: nextCombo,
        });
      } else if (nextCombo >= 5 && nextCombo % 5 === 0) {
        playEasy();
        fireMiniConfetti({ x: 0.5, y: 0.22 });
        speak('review_combo', { delayMs: 250 });
        showReward({
          kind: 'easy',
          title: curS.reward.comboTitle(nextCombo),
          badge: curS.reward.comboBadge,
          subtitle: curS.reward.comboSub,
          hue: targetMeta.hue,
          durationMs: 3800,
          combo: nextCombo,
        });
      } else {
        playEasy();
        showReward({
          kind: 'easy',
          title: curS.reward.easyTitle,
          badge: curS.reward.easyBadge(targetMeta.round, targetLabels.shortTitle),
          subtitle: curS.reward.easySub(targetLabels.title),
          hue: targetMeta.hue,
          durationMs: 3400,
          combo: nextCombo,
        });
      }
      pushToast(curS.toast.easyMovedTo(targetLabels.title), targetMeta.hue);
    }
  );

  const handleForget = useCallback(
    (cardId: string) => {
      ensureAudio();
      pushUndoSnapshot();
      const r1Labels = getColumnLabels('r1', language);
      const curS = sRef.current;
      reviewComboRef.current = 0;
      dispatch({ type: 'FORGET_CARD', cardId, today: todayKey });
      playSoft();
      showReward({
        kind: 'forget',
        title: curS.reward.forgetTitle,
        badge: curS.reward.forgetBadge,
        subtitle: curS.reward.forgetSub(r1Labels.title),
        hue: COLUMN_MAP.r1.hue,
        durationMs: 3000,
      });
      pushToast(curS.toast.forgotTo(r1Labels.title), COLUMN_MAP.r1.hue);
    },
    [todayKey, language, pushToast, showReward, pushUndoSnapshot]
  );

  const handleDelete = useCallback(
    (cardId: string) => {
      pushUndoSnapshot();
      dispatch({ type: 'DELETE_CARD', id: cardId });
      pushToast(sRef.current.toast.cardDeleted, 25);
    },
    [pushToast, pushUndoSnapshot]
  );

  const handleUpdate = useCallback(
    (cardId: string, title: string, tag?: string, note?: string, priority?: CardPriority | null) => {
      dispatch({ type: 'UPDATE_CARD', id: cardId, title, tag, note, priority });
      pushToast(sRef.current.toast.cardUpdated, COLUMN_MAP.backlog.hue);
    },
    [pushToast]
  );

  const handleMoveLive = useCallback(
    (cardId: string, targetColumn: ColumnId, overCardId?: string) => {
      dispatch({ type: 'MOVE_CARD_LIVE', cardId, targetColumn, overCardId });
    },
    []
  );

  const handleCommitDrop = useCallback(
    (
      cardId: string,
      targetColumn: ColumnId,
      overCardId?: string,
      movedColumn?: boolean
    ) => {
      ensureAudio();
      pushUndoSnapshot();
      dispatch({ type: 'COMMIT_CARD_DROP', cardId, targetColumn, overCardId, today: todayKey });
      if (movedColumn) {
        if (targetColumn === 'done') {
          playMastered();
          fireMiniConfetti({ x: 0.5, y: 0.22 });
          speak('card_mastered', { delayMs: 350 });
        } else {
          playPop();
        }
        pushToast(getDropToastLabel(targetColumn, language), COLUMN_MAP[targetColumn].hue);
      }
    },
    [todayKey, language, pushToast, pushUndoSnapshot]
  );

  const handleUpdateSettings = useCallback((partial: Partial<Settings>) => {
    if (partial.tz !== undefined && partial.tz !== prevTzRef.current) {
      prevTzRef.current = partial.tz;
      lastTzChangeAtRef.current = nowRef.current;
    }
    dispatch({ type: 'UPDATE_SETTINGS', partial });
  }, []);

  const handleLanguageChange = useCallback(
    (nextLang: AppLanguage) => {
      handleUpdateSettings({ language: nextLang });
    },
    [handleUpdateSettings]
  );

  const handleSetGoal = useCallback(
    (goalMinutes: number) => {
      dispatch({ type: 'SET_GOAL', goalMinutes });
      pushToast(
        sRef.current.toast.goalSet(formatGoal(goalMinutes, language)),
        COLUMN_MAP.today.hue
      );
    },
    [language, pushToast]
  );

  const handleImportState = useCallback(
    (imported: ImportableState) => {
      sentGuardsRef.current.clear();
      lastScheduledNotifAtRef.current = 0;
      lastTzChangeAtRef.current = 0;
      dispatch({ type: 'IMPORT_STATE', state: imported });
      pushToast(
        sRef.current.toast.backupImported(imported.cards.length),
        COLUMN_MAP.done.hue
      );
    },
    [pushToast]
  );

  const handleFocusStart = useCallback(
    (preset: FocusPresetKey, taskId?: string) => {
      ensureAudio();
      dispatch({ type: 'FOCUS_START', preset, taskId, now: nowRef.current });
      // Working on a Ready Plan item = it is now In progress (same WIP-limit toast as a drag).
      const linked = taskId ? planItemsRef.current.find((i) => i.id === taskId) : undefined;
      if (linked && linked.status === 'ready') handlePlanMove(linked.id, 'in_progress');
      if (state.settings.sessionKickoffVoice) {
        speak('session_kickoff', { delayMs: 200 });
      }
      blockedSessionCountRef.current = 0;
      halfwayReactedForRef.current = null;
      lastMinuteReactedForRef.current = null;
      pausedReminderForRef.current = null;
      pausedSinceRef.current = null;
      const rxTimings = getReactionTimings(miniPrefs.reactionFrequency);
      triggerIslandReaction(
        'focus_start',
        language === 'en' ? 'LockIn mode ON!' : 'Vào guồng thôi!',
        language === 'en' ? 'Shield is watching out for distractions' : 'Lá chắn sao nhãng đã sẵn sàng bảo vệ bạn',
        { durationMs: 3600, forceShow: rxTimings.forceShowStart }
      );
    },
    [state.settings.sessionKickoffVoice, handlePlanMove, language, miniPrefs.reactionFrequency, triggerIslandReaction]
  );

  useEffect(() => {
    handleFocusStartRef.current = handleFocusStart;
  }, [handleFocusStart]);

  // Halfway & Last-60s Sprint focus reactions
  useEffect(() => {
    if (!activeSession || activeSession.phase !== 'focus' || activeSession.status !== 'active') return;
    const elapsed = focusElapsedSeconds(activeSession, now);
    const total = activeSession.focusMinutes * 60;
    const remaining = total - elapsed;
    if (activeSession.focusMinutes >= 20 && halfwayReactedForRef.current !== activeSession.id) {
      if (elapsed >= total * 0.5 && elapsed < total - 65) {
        halfwayReactedForRef.current = activeSession.id;
        queueMicrotask(() => {
          triggerIslandReaction(
            'halfway',
            language === 'en' ? 'Halfway there!' : 'Nửa chặng rồi!',
            language === 'en' ? 'Keep that momentum going' : 'Giữ nhịp tập trung cực tốt nhé!',
            { durationMs: 3000 }
          );
        });
      }
    }
    if (activeSession.focusMinutes >= 5 && lastMinuteReactedForRef.current !== activeSession.id) {
      if (remaining <= 60 && remaining > 40) {
        lastMinuteReactedForRef.current = activeSession.id;
        queueMicrotask(() => {
          triggerIslandReaction(
            'last_minute',
            language === 'en' ? 'Final 60s sprint!' : 'Còn 1 phút cuối!',
            language === 'en' ? 'Finish strong on this round' : 'Nước rút chốt hạ thật đẹp nào!',
            { durationMs: 3200 }
          );
        });
      }
    }
  }, [activeSession, now, language, triggerIslandReaction]);

  // Sleepy zZz reminder if paused >= 5 minutes
  useEffect(() => {
    if (!activeSession || activeSession.phase !== 'focus' || activeSession.status !== 'paused') {
      pausedSinceRef.current = null;
      pausedReminderForRef.current = null;
      return;
    }
    if (pausedSinceRef.current === null) {
      pausedSinceRef.current = now;
      return;
    }
    const pausedSec = Math.floor((now - pausedSinceRef.current) / 1000);
    const pauseThreshold = getReactionTimings(miniPrefs.reactionFrequency).pausedSec;
    const pauseKey = `${activeSession.id}-${pausedSinceRef.current}`;
    if (pausedSec >= pauseThreshold && pausedReminderForRef.current !== pauseKey) {
      pausedReminderForRef.current = pauseKey;
      const mins = Math.max(1, Math.round(pausedSec / 60));
      triggerIslandReaction(
        'paused_reminder',
        language === 'en' ? `Paused for ${mins} minutes` : `Nghỉ tay ${mins} phút rồi nè`,
        language === 'en' ? 'Ready to jump back in?' : 'Quay lại làm tiếp một nhịp nhé?',
        {
          durationMs: 5200,
          cta: {
            label: language === 'en' ? 'Resume' : 'Tiếp tục',
            action: 'resume_focus',
          },
        }
      );
    }
  }, [activeSession, now, language, miniPrefs.reactionFrequency, triggerIslandReaction]);

  // Funny Focus Patrol mode: periodic eye-mounted zoom binoculars during active Focus
  const isPatrolFocusActive = Boolean(
    activeSession && activeSession.phase === 'focus' && activeSession.status === 'active'
  );
  useEffect(() => {
    const rxTimings = getReactionTimings(miniPrefs.reactionFrequency);
    if (
      !isPatrolFocusActive ||
      exam ||
      windowDistractionAlert ||
      miniPrefs.reactionsEnabled === false ||
      miniPrefs.reactionStyle !== 'lively' ||
      !rxTimings.allowPatrol
    ) {
      return;
    }
    let timerId: number | null = null;
    let lastIdx = -1;
    const patrolLinesVi = [
      ['Đang soi kỹ bạn học đó nha...', 'Mochi đang bật ống nhòm canh chừng nè!'],
      ['Deadline đang nhìn bạn kìa 👀', 'Tập trung rất tốt — cứ giữ nhịp nhé'],
      ['Đừng lướt Reels nha, Mochi thấy hết đó!', 'Không trượt phát nào đâu đó!'],
      ['Học ngoan lắm, cứ giữ nhịp này nhé!', 'Sắp chạm mốc nghỉ giải lao rồi'],
      ['Ai mở TikTok là bị thẻ đỏ ngay!', 'Lá chắn đang bảo vệ chuỗi tập trung'],
      ['Ống nhòm phát hiện một học bá chăm chỉ!', 'Quá đỉnh — tiếp tục phát huy nha'],
      ['Tập trung đỉnh quá — sắp xong hiệp rồi!', 'Đừng để tab giải trí cám dỗ nha'],
    ];
    const patrolLinesEn = [
      ['Watching you study closely...', 'Mochi has the binoculars zoomed right in!'],
      ['Deadline is peeking at you 👀', 'Great focus — keep the momentum going'],
      ['No sneaky Reels on my watch!', 'Mochi sees every single tab switch!'],
      ['Locked in like a scholar!', 'Keep this steady rhythm all the way'],
      ['Anyone opening TikTok gets a red card!', 'Shield is guarding your focus streak'],
      ['Binoculars spotted a top student!', 'Awesome progress — keep it rolling'],
    ];
    const scheduleNext = (isFirst: boolean) => {
      const delayMs = isFirst
        ? rxTimings.firstPatrolMs
        : rxTimings.patrolMinMs + Math.floor(Math.random() * rxTimings.patrolRangeMs);
      timerId = window.setTimeout(() => {
        const sess = activeSessionRef.current;
        if (sess && sess.phase === 'focus' && sess.status === 'active') {
          const remSec = Math.floor(focusRemainingMs(sess, nowRef.current) / 1000);
          if (remSec > 65) {
            const pool = language === 'en' ? patrolLinesEn : patrolLinesVi;
            let idx = Math.floor(Math.random() * pool.length);
            if (idx === lastIdx && pool.length > 1) idx = (idx + 1) % pool.length;
            lastIdx = idx;
            const [t, sub] = pool[idx];
            triggerIslandReaction('focus_patrol', t, sub, { durationMs: 3200 });
          }
        }
        scheduleNext(false);
      }, delayMs);
    };
    scheduleNext(true);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    isPatrolFocusActive,
    exam,
    windowDistractionAlert,
    miniPrefs.reactionsEnabled,
    miniPrefs.reactionStyle,
    miniPrefs.reactionFrequency,
    language,
    triggerIslandReaction,
  ]);

  // Curious Idle Pop-up ("Đang làm gì vậy ta?"): when resting with no Focus & no music
  const hasActiveSessionForIdle = Boolean(activeSession);
  useEffect(() => {
    const rxTimings = getReactionTimings(miniPrefs.reactionFrequency);
    if (
      hasActiveSessionForIdle ||
      islandMusic.active ||
      !isDesktop ||
      !isMainWindowHidden ||
      exam ||
      miniPrefs.reactionsEnabled === false ||
      miniPrefs.reactionStyle !== 'lively'
    ) {
      return;
    }
    let timerId: number | null = null;
    let lastIdx = -1;
    const idleVi = [
      ['Đang làm gì vậy ta? 👀', 'Rảnh tay làm nhẹ 1 hiệp 25p nhé!'],
      ['Ê, rảnh không vào cày nhẹ 25p?', 'Mochi đang chờ vào guồng cùng bạn nè'],
      ['Uống ngụm nước, duỗi vai cái rồi học nha!', 'Bấm một phát là vô bàn học ngay'],
      ['Mochi ngồi đợi nãy giờ luôn á...', 'Mở 1 phiên Focus cho đỡ trôi thời gian nhé'],
      ['Deadline sắp gõ cửa rồi bồ ơi!', 'Chạy nhẹ 25 phút xong nghỉ uống trà sữa'],
      ['Chào chủ nhân! 👋', 'Sẵn sàng vào guồng tập trung chưa nào?'],
    ];
    const idleEn = [
      ['Whatcha up to? 👀', 'Want to kick off a quick 25m focus?'],
      ['Got 25 minutes to spare?', 'Mochi is ready whenever you are!'],
      ['Hydrate, stretch, then let us study!', 'One click to lock right in'],
      ['Mochi has been waiting right here...', 'Start a quick session before time flies'],
      ['Deadline is knocking on the door!', 'Knock out a 25m sprint and earn boba'],
      ['Hey there! 👋', 'One click to jump straight into focus'],
    ];
    const scheduleIdle = (isFirst: boolean) => {
      const delayMs = isFirst && rxTimings.allowInitialIdle
        ? rxTimings.firstIdleMs
        : rxTimings.idleMinMs + Math.floor(Math.random() * rxTimings.idleRangeMs);
      timerId = window.setTimeout(() => {
        const pool = language === 'en' ? idleEn : idleVi;
        let idx = Math.floor(Math.random() * pool.length);
        if (idx === lastIdx && pool.length > 1) idx = (idx + 1) % pool.length;
        lastIdx = idx;
        const [t, sub] = pool[idx];
        triggerIslandReaction('idle_curious', t, sub, {
          durationMs: 3200,
          cta: {
            label: language === 'en' ? 'Start Focus' : 'Bắt đầu Focus',
            action: 'start_next_focus',
          },
        });
        scheduleIdle(false);
      }, delayMs);
    };
    scheduleIdle(true);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    hasActiveSessionForIdle,
    islandMusic.active,
    isDesktop,
    isMainWindowHidden,
    exam,
    miniPrefs.reactionsEnabled,
    miniPrefs.reactionStyle,
    miniPrefs.reactionFrequency,
    language,
    triggerIslandReaction,
  ]);

  // Music Vibe Pop-up ("Quẩy theo nhạc"): rhythmic head-bopping while music is playing
  useEffect(() => {
    if (
      !islandMusic.active ||
      !islandMusic.playing ||
      !isDesktop ||
      exam ||
      windowDistractionAlert ||
      miniPrefs.reactionsEnabled === false ||
      miniPrefs.reactionStyle !== 'lively' ||
      miniPrefs.reactionFrequency === 'low'
    ) {
      return;
    }
    const isBalanced = miniPrefs.reactionFrequency === 'balanced';
    let timerId: number | null = null;
    let lastIdx = -1;
    const vibeVi = [
      'Nhạc cuốn quá! Quẩy nhẹ thôi 🎧',
      'Đang phiêu theo điệu nhạc nè 🎶',
      'Beat này học bài hết nước chấm 🔥',
      'Lắc lư theo nhịp chút cho tỉnh táo nào ✨',
    ];
    const vibeEn = [
      'Vibing to the beat! 🎧',
      'Riding the rhythm while studying 🎶',
      'This track hits just right 🔥',
      'Quick groove check to keep the flow ✨',
    ];
    const scheduleVibe = (isFirst: boolean) => {
      const delayMs = isFirst
        ? (isBalanced ? 180_000 : 60_000)
        : (isBalanced ? 720_000 + Math.floor(Math.random() * 240_000) : 360_000 + Math.floor(Math.random() * 180_000));
      timerId = window.setTimeout(() => {
        const pool = language === 'en' ? vibeEn : vibeVi;
        let idx = Math.floor(Math.random() * pool.length);
        if (idx === lastIdx && pool.length > 1) idx = (idx + 1) % pool.length;
        lastIdx = idx;
        const trackSub = islandMusic.title?.trim()
          ? `♪ ${islandMusic.title.trim()}`
          : (language === 'en' ? 'Riding the rhythm while studying' : 'Đang nghe nhạc cực chill');
        triggerIslandReaction('music_vibe', pool[idx], trackSub, { durationMs: 3200 });
        scheduleVibe(false);
      }, delayMs);
    };
    scheduleVibe(true);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    islandMusic.active,
    islandMusic.playing,
    islandMusic.title,
    isDesktop,
    exam,
    windowDistractionAlert,
    miniPrefs.reactionsEnabled,
    miniPrefs.reactionStyle,
    miniPrefs.reactionFrequency,
    language,
    triggerIslandReaction,
  ]);

  const handlePreviewIslandReaction = useCallback(
    (kind: IslandReactionKind = 'focus_complete') => {
      if (kind === 'shield_blocked') {
        triggerIslandReaction(
          'shield_blocked',
          language === 'en' ? 'Blocked TikTok!' : 'Ê! Đang lướt TikTok kìa...',
          language === 'en' ? 'Shield minimized window · Streak protected' : 'Lá chắn đã thu nhỏ cửa sổ · Giữ chuỗi an toàn',
          { durationMs: 4600, forcePreview: true, forceShow: true, cta: { label: language === 'en' ? 'Focus' : 'Về Focus', action: 'open_focus' } }
        );
        return;
      }
      if (kind === 'focus_patrol') {
        triggerIslandReaction(
          'focus_patrol',
          language === 'en' ? 'Watching you study...' : 'Đang quan sát bạn học đó nha...',
          language === 'en' ? 'Mochi is on patrol with binoculars!' : 'Tập trung rất tốt · Cứ giữ nhịp nhé!',
          { durationMs: 4800, forcePreview: true, forceShow: true }
        );
        return;
      }
      if (kind === 'idle_curious') {
        triggerIslandReaction(
          'idle_curious',
          language === 'en' ? 'Whatcha up to? 👀' : 'Đang làm gì vậy ta? 👀',
          language === 'en' ? 'Kick off a quick 25m focus?' : 'Rảnh tay làm nhẹ 1 hiệp 25p nhé!',
          {
            durationMs: 5200,
            forcePreview: true,
            forceShow: true,
            cta: { label: language === 'en' ? 'Start Focus' : 'Bắt đầu Focus', action: 'start_next_focus' },
          }
        );
        return;
      }
      if (kind === 'last_minute') {
        triggerIslandReaction(
          'last_minute',
          language === 'en' ? 'Final 60s sprint!' : 'Còn 1 phút cuối!',
          language === 'en' ? 'Finish strong on this round' : 'Nước rút chốt hạ thật đẹp nào!',
          { durationMs: 4200, forcePreview: true, forceShow: true }
        );
        return;
      }
      if (kind === 'paused_reminder') {
        triggerIslandReaction(
          'paused_reminder',
          language === 'en' ? 'Paused for 5 minutes' : 'Nghỉ tay 5 phút rồi nè',
          language === 'en' ? 'Ready to jump back in?' : 'Quay lại làm tiếp một nhịp nhé?',
          {
            durationMs: 5200,
            forcePreview: true,
            forceShow: true,
            cta: { label: language === 'en' ? 'Resume' : 'Tiếp tục', action: 'resume_focus' },
          }
        );
        return;
      }
      if (kind === 'break_done') {
        triggerIslandReaction(
          'break_done',
          language === 'en' ? 'Break over — ready!' : 'Hết giờ nghỉ rồi!',
          language === 'en' ? 'Start your next focus round?' : 'Làm tiếp một hiệp tập trung nhé?',
          {
            durationMs: 5200,
            forcePreview: true,
            forceShow: true,
            cta: { label: language === 'en' ? 'Start now' : 'Bắt đầu ngay', action: 'start_next_focus' },
          }
        );
        return;
      }
      if (kind === 'music_vibe') {
        triggerIslandReaction(
          'music_vibe',
          language === 'en' ? 'Vibing to the beat! 🎧' : 'Nhạc cuốn quá! Quẩy nhẹ thôi 🎧',
          language === 'en' ? 'Riding the rhythm while studying' : 'Beat này vô bài cực mượt luôn',
          { durationMs: 5200, forcePreview: true, forceShow: true }
        );
        return;
      }
      if (kind === 'streak_up') {
        triggerIslandReaction(
          'streak_up',
          language === 'en' ? 'Daily goal reached! +25m' : 'Đạt mục tiêu hôm nay!',
          language === 'en' ? '7-day focus streak unlocked' : 'Chuỗi tập trung 7 ngày liên tiếp!',
          {
            durationMs: 6200,
            forcePreview: true,
            forceShow: true,
            cta: { label: language === 'en' ? 'Break 5m' : 'Nghỉ 5p', action: 'start_break' },
          }
        );
        return;
      }
      triggerIslandReaction(
        'focus_complete',
        language === 'en' ? 'Nice work! +25m' : 'Đỉnh quá! +25 phút',
        language === 'en' ? 'Ready for a quick break?' : 'Nghỉ ngơi chút nhé?',
        {
          durationMs: 6200,
          forcePreview: true,
          forceShow: true,
          cta: { label: language === 'en' ? 'Break 5m' : 'Nghỉ 5p', action: 'start_break' },
          secondaryCta: { label: language === 'en' ? 'Next' : 'Học tiếp', action: 'start_next_focus' },
        }
      );
    },
    [language, triggerIslandReaction]
  );

  const handleAllowShieldSuggestion = useCallback(
    (suggestion: { kind: 'app' | 'site'; value: string }) => {
      if (suggestion.kind === 'app') {
        const cur = state.settings.windowGuardAllowedApps ?? [...DEFAULT_ALLOWED_APPS];
        const clean = normalizeAppEntry(suggestion.value);
        if (clean && !cur.includes(clean)) {
          handleUpdateSettings({ windowGuardAllowedApps: [...cur, clean] });
        }
      } else {
        const cur = state.settings.windowGuardAllowedSites ?? [...DEFAULT_ALLOWED_SITES];
        const clean = normalizeSiteEntry(suggestion.value);
        if (clean && !cur.includes(clean)) {
          handleUpdateSettings({ windowGuardAllowedSites: [...cur, clean] });
        }
      }
      setFocusShieldEvent(null);
    },
    [state.settings.windowGuardAllowedApps, state.settings.windowGuardAllowedSites, handleUpdateSettings]
  );

  const openWeeklyReport = useCallback(() => setWeeklyReport({ open: true }), []);
  const closeWeeklyReport = useCallback(() => setWeeklyReport({ open: false }), []);

  // Gentle once-a-week nudge: Sunday evening (this week) or Monday (last week).
  const nudgeWeekday = zonedParts.weekday;
  const nudgeEvening = zonedParts.hour >= 18;
  useEffect(() => {
    const reportWeek =
      nudgeWeekday === 0 && nudgeEvening
        ? weekStartKey(todayKey)
        : nudgeWeekday === 1
          ? previousWeekStart(todayKey)
          : null;
    if (!reportWeek) return;
    const key = `weekly-report:${reportWeek}`;
    if (state.stats.notified[key]) return;
    dispatch({ type: 'MARK_NOTIFIED', key, today: todayKey });
    const report = buildWeeklyReport(state, reportWeek, todayKey, state.settings.tz, languageRef.current);
    if (report.isEmpty) return;
    const en = languageRef.current === 'en';
    pushToastRef.current(
      en ? 'Your weekly report is ready' : 'Báo cáo tuần đã sẵn sàng',
      COLUMN_MAP.r7.hue,
      { label: en ? 'View' : 'Xem', run: () => setWeeklyReport({ open: true, week: reportWeek }) }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nudgeWeekday, nudgeEvening, todayKey]);

  const handlePlanFocus = useCallback((item: PlanItem) => {
    setFocusPreselect({ id: item.id, nonce: Date.now() });
    setFocusRoomOpen(true);
  }, []);

  const handleFocusStop = useCallback(() => {
    const sess = activeSessionRef.current;
    if (sess && sess.phase === 'focus' && sess.taskId) {
      const elapsedSec = focusElapsedSeconds(sess, nowRef.current);
      if (elapsedSec >= 300) queuePlanAsk(sess.taskId, elapsedSec / 60);
    }
    dispatch({
      type: 'FOCUS_STOP',
      now: nowRef.current,
      today: todayKey,
      quality: measuredQualityOrUndefined(getSessionQualityRef.current()),
    });
  }, [todayKey, queuePlanAsk]);

  const openQuickReview = useCallback(() => setQuickReviewOpen(true), []);
  const closeQuickReview = useCallback(() => setQuickReviewOpen(false), []);
  const openCommandPalette = useCallback(() => setCmdOpen(true), []);
  const closeCommandPalette = useCallback(() => setCmdOpen(false), []);
  const openFocusRoom = useCallback(() => setFocusRoomOpen(true), []);
  const closeFocusRoom = useCallback(() => setFocusRoomOpen(false), []);
  const popOutMiniClock = useCallback(() => void window.desktop?.enterMiniClock?.(), []);
  const handleFocusPause = useCallback(() => { dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current }); if(!exam) speak('pause_warning'); }, [exam]);
  const handleFocusResume = useCallback(() => dispatch({ type: 'FOCUS_RESUME', now: nowRef.current }), []);
  const handleFocusStartBreak = useCallback(() => dispatch({ type: 'FOCUS_START_BREAK', now: nowRef.current }), []);
  const handleFocusSkipBreak = useCallback(() => dispatch({ type: 'FOCUS_SKIP_BREAK' }), []);
  const handleLeisureStart = useCallback(
    (sec: number) => dispatch({ type: 'LEISURE_START', sec, now: nowRef.current, today: todayKey }),
    [todayKey]
  );
  const handleLeisureExtend = useCallback(
    (sec: number) => dispatch({ type: 'LEISURE_EXTEND', sec, now: nowRef.current }),
    []
  );
  const handleLeisureStop = useCallback(() => dispatch({ type: 'LEISURE_STOP', now: nowRef.current }), []);
  const handleChangeRankIntensity = useCallback(
    (next: RankEffectIntensity) => handleUpdateSettings({ rankEffectIntensity: next }),
    [handleUpdateSettings]
  );
  const handleTestNotify = useCallback(() => {
    const parts = getZonedParts(nowRef.current, state.settings.tz);
    const copy = buildMochiTestNotification({
      mood: appLogoState.mood,
      consecutiveFocusDays: appLogoState.consecutiveFocusDays,
      consecutiveMissedDays: appLogoState.consecutiveMissedDays,
      language,
      timeText: formatHm(parts),
      dueCount: todayCards.length,
      seed: Math.floor(nowRef.current / 1000),
      context: nudgeContextRef.current,
    });
    notify(
      {
        title: copy.title,
        body: copy.body,
        mood: copy.mood,
        tag: `test-${nowRef.current}`,
        targetView: 'focus',
        silent: false,
        onlyWhenBackground: false,
      },
      true
    );
    pushToast(sRef.current.toast.testNotifySent, COLUMN_MAP.today.hue);
  }, [
    state.settings.tz,
    todayCards.length,
    pushToast,
    appLogoState.mood,
    appLogoState.consecutiveFocusDays,
    appLogoState.consecutiveMissedDays,
    language,
  ]);
  const handleResetAll = useCallback(() => {
    sentGuardsRef.current.clear();
    lastScheduledNotifAtRef.current = 0;
    lastTzChangeAtRef.current = 0;
    dispatch({ type: 'RESET_ALL', today: todayKey, language });
    pushToast(sRef.current.toast.dataReset, COLUMN_MAP.backlog.hue);
  }, [todayKey, language, pushToast]);
  const handleQuickStart25 = useCallback(() => {
    handleFocusStart('25/5');
    setFocusRoomOpen(true);
  }, [handleFocusStart]);
  const handleStartCustomFocus = useCallback(
    (minutes: number, intentionText?: string) => {
      const clamped = Math.max(5, Math.min(180, Math.round(minutes)));
      const presetKey: FocusPresetKey =
        clamped === 25 ? '25/5' : clamped === 50 ? '50/10' : clamped === 90 ? '90/15' : 'custom';
      if (presetKey === 'custom') {
        dispatch({
          type: 'UPDATE_SETTINGS',
          partial: { focusPreset: 'custom', customFocus: clamped },
        });
      } else {
        dispatch({ type: 'UPDATE_SETTINGS', partial: { focusPreset: presetKey } });
      }
      if (intentionText && intentionText.trim()) {
        const clean = intentionText.trim().slice(0, 120);
        try {
          window.sessionStorage.setItem(
            'ontap:focus-intention:v1',
            JSON.stringify({ sessionId: null, text: clean })
          );
        } catch {
          // Ignore storage issues
        }
        setIntentionOverride({ text: clean, nonce: Date.now() });
      }
      handleFocusStart(presetKey);
      setFocusRoomOpen(true);
    },
    [handleFocusStart]
  );
  const handleTogglePureZen = useCallback(() => {
    setFocusRoomOpen(true);
    setZenRequestNonce((n) => n + 1);
  }, []);
  const handleApplyStudyScene = useCallback(
    (sceneId: string) => {
      const allScenes = [...BUILT_IN_SCENES, ...(state.settings.studyScenes ?? [])];
      const scene = allScenes.find((sc) => sc.id === sceneId);
      if (!scene) return;
      const patch = applyStudySceneToSettings(state.settings, scene);
      dispatch({ type: 'UPDATE_SETTINGS', partial: patch });
      pushToast(
        language === 'en' ? `Scene: ${scene.name}` : `Không gian: ${scene.name}`,
        COLUMN_MAP.today.hue
      );
    },
    [state.settings, language, pushToast]
  );
  const handleToggleMiniPause = useCallback(() => {
    const sess = activeSessionRef.current;
    if (!sess) return;
    if (sess.status === 'active') {
      dispatch({ type: 'FOCUS_PAUSE', now: nowRef.current });
    } else if (sess.status === 'paused') {
      dispatch({ type: 'FOCUS_RESUME', now: nowRef.current });
    }
  }, []);
  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  const openShortcuts = useCallback(() => setShortcutsOpen(true), []);
  const handleTourQuickStart = useCallback(() => {
    handleCompleteTour();
    handleQuickStart25();
  }, [handleCompleteTour, handleQuickStart25]);

  // Focus Session Crash Recovery checkpoint (every 10s while active/paused)
  const recoveryCheckedRef = useRef(false);
  useEffect(() => {
    const RECOVERY_KEY = 'lockin_focus_recovery_v1';
    if (!recoveryCheckedRef.current) {
      recoveryCheckedRef.current = true;
      if (!activeSession) {
        try {
          const raw = window.localStorage.getItem(RECOVERY_KEY);
          if (raw) {
            window.localStorage.removeItem(RECOVERY_KEY);
            const rec = JSON.parse(raw) as { remainingMin?: number; intention?: string; savedAt?: number };
            if (
              rec &&
              typeof rec.remainingMin === 'number' &&
              rec.remainingMin >= 5 &&
              typeof rec.savedAt === 'number' &&
              Date.now() - rec.savedAt < 6 * 3600_000
            ) {
              const mins = Math.min(180, Math.round(rec.remainingMin));
              queueMicrotask(() => {
                pushToast(
                  languageRef.current === 'en'
                    ? `Restore interrupted ${mins}m focus session?`
                    : `Khôi phục phiên Focus còn ${mins} phút lúc nãy?`,
                  COLUMN_MAP.today.hue,
                  {
                    label: languageRef.current === 'en' ? 'Restore' : 'Khôi phục',
                    run: () => handleStartCustomFocus(mins, rec.intention),
                  }
                );
              });
            }
          }
        } catch {
          // Ignore storage issues
        }
      }
    }
    if (!activeSession || (activeSession.status !== 'active' && activeSession.status !== 'paused')) {
      try {
        window.localStorage.removeItem(RECOVERY_KEY);
      } catch {
        // Ignore
      }
      return;
    }
    const saveCheckpoint = () => {
      const remMs =
        activeSession.status === 'paused'
          ? Math.max(0, activeSession.remainingMs ?? 0)
          : Math.max(0, (activeSession.endsAt ?? Date.now()) - Date.now());
      const remMin = Math.round(remMs / 60_000);
      if (remMin < 5) return;
      try {
        let intention: string | undefined;
        const intRaw = window.sessionStorage.getItem('ontap:focus-intention:v1');
        if (intRaw) intention = (JSON.parse(intRaw) as { text?: string })?.text;
        window.localStorage.setItem(
          RECOVERY_KEY,
          JSON.stringify({ remainingMin: remMin, intention, savedAt: Date.now() })
        );
      } catch {
        // Ignore
      }
    };
    saveCheckpoint();
    const id = window.setInterval(saveCheckpoint, 10_000);
    return () => window.clearInterval(id);
  }, [activeSession, handleStartCustomFocus, pushToast]);
  const handlePlanAskDone = useCallback(
    (id: string) => {
      handlePlanMove(id, 'done');
      setPlanAsk(null);
    },
    [handlePlanMove]
  );
  const handlePlanAskReview = useCallback(
    (id: string) => {
      handlePlanMove(id, 'in_review');
      setPlanAsk(null);
    },
    [handlePlanMove]
  );
  const handlePlanAskKeep = useCallback(() => setPlanAsk(null), []);
  const closeCelebrate = useCallback(() => setCelebrateOpen(false), []);
  const handleSwitchBoard = useCallback((kind: BoardKind) => {
    setFocusRoomOpen(false);
    setActiveView('board');
    setBoardKind(kind);
  }, []);
  const handleSelectCardSearch = useCallback((q: string) => {
    setFocusRoomOpen(false);
    setActiveView('board');
    setBoardKind('memory');
    setSearchQuery(q);
  }, []);
  const closeRankOverlay = useCallback(
    () => setRankOverlay((cur) => (cur ? { ...cur, open: false } : null)),
    []
  );
  const planActiveCount = useMemo(
    () => state.plan.items.filter((i) => i.status !== 'done').length,
    [state.plan.items]
  );
  const openRankView = useCallback(() => {
    setFocusRoomOpen(false);
    setActiveView('rank');
  }, []);
  const handleTourSelectSettingsTab = useCallback((category: SettingsCategory) => {
    setFocusRoomOpen(false);
    setActiveView('settings');
    setSettingsTabRequest({ category, nonce: Date.now() });
  }, []);
  const handleTourSelectRankSection = useCallback((section: 'profile' | 'shop' | 'board') => {
    setFocusRoomOpen(false);
    setActiveView('rank');
    setRankSection(section);
  }, []);
  const handleLearningStartFocus = useCallback((planItem?: PlanItem) => {
    if (planItem) {
      setFocusPreselect({ id: planItem.id, nonce: Date.now() });
    }
    setFocusRoomOpen(true);
  }, []);
  const handleJumpToPlan = useCallback(() => {
    setFocusRoomOpen(false);
    setActiveView('board');
    setBoardKind('plan');
  }, []);
  const clearPendingLearningPrefill = useCallback(() => setPendingLearningPrefillPlanId(''), []);

  const ecosystemPulse = useMemo(
    () => buildEcosystemPulse(state, todayKey, language),
    [state, todayKey, language]
  );

  const handleOpenLearningGoal = useCallback((goalId?: string) => {
    if (goalId) {
      dispatch({ type: 'LEARNING_SET_ACTIVE_GOAL', goalId });
    }
    setFocusRoomOpen(false);
    setActiveView('learning');
  }, []);

  const handleOpenLearningDefault = useCallback(
    () => handleOpenLearningGoal(),
    [handleOpenLearningGoal]
  );

  const handleCelebrateOpenLearning = useCallback(() => {
    closeCelebrate();
    handleOpenLearningGoal();
  }, [closeCelebrate, handleOpenLearningGoal]);

  const handleRunEcosystemAction = useCallback(
    (step: EcosystemNextStep) => {
      switch (step.kind) {
        case 'resume-focus':
          openFocusRoom();
          break;
        case 'review-memory':
          openQuickReview();
          break;
        case 'open-plan':
          handleJumpToPlan();
          break;
        case 'resume-mission':
        case 'plan-mission':
        case 'rest':
        default:
          handleOpenLearningGoal(step.goalId);
          break;
      }
    },
    [openFocusRoom, openQuickReview, handleJumpToPlan, handleOpenLearningGoal]
  );

  const handleCreateLearningGoalFromPlan = useCallback((planItemId: string) => {
    setPendingLearningPrefillPlanId(planItemId);
    setFocusRoomOpen(false);
    setActiveView('learning');
  }, []);

  const handleCreateMemoryCardFromTopic = useCallback(
    (subject: string, topicTitle: string, note?: string) => {
      ensureAudio();
      playPop();
      dispatch({
        type: 'ADD_CARD',
        title: topicTitle,
        tag: subject,
        note,
        column: 'today',
        today: todayKey,
      });
      pushToast(sRef.current.toast.cardAdded, COLUMN_MAP.today.hue);
    },
    [todayKey, pushToast]
  );

  const handleToggleLearningStep = useCallback(
    (missionId: string, stepId: string, completed: boolean) => {
      dispatch({ type: 'LEARNING_TOGGLE_STEP', missionId, stepId, completed });
    },
    []
  );

  const lifetimeFocusSec = useMemo(
    () => computeCanonicalLifetimeFocusSec(state.focus.daily),
    [state.focus.daily]
  );
  const rankProgress = useMemo(() => getRankProgress(lifetimeFocusSec), [lifetimeFocusSec]);
  const rankVfxSpec = useMemo(
    () => getRankVfxSpec(rankProgress.currentRank.id),
    [rankProgress.currentRank.id]
  );
  // Visual Effects: the master tier caps rank effects; "rank holo" off keeps badges calm.
  const rankIntensity: RankEffectIntensity = !effects.rankHolo
    ? 'minimal'
    : capRankIntensity(
        perfCaps.effectiveRankIntensity,
        effects.tier === 'minimal' ? 'minimal' : effects.tier === 'balanced' ? 'balanced' : 'enhanced',
      );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.rankVfx = rankVfxSpec.style;
    root.dataset.rankAura = rankIntensity;
  }, [rankVfxSpec.style, rankIntensity]);

  const celebrationRankSurge = useMemo<CelebrationRankSurge | undefined>(() => {
    if (celebrateMode !== 'focus' || !celebrateFocus) return undefined;
    const prevRankProgress = getRankProgress(
      Math.max(0, lifetimeFocusSec - celebrateFocus.focusMinutes * 60)
    );
    return {
      rankId: rankProgress.currentRank.id,
      rankTitle: s.rank.tiers[rankProgress.currentRank.id].title,
      nextRankTitle: rankProgress.nextRank ? s.rank.tiers[rankProgress.nextRank.id].title : undefined,
      prevRatio:
        prevRankProgress.currentRank.id === rankProgress.currentRank.id
          ? prevRankProgress.progressRatio
          : 0,
      nextRatio: rankProgress.progressRatio,
      remainingText: rankProgress.nextRank
        ? s.rank.heroRemainingHours(String(Math.round((rankProgress.remainingSec / 3600) * 10) / 10))
        : s.rank.heroMaxRankReached,
      vfxStyle: rankVfxSpec.style,
    };
  }, [celebrateMode, celebrateFocus, lifetimeFocusSec, rankProgress, s.rank, rankVfxSpec.style]);

  // Ambient Studio Focus continuity: startWithFocus, pauseDuringBreaks, continueAfterFocus
  const prevFocusPhaseStatusRef = useRef<string | null>(null);
  const pausedForBreakRef = useRef(false);
  useEffect(() => {
    const curKey = activeSession ? `${activeSession.phase}:${activeSession.status}` : null;
    const prevKey = prevFocusPhaseStatusRef.current;
    prevFocusPhaseStatusRef.current = curKey;
    if (curKey === prevKey) return;

    const amb = state.settings.ambient;
    if (curKey === 'focus:active') {
      if (pausedForBreakRef.current) {
        pausedForBreakRef.current = false;
        if (!amb.playing) {
          dispatch({ type: 'UPDATE_SETTINGS', partial: { ambient: { ...amb, playing: true } } });
        }
      } else if (amb.startWithFocus && !amb.playing) {
        const hasLayers = Object.values(amb.layers).some((v) => (v ?? 0) > 0);
        dispatch({
          type: 'UPDATE_SETTINGS',
          partial: {
            ambient: {
              ...amb,
              playing: true,
              layers: hasLayers ? amb.layers : { rain: 0.65 },
            },
          },
        });
      }
    } else if (curKey === 'break:active' && amb.pauseDuringBreaks && amb.playing) {
      pausedForBreakRef.current = true;
      dispatch({ type: 'UPDATE_SETTINGS', partial: { ambient: { ...amb, playing: false } } });
    } else if (curKey === null && prevKey !== null) {
      if (pausedForBreakRef.current) {
        pausedForBreakRef.current = false;
      }
      if (!amb.continueAfterFocus && amb.playing) {
        dispatch({ type: 'UPDATE_SETTINGS', partial: { ambient: { ...amb, playing: false } } });
      }
    }
  }, [activeSession, state.settings.ambient]);
  const prevLifetimeSecRef = useRef(lifetimeFocusSec);
  const pendingRankUpRef = useRef<{ fromRank: RankTier; toRank: RankTier } | null>(null);

  useEffect(() => {
    const prev = prevLifetimeSecRef.current;
    prevLifetimeSecRef.current = lifetimeFocusSec;
    if (lifetimeFocusSec > prev) {
      const jump = detectRankUp(prev, lifetimeFocusSec, state.stats.celebratedRanks);
      if (jump) {
        pendingRankUpRef.current = jump;
      }
    }
  }, [lifetimeFocusSec, state.stats.celebratedRanks]);

  // Defer rank-up celebration until no active/break-offer session or blocking modal is active
  useEffect(() => {
    const pending = pendingRankUpRef.current;
    if (!pending) return;
    if (activeSession || celebrateOpen || friendsRankUp) return;
    pendingRankUpRef.current = null;
    playGoalFanfare(); speak('rank_reward',{priority:'celebrate'});
    dispatch({ type: 'MARK_RANK_CELEBRATED', rankIds: [pending.toRank.id] });
    const t = window.setTimeout(() => {
      setRankOverlay({
        open: true,
        fromRank: pending.fromRank,
        toRank: pending.toRank,
        isPreview: false,
      });
      triggerIslandReaction(
        'streak_up',
        language === 'en' ? `Rank Up: ${pending.toRank.id}!` : `Thăng hạng: ${pending.toRank.id}!`,
        language === 'en' ? 'Unlocked new rewards' : 'Mở khóa phần thưởng mới!',
        { durationMs: 5200 }
      );
    }, 0);
    return () => window.clearTimeout(t);
  }, [activeSession, celebrateOpen, lifetimeFocusSec, friendsRankUp, triggerIslandReaction, language]);

  // Daily leaderboard (FEATURES.friendsLeaderboard): rank slam after a focus session. Compares
  // today's focus before/after the credit against the built-in rivals (they grow with you up
  // to fixed ceilings); queues the overlay when you climbed, then shows it once the celebration
  // and any rank-up overlay are closed. docs/v1.1-friends-leaderboard.md
  const friendsOn = isFeatureOn('friendsLeaderboard');
  const pendingFriendsRef = useRef<RankChange | null>(null);
  const friendsWeek = rewardsWeekStart(todayKey);
  // The board is per day: rivals and your minutes reset at midnight.
  const boardDay = todayKey;
  const dayFocusMin = Math.floor((state.focus.daily[boardDay] ?? 0) / 60);
  // The baseline is held for the whole session (focus credit may land minute by minute), so
  // the comparison is "before this session" vs "after this session".
  const friendsBaseRef = useRef({ day: boardDay, min: dayFocusMin });
  const focusingNow = Boolean(
    activeSession && activeSession.phase === 'focus' && (activeSession.status === 'active' || activeSession.status === 'paused')
  );
  useEffect(() => {
    const base = friendsBaseRef.current;
    if (base.day !== boardDay) {
      friendsBaseRef.current = { day: boardDay, min: dayFocusMin };
      return;
    }
    if (focusingNow) return;
    friendsBaseRef.current = { day: boardDay, min: dayFocusMin };
    if (!friendsOn || exam || dayFocusMin <= base.min) return;
    const change = rivalRankChange(base.min, dayFocusMin, state.settings.profileName?.trim() || (language === 'en' ? 'You' : 'Bạn'), language);
    if (change) pendingFriendsRef.current = change;
  }, [friendsOn, exam, boardDay, dayFocusMin, focusingNow, language, state.settings.profileName]);
  useEffect(() => {
    if (!pendingFriendsRef.current || friendsRankUp) return;
    if (celebrateOpen || rankOverlay?.open) return;
    if (activeSession && activeSession.phase === 'focus' && activeSession.status === 'active') return;
    const change = pendingFriendsRef.current;
    pendingFriendsRef.current = null;
    const t = window.setTimeout(() => setFriendsRankUp(change), 350);
    return () => window.clearTimeout(t);
  }, [celebrateOpen, rankOverlay?.open, activeSession, friendsRankUp, dayFocusMin]);
  const closeFriendsRankUp = useCallback(() => setFriendsRankUp(null), []);
  const profileNameRef = useRef(state.settings.profileName?.trim() ?? '');
  useEffect(() => {
    profileNameRef.current = state.settings.profileName?.trim() ?? '';
  }, [state.settings.profileName]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __lockinPreviewFriendsRankUp?: (o?: { from?: number; to?: number }) => void };
    (window as unknown as { __lockinPreviewMochiToast?: (stage?: string) => void }).__lockinPreviewMochiToast = (st = 'red') => {
      const copy = buildMochiStreakNotification({
        mood: appLogoStateRef.current.mood,
        consecutiveFocusDays: 0,
        consecutiveMissedDays: 1,
        stage: st,
        language,
        seed: notificationSeed(friendsWeek, st),
        context: { ...nudgeContextRef.current, streakDays: Math.max(3, nudgeContextRef.current.streakDays ?? 0) },
      });
      pushToastRef.current(copy.body, st === 'red' ? 25 : 55, { label: language === 'en' ? 'Focus 5 min' : 'Focus 5 phút', run: () => {} }, { title: copy.title, mood: copy.mood });
    };
    w.__lockinPreviewFriendsRankUp = (o) =>
      setFriendsRankUp(rivalDemoChange(o?.from ?? 8, o?.to ?? 7, profileNameRef.current || (language === 'en' ? 'You' : 'Bạn'), language));
    return () => {
      delete w.__lockinPreviewFriendsRankUp;
    };
  }, [language, friendsWeek]);

  const handlePreviewRank = useCallback((rankId: RankId) => {
    const idx = RANK_TIERS.findIndex((r) => r.id === rankId);
    const toRank = idx >= 0 ? RANK_TIERS[idx] : RANK_TIERS[0];
    const fromRank = idx > 0 ? RANK_TIERS[idx - 1] : toRank;
    setRankOverlay({ open: true, fromRank, toRank, isPreview: true });
  }, []);
  const planProgress = useMemo(
    () =>
      boardKind === 'plan'
        ? {
            done: state.plan.items.filter((i) => i.status === 'done').length,
            total: state.plan.items.length,
            inProgress: state.plan.items.filter((i) => i.status === 'in_progress').length,
          }
        : undefined,
    [boardKind, state.plan.items]
  );

  const currentNavView: NavView = focusRoomOpen ? 'focus' : activeView;
  const viewPanelVariants = useMemo(
    () => ({
      initial: (dir: 1 | -1) =>
        prefersReduced ? { opacity: 0 } : { opacity: 0, y: dir * 12, scale: 0.994 },
      animate: {
        opacity: 1,
        y: 0,
        scale: 1,
        pointerEvents: 'auto' as const,
        transition: prefersReduced ? { duration: 0.12 } : VIEW_TRANSITION,
      },
      exit: (dir: 1 | -1) =>
        prefersReduced
          ? { opacity: 0, transition: { duration: 0.1 } }
          : {
              opacity: 0,
              y: -dir * 8,
              scale: 0.994,
              pointerEvents: 'none' as const,
              transition: VIEW_EXIT_TRANSITION,
            },
    }),
    [prefersReduced]
  );

  const handleNavSelect = useCallback((view: NavView) => {
    ensureAudio();
    const fromIdx = NAV_ORDER.indexOf(currentNavView);
    const toIdx = NAV_ORDER.indexOf(view);
    if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
      setNavDirection(toIdx > fromIdx ? 1 : -1);
    }
    if (view === 'focus') {
      setFocusRoomOpen(true);
    } else {
      setFocusRoomOpen(false);
      startTransition(() => {
        setActiveView(view);
      });
    }
  }, [currentNavView]);

  // Daily Welcome-Back ritual: 1-click Daily Spark claim, Smart Momentum Launch and Collection shortcut.
  const checkinClaimed = hasClaimedCheckin(state.rewards, todayKey);
  const handleClaimCheckin = useCallback(() => {
    if (hasClaimedCheckin(state.rewards, todayKey)) {
      pushToast(language === 'en' ? 'Daily Spark already claimed today' : 'Hôm nay bạn đã nhận Tia sáng rồi', COLUMN_MAP.today.hue);
      return;
    }
    const gift = checkinReward(streak);
    dispatch({ type: 'COLLECTION_CHECKIN', today: todayKey, streak });
    if (!exam) playCollectSound('chime', 2);
    pushToast(
      language === 'en'
        ? `Daily Spark claimed: +${gift.gems} Gems, +${gift.xp} XP, Mochi Bond +${gift.bond}`
        : `Đã nhận Tia sáng: +${gift.gems} Gems, +${gift.xp} XP, gắn kết Mochi +${gift.bond}`,
      COLUMN_MAP.today.hue
    );
  }, [state.rewards, todayKey, streak, exam, language, pushToast]);
  const handleOpenCollection = useCallback(() => {
    setRankSection('shop');
    handleNavSelect('rank');
  }, [handleNavSelect]);
  const handleStartStreakSaver = useCallback(() => {
    handleStartCustomFocus(5, language === 'en' ? 'Streak Saver' : 'Giữ chuỗi');
  }, [handleStartCustomFocus, language]);
  const handleMomentumLaunch = useCallback(
    (launch: MomentumLaunch) => {
      if (launch.kind === 'task') {
        handleFocusStart('25/5', launch.taskId);
        setFocusRoomOpen(true);
      } else if (launch.kind === 'review') {
        setQuickReviewOpen(true);
      } else {
        handleStartStreakSaver();
      }
    },
    [handleFocusStart, handleStartStreakSaver]
  );
  const momentumLaunch = useMemo(
    () =>
      pickMomentumLaunch({
        topTask: pickTopPlanTask(state.plan.items),
        dueCount: todayCards.length,
        streak,
        todayFocusMin: Math.floor((state.focus.daily[todayKey] ?? 0) / 60),
      }),
    [state.plan.items, state.focus.daily, todayCards.length, streak, todayKey]
  );
  const welcomeHour = getZonedParts(now, state.settings.tz).hour;

  const lastViewRef=useRef(activeView);
  useEffect(()=>{
    if(activeView!==lastViewRef.current && !exam) playCollectSound('whoosh');
    lastViewRef.current=activeView;
  },[activeView,exam]);
  useEffect(() => {
    currentNavViewRef.current = currentNavView;
  }, [currentNavView]);

  const liveFocusMinutesSec = Math.floor(liveFocusSec / 60) * 60;
  const petEnding = Boolean(
    activeSession?.phase === 'focus' &&
      activeSession.status === 'active' &&
      activeSession.endsAt - now <= 10000
  );
  const petLevel = 1 + Math.floor((state.rewards?.xp ?? 0) / 250);
  const petSkin = state.rewards?.equipped.pet ?? '';
  const petStyleValue = useMemo(
    () => ({
      skin: petSkin,
      level: petLevel,
      exam,
      still: quietMotion,
      beatSync: effects.petBeatSync,
      ending: petEnding,
      stage,
    }),
    [petSkin, petLevel, exam, quietMotion, effects.petBeatSync, petEnding, stage]
  );
  const handleToggleExam = useCallback(
    () => dispatch({ type: 'COLLECTION_PREF', pref: 'exam', value: !exam }),
    [exam]
  );
  const handleKeepHighQuality = useCallback(
    () => handleUpdateSettings({ effects: { ...effects, autoQuality: false } }),
    [handleUpdateSettings, effects]
  );
  const activeSessionId = activeSession?.id ?? null;
  const handleHideCameraPreview = useCallback(() => {
    if (activeSessionId) setPreviewDismissedFor(activeSessionId);
  }, [activeSessionId]);

  return (
    <PetStyleContext.Provider value={petStyleValue}>
    <div
      className="win-app-shell"
      data-area={focusRoomOpen ? 'focus' : activeView === 'board' ? boardKind : activeView}
    >
      <StreakMoment saved={stage==='saved'} frozen={state.rewards?.frozen.length??0} language={language} quiet={exam}/>
      <FlyingXP total={state.rewards?.xp??0} amount={state.rewards?.lastXP??0} quiet={quietMotion||exam||!effects.rewardOrbs}/>
      <GlobalBackground
        background={state.settings.background}
        glassDimming={isGlassActive ? state.settings.glass.dimming : 0}
        resolvedTheme={resolvedTheme}
        allowVideo={perfCaps.allowVideoBackground}
      />
      {pageVisible && Boolean(state.settings.youtubeUrl?.trim()) && state.settings.musicVfxMode !== 'off' && !exam && (
        <Suspense fallback={null}>
          <MusicReactiveBg
            active={Boolean(state.settings.youtubeUrl?.trim())}
            youtubeUrl={state.settings.youtubeUrl}
            mode={state.settings.musicVfxMode}
            vfxIntensity={state.settings.musicVfxIntensity}
            shakeEnabled={state.settings.musicVfxShake}
            tier={effects.tier}
            performanceProfile={state.settings.performanceProfile}
            exam={exam}
            reducedMotion={Boolean(prefersReduced) || state.settings.reducedMotionPref === 'reduce'}
            petBeatSync={effects.petBeatSync}
          />
        </Suspense>
      )}
      {effects.debugHud && !exam && <VfxDebugHud language={language} />}
      {effects.autoQuality && !exam && (
        <VfxQualityNotice
          language={language}
          onKeepHigh={handleKeepHighQuality}
        />
      )}
      <TitleBar
        exam={exam} onExam={handleToggleExam}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenCommandPalette={openCommandPalette}
        tz={state.settings.tz}
        todayKey={todayKey}
        liveFocusSec={liveFocusMinutesSec}
        goalMinutes={state.focus.goalMinutes}
        isFocusRunning={isFocusRunning}
        onOpenFocus={openFocusRoom}
        isDesktop={isDesktop}
        language={language}
        onLanguageChange={handleLanguageChange}
        rankId={rankProgress.currentRank.id}
        rankLabel={s.rank.tiers[rankProgress.currentRank.id].title}
        lifetimeHours={Math.round((lifetimeFocusSec / 3600) * 10) / 10}
        rankEffectIntensity={rankIntensity}
        rankVfxStyle={rankVfxSpec.style}
        onOpenRank={openRankView}
        logoMood={appLogoState.mood}
        logoTooltip={appLogoState.tooltip}
        profileAvatar={state.settings.profileAvatar}
        profileName={state.settings.profileName}
        equippedFrame={state.rewards?.equipped.frame}
        leisureRemainingMs={leisureRun ? Math.max(0, leisureRun.endsAt - now) : 0}
      />

      <div className="win-body-frame">
        <NavRail
          activeView={currentNavView}
          onSelect={handleNavSelect}
          onPrefetch={prefetchNavView}
          todayCount={todayCards.length}
          isFocusRunning={isFocusRunning}
          language={language}
        />

        <main
          className={
            focusRoomOpen ? 'win-content-surface is-focus-room-open' : 'win-content-surface'
          }
        >
          <AnimatePresence initial={false} custom={navDirection}>
            {activeView === 'board' && (
              <motion.div
                key="view-board"
                className="view-panel view-board"
                custom={navDirection}
                variants={viewPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <SummaryStrip
                  reviewedToday={reviewedToday}
                  remainingToday={todayCards.length}
                  streak={streak}
                  liveFocusSec={liveFocusMinutesSec}
                  goalMinutes={state.focus.goalMinutes}
                  prioritySummary={prioritySummary}
                  retentionRate={retention.rate}
                  dueReviewCount={todayCards.length}
                  onOpenQuickReview={openQuickReview}
                  planProgress={planProgress}
                  ecosystemPulse={ecosystemPulse}
                  onRunEcosystemAction={handleRunEcosystemAction}
                  onOpenFocus={openFocusRoom}
                  language={language}
                />
                <BoardSwitcher
                  kind={boardKind}
                  onChange={setBoardKind}
                  language={language}
                  planCount={planActiveCount}
                  memoryCount={todayCards.length}
                  onOpenBulkImport={handleOpenBulkImport}
                >
                  {boardKind === 'plan' ? (
                    <PlanBoard
                      items={state.plan.items}
                      visibleItems={filteredPlanItems}
                      language={language}
                      learningLinks={ecosystemPulse.planLinkByPlanId}
                      onOpenLearningGoal={handleOpenLearningGoal}
                      onCreateLearningGoal={handleCreateLearningGoalFromPlan}
                      exams={state.exams}
                      todayKey={todayKey}
                      examState={state}
                      onAdd={handlePlanAdd}
                      onUpdate={handlePlanUpdate}
                      onMove={handlePlanMove}
                      onDelete={handlePlanDelete}
                      onToggleCheck={handlePlanToggleCheck}
                      onPromoteToReview={handlePromotePlanToReview}
                      onFocusItem={handlePlanFocus}
                    />
                  ) : (
                    <Board
                      cards={state.cards}
                      filteredCards={filteredCards}
                      deferredDueCount={duePlan.deferred.length}
                      currentDate={todayKey}
                      language={language}
                      onMoveLive={handleMoveLive}
                      onCommitDrop={handleCommitDrop}
                      onAddCard={handleAddCard}
                      onRemember={handleRemember}
                      onEasy={handleEasy}
                      onForget={handleForget}
                      onDelete={handleDelete}
                      onUpdate={handleUpdate}
                    />
                  )}
                </BoardSwitcher>
              </motion.div>
            )}

            {activeView === 'learning' && (
              <motion.div
                key="view-learning"
                className="view-panel"
                custom={navDirection}
                variants={viewPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <Suspense fallback={null}>
                  <LearningView
                    state={state}
                    todayKey={todayKey}
                    language={language}
                    dispatch={dispatch}
                    initialPrefillPlanId={pendingLearningPrefillPlanId}
                    onClearPrefillPlan={clearPendingLearningPrefill}
                    onCreateMemoryCard={handleCreateMemoryCardFromTopic}
                    onStartFocus={handleLearningStartFocus}
                    onJumpToPlan={handleJumpToPlan}
                    onToast={pushToast}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeView === 'calendar' && (
              <motion.div
                key="view-calendar"
                className="view-panel"
                custom={navDirection}
                variants={viewPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <Suspense fallback={null}>
                  <CalendarView
                    state={state}
                    todayKey={todayKey}
                    onOpenWeeklyReport={openWeeklyReport}
                    onOpenLearning={handleOpenLearningDefault}
                    onAddExam={handleAddExam}
                    onDeleteExam={handleDeleteExam}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeView === 'rank' && (
              <motion.div
                key="view-rank"
                className="view-panel"
                custom={navDirection}
                variants={viewPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <Suspense fallback={null}>
                  <nav className="rank-section-switch" aria-label={language==='en'?'Rank and collection':'Hạng và bộ sưu tập'}>
                    <button className="btn" aria-pressed={rankSection==='profile'} onClick={()=>setRankSection('profile')}>{language==='en'?'Rank profile':'Hồ sơ hạng'}</button>
                    <button className="btn" aria-pressed={rankSection==='shop'} onClick={()=>setRankSection('shop')}>{language==='en'?'Collection & shop':'Bộ sưu tập & cửa hàng'}</button>
                    <button className="btn" aria-pressed={rankSection==='board'} onClick={()=>setRankSection('board')}>{language==='en'?'Daily leaderboard':'Bảng xếp hạng ngày'}</button>
                  </nav>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={rankSection}
                      className="rank-subview-stage"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={prefersReduced ? { duration: 0.1 } : SUBVIEW_TRANSITION}
                    >
                      {rankSection==='board'?<div className="wlb-scroll"><DailyLeaderboard language={language} myMinutes={dayFocusMin}
                        myName={state.settings.profileName} myAvatar={state.settings.profileAvatar} myFrame={state.rewards?.equipped.frame}
                        dailyFocus={state.focus.daily} todayKey={todayKey} still={quietMotion} /></div>:
                      rankSection==='shop'?<div className="collection-scroll"><CollectionStudio state={state} dispatch={dispatch} today={todayKey} streak={streak}
                        rank={s.rank.tiers[rankProgress.currentRank.id].title} still={quietMotion}
                        status={richStatus} /></div>:
                      <RankProfileView richStatus={richStatus+' · 🔥 '+streak+(language==='en'?' days':' ngày')}
                        state={state}
                        language={language}
                        performanceProfile={state.settings.performanceProfile}
                        onChangeIntensity={handleChangeRankIntensity}
                        onPreviewRank={handlePreviewRank}
                      />}
                    </motion.div>
                  </AnimatePresence>
                </Suspense>
              </motion.div>
            )}

            {activeView === 'settings' && (
              <motion.div
                key="view-settings"
                className="view-panel"
                custom={navDirection}
                variants={viewPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <Suspense fallback={null}>
                  <SettingsView
                    state={state}
                    todayKey={todayKey}
                    isDesktop={isDesktop}
                    resolvedTheme={resolvedTheme}
                    onUpdateSettings={handleUpdateSettings}
                    onSetGoal={handleSetGoal}
                    onImportState={handleImportState}
                    onBulkAddCards={handleBulkAddCards}
                    onOpenRank={openRankView}
                    onTestNotify={handleTestNotify}
                    onReplayTour={handleReplayTour}
                    requestedCategory={settingsTabRequest}
                    isFocusActive={isFocusActive}
                    onPreviewReaction={handlePreviewIslandReaction}
                    onResetAll={handleResetAll}
                  />
                </Suspense>
              </motion.div>
            )}
          </AnimatePresence>

          {(focusRoomOpen || focusRoomEver || Boolean(activeSession)) && (
            <Suspense fallback={null}>
              <FocusRoom
                open={focusRoomOpen}
                immersive={immersive}
                onExitImmersive={exitImmersive}
                state={state}
                now={now}
                todayKey={todayKey}
                liveFocusSec={liveFocusSec}
                streak={streak}
                isDesktop={isDesktop}
                guardState={focusGuardState}
                onToggleExam={handleToggleExam}
                onMinimize={closeFocusRoom}
                onPopOutMiniClock={popOutMiniClock}
                onStart={handleFocusStart}
                onPause={handleFocusPause}
                onResume={handleFocusResume}
                onStop={handleFocusStop}
                onStartBreak={handleFocusStartBreak}
                onSkipBreak={handleFocusSkipBreak}
                onStartLeisure={handleLeisureStart}
                onExtendLeisure={handleLeisureExtend}
                onStopLeisure={handleLeisureStop}
                onUpdateSettings={handleUpdateSettings}
                onYoutubeActiveChange={setYoutubePlaying}
                onMusicStateChange={setIslandMusic}
                musicActionRef={musicActionRef}
                onTogglePlanCheck={handlePlanToggleCheck}
                activeLearningMission={ecosystemPulse.activeMission}
                onToggleLearningStep={handleToggleLearningStep}
                onOpenLearning={handleOpenLearningDefault}
                onSaveReflection={handleSaveFocusReflection}
                rankVfxStyle={rankVfxSpec.style}
                preselect={focusPreselect}
                zenRequestNonce={zenRequestNonce}
                intentionOverride={intentionOverride}
                dueCardCount={todayCards.length}
                onOpenQuickReview={openQuickReview}
                onStartCustomFocus={handleStartCustomFocus}
              />
            </Suspense>
          )}
          <DailyWelcomeBanner
            language={language}
            todayKey={todayKey}
            hour={welcomeHour}
            streak={streak}
            rewards={state.rewards}
            dueCount={todayCards.length}
            launch={momentumLaunch}
            hidden={exam || focusRoomOpen || Boolean(activeSession)}
            onClaim={handleClaimCheckin}
            onLaunch={handleMomentumLaunch}
            onOpenCollection={handleOpenCollection}
          />
        </main>
      </div>

      <BulkImportModal
        open={bulkImportOpen}
        language={language}
        existingTitles={existingCardTitles}
        onClose={handleCloseBulkImport}
        onImport={handleBulkImportCards}
      />

      <FocusMini
        visible={!focusRoomOpen}
        state={state}
        now={now}
        todayKey={todayKey}
        liveFocusSec={liveFocusSec}
        youtubePlaying={youtubePlaying}
        guardStatus={miniGuardStatus}
        isDesktop={isDesktop}
        onSetGoal={handleSetGoal}
        onOpenRoom={openFocusRoom}
        onQuickStart25={handleQuickStart25}
        onTogglePause={handleToggleMiniPause}
        onPopOutDesktop={popOutMiniClock}
      />


      <RewardFeedback reward={exam?null:rewardEvent} onDismiss={dismissReward} language={language} />

      {visibleFocusWarning && (
        <Suspense fallback={null}>
          <FocusWarningOverlay
            warning={visibleFocusWarning}
            guardStatus={focusGuardState.status}
            guardReason={focusGuardState.reason}
            guardDrowsy={focusGuardState.drowsy}
            language={language}
            petEnabled={state.settings.focusPetEnabled}
            onRepeat={handleWarningRepeat}
            onRecommit={handleWarningRecommit}
            onEmergencyExit={handleWarningEmergencyExit}
          />
        </Suspense>
      )}

      <AnimatePresence>
        {focusShieldEvent && (
          <Suspense fallback={null}>
            <FocusShieldOverlay
              event={focusShieldEvent}
              language={language}
              rulesLocked={Boolean(state.settings.windowGuardLockDuringFocus && isFocusActive)}
              onReturnToFocus={() => setFocusShieldEvent(null)}
              onAllowSuggestion={handleAllowShieldSuggestion}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {(weeklyReport.open || weeklyEver) && (
        <Suspense fallback={null}>
          <WeeklyReportModal
            open={weeklyReport.open}
            state={state}
            todayKey={todayKey}
            language={language}
            initialWeek={weeklyReport.week}
            onClose={closeWeeklyReport}
          />
        </Suspense>
      )}

      <PlanDoneAsk
        ask={celebrateOpen ? null : planAsk}
        language={language}
        onDone={handlePlanAskDone}
        onReview={handlePlanAskReview}
        onKeep={handlePlanAskKeep}
      />

      {celebrateOpen && (
        <Suspense fallback={null}>
          <CelebrationOverlay
            open={celebrateOpen}
            mode={celebrateMode}
            language={language}
            goalMinutes={state.focus.goalMinutes}
            reviewedToday={reviewedToday}
            liveFocusSec={liveFocusSec}
            streak={streak}
            praise={celebratePraise}
            focusMinutes={celebrateFocus?.focusMinutes}
            breakMinutes={celebrateFocus?.breakMinutes}
            sessionQuality={celebrateQuality}
            rewards={state.rewards} quietRewards={quietMotion||exam}
            rankSurge={celebrationRankSurge}
            vfxSpec={rankVfxSpec}
            rankIntensity={rankIntensity}
            performanceProfile={state.settings.performanceProfile}
            reduceDecorativeMotion={state.settings.reducedMotionPref === 'reduce' || exam}
            fullscreenVfx={effects.celebration}
            petEnabled={state.settings.focusPetEnabled}
            onStartBreak={celebrateFocus ? handleFocusStartBreak : undefined}
            onBankBreak={celebrateFocus ? handleFocusSkipBreak : undefined}
            activeLearningMissionTitle={ecosystemPulse.activeMission?.title}
            onOpenLearning={handleCelebrateOpenLearning}
            onClose={closeCelebrate}
          />
        </Suspense>
      )}

      {state.settings.showCameraPreview &&
        focusGuardState.cameraActive &&
        isFocusActive &&
        activeSession &&
        previewDismissedFor !== activeSession.id && (
          <Suspense fallback={null}>
            <CameraPreview
              guard={focusGuardState}
              guardRunning={isFocusActive && state.settings.focusGuardEnabled}
              language={language}
              placement={focusRoomOpen ? 'room' : 'board'}
              onHide={handleHideCameraPreview}
            />
          </Suspense>
        )}

      {(quickReviewOpen || quickEver) && (
        <Suspense fallback={null}>
          <QuickReviewModal
            open={quickReviewOpen}
            cards={todayCards}
            language={language}
            onRemember={handleRemember}
            onEasy={handleEasy}
            onForget={handleForget}
            onClose={closeQuickReview}
          />
        </Suspense>
      )}

      {(cmdOpen || cmdEver) && (
        <Suspense fallback={null}>
          <CommandPalette
            open={cmdOpen}
            cards={state.cards}
            planItems={state.plan.items}
            language={language}
            onClose={closeCommandPalette}
            onNavigate={handleNavSelect}
            onSwitchBoard={handleSwitchBoard}
            onOpenQuickReview={openQuickReview}
            onOpenWeeklyReport={openWeeklyReport}
            onStartFocus25={handleQuickStart25}
            onStartCustomFocus={handleStartCustomFocus}
            onTogglePureZen={handleTogglePureZen}
            onApplyStudyScene={handleApplyStudyScene}
            onToggleExam={handleToggleExam}
            onToggleDynamicIsland={popOutMiniClock}
            onSelectCardSearch={handleSelectCardSearch}
            onOpenCollection={handleOpenCollection}
            onStartStreakSaver={handleStartStreakSaver}
            onClaimCheckin={handleClaimCheckin}
            onOpenShortcuts={openShortcuts}
            checkinClaimed={checkinClaimed}
          />
        </Suspense>
      )}

      <GestureHud
        phase={gesturesActive ? focusGuardState.gesturePhase : 'idle'}
        progress={focusGuardState.gestureProgress}
        flash={gestureFlash}
        language={language}
      />

      {(rankOverlay?.open || rankOverlayEver) && rankOverlay && (
        <Suspense fallback={null}>
          <RankUpOverlay
            open={rankOverlay.open && !exam}
            fromRank={rankOverlay.fromRank}
            toRank={rankOverlay.toRank}
            intensity={rankIntensity}
            performanceProfile={state.settings.performanceProfile}
            language={language}
            isPreview={rankOverlay.isPreview}
            onClose={closeRankOverlay}
          />
        </Suspense>
      )}

      {friendsRankUp && (
        <Suspense fallback={null}>
          <FriendsRankUp
            open={Boolean(friendsRankUp)}
            change={friendsRankUp}
            language={language}
            tier={effects.tier}
            exam={exam}
            meAvatar={state.settings.profileAvatar}
            meFrame={state.rewards?.equipped.frame}
            onClose={closeFriendsRankUp}
          />
        </Suspense>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutsModal open={shortcutsOpen} language={language} onClose={closeShortcuts} />
        </Suspense>
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} language={language} />

      <AnimatePresence>
        {tourOpen && (
          <Suspense fallback={null}>
            <OnboardingTour
              open={tourOpen}
              language={language}
              theme={resolvedTheme}
              onUpdateSettings={handleUpdateSettings}
              onNavigate={handleNavSelect}
              onSelectBoardKind={handleSwitchBoard}
              onSelectRankSection={handleTourSelectRankSection}
              onSelectSettingsTab={handleTourSelectSettingsTab}
              onQuickStartFocus={handleTourQuickStart}
              onSetDailyGoal={(goalMinutes) => dispatch({ type: 'SET_GOAL', goalMinutes })}
              onComplete={handleCompleteTour}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </div></PetStyleContext.Provider>
  );
}

export default App;
