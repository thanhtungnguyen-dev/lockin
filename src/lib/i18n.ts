import { diffDays, formatGmt, parseDateKey, weekdayOf } from './time';
import type { AppLanguage, ColumnId } from '../types';

export type { AppLanguage };

export interface LocalizedColumnLabels {
  title: string;
  shortTitle: string;
  description: string;
}

const COLUMN_LABELS: Record<AppLanguage, Record<ColumnId, LocalizedColumnLabels>> = {
  vi: {
    backlog: {
      title: 'Việc',
      shortTitle: 'Việc',
      description: 'Tất cả việc cần làm và học',
    },
    today: {
      title: 'Hôm nay',
      shortTitle: 'Hôm nay',
      description: 'Ưu tiên xử lý và ôn trong ngày',
    },
    r1: {
      title: 'Lần 1 · sau 1 ngày',
      shortTitle: '1 ngày',
      description: 'Ôn lại sau 1 ngày',
    },
    r3: {
      title: 'Lần 2 · sau 3 ngày',
      shortTitle: '3 ngày',
      description: 'Ôn lại sau 3 ngày',
    },
    r7: {
      title: 'Lần 3 · sau 7 ngày',
      shortTitle: '7 ngày',
      description: 'Ôn lại sau 1 tuần',
    },
    r14: {
      title: 'Lần 4 · sau 14 ngày',
      shortTitle: '14 ngày',
      description: 'Ôn lại sau 2 tuần',
    },
    r30: {
      title: 'Lần 5 · sau 30 ngày',
      shortTitle: '30 ngày',
      description: 'Củng cố sau 1 tháng',
    },
    done: {
      title: 'Đã thuộc',
      shortTitle: 'Đã thuộc',
      description: 'Đã ghi nhớ vững vàng',
    },
  },
  en: {
    backlog: {
      title: 'Backlog',
      shortTitle: 'Backlog',
      description: 'All tasks and study topics',
    },
    today: {
      title: 'Today',
      shortTitle: 'Today',
      description: 'Prioritize and review today',
    },
    r1: {
      title: 'Round 1 · 1 day',
      shortTitle: '1d',
      description: 'Review after 1 day',
    },
    r3: {
      title: 'Round 2 · 3 days',
      shortTitle: '3d',
      description: 'Review after 3 days',
    },
    r7: {
      title: 'Round 3 · 7 days',
      shortTitle: '7d',
      description: 'Review after 1 week',
    },
    r14: {
      title: 'Round 4 · 14 days',
      shortTitle: '14d',
      description: 'Review after 2 weeks',
    },
    r30: {
      title: 'Round 5 · 30 days',
      shortTitle: '30d',
      description: 'Consolidate after 1 month',
    },
    done: {
      title: 'Mastered',
      shortTitle: 'Mastered',
      description: 'Solidly retained in memory',
    },
  },
};

const ROUND_INFO: Partial<Record<ColumnId, { round: number; days: number }>> = {
  r1: { round: 1, days: 1 },
  r3: { round: 2, days: 3 },
  r7: { round: 3, days: 7 },
  r14: { round: 4, days: 14 },
  r30: { round: 5, days: 30 },
};

export function getColumnLabels(colId: ColumnId, lang: AppLanguage): LocalizedColumnLabels {
  return COLUMN_LABELS[lang][colId];
}

export function getRoundChipLabelLang(
  colId: ColumnId | undefined,
  lang: AppLanguage
): string | null {
  if (!colId) return null;
  const info = ROUND_INFO[colId];
  if (!info) return null;
  return lang === 'en'
    ? `From Round ${info.round} · ${info.days}d`
    : `Từ Lần ${info.round} · ${info.days} ngày`;
}

const WEEKDAYS_LONG: Record<AppLanguage, readonly string[]> = {
  vi: ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

const WEEKDAYS_CAL_HEADERS: Record<AppLanguage, readonly string[]> = {
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_LONG_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getWeekdayHeaders(lang: AppLanguage): readonly string[] {
  return WEEKDAYS_CAL_HEADERS[lang];
}

export function formatDateLabel(key: string, lang: AppLanguage): string {
  const { month, day } = parseDateKey(key);
  const wd = WEEKDAYS_LONG[lang][weekdayOf(key)];
  if (lang === 'en') {
    const mon = MONTHS_SHORT_EN[Math.max(0, Math.min(11, month - 1))];
    return `${wd}, ${mon} ${day}`;
  }
  return `${wd}, ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

export function formatShortDate(key: string, lang: AppLanguage): string {
  const { month, day } = parseDateKey(key);
  if (lang === 'en') {
    const mon = MONTHS_SHORT_EN[Math.max(0, Math.min(11, month - 1))];
    return `${mon} ${day}`;
  }
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

export function formatMonthYear(year: number, month: number, lang: AppLanguage): string {
  if (lang === 'en') {
    const mon = MONTHS_LONG_EN[Math.max(0, Math.min(11, month - 1))];
    return `${mon} ${year}`;
  }
  return `Tháng ${month}, ${year}`;
}

export function formatDuration(totalSeconds: number, lang: AppLanguage): string {
  const mins = Math.max(0, Math.floor(totalSeconds / 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (lang === 'en') {
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  }
  if (h > 0 && m > 0) return `${h}g ${m}p`;
  if (h > 0) return `${h}g`;
  return `${m}p`;
}

export function formatGoal(goalMinutes: number, lang: AppLanguage): string {
  const h = Math.floor(goalMinutes / 60);
  const m = goalMinutes % 60;
  if (lang === 'en') {
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  }
  if (h > 0 && m > 0) return `${h}g ${m}p`;
  if (h > 0) return `${h}g`;
  return `${m}p`;
}

export function formatGoalHoursChip(minutes: number, lang: AppLanguage): string {
  const h = minutes / 60;
  return lang === 'en' ? `${h}h` : `${h}g`;
}

export function formatDueRelative(dueAt: string, todayKey: string, lang: AppLanguage): string {
  const delta = diffDays(todayKey, dueAt);
  if (lang === 'en') {
    if (delta < 0) return `Overdue ${Math.abs(delta)}d`;
    if (delta === 0) return 'Due today';
    if (delta === 1) return 'Tomorrow';
    return `In ${delta}d`;
  }
  if (delta < 0) return `Quá hạn ${Math.abs(delta)} ngày`;
  if (delta === 0) return 'Đến hạn hôm nay';
  if (delta === 1) return 'Ngày mai';
  return `Còn ${delta} ngày`;
}

export function getAutoTzLabelLang(ms: number, lang: AppLanguage): string {
  const offset = -new Date(ms).getTimezoneOffset();
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    zone = '';
  }
  const gmt = formatGmt(offset);
  const prefix = lang === 'en' ? 'Auto' : 'Tự động';
  return zone ? `${prefix} – ${gmt} (${zone})` : `${prefix} – ${gmt}`;
}

export interface AppStrings {
  app: {
    name: string;
    docTitle: string;
  };
  nav: {
    ariaLabel: string;
    board: string;
    learning: string;
    calendar: string;
    focus: string;
    rank: string;
    settings: string;
  };
  titlebar: {
    searchPlaceholder: string;
    searchAria: string;
    clearSearch: string;
    clockAria: string;
    focusChip: (dur: string, goal: string) => string;
    openFocusAria: string;
    langSwitchAria: string;
  };
  summary: {
    ariaLabel: string;
    todayProgress: string;
    cardsUnit: string;
    streakLabel: string;
    daysUnit: (n: number) => string;
    focusToday: string;
    encourageEmpty: string;
    encourageDone: string;
    encourageLeft: (n: number) => string;
  };
  board: {
    todayWorkGroup: string;
    spacedScheduleGroup: string;
    todayReviewSection: string;
    deferredDue: (n: number) => string;
    todayNewSection: string;
    emptyColumn: string;
    emptyToday: string;
    addCardTrigger: string;
    addCardTitlePlaceholder: string;
    addCardTagPlaceholder: string;
    addCardSubmit: string;
    addCardCancel: string;
    dropToast: (colId: ColumnId) => string;
  };
  card: {
    remember: string;
    easy: string;
    forget: string;
    editAria: string;
    deleteAria: string;
    save: string;
    cancel: string;
    titlePlaceholder: string;
    tagPlaceholder: string;
    notePlaceholder: string;
    duePrefix: string;
    stageLabel: (stage: number) => string;
  };
  calendar: {
    title: string;
    subtitle: string;
    prevMonth: string;
    nextMonth: string;
    todayBtn: string;
    dueCount: (n: number) => string;
    reviewedCount: (n: number) => string;
    focusLabel: string;
    dueHeading: string;
    reviewedHeading: string;
    emptyDay: string;
    legendDue: string;
    legendReviewed: string;
    legendFocus: string;
    resultRemember: string;
    resultEasy: string;
    resultForget: string;
  };
  focus: {
    badge: string;
    minimize: string;
    statusActive: string;
    statusPaused: string;
    statusBreak: string;
    statusBreakOffer: string;
    statusIdle: string;
    sessionsToday: (n: number) => string;
    todayGoalProgress: (dur: string, goal: string) => string;
    presetLabel: string;
    presetCustom: string;
    focusMinLabel: string;
    breakMinLabel: string;
    taskLabel: string;
    taskNone: string;
    startBtn: string;
    pauseBtn: string;
    resumeBtn: string;
    stopBtn: string;
    startBreakBtn: (mins: number) => string;
    skipBreakBtn: string;
    breakOfferHeading: string;
    breakOfferSub: (mins: number) => string;
    youtubeTitle: string;
    youtubeHint: string;
    youtubePlaceholder: string;
    youtubeInvalid: string;
    youtubeClear: string;
    youtubeChange: string;
    youtubePlaying: string;
    guardIdle: string;
    guardOff: string;
    guardStarting: string;
    guardWatching: string;
    guardCameraOnly: string;
    guardDistractedPhone: string;
    guardDistractedAway: string;
    guardDistractedLooking: string;
    guardDrowsy: string;
    guardPosture: string;
    guardDenied: string;
    guardUnsupported: string;
    guardError: string;
    guardStalled: string;
    qualityLabel: string;
    qualityScore: (pct: number) => string;
    qualityPerfectBadge: string;
    qualityPhoneCount: (n: number) => string;
    qualityAwayCount: (n: number) => string;
    qualityLookingCount: (n: number) => string;
    qualityDrowsyCount: (n: number) => string;
    qualityPostureCount: (n: number) => string;
    qualityZeroDistractions: string;
    qualitySummaryLine: (pct: number, distractions: number) => string;
    distraction7dTitle: string;
    distraction7dZero: string;
    distraction7dTotal: (n: number) => string;
    miniAria: string;
    miniClockAria: string;
    miniDragTitle: string;
    miniPauseTitle: string;
    miniResumeTitle: string;
    miniExpandTitle: string;
    miniToday: (dur: string) => string;
    miniGoalLabel: string;
    miniMusicTitle: string;
    floatClock: string;
    floatClockTitle: string;
    endsAt: (timeStr: string) => string;
    intentionLabel: string;
    intentionPlaceholder: string;
    tabAmbient: string;
    tabYoutube: string;
    ambientHint: string;
    ambientVolume: string;
    ambientStop: string;
    ambientMuteToggle: string;
    ambientTracks: {
      rain: { name: string; sub: string };
      brown: { name: string; sub: string };
      cafe: { name: string; sub: string };
      hearth: { name: string; sub: string };
    };
    todayGoalPct: (pct: number) => string;
    todaySessionsEmpty: string;
    todayAvgQuality: (score: number) => string;
    todayStreak: (days: number) => string;
    breakCue: string;
    focusCueIdle: string;
    focusCueActive: string;
    shortcutHint: string;
    checklistDone: (done: number, total: number) => string;
    historyAria: string;
    historyTitle: string;
    historySub: (met: number, todayDur: string) => string;
    historyGoalLine: (goal: string) => string;
    historyTodayShort: string;
    historyDailyGoal: string;
    historyCustom: string;
    historyDecGoal: string;
    historyIncGoal: string;
    historyOpenRoom: string;
    historyQuickStart: string;
  };
  settings: {
    title: string;
    subtitle: string;
    secLanguage: string;
    langLabel: string;
    langDesc: string;
    langVi: string;
    langEn: string;
    secTimezone: string;
    tzLabel: string;
    tzDesc: string;
    tzCurrent: (clock: string, date: string, gmt: string) => string;
    secNotify: string;
    notifyLabel: string;
    notifyDesc: string;
    notifyDesktopReady: string;
    notifyPermGranted: string;
    notifyPermDenied: string;
    notifyPermPrompt: string;
    notifyRequestBtn: string;
    morningLabel: string;
    morningDesc: string;
    eveningLabel: string;
    eveningDesc: string;
    testNotifyBtn: string;
    secAudio: string;
    soundLabel: string;
    soundDesc: string;
    volumeLabel: string;
    volumeDesc: string;
    previewLabel: string;
    previewDesc: string;
    previewReview: string;
    previewNudge: string;
    previewCelebrate: string;
    voiceLabel: string;
    voiceDesc: string;
    voiceTestBtn: string;
    kickoffVoiceLabel: string;
    kickoffVoiceDesc: string;
    secFocus: string;
    goalLabel: string;
    goalDesc: string;
    focusPetLabel: string;
    focusPetDesc: string;
    guardLabel: string;
    guardDesc: string;
    guardThresholdLabel: string;
    guardThresholdDesc: string;
    guardThresholdOpt: (sec: number) => string;
    phoneThresholdLabel: string;
    phoneThresholdDesc: string;
    phoneThresholdOpt: (sec: number) => string;
    drowsyLabel: string;
    drowsyDesc: string;
    strictWarningLabel: string;
    strictWarningDesc: string;
    reviewCapLabel: string;
    reviewCapDesc: string;
    reviewCapNone: string;
    themeLabel: string;
    themeDesc: string;
    themeLight: string;
    themeDark: string;
    themeAuto: string;
    postureLabel: string;
    postureDesc: string;
    postureThresholdLabel: string;
    postureThresholdDesc: string;
    postureThresholdOpt: (sec: number) => string;
    gestureLabel: string;
    gestureDesc: string;
    gestureSwapLabel: string;
    gestureSwapDesc: string;
    secDesktop: string;
    trayLabel: string;
    trayDesc: string;
    startupLabel: string;
    startupDesc: string;
    startupMinimizedLabel: string;
    startupMinimizedDesc: string;
    startupStatusOn: string;
    startupStatusOff: string;
    startupStatusMinimized: string;
    startupDevNote: string;
    secData: string;
    backupExportLabel: string;
    backupExportDesc: string;
    backupExportBtn: string;
    backupImportLabel: string;
    backupImportDesc: string;
    backupImportBtn: string;
    backupImportConfirm: (cardCount: number) => string;
    backupErrorInvalidJson: string;
    backupErrorInvalidSchema: string;
    backupErrorReadFailed: string;
    autoBackupLabel: string;
    autoBackupDesc: string;
    autoBackupEmpty: string;
    autoBackupRestoreBtn: string;
    autoBackupRefreshBtn: string;
    bulkImportLabel: string;
    bulkImportDesc: string;
    bulkImportPlaceholder: string;
    bulkImportFileBtn: string;
    bulkImportBtn: (count: number) => string;
    bulkImportPreview: (count: number) => string;
    bulkImportSuccess: (count: number) => string;
    resetLabel: string;
    resetDesc: string;
    resetBtn: string;
    resetConfirm: string;
  };
  reward: {
    rememberTitle: string;
    rememberBadge: (round: number | undefined, shortTitle: string) => string;
    rememberSub: (colTitle: string) => string;
    easyTitle: string;
    easyBadge: (round: number | undefined, shortTitle: string) => string;
    easySub: (colTitle: string) => string;
    forgetTitle: string;
    forgetBadge: string;
    forgetSub: (colTitle: string) => string;
    masteredTitle: string;
    masteredBadge: string;
    masteredEasyBadge: string;
    masteredSub: (cardTitle: string) => string;
    focusCompleteTitle: string;
    focusCompleteBadge: (mins: number) => string;
    focusCompleteSub: (breakMins: number) => string;
    focusPerfectTitle: string;
    focusPerfectBadge: (pct: number) => string;
    focusPerfectSub: string;
    comboTitle: (n: number) => string;
    comboBadge: string;
    comboSub: string;
    autoPauseTitle: string;
    autoPauseBadge: string;
    autoPauseSub: string;
    drowsyTitle: string;
    drowsyBadge: string;
    drowsySub: string;
    postureTitle: string;
    postureBadge: string;
    postureSub: string;
    nudgePhoneTitle: string;
    nudgePhoneSub: (sec: number) => string;
    nudgeAwayTitle: string;
    nudgeAwaySub: (sec: number) => string;
    nudgeLookingTitle: string;
    nudgeLookingSub: (sec: number) => string;
  };
  focusWarning: {
    badge: (level: number) => string;
    titlePhone: string;
    titleAway: string;
    titleLooking: string;
    titleDrowsy: string;
    bodyPhone: (duration: string) => string;
    bodyAway: (duration: string) => string;
    bodyLooking: (duration: string) => string;
    bodyDrowsy: (duration: string) => string;
    distractedFor: (duration: string) => string;
    timerPaused: string;
    timerRunning: string;
    holdButton: string;
    holdingButton: string;
    waitingCamera: string;
    hintHold: string;
    hintCamera: string;
    cannotDismiss: string;
    resumedToast: string;
    dialogLabel: string;
    emergencyExit: string;
    emergencyToast: string;
  };
  celebration: {
    goalBadge: (goal: string) => string;
    allDoneBadge: string;
    goalTitle: string;
    allDoneTitle: string;
    goalSub: (goal: string) => string;
    allDoneSub: string;
    statReviewed: (n: number) => string;
    statFocusPrefix: string;
    statStreak: (n: number) => string;
    continueBtn: string;
  };
  gesture: {
    holdPalm: string;
    armedTitle: string;
    armedSub: string;
    holdFist: string;
    actionBack: string;
    actionForward: string;
    actionCloseFocus: string;
  };
  toast: {
    cardAdded: string;
    cardUpdated: string;
    cardDeleted: string;
    movedTo: (colTitle: string) => string;
    easyMovedTo: (colTitle: string) => string;
    forgotTo: (colTitle: string) => string;
    dueReturned: (n: number) => string;
    focusCompleted: (mins: number) => string;
    breakEnded: string;
    goalReached: (goal: string) => string;
    goalSet: (goal: string) => string;
    testNotifySent: string;
    dataReset: string;
    backupExported: string;
    backupImported: (cardCount: number) => string;
  };
  notify: {
    dueTitle: (n: number) => string;
    dueRoundPart: (round: number, days: number, count: number) => string;
    dueExtra: (shown: string, extraCount: number) => string;
    morningTitle: string;
    morningBodyBoth: (rev: number, nw: number) => string;
    morningBodyNew: (nw: number) => string;
    eveningTitle: string;
    eveningBody: (rev: number, streak: number) => string;
    focusEndTitle: string;
    focusEndBody: (fMins: number, bMins: number) => string;
    focusGoalTitle: string;
    focusGoalBody: (fMins: number, goalText: string) => string;
    breakEndTitle: string;
    breakEndBody: string;
    goalTitle: string;
    goalBody: (goalText: string) => string;
    allDoneTitle: string;
    allDoneBody: string;
    autoPauseTitle: string;
    autoPauseBody: string;
    drowsyTitle: string;
    drowsyBody: string;
    postureTitle: string;
    postureBody: string;
    testTitle: string;
    testBody: (hm: string, todayCount: number) => string;
  };
  appearance: {
    themeLabel: string;
    themeLight: string;
    themeDark: string;
    themeAuto: string;
    bgTitle: string;
    bgDesc: string;
    bgUploadBtn: string;
    bgReplaceBtn: string;
    bgRemoveBtn: string;
    bgRestoreOriginal: string;
    bgFitLabel: string;
    bgFitCover: string;
    bgFitStretch: string;
    bgRecWindow: string;
    bgRecFullscreen: string;
    bgBrightness: string;
    bgDimming: string;
    bgBlur: string;
    bgPauseVideo: string;
    bgResumeVideo: string;
    bgRecent: string;
    bgGradients: string;
    bgSolid: string;
    bgSuggestedGlass: string;
    bgUnsupported: string;
    glassTitle: string;
    glassDesc: string;
    glassPresets: {
      original: string;
      soft: string;
      frosted: string;
      crystal: string;
      midnight: string;
      custom: string;
    };
    transparency: string;
    blur: string;
    dimming: string;
    tint: string;
    border: string;
    intensity: string;
    highlights: string;
    readability: string;
    resetBtn: string;
  };
  focusGuard2: {
    sectionTitle: string;
    sectionDesc: string;
    profilesLabel: string;
    profiles: Record<
      'mixed' | 'digital' | 'paper' | 'video_lecture' | 'custom',
      { title: string; desc: string }
    >;
    rulesLabel: string;
    defaultOnBadge: string;
    defaultOffBadge: string;
    rules: Record<
      'phone' | 'away' | 'lookingAway' | 'headDown' | 'drowsiness' | 'posture',
      { title: string; desc: string }
    >;
    paperCalloutTitle: string;
    paperCalloutDesc: string;
    migrationNotice: string;
    migrationDismissBtn: string;
  };
  rank: {
    pageTitle: string;
    pageSubtitle: string;
    honestDisclaimer: string;
    heroCumulativeLabel: string;
    heroCurrentLabel: string;
    heroNextLabel: string;
    heroRemainingHours: (hoursText: string) => string;
    heroMaxRankReached: string;
    heroHoursUnit: (hoursText: string) => string;
    intensityLabel: string;
    intensityOff: string;
    intensityMinimal: string;
    intensityBalanced: string;
    intensityEnhanced: string;
    milestonesTitle: string;
    milestones: {
      firstSession: string;
      hours10: string;
      hours100: string;
      hours1000: string;
      bestDay: string;
      streak: string;
    };
    milestoneUnlocked: string;
    milestoneLocked: string;
    collectionTitle: string;
    unlockedBadge: string;
    lockedBadge: string;
    previewBtn: string;
    replayBtn: string;
    tierThreshold: (minHours: number) => string;
    tiers: Record<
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
      | 'zenith',
      { title: string; subtitle: string }
    >;
    celebrationBadge: string;
    celebrationTitle: string;
    celebrationSub: (rankTitle: string) => string;
    celebrationDismissBtn: string;
    vfxLabels: Record<
      | 'metallic-spark'
      | 'electric-orbit'
      | 'blazing-flame'
      | 'solar-inferno'
      | 'prismatic-rainbow',
      string
    >;
  };
  ecosystem: {
    focusMissionTitle: string;
    rateUnderstandingCta: string;
    rateUnderstandingWithTitle: (title: string) => string;
    openLearningCta: string;
    nextStepLabel: string;
    stepsDone: (done: number, total: number) => string;
  };
  ambientStudio: {
    title: string;
    subtitle: string;
    badge: string;
    categories: Record<'rain' | 'nature' | 'cozy' | 'focus', string>;
    layers: Record<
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
      | 'fan',
      { title: string; desc: string }
    >;
    presetsLabel: string;
    presets: Record<
      | 'rainy_night'
      | 'deep_focus'
      | 'cozy_cafe'
      | 'forest_escape'
      | 'midnight_coding'
      | 'quiet_library'
      | 'ocean_retreat'
      | 'stormy_evening'
      | 'zen_mode',
      string
    >;
    masterVolume: string;
    playAll: string;
    pauseAll: string;
    resetMix: string;
    playingCount: (count: number) => string;
    offlineNote: string;
    savedMixesTitle: string;
    saveMixPlaceholder: string;
    saveMixBtn: string;
    applyMixBtn: string;
    deleteMixBtn: string;
    noSavedMixes: string;
    continuityTitle: string;
    startWithFocus: string;
    pauseDuringBreaks: string;
    continueAfterFocus: string;
    autoRestoreOnLaunch: string;
  };
  studyScenes: {
    title: string;
    subtitle: string;
    builtInLabel: string;
    customLabel: string;
    activeBadge: string;
    builtIn: Record<
      | 'rainy_night'
      | 'morning_cafe'
      | 'forest_retreat'
      | 'midnight_coding'
      | 'deep_work'
      | 'minimal_workspace',
      { name: string; desc: string }
    >;
    createPlaceholder: string;
    saveCurrentBtn: string;
    applyBtn: string;
    renameBtn: string;
    duplicateBtn: string;
    deleteBtn: string;
    restorePrevBtn: string;
    safetyNote: string;
  };
  performance: {
    title: string;
    subtitle: string;
    profiles: Record<
      'ultra' | 'balanced' | 'battery_saver',
      { title: string; badge?: string; desc: string }
    >;
    reducedMotionLabel: string;
    reducedMotionDesc: string;
    reducedMotionSystem: string;
    reducedMotionAlways: string;
  };
  learning: {
    badge: string;
    title: string;
    subtitle: string;
    activeGoalLabel: string;
    noGoalSelected: string;
    todayFocusLabel: string;
    dueReviewsLabel: (count: number) => string;
    nextAction: Record<'resume' | 'study' | 'resolve' | 'rest', string>;
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
    emptyPrefillHint: string;
    goalsTitle: string;
    newGoalBtn: string;
    pauseGoalBtn: string;
    resumeGoalBtn: string;
    finishGoalBtn: string;
    deleteGoalBtn: string;
    deleteGoalConfirm: (title: string) => string;
    goalStatus: Record<'queued' | 'active' | 'completed' | 'archived', string>;
    formTitle: string;
    prefillLabel: string;
    prefillNone: string;
    subjectLabel: string;
    subjectPlaceholder: string;
    outcomeLabel: string;
    outcomePlaceholder: string;
    levelLabel: string;
    levels: Record<'beginner' | 'intermediate' | 'advanced', string>;
    dailyMinutesLabel: string;
    deadlineLabel: string;
    topicsLabel: string;
    topicsHelp: string;
    topicsPlaceholder: string;
    notesLabel: string;
    notesPlaceholder: string;
    createGoalSubmit: string;
    cancel: string;
    missionTitle: string;
    planMissionBtn: string;
    planExtraMissionBtn: string;
    acceptReadyHint: string;
    estimatedMinutes: (minutes: number) => string;
    reasonLabel: string;
    kindLabels: Record<'learn' | 'practice' | 'review' | 'apply', string>;
    stepsTitle: string;
    stepsProgress: (done: number, total: number) => string;
    addStepPlaceholder: string;
    addStepBtn: string;
    removeStepAria: string;
    sendToPlanBtn: string;
    linkedPlanBadge: (num: number, statusLabel: string) => string;
    openPlanBtn: string;
    unlinkPlanBtn: string;
    startFocusBtn: string;
    deferBtn: string;
    adjustLabel: string;
    adjustEasier: string;
    adjustHarder: string;
    adjustShorter: string;
    adjustReview: string;
    completeMissionBtn: string;
    completeDrawerTitle: string;
    completeDrawerHint: string;
    evidenceLabel: string;
    evidencePlaceholder: string;
    feedbackTitle: string;
    outcomes: Record<
      'weak' | 'assisted' | 'success' | 'strong-success',
      { label: string; hint: string }
    >;
    submitCompleteBtn: string;
    topicMapTitle: string;
    topicCountLabel: (count: number) => string;
    masteryStatus: Record<'unseen' | 'learning' | 'weak' | 'comfortable' | 'mastered', string>;
    nextReviewPrefix: string;
    attemptsLabel: (count: number) => string;
    notesPanelTitle: string;
    notesToggleShow: string;
    notesToggleHide: string;
    notesEmptyHint: string;
    saveNotesBtn: string;
    notesSavedToast: string;
    openPlanHintTitle: string;
    openPlanHintCount: (count: number) => string;
    linkWarningTitle: string;
    linkWarningDesc: (count: number) => string;
  };
}

const VI_STRINGS: AppStrings = {
  app: {
    name: 'LockIn',
    docTitle: 'LockIn – Tập trung, Lên kế hoạch & Học lặp lại',
  },
  nav: {
    ariaLabel: 'Điều hướng chính',
    board: 'Bảng',
    learning: 'Học tập',
    calendar: 'Lịch',
    focus: 'Focus',
    rank: 'Hạng',
    settings: 'Cài đặt',
  },
  titlebar: {
    searchPlaceholder: 'Tìm việc, thẻ theo tên, ghi chú, nhãn hoặc #số',
    searchAria: 'Tìm kiếm thẻ theo từ khóa',
    clearSearch: 'Xóa từ khóa tìm kiếm',
    clockAria: 'Thời gian hiện tại',
    focusChip: (dur, goal) => `Focus hôm nay ${dur} / ${goal}`,
    openFocusAria: 'Mở phòng tập trung',
    langSwitchAria: 'Chuyển đổi ngôn ngữ',
  },
  summary: {
    ariaLabel: 'Tổng quan tiến độ hôm nay',
    todayProgress: 'Tiến độ hôm nay',
    cardsUnit: 'thẻ',
    streakLabel: 'Chuỗi ngày học',
    daysUnit: () => 'ngày',
    focusToday: 'Focus hôm nay',
    encourageEmpty: 'Kéo việc vào Hôm nay để bắt đầu ngày mới',
    encourageDone: 'Bạn đã hoàn thành toàn bộ việc hôm nay',
    encourageLeft: (n) => `Còn ${n} thẻ nữa là xong hôm nay`,
  },
  board: {
    todayWorkGroup: 'Làm việc hôm nay',
    spacedScheduleGroup: 'Lịch ôn lặp lại ngắt quãng',
    todayReviewSection: 'Cần ôn lại',
    deferredDue: (n) => `Còn ${n} thẻ đến hạn, sẽ ôn từ mai`,
    todayNewSection: 'Việc hôm nay',
    emptyColumn: 'Chưa có thẻ nào',
    emptyToday: 'Kéo thẻ vào đây để xử lý trong hôm nay',
    addCardTrigger: 'Thêm thẻ mới',
    addCardTitlePlaceholder: 'Nhập nội dung cần học hoặc làm…',
    addCardTagPlaceholder: 'Nhãn (tuỳ chọn, vd: Tiếng Anh)',
    addCardSubmit: 'Thêm thẻ',
    addCardCancel: 'Hủy',
    dropToast: (colId) => {
      if (colId === 'done') return 'Chúc mừng! Thẻ đã chuyển sang Đã thuộc';
      if (colId === 'today') return 'Đã đưa thẻ vào Hôm nay';
      if (colId === 'backlog') return 'Đã chuyển thẻ về danh sách Việc';
      return `Đã lên lịch ôn ở ${getColumnLabels(colId, 'vi').title}`;
    },
  },
  card: {
    remember: 'Nhớ',
    easy: 'Dễ',
    forget: 'Quên',
    editAria: 'Chỉnh sửa thẻ',
    deleteAria: 'Xóa thẻ',
    save: 'Lưu',
    cancel: 'Hủy',
    titlePlaceholder: 'Tiêu đề thẻ',
    tagPlaceholder: 'Nhãn',
    notePlaceholder: 'Ghi chú ngắn…',
    duePrefix: 'Ôn',
    stageLabel: (stage) => `Giai đoạn ${stage}/5`,
  },
  calendar: {
    title: 'Lịch ôn tập',
    subtitle: 'Theo dõi lịch thẻ đến hạn, số lượt ôn và thời gian Focus theo ngày',
    prevMonth: 'Tháng trước',
    nextMonth: 'Tháng sau',
    todayBtn: 'Hôm nay',
    dueCount: (n) => `${n} thẻ đến hạn`,
    reviewedCount: (n) => `${n} lượt ôn`,
    focusLabel: 'Focus',
    dueHeading: 'Thẻ đến hạn ôn',
    reviewedHeading: 'Lịch sử ôn trong ngày',
    emptyDay: 'Chưa có thẻ đến hạn hoặc hoạt động ôn tập trong ngày này.',
    legendDue: 'Đến hạn',
    legendReviewed: 'Đã ôn',
    legendFocus: 'Focus',
    resultRemember: 'Nhớ',
    resultEasy: 'Dễ',
    resultForget: 'Quên',
  },
  focus: {
    badge: 'Phòng tập trung',
    minimize: 'Thu nhỏ về bảng',
    statusActive: 'Đang tập trung',
    statusPaused: 'Đang tạm dừng',
    statusBreak: 'Đang nghỉ ngơi',
    statusBreakOffer: 'Hoàn thành phiên',
    statusIdle: 'Sẵn sàng',
    sessionsToday: (n) => `${n} phiên hôm nay`,
    todayGoalProgress: (dur, goal) => `Hôm nay ${dur} / ${goal}`,
    presetLabel: 'Nhịp tập trung',
    presetCustom: 'Tùy chỉnh',
    focusMinLabel: 'Tập trung (phút)',
    breakMinLabel: 'Nghỉ (phút)',
    taskLabel: 'Việc đang tập trung',
    taskNone: 'Tự do (không gắn việc nào)',
    startBtn: 'Bắt đầu tập trung',
    pauseBtn: 'Tạm dừng',
    resumeBtn: 'Tiếp tục',
    stopBtn: 'Kết thúc',
    startBreakBtn: (mins) => `Nghỉ ${mins} phút ngay`,
    skipBreakBtn: 'Cất vào quỹ',
    breakOfferHeading: 'Tuyệt vời! Đã hoàn thành phiên tập trung',
    breakOfferSub: (mins) => `Nghỉ ${mins} phút để nạp lại năng lượng trước phiên tiếp theo nhé.`,
    youtubeTitle: 'Nhạc nền YouTube',
    youtubeHint: 'Dán link YouTube hoặc Playlist để tự động phát (đã lọc quảng cáo)',
    youtubePlaceholder: 'Dán link YouTube (watch, youtu.be, playlist)…',
    youtubeInvalid: 'Link YouTube chưa hợp lệ — hãy dán URL video hoặc playlist.',
    youtubeClear: 'Tắt nhạc',
    youtubeChange: 'Đổi link',
    youtubePlaying: 'Đang phát nền',
    guardIdle: 'Giám sát tập trung · Camera đang tắt',
    guardOff: 'Giám sát tập trung · Đang tắt',
    guardStarting: 'Giám sát tập trung · Đang khởi động AI cục bộ…',
    guardWatching: 'Giám sát tập trung · Camera đang bật',
    guardCameraOnly: 'Cử chỉ tay · Camera đang bật',
    guardDistractedPhone: 'Đang cầm điện thoại',
    guardDistractedAway: 'Đang rời khỏi chỗ ngồi',
    guardDistractedLooking: 'Đang mất tập trung',
    guardDrowsy: 'Có dấu hiệu buồn ngủ',
    guardPosture: 'Đang ngồi cúi/lệch tư thế',
    guardDenied: 'Chưa cấp quyền camera cho Giám sát tập trung',
    guardUnsupported: 'Thiết bị không hỗ trợ camera cục bộ',
    guardError: 'Lỗi camera Giám sát tập trung',
    guardStalled: 'Tín hiệu camera bị treo',
    qualityLabel: 'Chất lượng tập trung',
    qualityScore: (pct) => `Tập trung sâu ${pct}%`,
    qualityPerfectBadge: 'Tập trung hoàn hảo',
    qualityPhoneCount: (n) => `${n} lần cầm điện thoại`,
    qualityAwayCount: (n) => `${n} lần rời bàn`,
    qualityLookingCount: (n) => `${n} lần xao nhãng`,
    qualityDrowsyCount: (n) => `${n} lần buồn ngủ`,
    qualityPostureCount: (n) => `${n} lần nhắc tư thế`,
    qualityZeroDistractions: 'Không xao nhãng · 0 lần cầm điện thoại',
    qualitySummaryLine: (pct, distractions) =>
      distractions === 0
        ? `Tập trung sâu ${pct}% · Không xao nhãng`
        : `Tập trung sâu ${pct}% · ${distractions} lần xao nhãng`,
    distraction7dTitle: 'Phân tích xao nhãng (7 ngày)',
    distraction7dZero: 'Rất sạch',
    distraction7dTotal: (n) => `${n} lần nhắc`,
    miniAria: 'Xem chi tiết thời gian Focus theo ngày và đặt mục tiêu',
    miniClockAria: 'Đồng hồ Focus thu gọn — kéo để di chuyển, bấm để mở phòng Focus',
    miniDragTitle: 'Kéo để di chuyển · Bấm để mở phòng Focus',
    miniPauseTitle: 'Tạm dừng',
    miniResumeTitle: 'Tiếp tục',
    miniExpandTitle: 'Mở phòng Focus',
    miniToday: (dur) => `Hôm nay ${dur}`,
    miniGoalLabel: 'Mục tiêu Focus',
    miniMusicTitle: 'Nhạc YouTube đang phát',
    floatClock: 'Đồng hồ nổi',
    floatClockTitle: 'Thu nhỏ cửa sổ và giữ đồng hồ đếm nổi trên màn hình Windows',
    endsAt: (timeStr) => `Xong lúc ${timeStr}`,
    intentionLabel: 'Chủ đích phiên này',
    intentionPlaceholder: 'Một việc rõ ràng muốn hoàn thành trong phiên này…',
    tabAmbient: 'Âm thanh nền',
    tabYoutube: 'YouTube',
    ambientHint: 'Âm thanh tạo trực tiếp offline, tự dịu xuống khi có giọng nhắc',
    ambientVolume: 'Âm lượng nền',
    ambientStop: 'Tắt',
    ambientMuteToggle: 'Tắt/mở âm nền',
    ambientTracks: {
      rain: { name: 'Mưa nhẹ', sub: 'Êm dịu, che tạp âm' },
      brown: { name: 'Sóng trầm', sub: 'Brown noise tập trung sâu' },
      cafe: { name: 'Quán vắng', sub: 'Không gian học ấm áp' },
      hearth: { name: 'Lò sưởi', sub: 'Than ấm thư giãn' },
    },
    todayGoalPct: (pct) => `${pct}% mục tiêu ngày`,
    todaySessionsEmpty: 'Chưa có phiên nào hoàn thành hôm nay — bắt đầu phiên đầu tiên nhé.',
    todayAvgQuality: (score) => `Độ sâu TB ${score}%`,
    todayStreak: (days) => `Chuỗi ${days} ngày`,
    breakCue: 'Đứng dậy vươn vai, uống ngụm nước và nhìn ra xa khoảng 6 mét trong 20 giây.',
    focusCueIdle: 'Chọn một việc, gõ một chủ đích ngắn rồi bấm Bắt đầu.',
    focusCueActive: 'Giữ nhịp thở đều — chỉ tập trung vào một việc trước mặt.',
    shortcutHint: 'Space: Chạy/Tạm dừng · M: Tắt/bật âm nền',
    checklistDone: (done, total) => `${done}/${total} bước xong`,
    historyAria: 'Lịch sử Focus 14 ngày và mục tiêu ngày',
    historyTitle: 'Thời gian Focus theo ngày',
    historySub: (met, todayDur) => `Đạt goal ${met}/14 ngày · Hôm nay: ${todayDur}`,
    historyGoalLine: (goal) => `Goal ${goal}`,
    historyTodayShort: 'Nay',
    historyDailyGoal: 'Mục tiêu mỗi ngày',
    historyCustom: 'Tùy chỉnh',
    historyDecGoal: 'Giảm mục tiêu 15 phút',
    historyIncGoal: 'Tăng mục tiêu 15 phút',
    historyOpenRoom: 'Mở phòng Focus',
    historyQuickStart: 'Bắt đầu 25 phút',
  },
  settings: {
    title: 'Cài đặt',
    subtitle: 'Tùy chỉnh ngôn ngữ, múi giờ, thông báo, âm thanh, giọng nói và Giám sát tập trung',
    secLanguage: 'Ngôn ngữ giao diện & giọng nói',
    langLabel: 'Ngôn ngữ ứng dụng',
    langDesc: 'Chuyển đổi toàn bộ giao diện, lịch, thông báo và giọng nói trợ lý giữa Tiếng Việt và English',
    langVi: 'Tiếng Việt',
    langEn: 'English',
    secTimezone: 'Múi giờ & Đồng hồ',
    tzLabel: 'Múi giờ hiển thị',
    tzDesc: 'Dùng để tính ngày đến hạn ôn tập và lịch Focus hàng ngày',
    tzCurrent: (clock, date, gmt) => `Hiện tại: ${clock} · ${date} (${gmt})`,
    secNotify: 'Thông báo Windows',
    notifyLabel: 'Bật thông báo nhắc ôn tập',
    notifyDesc: 'Tự động ẩn thông báo OS khi cửa sổ đang mở để tránh làm phiền',
    notifyDesktopReady: 'Đang chạy trên ứng dụng Windows · Thông báo sẵn sàng',
    notifyPermGranted: 'Trình duyệt đã cấp quyền thông báo',
    notifyPermDenied: 'Thông báo đang bị chặn trong trình duyệt',
    notifyPermPrompt: 'Chưa cấp quyền thông báo trình duyệt',
    notifyRequestBtn: 'Cấp quyền',
    morningLabel: 'Giờ nhắc buổi sáng',
    morningDesc: 'Gửi 1 thông báo nhắc các thẻ cần ôn trong khung giờ sáng',
    eveningLabel: 'Nhắc giữ chuỗi buổi tối',
    eveningDesc: 'Nhắc nhẹ nếu vẫn còn thẻ chưa ôn trong mục Hôm nay',
    testNotifyBtn: 'Gửi thông báo thử',
    secAudio: 'Âm thanh & Hiệu ứng',
    soundLabel: 'Âm thanh tương tác',
    soundDesc: 'Chuông marimba ấm áp khi ôn thẻ, nhắc tập trung và chúc mừng',
    volumeLabel: 'Âm lượng',
    volumeDesc: 'Áp dụng cho cả hiệu ứng âm thanh và giọng nói trợ lý',
    previewLabel: 'Nghe thử hiệu ứng',
    previewDesc: 'Kiểm tra nhanh âm thanh phản hồi của ứng dụng',
    previewReview: 'Ôn thẻ',
    previewNudge: 'Nhắc tập trung',
    previewCelebrate: 'Chúc mừng',
    voiceLabel: 'Giọng nói trợ lý cục bộ (offline)',
    voiceDesc: 'Nhắc nhở nhẹ nhàng khi mất tập trung/buồn ngủ và khen ngợi sau mỗi phiên Focus',
    voiceTestBtn: 'Nghe thử giọng',
    kickoffVoiceLabel: 'Lời chào bắt đầu phiên Focus',
    kickoffVoiceDesc: 'Phát một câu khích lệ ngắn gọn khi bắt đầu phiên tập trung mới',
    secFocus: 'Mục tiêu Focus & AI Camera cục bộ',
    goalLabel: 'Mục tiêu Focus hàng ngày',
    goalDesc: 'Hoàn thành mục tiêu để nhận hiệu ứng chúc mừng mỗi ngày',
    focusPetLabel: 'Bé Mochi trong phòng Focus',
    focusPetDesc: 'Mochi cổ vũ bạn khi tập trung và chợp mắt lúc nghỉ.',
    guardLabel: 'Giám sát tập trung cục bộ (AI camera nền)',
    guardDesc:
      'Chạy 100% offline trên máy, không lưu hay hiển thị hình ảnh. Tự hiệu chuẩn tư thế, nhắc giãn cách chống spam và tự tạm dừng sau ≥5 phút rời bàn.',
    guardThresholdLabel: 'Ngưỡng nhắc khi mất tập trung',
    guardThresholdDesc: 'Chỉ nhắc sau khi mất tập trung liên tục đủ thời gian này',
    guardThresholdOpt: (sec) => (sec === 120 ? '2 phút' : `${sec}s`),
    phoneThresholdLabel: 'Ngưỡng nhắc khi cầm điện thoại',
    phoneThresholdDesc: 'Cảnh báo sớm hơn khi AI phát hiện bạn đang cầm điện thoại trong phiên Focus',
    phoneThresholdOpt: (sec) => `${sec}s`,
    drowsyLabel: 'Phát hiện buồn ngủ / gật gù',
    drowsyDesc: 'Theo dõi nhắm mắt kéo dài và gật đầu để nhắc bạn vươn vai tỉnh táo',
    reviewCapLabel: 'Giới hạn thẻ ôn mỗi ngày',
    reviewCapDesc: 'Thẻ đến hạn vượt giới hạn sẽ ở lại cột cũ và quay về những ngày sau, thẻ cũ nhất trước. Thẻ mới không bị giới hạn.',
    reviewCapNone: 'Không giới hạn',
    themeLabel: 'Giao diện',
    themeDesc: 'Sáng, tối dịu mắt, hoặc tự động (tối từ 20:00 đến 6:00 theo múi giờ của app).',
    themeLight: 'Sáng',
    themeDark: 'Tối',
    themeAuto: 'Tự động',
    strictWarningLabel: 'Cảnh báo bắt buộc',
    strictWarningDesc:
      'Khi mất tập trung, hiện màn hình cảnh báo toàn màn hình: phải giữ nút xác nhận mới tắt được. Cảnh báo lặp lại sẽ nghiêm hơn và tạm dừng đồng hồ. Tắt để chỉ nhận thông báo nhẹ.',
    postureLabel: 'Nhắc tư thế ngồi chuẩn',
    postureDesc: 'Theo dõi tư thế ngồi cúi gần màn hình hoặc nghiêng vai để nhắc nhẹ giữ thẳng lưng',
    postureThresholdLabel: 'Ngưỡng nhắc tư thế',
    postureThresholdDesc: 'Chỉ nhắc nhẹ sau khi duy trì tư thế chưa chuẩn liên tục đủ thời gian này',
    postureThresholdOpt: (sec) => `${sec}s`,
    gestureLabel: 'Điều khiển bằng cử chỉ tay',
    gestureDesc: 'Tay nào cũng được: đưa tay sang phải để tiến tới, sang trái để lùi lại; giơ bàn tay mở, giữ yên rồi nắm lại để kết thúc Focus. Chạy khi có phiên Focus hoặc đang mở phòng Focus.',
    gestureSwapLabel: 'Đảo chiều trái / phải',
    gestureSwapDesc: 'Chỉ bật nếu đưa tay sang phải mà app lại hiểu là lùi lại (một số webcam tự lật gương)',
    secDesktop: 'Ứng dụng Windows',
    trayLabel: 'Thu xuống khay hệ thống khi đóng',
    trayDesc: 'Giữ LockIn chạy nền để nhắc lịch ôn tập và hoàn thành Focus đúng giờ',
    startupLabel: 'Khởi động cùng Windows',
    startupDesc: 'Tự động mở LockIn khi đăng nhập máy tính',
    startupMinimizedLabel: 'Mở ẩn vào khay hệ thống khi khởi động',
    startupMinimizedDesc: 'Chỉ chạy nền ở khay hệ thống khi Windows vừa khởi động, không bật cửa sổ',
    startupStatusOn: 'Đang bật khởi động cùng Windows',
    startupStatusOff: 'Đang tắt khởi động cùng Windows',
    startupStatusMinimized: 'Đang bật (mở ẩn vào khay hệ thống)',
    startupDevNote: 'Chế độ dev không đóng gói: cài đặt khởi động cùng Windows áp dụng đầy đủ khi chạy bản cài đặt LockIn.',
    secData: 'Dữ liệu',
    backupExportLabel: 'Sao lưu dữ liệu (JSON)',
    backupExportDesc: 'Tải về tệp JSON chứa toàn bộ thẻ, lịch sử ôn tập, Focus và cài đặt',
    backupExportBtn: 'Xuất bản sao lưu',
    backupImportLabel: 'Khôi phục từ bản sao lưu',
    backupImportDesc: 'Nhập tệp sao lưu JSON của LockIn để khôi phục toàn bộ dữ liệu hiện tại',
    backupImportBtn: 'Nhập tệp JSON',
    backupImportConfirm: (cardCount) =>
      `Khôi phục bản sao lưu gồm ${cardCount} thẻ? Dữ liệu hiện tại sẽ được thay thế.`,
    backupErrorInvalidJson: 'Tệp không phải JSON hợp lệ. Vui lòng chọn đúng tệp sao lưu .json.',
    backupErrorInvalidSchema: 'Cấu trúc tệp sao lưu không hợp lệ hoặc không thuộc LockIn.',
    backupErrorReadFailed: 'Không thể đọc tệp đã chọn. Vui lòng thử lại.',
    autoBackupLabel: 'Sao lưu tự động cục bộ (14 ngày)',
    autoBackupDesc: 'Ứng dụng tự động lưu bản sao mỗi ngày vào thư mục cục bộ và giữ 14 bản gần nhất',
    autoBackupEmpty: 'Chưa có bản sao lưu tự động nào.',
    autoBackupRestoreBtn: 'Khôi phục',
    autoBackupRefreshBtn: 'Làm mới',
    bulkImportLabel: 'Nhập nhanh nhiều thẻ (CSV / Markdown)',
    bulkImportDesc: 'Dán danh sách CSV (tiêu đề,ghi chú,nhãn), TSV hoặc Markdown (- Câu hỏi :: Đáp án) để thêm hàng loạt',
    bulkImportPlaceholder: '- Event Loop :: Microtask chạy trước macrotask\n"HTTP/3, QUIC","Chạy trên UDP",Mạng',
    bulkImportFileBtn: 'Chọn tệp CSV / MD',
    bulkImportBtn: (count) => (count > 0 ? `Nhập ${count} thẻ` : 'Nhập thẻ'),
    bulkImportPreview: (count) => `Sẵn sàng nhập ${count} thẻ mới`,
    bulkImportSuccess: (count) => `Đã thêm ${count} thẻ mới vào danh sách Việc.`,
    resetLabel: 'Khôi phục dữ liệu mẫu',
    resetDesc: 'Đặt lại toàn bộ thẻ và lịch sử về bộ thẻ mẫu theo ngôn ngữ hiện tại',
    resetBtn: 'Khôi phục mẫu',
    resetConfirm: 'Đặt lại toàn bộ dữ liệu về bộ thẻ mẫu?',
  },
  reward: {
    rememberTitle: '+1 Đã ôn',
    rememberBadge: (round, shortTitle) =>
      round ? `Lần ${round} · ${shortTitle}` : shortTitle,
    rememberSub: (colTitle) => `Lên ${colTitle}`,
    easyTitle: 'Dễ! Vượt 2 nấc',
    easyBadge: (round, shortTitle) =>
      round ? `→ Lần ${round} (${shortTitle})` : `→ ${shortTitle}`,
    easySub: (colTitle) => `Chuyển thẳng sang ${colTitle}`,
    forgetTitle: 'Ôn lại sớm nhé',
    forgetBadge: 'Lần 1 · 1 ngày',
    forgetSub: (colTitle) => `Đã đưa về ${colTitle}`,
    masteredTitle: 'Đã thuộc!',
    masteredBadge: '5/5 · Vững vàng',
    masteredEasyBadge: 'Vượt cấp · 5/5',
    masteredSub: (cardTitle) => `${cardTitle} đã tốt nghiệp sang Đã thuộc`,
    focusCompleteTitle: 'Hoàn thành phiên Focus!',
    focusCompleteBadge: (mins) => `+${mins} phút`,
    focusCompleteSub: (breakMins) => `+${breakMins} phút nghỉ đã vào Quỹ giải trí: nghỉ ngay hoặc cất để dành`,
    focusPerfectTitle: 'Tập trung hoàn hảo!',
    focusPerfectBadge: (pct) => `${pct}% · 0 điện thoại`,
    focusPerfectSub: 'Không chạm điện thoại, giữ độ tập trung xuất sắc suốt cả phiên!',
    comboTitle: (n) => `Combo ×${n}!`,
    comboBadge: 'Chuỗi ôn mượt',
    comboSub: 'Nhịp nhớ rất tốt — tiếp tục giữ đà nhé!',
    autoPauseTitle: 'Tự động tạm dừng',
    autoPauseBadge: 'Rời bàn ≥ 5 phút',
    autoPauseSub: 'Đã tạm dừng đồng hồ và tắt camera để giữ thời gian tập trung chính xác.',
    drowsyTitle: 'Hơi buồn ngủ rồi nè',
    drowsyBadge: 'Nghỉ mắt nhé',
    drowsySub: 'Vươn vai, uống một ngụm nước hoặc chớp mắt vài lần cho tỉnh táo nhé.',
    postureTitle: 'Nhắc nhẹ tư thế',
    postureBadge: 'Ngồi thẳng lưng',
    postureSub: 'Ngồi thẳng lưng, thả lỏng vai và giữ khoảng cách hợp lý với màn hình nhé.',
    nudgePhoneTitle: 'Đặt điện thoại xuống nhé',
    nudgePhoneSub: (sec) => `Bạn đang xem điện thoại khoảng ${sec} giây — quay lại phiên Focus nào.`,
    nudgeAwayTitle: 'Quay lại bàn học nhé',
    nudgeAwaySub: (sec) => `Bạn đã rời chỗ ngồi khoảng ${sec} giây trong lúc đồng hồ đang chạy.`,
    nudgeLookingTitle: 'Tập trung lại nào',
    nudgeLookingSub: (sec) => `Bạn đang mất tập trung khoảng ${sec} giây — hít sâu và tiếp tục nhé.`,
  },
  focusWarning: {
    badge: (level) => (level >= 3 ? 'Cảnh báo lần 3+' : `Cảnh báo lần ${level}`),
    titlePhone: 'Cất điện thoại đi',
    titleAway: 'Quay lại bàn học ngay',
    titleLooking: 'Nhìn lại màn hình nào',
    titleDrowsy: 'Tỉnh táo lại đã',
    bodyPhone: (d) => `Bạn đã cầm điện thoại khoảng ${d}. Úp nó xuống rồi quay lại bài nhé.`,
    bodyAway: (d) => `Bạn đã rời bàn khoảng ${d} trong khi phiên tập trung vẫn đang chạy.`,
    bodyLooking: (d) => `Bạn đã rời mắt khỏi màn hình khoảng ${d}. Kéo sự chú ý về lại đây nào.`,
    bodyDrowsy: (d) => `Mắt bạn nặng trĩu khoảng ${d}. Vươn vai, uống ngụm nước rồi mới học tiếp.`,
    distractedFor: (d) => `Mất tập trung: ${d}`,
    timerPaused: 'Đồng hồ đã tạm dừng cho đến khi bạn xác nhận quay lại.',
    timerRunning: 'Đồng hồ vẫn đang chạy. Mỗi giây phân tâm là một giây học bị mất.',
    holdButton: 'Giữ để xác nhận: Tôi quay lại tập trung',
    holdingButton: 'Giữ nguyên, sắp xong…',
    waitingCamera: 'Đang chờ camera thấy bạn quay lại…',
    hintHold: 'Nhấn và giữ nút (hoặc giữ phím Space) trong 1,5 giây để tiếp tục.',
    hintCamera: 'Hãy ngồi lại trước camera và nhìn vào màn hình, nút sẽ sáng lên.',
    cannotDismiss: 'Cảnh báo này không thể tắt bằng cách bấm ra ngoài hay phím Esc.',
    resumedToast: 'Chào mừng bạn quay lại. Phiên tập trung tiếp tục.',
    dialogLabel: 'Cảnh báo mất tập trung',
    emergencyExit: 'Có việc gấp · Tạm dừng phiên',
    emergencyToast: 'Đã tạm dừng phiên vì việc gấp. Quay lại khi sẵn sàng nhé.',
  },
  celebration: {
    goalBadge: (goal) => `Mục tiêu ngày · ${goal}`,
    allDoneBadge: 'Hoàn thành 100% Hôm nay',
    goalTitle: 'Đạt mục tiêu Focus!',
    allDoneTitle: 'Hoàn thành hôm nay!',
    goalSub: (goal) =>
      `Bạn đã tập trung đủ ${goal} trong hôm nay — giữ vững phong độ nhé.`,
    allDoneSub: 'Tất cả thẻ trong mục Hôm nay đã được xử lý gọn gàng.',
    statReviewed: (n) => `Đã ôn ${n} thẻ`,
    statFocusPrefix: 'Focus',
    statStreak: (n) => `Chuỗi ${n} ngày`,
    continueBtn: 'Tiếp tục',
  },
  gesture: {
    holdPalm: 'Giữ yên bàn tay…',
    armedTitle: 'Nắm tay lại để kết thúc Focus',
    armedSub: 'Hạ tay xuống để hủy',
    holdFist: 'Giữ nắm tay…',
    actionBack: 'Lùi lại',
    actionForward: 'Tiến tới',
    actionCloseFocus: 'Đã đóng chế độ Focus',
  },
  toast: {
    cardAdded: 'Đã thêm việc mới vào danh sách',
    cardUpdated: 'Đã cập nhật thẻ',
    cardDeleted: 'Đã xóa thẻ',
    movedTo: (colTitle) => `Đã chuyển sang ${colTitle}`,
    easyMovedTo: (colTitle) => `Dễ! Chuyển thẳng sang ${colTitle}`,
    forgotTo: (colTitle) => `Đã đưa về ${colTitle}`,
    dueReturned: (n) => `${n} thẻ đến hạn đã chuyển về Hôm nay để ôn lại`,
    focusCompleted: (mins) => `Hoàn thành ${mins} phút tập trung`,
    breakEnded: 'Đã hết giờ nghỉ ngơi',
    goalReached: (goal) => `Chúc mừng! Đạt mục tiêu Focus ${goal} hôm nay`,
    goalSet: (goal) => `Đã đặt mục tiêu Focus ${goal} / ngày`,
    testNotifySent: 'Đã gửi thông báo thử',
    dataReset: 'Đã khôi phục dữ liệu mẫu',
    backupExported: 'Đã xuất tệp sao lưu JSON',
    backupImported: (cardCount) => `Đã khôi phục ${cardCount} thẻ từ bản sao lưu`,
  },
  notify: {
    dueTitle: (n) => `Đến giờ ôn: ${n} thẻ`,
    dueRoundPart: (round, days, count) => `Lần ${round} (${days} ngày): ${count} thẻ`,
    dueExtra: (shown, extraCount) => `${shown} và ${extraCount} thẻ khác`,
    morningTitle: 'Nhắc nhở ôn tập hôm nay',
    morningBodyBoth: (rev, nw) => `Hôm nay có ${rev} thẻ cần ôn và ${nw} việc`,
    morningBodyNew: (nw) => `Hôm nay có ${nw} việc cần làm`,
    eveningTitle: 'Còn thẻ chưa ôn hôm nay',
    eveningBody: (rev, streak) =>
      `Còn ${rev} thẻ chưa ôn — ôn ngay để giữ chuỗi ${streak} ngày`,
    focusEndTitle: 'Hết giờ tập trung!',
    focusEndBody: (fMins, bMins) =>
      `Hoàn thành ${fMins} phút. Nghỉ ${bMins} phút nhé.`,
    focusGoalTitle: 'Hoàn thành Focus & Đạt mục tiêu!',
    focusGoalBody: (fMins, goalText) =>
      `Xong phiên ${fMins} phút và chạm mốc mục tiêu ${goalText} hôm nay!`,
    breakEndTitle: 'Hết giờ nghỉ',
    breakEndBody: 'Quay lại bảng ôn tập hoặc bắt đầu phiên tập trung mới thôi.',
    goalTitle: 'Đạt mục tiêu Focus!',
    goalBody: (goalText) => `Đã đạt mục tiêu focus ${goalText} hôm nay!`,
    allDoneTitle: 'Hoàn thành hôm nay!',
    allDoneBody: 'Tuyệt vời! Bạn đã hoàn thành tất cả việc hôm nay',
    autoPauseTitle: 'Đã tự động tạm dừng Focus',
    autoPauseBody: 'Bạn rời bàn quá 5 phút nên đồng hồ đã tạm dừng để giữ thời gian chính xác.',
    drowsyTitle: 'Nghỉ mắt một chút nhé',
    drowsyBody: 'Có dấu hiệu buồn ngủ — đứng dậy vươn vai và uống nước cho tỉnh táo nhé.',
    postureTitle: 'Nhắc nhẹ tư thế ngồi',
    postureBody: 'Ngồi thẳng lưng và thả lỏng vai một chút để học bền bỉ hơn nhé.',
    testTitle: 'Thông báo thử từ LockIn',
    testBody: (hm, todayCount) =>
      `Hiện tại là ${hm} · Có ${todayCount} thẻ ở mục Hôm nay.`,
  },
  appearance: {
    themeLabel: 'Giao diện',
    themeLight: 'Sáng',
    themeDark: 'Tối',
    themeAuto: 'Tự động',
    bgTitle: 'Hình nền toàn cục',
    bgDesc: 'Chọn màu trơn, dải màu, hoặc tải ảnh / GIF / video cá nhân lưu cục bộ',
    bgUploadBtn: 'Tải ảnh / Video',
    bgReplaceBtn: 'Đổi hình nền',
    bgRemoveBtn: 'Gỡ hình nền',
    bgRestoreOriginal: 'Khôi phục gốc',
    bgFitLabel: 'Kiểu hiển thị',
    bgFitCover: 'Phủ kín (Cover)',
    bgFitStretch: 'Kéo giãn (Stretch)',
    bgRecWindow: 'Đề xuất cửa sổ',
    bgRecFullscreen: 'Đề xuất toàn màn hình',
    bgBrightness: 'Độ sáng',
    bgDimming: 'Lớp phủ dịu mắt',
    bgBlur: 'Độ mờ nền',
    bgPauseVideo: 'Tạm dừng video',
    bgResumeVideo: 'Phát tiếp video',
    bgRecent: 'Dùng gần đây',
    bgGradients: 'Dải màu chọn lọc',
    bgSolid: 'Màu trơn',
    bgSuggestedGlass: 'Gợi ý kính phù hợp',
    bgUnsupported: 'Định dạng hoặc kích thước tệp không được hỗ trợ.',
    glassTitle: 'Hiệu ứng kính (Glass Studio)',
    glassDesc: 'Điều chỉnh độ trong suốt, độ mờ và bảo vệ độ dễ đọc trên mọi hình nền',
    glassPresets: {
      original: 'Nguyên bản',
      soft: 'Dịu nhẹ',
      frosted: 'Kính mờ',
      crystal: 'Trong suốt',
      midnight: 'Đêm sâu',
      custom: 'Tùy chỉnh',
    },
    transparency: 'Độ trong suốt',
    blur: 'Độ mờ kính',
    dimming: 'Độ tối lớp nền',
    tint: 'Độ phủ màu',
    border: 'Viền kính',
    intensity: 'Cường độ hiệu ứng',
    highlights: 'Ánh sáng viền trên',
    readability: 'Bảo vệ độ dễ đọc',
    resetBtn: 'Khôi phục kính gốc',
  },
  focusGuard2: {
    sectionTitle: 'Hồ sơ học tập & Quy tắc AI Camera',
    sectionDesc:
      'Chọn ngữ cảnh học để AI hiểu đúng thói quen của bạn và bật/tắt độc lập từng quy tắc nhắc nhở.',
    profilesLabel: 'Hồ sơ học tập',
    profiles: {
      mixed: {
        title: 'Hỗn hợp',
        desc: 'Cân bằng cho việc chuyển qua lại giữa màn hình, sách vở và ghi chú.',
      },
      digital: {
        title: 'Màn hình số',
        desc: 'Tập trung đọc, lập trình hoặc làm bài trực tiếp trên máy tính.',
      },
      paper: {
        title: 'Sách & Viết giấy',
        desc: 'Cúi đầu đọc sách hoặc chép bài xuống bàn là bình thường, không bị nhắc nhầm.',
      },
      video_lecture: {
        title: 'Xem bài giảng',
        desc: 'Theo dõi video bài giảng kết hợp ghi chép tự nhiên.',
      },
      custom: {
        title: 'Tùy chỉnh',
        desc: 'Tự bật/tắt từng quy tắc theo đúng nhu cầu cá nhân của bạn.',
      },
    },
    rulesLabel: '6 quy tắc giám sát độc lập',
    defaultOnBadge: 'Mặc định bật',
    defaultOffBadge: 'Tắt mặc định (tùy chọn)',
    rules: {
      phone: {
        title: 'Phát hiện cầm điện thoại',
        desc: 'Nhắc nhẹ khi AI nhận diện bạn đang cầm hoặc nhìn vào điện thoại.',
      },
      away: {
        title: 'Rời khỏi bàn học',
        desc: 'Nhắc khi vắng mặt kéo dài và tự tạm dừng đồng hồ sau ≥5 phút.',
      },
      lookingAway: {
        title: 'Quay đầu nhìn đi nơi khác',
        desc: 'Mặc định bật — nhắc khi bạn quay mặt hẳn sang bên hoặc rời mắt khỏi bàn học kéo dài.',
      },
      headDown: {
        title: 'Cúi đầu kéo dài',
        desc: 'Tắt mặc định để không nhắc nhầm khi bạn cúi xuống viết bài hoặc đọc sách.',
      },
      drowsiness: {
        title: 'Phát hiện buồn ngủ',
        desc: 'Nhắc vươn vai khi nhắm mắt kéo dài hoặc gật gù liên tục.',
      },
      posture: {
        title: 'Nhắc tư thế ngồi',
        desc: 'Nhắc nhẹ khi bạn ngồi gù lưng hoặc nghiêng cổ quá lâu.',
      },
    },
    paperCalloutTitle: 'Bảo vệ người học ghi chép giấy & đọc sách',
    paperCalloutDesc:
      'Cúi đầu viết ghi chú hay đọc sách trên bàn là trạng thái học tập bình thường và sẽ KHÔNG kích hoạt cảnh báo, trừ khi bạn chủ động bật quy tắc "Cúi đầu kéo dài".',
    migrationNotice:
      'LockIn đã cập nhật quy tắc mặc định an toàn hơn: giữ bật Điện thoại, Rời bàn & Quay mặt kéo dài; tắt mặc định Cúi đầu, Buồn ngủ & Tư thế (tùy chọn bật thêm) để việc đọc sách và chép bài giấy không bị làm phiền.',
    migrationDismissBtn: 'Đã hiểu',
  },
  rank: {
    pageTitle: 'Hệ thống Hạng LockIn',
    pageSubtitle: 'Ghi nhận hành trình bền bỉ qua tổng thời gian tập trung tích lũy của bạn',
    honestDisclaimer:
      'Phản ánh tổng thời gian tập trung tích lũy — không chấm điểm năng lực, camera hay trừ hạng khi nghỉ ngơi.',
    heroCumulativeLabel: 'Giờ tập trung tích lũy',
    heroCurrentLabel: 'Hạng hiện tại',
    heroNextLabel: 'Hạng kế tiếp',
    heroRemainingHours: (hoursText) => `Còn ${hoursText} giờ nữa để lên hạng`,
    heroMaxRankReached: 'Đã đạt đỉnh cao nhất: Zenith',
    heroHoursUnit: (hoursText) => `${hoursText} giờ`,
    intensityLabel: 'Hiệu ứng',
    intensityOff: 'Tắt',
    intensityMinimal: 'Tối giản',
    intensityBalanced: 'Cân bằng',
    intensityEnhanced: 'Rực rỡ',
    milestonesTitle: 'Cột mốc đáng nhớ',
    milestones: {
      firstSession: 'Phiên đầu tiên',
      hours10: '10 giờ',
      hours100: '100 giờ',
      hours1000: '1.000 giờ',
      bestDay: 'Ngày kỷ lục',
      streak: 'Chuỗi ngày học',
    },
    milestoneUnlocked: 'Đã mở khóa',
    milestoneLocked: 'Chưa đạt',
    collectionTitle: 'Bộ sưu tập 15 Hạng',
    unlockedBadge: 'Đã mở khóa',
    lockedBadge: 'Chưa mở khóa',
    previewBtn: 'Xem trước',
    replayBtn: 'Phát lại',
    tierThreshold: (minHours) => `${minHours.toLocaleString('vi-VN')} giờ`,
    tiers: {
      rookie: { title: 'Rookie', subtitle: 'Khởi hành tĩnh lặng, đặt viên gạch đầu tiên.' },
      spark: { title: 'Spark', subtitle: 'Tia lửa kỷ luật bắt đầu bén nhịp.' },
      grinder: { title: 'Grinder', subtitle: 'Bền bỉ từng phiên, không ngại thử thách.' },
      locked_in: { title: 'Locked-In', subtitle: 'Bước vào trạng thái tập trung vững vàng.' },
      iron_will: { title: 'Iron Will', subtitle: 'Ý chí thép trước mọi xao nhãng.' },
      flow: { title: 'Flow', subtitle: 'Dòng chảy sâu, học tập nhẹ nhàng mà sắc bén.' },
      deep_focus: { title: 'Deep Focus', subtitle: 'Chú ý sâu sắc, làm chủ hoàn toàn nhịp làm việc.' },
      elite: { title: 'Elite', subtitle: 'Kỷ luật tinh hoa được tôi luyện qua hàng trăm giờ.' },
      ascendant: { title: 'Ascendant', subtitle: 'Vượt ngưỡng thông thường, bứt phá đều đặn.' },
      master: { title: 'Master', subtitle: 'Bậc thầy giữ nhịp tập trung dài hạn.' },
      grandmaster: { title: 'Grandmaster', subtitle: 'Kiên định hiếm có qua hàng nghìn giờ học.' },
      legend: { title: 'Legend', subtitle: 'Hành trình tập trung trở thành chuẩn mực sống.' },
      mythic: { title: 'Mythic', subtitle: 'Độ bền tâm trí ở tầm huyền thoại.' },
      immortal: { title: 'Immortal', subtitle: 'Kỷ luật bất biến trước dòng thời gian.' },
      zenith: { title: 'Zenith', subtitle: 'Đỉnh cao 10.000 giờ tập trung thuần khiết.' },
    },
    celebrationBadge: 'Cột mốc mới',
    celebrationTitle: 'Thăng hạng!',
    celebrationSub: (rankTitle) => `Bạn đã chinh phục hạng mới: ${rankTitle}`,
    celebrationDismissBtn: 'Tiếp tục',
    vfxLabels: {
      'metallic-spark': 'Tia kim loại',
      'electric-orbit': 'Quỹ đạo điện',
      'blazing-flame': 'Ngọn lửa rực',
      'solar-inferno': 'Hào quang mặt trời',
      'prismatic-rainbow': 'Lăng kính cầu vồng',
    },
  },
  ecosystem: {
    focusMissionTitle: 'Nhiệm vụ học tập hôm nay',
    rateUnderstandingCta: 'Đánh giá hiểu bài',
    rateUnderstandingWithTitle: (title) => `Đánh giá hiểu bài: ${title}`,
    openLearningCta: 'Mở Học tập / Đánh giá hiểu bài →',
    nextStepLabel: 'Bước tiếp theo',
    stepsDone: (done, total) => `${done}/${total} bước`,
  },
  ambientStudio: {
    title: 'Ambient Studio',
    subtitle: 'Trộn nhiều lớp âm thanh thư giãn 100% offline bằng Web Audio',
    badge: 'Offline',
    categories: {
      rain: 'Mưa & Giông',
      nature: 'Thiên nhiên',
      cozy: 'Ấm áp',
      focus: 'Tập trung sâu',
    },
    layers: {
      rain: { title: 'Mưa nhẹ', desc: 'Tiếng mưa rơi đều dịu trên mái hiên' },
      heavy_rain: { title: 'Mưa rào', desc: 'Làn mưa dày che lấp tạp âm xung quanh' },
      thunder: { title: 'Sấm xa', desc: 'Tiếng sấm trầm ấm vang nhẹ từ chân trời' },
      forest: { title: 'Rừng thông', desc: 'Lá xào xạc và không gian rừng yên tĩnh' },
      wind: { title: 'Gió nhẹ', desc: 'Luồng gió thoảng qua khung cửa sổ' },
      ocean: { title: 'Sóng biển', desc: 'Nhịp sóng vỗ bờ êm đềm theo chu kỳ' },
      hearth: { title: 'Lò sưởi', desc: 'Tiếng củi cháy lách tách ấm cúng' },
      cafe: { title: 'Quán cà phê', desc: 'Không khí quán nhỏ rì rầm vừa đủ' },
      library: { title: 'Thư viện', desc: 'Không gian tĩnh lặng với tiếng lật trang nhẹ' },
      brown: { title: 'Brown Noise', desc: 'Âm trầm ấm giúp làm dịu dòng suy nghĩ' },
      pink: { title: 'Pink Noise', desc: 'Dải tần cân bằng giúp duy trì sự tỉnh táo' },
      fan: { title: 'Quạt êm', desc: 'Tiếng quạt gió đều đặn quen thuộc' },
    },
    presetsLabel: 'Gợi ý phối âm',
    presets: {
      rainy_night: 'Đêm mưa',
      deep_focus: 'Tập trung sâu',
      cozy_cafe: 'Cà phê ấm',
      forest_escape: 'Giữa rừng',
      midnight_coding: 'Code đêm',
      quiet_library: 'Thư viện yên',
      ocean_retreat: 'Bờ biển',
      stormy_evening: 'Chiều giông',
      zen_mode: 'Thiền tĩnh',
    },
    masterVolume: 'Âm lượng tổng',
    playAll: 'Phát',
    pauseAll: 'Tạm dừng',
    resetMix: 'Đặt lại mix',
    playingCount: (count) => (count > 0 ? `${count} lớp đang phát` : 'Đang tắt'),
    offlineNote: 'Tổng hợp âm thanh trực tiếp trên máy — không cần mạng hay tệp nặng.',
    savedMixesTitle: 'Bản phối đã lưu',
    saveMixPlaceholder: 'Tên bản phối (vd: Đêm ôn thi)…',
    saveMixBtn: 'Lưu mix',
    applyMixBtn: 'Áp dụng',
    deleteMixBtn: 'Xóa',
    noSavedMixes: 'Chưa có bản phối cá nhân nào.',
    continuityTitle: 'Đồng bộ với phiên Focus',
    startWithFocus: 'Tự phát khi bắt đầu Focus',
    pauseDuringBreaks: 'Tạm dừng khi nghỉ giải lao',
    continueAfterFocus: 'Giữ phát sau khi xong phiên',
    autoRestoreOnLaunch: 'Tự khôi phục mix khi mở app',
  },
  studyScenes: {
    title: 'Không gian học tập (Study Scenes)',
    subtitle: 'Chuyển nhanh hình nền, hiệu ứng kính và âm thanh chỉ bằng một chạm',
    builtInLabel: 'Không gian có sẵn',
    customLabel: 'Không gian của bạn',
    activeBadge: 'Đang dùng',
    builtIn: {
      rainy_night: { name: 'Đêm mưa', desc: 'Nền tối dịu mắt với mưa nhẹ và sấm xa' },
      morning_cafe: { name: 'Cà phê sáng', desc: 'Sắc ấm ban mai cùng tiếng quán nhẹ nhàng' },
      forest_retreat: { name: 'Rừng tĩnh', desc: 'Sắc xanh dịu mát cùng tiếng rừng và gió nhẹ' },
      midnight_coding: { name: 'Lập trình đêm', desc: 'Kính đêm sâu cùng brown noise và mưa nhẹ' },
      deep_work: { name: 'Tập trung sâu', desc: 'Tối giản nhiễu thị giác với dải âm ổn định' },
      minimal_workspace: { name: 'Góc học tối giản', desc: 'Giao diện nguyên bản sạch sẽ và tĩnh lặng' },
    },
    createPlaceholder: 'Tên không gian mới…',
    saveCurrentBtn: 'Lưu cấu hình hiện tại',
    applyBtn: 'Áp dụng',
    renameBtn: 'Đổi tên',
    duplicateBtn: 'Nhân bản',
    deleteBtn: 'Xóa',
    restorePrevBtn: 'Quay lại trước đó',
    safetyNote: 'Không gian học không bao giờ tự bật camera hay thay đổi quy tắc AI Focus Guard.',
  },
  performance: {
    title: 'Hiệu năng & Chuyển động',
    subtitle: 'Cân bằng độ mượt kính mờ và mức tiêu thụ pin theo thiết bị của bạn',
    profiles: {
      ultra: {
        title: 'Siêu mượt',
        badge: 'Mặc định',
        desc: 'Đầy đủ độ mờ kính, ánh sáng viền và video nền mượt mà.',
      },
      balanced: {
        title: 'Cân bằng',
        desc: 'Tối ưu độ mờ kính và chuyển động mượt mà mà vẫn nhẹ máy.',
      },
      battery_saver: {
        title: 'Tiết kiệm pin',
        desc: 'Giảm độ mờ GPU, tắt ánh sáng phụ và tạm dừng video nền.',
      },
    },
    reducedMotionLabel: 'Giảm chuyển động',
    reducedMotionDesc: 'Hạn chế hiệu ứng trượt, phóng to và chuyển cảnh nhanh hơn',
    reducedMotionSystem: 'Theo hệ thống',
    reducedMotionAlways: 'Luôn giảm',
  },
  learning: {
    badge: 'Học thích ứng',
    title: 'Lộ trình & Nhiệm vụ học tập',
    subtitle: 'Chọn mục tiêu môn học, nhận 1 nhiệm vụ phù hợp nhất hôm nay và phản hồi hiểu bài mà không làm rối Bảng việc hay đồng hồ Focus',
    activeGoalLabel: 'Mục tiêu đang học',
    noGoalSelected: 'Chưa chọn mục tiêu',
    todayFocusLabel: 'Focus hôm nay',
    dueReviewsLabel: (count) => `${count} chủ đề đến hạn ôn`,
    nextAction: {
      resume: 'Tiếp tục nhiệm vụ đang làm',
      study: 'Sẵn sàng học chủ đề tiếp theo',
      resolve: 'Kiểm tra lại liên kết Plan',
      rest: 'Hôm nay đã gọn — có thể nghỉ hoặc ôn nhẹ',
    },
    emptyTitle: 'Bắt đầu lộ trình học tập đầu tiên',
    emptyBody: 'Tạo mục tiêu môn học với danh sách chủ đề và ghi chú ôn tập (tùy chọn). Nhiệm vụ mỗi ngày sẽ thích ứng theo độ hiểu thực tế của bạn.',
    emptyCta: 'Tạo mục tiêu học tập',
    emptyPrefillHint: 'Hoặc chọn nhanh từ việc đang mở trên Plan:',
    goalsTitle: 'Mục tiêu học tập',
    newGoalBtn: 'Thêm mục tiêu',
    pauseGoalBtn: 'Tạm gác',
    resumeGoalBtn: 'Tiếp tục học',
    finishGoalBtn: 'Đánh dấu hoàn thành',
    deleteGoalBtn: 'Xóa mục tiêu',
    deleteGoalConfirm: (title) => `Xóa mục tiêu "${title}" cùng toàn bộ nhiệm vụ và liên kết Plan của mục tiêu này?`,
    goalStatus: {
      queued: 'Tạm gác',
      active: 'Đang học',
      completed: 'Hoàn thành',
      archived: 'Lưu trữ',
    },
    formTitle: 'Tạo mục tiêu học tập mới',
    prefillLabel: 'Điền sẵn từ việc trên Plan (tùy chọn)',
    prefillNone: '— Nhập thủ công hoàn toàn —',
    subjectLabel: 'Tên môn học / kỹ năng',
    subjectPlaceholder: 'Ví dụ: CPSC 355 · Kiến trúc máy tính',
    outcomeLabel: 'Mục tiêu đầu ra mong muốn',
    outcomePlaceholder: 'Ví dụ: Thành thạo Assembly ARM64 và giải trọn bài tập lab',
    levelLabel: 'Trình độ hiện tại',
    levels: {
      beginner: 'Mới bắt đầu',
      intermediate: 'Trung bình',
      advanced: 'Nâng cao',
    },
    dailyMinutesLabel: 'Thời lượng mỗi ngày (phút)',
    deadlineLabel: 'Hạn mục tiêu (tùy chọn)',
    topicsLabel: 'Danh sách chủ đề',
    topicsHelp: 'Mỗi dòng một chủ đề hoặc chương cần học',
    topicsPlaceholder: 'Thanh ghi & Stack Frame\nĐệ quy trên ARM64\nCon trỏ & Mảng cấu trúc\nXử lý ngắt & Ngoại lệ',
    notesLabel: 'Ghi chú ôn tập dán nhanh (tùy chọn)',
    notesPlaceholder: 'Dán tóm tắt bài giảng, công thức trọng tâm hoặc link tài liệu dạng chữ…',
    createGoalSubmit: 'Tạo mục tiêu',
    cancel: 'Hủy',
    missionTitle: 'Nhiệm vụ học hôm nay',
    planMissionBtn: 'Lập nhiệm vụ hôm nay',
    planExtraMissionBtn: 'Tạo nhiệm vụ luyện thêm',
    acceptReadyHint: 'Hệ thống gợi ý nhiệm vụ phù hợp nhất dựa trên mức thành thạo và lịch ôn lại.',
    estimatedMinutes: (minutes) => `~${minutes} phút`,
    reasonLabel: 'Lý do gợi ý',
    kindLabels: {
      learn: 'Học mới',
      practice: 'Luyện tập',
      review: 'Ôn lại',
      apply: 'Vận dụng',
    },
    stepsTitle: 'Các bước thực hiện',
    stepsProgress: (done, total) => `${done}/${total} bước`,
    addStepPlaceholder: 'Thêm bước tự học nhỏ…',
    addStepBtn: 'Thêm',
    removeStepAria: 'Xóa bước này',
    sendToPlanBtn: 'Đưa sang Plan',
    linkedPlanBadge: (num, statusLabel) => `Plan #${num} · ${statusLabel}`,
    openPlanBtn: 'Mở trên Plan',
    unlinkPlanBtn: 'Gỡ liên kết',
    startFocusBtn: 'Vào Focus',
    deferBtn: 'Dời sang hôm sau',
    adjustLabel: 'Điều chỉnh',
    adjustEasier: 'Đổi chủ đề khác',
    adjustHarder: 'Tăng thử thách',
    adjustShorter: 'Rút gọn (~60%)',
    adjustReview: 'Chuyển sang ôn lại',
    completeMissionBtn: 'Hoàn thành nhiệm vụ',
    completeDrawerTitle: 'Tổng kết & Tự đánh giá mức hiểu bài',
    completeDrawerHint: 'Chọn mức phản ánh đúng thực tế nhất — lộ trình ngày mai sẽ tự điều chỉnh theo câu trả lời này.',
    evidenceLabel: 'Ghi chú kết quả phiên học (tùy chọn)',
    evidencePlaceholder: 'Hôm nay bạn đã giải quyết được phần nào hoặc còn vướng chỗ nào…',
    feedbackTitle: 'Mức độ nắm bài sau phiên này',
    outcomes: {
      weak: {
        label: 'Chưa hiểu rõ',
        hint: 'Cần học lại nền tảng và ôn sớm vào ngày mai',
      },
      assisted: {
        label: 'Cần gợi ý / tài liệu',
        hint: 'Làm được khi xem lại ghi chú hoặc ví dụ',
      },
      success: {
        label: 'Tự làm được',
        hint: 'Hoàn thành độc lập đúng trọng tâm',
      },
      'strong-success': {
        label: 'Tự làm & giải thích được',
        hint: 'Nắm chắc, đủ tự tin giảng lại cho người khác',
      },
    },
    submitCompleteBtn: 'Xác nhận hoàn thành',
    topicMapTitle: 'Bản đồ mức nắm chủ đề',
    topicCountLabel: (count) => `${count} chủ đề`,
    masteryStatus: {
      unseen: 'Chưa học',
      learning: 'Đang học',
      weak: 'Cần củng cố',
      comfortable: 'Khá vững',
      mastered: 'Thành thạo',
    },
    nextReviewPrefix: 'Ôn lại',
    attemptsLabel: (count) => `${count} lượt`,
    notesPanelTitle: 'Ghi chú ôn tập của mục tiêu',
    notesToggleShow: 'Mở ghi chú',
    notesToggleHide: 'Thu gọn',
    notesEmptyHint: 'Chưa có ghi chú. Bạn có thể dán tóm tắt kiến thức hoặc checklist riêng vào đây.',
    saveNotesBtn: 'Lưu ghi chú',
    notesSavedToast: 'Đã lưu ghi chú học tập',
    openPlanHintTitle: 'Đồng bộ với Bảng Plan',
    openPlanHintCount: (count) => `${count} việc đang mở trên Plan (kéo sang Hoàn tất không tự kết thúc nhiệm vụ)`,
    linkWarningTitle: 'Cảnh báo liên kết Plan',
    linkWarningDesc: (count) => `${count} liên kết Plan cần kiểm tra (ví dụ: thẻ Plan đã Hoàn tất trước khi bạn tự chốt nhiệm vụ Học tập).`,
  },
};

const EN_STRINGS: AppStrings = {
  app: {
    name: 'LockIn',
    docTitle: 'LockIn – Focus, Plan & Spaced Study',
  },
  nav: {
    ariaLabel: 'Primary navigation',
    board: 'Board',
    learning: 'Learning',
    calendar: 'Calendar',
    focus: 'Focus',
    rank: 'Rank',
    settings: 'Settings',
  },
  titlebar: {
    searchPlaceholder: 'Search items and cards by title, note, label or #number',
    searchAria: 'Search cards by keyword',
    clearSearch: 'Clear search query',
    clockAria: 'Current time',
    focusChip: (dur, goal) => `Focus today ${dur} / ${goal}`,
    openFocusAria: 'Open Focus Room',
    langSwitchAria: 'Switch language',
  },
  summary: {
    ariaLabel: 'Today progress overview',
    todayProgress: 'Today’s progress',
    cardsUnit: 'cards',
    streakLabel: 'Study streak',
    daysUnit: (n) => (n === 1 ? 'day' : 'days'),
    focusToday: 'Focus today',
    encourageEmpty: 'Drag a task into Today to kick off your day',
    encourageDone: 'You’ve completed every card for today',
    encourageLeft: (n) => `${n} ${n === 1 ? 'card' : 'cards'} left to finish today`,
  },
  board: {
    todayWorkGroup: 'Today’s Workspace',
    spacedScheduleGroup: 'Spaced Repetition Schedule',
    todayReviewSection: 'Due for Review',
    deferredDue: (n) => `${n} more due ${n === 1 ? 'card' : 'cards'} will come back tomorrow`,
    todayNewSection: 'Today’s Tasks',
    emptyColumn: 'No cards yet',
    emptyToday: 'Drag cards here to work on them today',
    addCardTrigger: 'Add card',
    addCardTitlePlaceholder: 'What do you want to learn or do…',
    addCardTagPlaceholder: 'Tag (optional, e.g. Algorithms)',
    addCardSubmit: 'Add card',
    addCardCancel: 'Cancel',
    dropToast: (colId) => {
      if (colId === 'done') return 'Awesome! Card moved to Mastered';
      if (colId === 'today') return 'Moved card to Today';
      if (colId === 'backlog') return 'Moved card back to Backlog';
      return `Scheduled review in ${getColumnLabels(colId, 'en').title}`;
    },
  },
  card: {
    remember: 'Good',
    easy: 'Easy',
    forget: 'Again',
    editAria: 'Edit card',
    deleteAria: 'Delete card',
    save: 'Save',
    cancel: 'Cancel',
    titlePlaceholder: 'Card title',
    tagPlaceholder: 'Tag',
    notePlaceholder: 'Short note…',
    duePrefix: 'Due',
    stageLabel: (stage) => `Stage ${stage}/5`,
  },
  calendar: {
    title: 'Review Calendar',
    subtitle: 'Track due reviews, daily review counts, and Focus time',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    todayBtn: 'Today',
    dueCount: (n) => `${n} due`,
    reviewedCount: (n) => `${n} ${n === 1 ? 'review' : 'reviews'}`,
    focusLabel: 'Focus',
    dueHeading: 'Cards due for review',
    reviewedHeading: 'Review activity',
    emptyDay: 'No due cards or review activity on this day.',
    legendDue: 'Due',
    legendReviewed: 'Reviewed',
    legendFocus: 'Focus',
    resultRemember: 'Good',
    resultEasy: 'Easy',
    resultForget: 'Again',
  },
  focus: {
    badge: 'Focus Room',
    minimize: 'Minimize to board',
    statusActive: 'Focusing',
    statusPaused: 'Paused',
    statusBreak: 'On break',
    statusBreakOffer: 'Session complete',
    statusIdle: 'Ready',
    sessionsToday: (n) => `${n} ${n === 1 ? 'session' : 'sessions'} today`,
    todayGoalProgress: (dur, goal) => `Today ${dur} / ${goal}`,
    presetLabel: 'Focus rhythm',
    presetCustom: 'Custom',
    focusMinLabel: 'Focus (min)',
    breakMinLabel: 'Break (min)',
    taskLabel: 'Working on',
    taskNone: 'Free focus (no item linked)',
    startBtn: 'Start Focus',
    pauseBtn: 'Pause',
    resumeBtn: 'Resume',
    stopBtn: 'End',
    startBreakBtn: (mins) => `Take ${mins}m break now`,
    skipBreakBtn: 'Save to bank',
    breakOfferHeading: 'Great job! Focus session complete',
    breakOfferSub: (mins) => `Take a ${mins}-minute break to recharge before your next session.`,
    youtubeTitle: 'YouTube Ambience',
    youtubeHint: 'Paste any YouTube video or playlist URL to auto-play (ads filtered)',
    youtubePlaceholder: 'Paste YouTube link (watch, youtu.be, playlist)…',
    youtubeInvalid: 'Invalid YouTube URL — paste a video or playlist link.',
    youtubeClear: 'Stop music',
    youtubeChange: 'Change link',
    youtubePlaying: 'Playing in background',
    guardIdle: 'Focus Guard · Camera off',
    guardOff: 'Focus Guard · Off',
    guardStarting: 'Focus Guard · Loading local AI…',
    guardWatching: 'Focus Guard · Camera active',
    guardCameraOnly: 'Hand Gestures · Camera active',
    guardDistractedPhone: 'Phone detected',
    guardDistractedAway: 'Away from desk',
    guardDistractedLooking: 'Looking away',
    guardDrowsy: 'Drowsiness detected',
    guardPosture: 'Slouching posture detected',
    guardDenied: 'Camera permission denied for Focus Guard',
    guardUnsupported: 'Local camera not supported on this device',
    guardError: 'Focus Guard camera error',
    guardStalled: 'Camera feed stalled',
    qualityLabel: 'Focus quality',
    qualityScore: (pct) => `Deep focus ${pct}%`,
    qualityPerfectBadge: 'Perfect deep focus',
    qualityPhoneCount: (n) => `${n} ${n === 1 ? 'phone pickup' : 'phone pickups'}`,
    qualityAwayCount: (n) => `${n} ${n === 1 ? 'time away' : 'times away'}`,
    qualityLookingCount: (n) => `${n} ${n === 1 ? 'look-away' : 'look-aways'}`,
    qualityDrowsyCount: (n) => `${n} ${n === 1 ? 'drowsy alert' : 'drowsy alerts'}`,
    qualityPostureCount: (n) => `${n} ${n === 1 ? 'posture check' : 'posture checks'}`,
    qualityZeroDistractions: 'Zero distractions · 0 phone pickups',
    qualitySummaryLine: (pct, distractions) =>
      distractions === 0
        ? `Deep focus ${pct}% · Zero distractions`
        : `Deep focus ${pct}% · ${distractions} ${distractions === 1 ? 'distraction' : 'distractions'}`,
    distraction7dTitle: '7-day distraction breakdown',
    distraction7dZero: 'Clean streak',
    distraction7dTotal: (n) => `${n} ${n === 1 ? 'alert' : 'alerts'}`,
    miniAria: 'View 14-day Focus history and set daily goal',
    miniClockAria: 'Compact Focus clock — drag to move, click to open Focus Room',
    miniDragTitle: 'Drag to move · Click to open Focus Room',
    miniPauseTitle: 'Pause',
    miniResumeTitle: 'Resume',
    miniExpandTitle: 'Open Focus Room',
    miniToday: (dur) => `Today ${dur}`,
    miniGoalLabel: 'Focus goal',
    miniMusicTitle: 'YouTube music playing',
    floatClock: 'Float clock',
    floatClockTitle: 'Minimize window and keep a floating countdown clock on Windows',
    endsAt: (timeStr) => `Ends at ${timeStr}`,
    intentionLabel: 'Session intention',
    intentionPlaceholder: 'One clear thing to finish in this block…',
    tabAmbient: 'Ambient',
    tabYoutube: 'YouTube',
    ambientHint: '100% offline synthesized soundscapes, auto-ducks for voice cues',
    ambientVolume: 'Ambient volume',
    ambientStop: 'Stop',
    ambientMuteToggle: 'Toggle ambient mute',
    ambientTracks: {
      rain: { name: 'Soft rain', sub: 'Steady natural wash' },
      brown: { name: 'Deep wave', sub: 'Brown noise for flow' },
      cafe: { name: 'Quiet cafe', sub: 'Warm study room' },
      hearth: { name: 'Warm hearth', sub: 'Gentle ember glow' },
    },
    todayGoalPct: (pct) => `${pct}% of daily goal`,
    todaySessionsEmpty: 'No sessions completed today yet — start your first block.',
    todayAvgQuality: (score) => `${score}% avg depth`,
    todayStreak: (days) => `${days}d streak`,
    breakCue: 'Stand up, stretch, sip water, and rest your eyes 20 feet away for 20s.',
    focusCueIdle: 'Pick a task, set one small intention, and press Start.',
    focusCueActive: 'Steady pace — stay with just the single task in front of you.',
    shortcutHint: 'Space: Start/Pause · M: Mute ambient',
    checklistDone: (done, total) => `${done}/${total} steps`,
    historyAria: '14-day Focus history and daily goal',
    historyTitle: 'Daily Focus Time',
    historySub: (met, todayDur) => `Goal met ${met}/14 days · Today: ${todayDur}`,
    historyGoalLine: (goal) => `Goal ${goal}`,
    historyTodayShort: 'Today',
    historyDailyGoal: 'Daily goal',
    historyCustom: 'Custom',
    historyDecGoal: 'Decrease goal by 15 minutes',
    historyIncGoal: 'Increase goal by 15 minutes',
    historyOpenRoom: 'Open Focus Room',
    historyQuickStart: 'Quick start 25m',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Customize language, timezone, notifications, audio, voice assistant, and Focus Guard',
    secLanguage: 'Language & Voice',
    langLabel: 'App language',
    langDesc: 'Switch all menus, dates, notifications, and offline voice assistant between Vietnamese and English',
    langVi: 'Tiếng Việt',
    langEn: 'English',
    secTimezone: 'Timezone & Clock',
    tzLabel: 'Display timezone',
    tzDesc: 'Used to compute daily review due dates and Focus logs',
    tzCurrent: (clock, date, gmt) => `Now: ${clock} · ${date} (${gmt})`,
    secNotify: 'Windows Notifications',
    notifyLabel: 'Enable review reminders',
    notifyDesc: 'Automatically suppresses OS toasts while the window is focused to avoid clutter',
    notifyDesktopReady: 'Running on Windows desktop · Native notifications ready',
    notifyPermGranted: 'Browser notifications allowed',
    notifyPermDenied: 'Notifications are blocked in your browser',
    notifyPermPrompt: 'Browser notification permission not granted yet',
    notifyRequestBtn: 'Allow',
    morningLabel: 'Morning reminder time',
    morningDesc: 'Sends one morning digest when cards are due',
    eveningLabel: 'Evening streak reminder',
    eveningDesc: 'Gentle nudge if review cards are still left in Today',
    testNotifyBtn: 'Send test notification',
    secAudio: 'Sound & Effects',
    soundLabel: 'Interactive sound effects',
    soundDesc: 'Warm marimba chimes for card reviews, focus nudges, and celebrations',
    volumeLabel: 'Volume',
    volumeDesc: 'Applies to both sound effects and the voice assistant',
    previewLabel: 'Preview sounds',
    previewDesc: 'Quickly test the app’s audio cues',
    previewReview: 'Review',
    previewNudge: 'Focus nudge',
    previewCelebrate: 'Celebrate',
    voiceLabel: 'Offline voice assistant',
    voiceDesc: 'Gentle voice nudges for distractions/drowsiness and warm praise after each Focus cycle',
    voiceTestBtn: 'Test voice',
    kickoffVoiceLabel: 'Focus session kickoff voice',
    kickoffVoiceDesc: 'Plays a brief, calm kickoff cue whenever you start a Focus session',
    secFocus: 'Focus Goal & Local AI Camera',
    goalLabel: 'Daily Focus goal',
    goalDesc: 'Reach your daily target to unlock a celebration',
    focusPetLabel: 'Mochi in the Focus Room',
    focusPetDesc: 'Mochi cheers you on during focus and naps on breaks.',
    guardLabel: 'Local Focus Guard (hidden AI camera)',
    guardDesc:
      'Runs 100% offline with zero video preview or recording. Auto-calibrates posture, backs off reminders, and auto-pauses after ≥5 min away.',
    guardThresholdLabel: 'Distraction nudge threshold',
    guardThresholdDesc: 'Only nudges after continuous distraction reaches this duration',
    guardThresholdOpt: (sec) => (sec === 120 ? '2 min' : `${sec}s`),
    phoneThresholdLabel: 'Phone warning threshold',
    phoneThresholdDesc: 'Triggers an earlier reminder when a phone is detected during Focus',
    phoneThresholdOpt: (sec) => `${sec}s`,
    drowsyLabel: 'Drowsiness & nodding detection',
    drowsyDesc: 'Detects prolonged eye closure and head nods to suggest a quick stretch',
    reviewCapLabel: 'Daily review limit',
    reviewCapDesc: 'Due cards over the limit stay in their column and return on later days, oldest first. New cards are never limited.',
    reviewCapNone: 'No limit',
    themeLabel: 'Appearance',
    themeDesc: 'Light, a warm low-glare dark, or automatic (dark from 20:00 to 06:00 in the app time zone).',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAuto: 'Auto',
    strictWarningLabel: 'Strict warnings',
    strictWarningDesc:
      'When you get distracted, show a full-screen warning you must hold a button to dismiss. Repeated warnings escalate and pause the timer. Turn off to get only the gentle pill.',
    postureLabel: 'Ergonomic posture guard',
    postureDesc: 'Watches for slouching, leaning too close, or tilted shoulders and gives a gentle sit-tall cue',
    postureThresholdLabel: 'Posture check threshold',
    postureThresholdDesc: 'Only cues after poor posture persists continuously for this duration',
    postureThresholdOpt: (sec) => `${sec}s`,
    gestureLabel: 'Hand gesture controls',
    gestureDesc: 'Either hand: move your hand to the right to go forward, to the left to go back; raise an open palm, hold it, then close it to end Focus. Active during a Focus session or while the Focus room is open.',
    gestureSwapLabel: 'Flip left / right',
    gestureSwapDesc: 'Only turn on if moving your hand right goes back instead (some webcams mirror the image)',
    secDesktop: 'Windows App',
    trayLabel: 'Minimize to system tray on close',
    trayDesc: 'Keep LockIn running quietly in the tray for timely reminders',
    startupLabel: 'Launch at Windows startup',
    startupDesc: 'Automatically start LockIn when you sign in',
    startupMinimizedLabel: 'Start minimized in system tray',
    startupMinimizedDesc: 'Launch quietly in the background tray on Windows startup without opening the window',
    startupStatusOn: 'Windows startup enabled',
    startupStatusOff: 'Windows startup disabled',
    startupStatusMinimized: 'Enabled (starts minimized in tray)',
    startupDevNote: 'Unpackaged dev mode: Windows startup registration applies fully in the installed LockIn app.',
    secData: 'Data',
    backupExportLabel: 'Export backup (JSON)',
    backupExportDesc: 'Download a JSON file containing all cards, review history, Focus logs, and settings',
    backupExportBtn: 'Export JSON',
    backupImportLabel: 'Restore from backup',
    backupImportDesc: 'Import a LockIn JSON backup file to replace your current data',
    backupImportBtn: 'Import JSON',
    backupImportConfirm: (cardCount) =>
      `Restore backup containing ${cardCount} ${cardCount === 1 ? 'card' : 'cards'}? Current data will be replaced.`,
    backupErrorInvalidJson: 'File is not valid JSON. Please choose a valid .json backup file.',
    backupErrorInvalidSchema: 'Backup file structure is invalid or not from LockIn.',
    backupErrorReadFailed: 'Could not read the selected file. Please try again.',
    autoBackupLabel: 'Automatic local backups (14 days)',
    autoBackupDesc: 'Saves a daily local snapshot automatically and keeps the 14 newest files',
    autoBackupEmpty: 'No automatic backups saved yet.',
    autoBackupRestoreBtn: 'Restore',
    autoBackupRefreshBtn: 'Refresh',
    bulkImportLabel: 'Bulk import cards (CSV / Markdown)',
    bulkImportDesc: 'Paste CSV (title,note,tag), TSV, or Markdown bullets (- Question :: Answer) to add cards in batch',
    bulkImportPlaceholder: '- Event Loop :: Microtasks run before macrotasks\n"HTTP/3, QUIC","Runs over UDP",Network',
    bulkImportFileBtn: 'Choose CSV / MD file',
    bulkImportBtn: (count) =>
      count > 0 ? `Import ${count} ${count === 1 ? 'card' : 'cards'}` : 'Import cards',
    bulkImportPreview: (count) =>
      `Ready to import ${count} ${count === 1 ? 'card' : 'cards'}`,
    bulkImportSuccess: (count) =>
      `Added ${count} ${count === 1 ? 'card' : 'cards'} to Backlog.`,
    resetLabel: 'Restore sample data',
    resetDesc: 'Reset all cards and history to the starter deck in the active language',
    resetBtn: 'Reset deck',
    resetConfirm: 'Reset all cards and history to the sample deck?',
  },
  reward: {
    rememberTitle: '+1 Reviewed',
    rememberBadge: (round, shortTitle) =>
      round ? `Round ${round} · ${shortTitle}` : shortTitle,
    rememberSub: (colTitle) => `Moved to ${colTitle}`,
    easyTitle: 'Easy! Skipped 2 rounds',
    easyBadge: (round, shortTitle) =>
      round ? `→ Round ${round} (${shortTitle})` : `→ ${shortTitle}`,
    easySub: (colTitle) => `Jumped straight to ${colTitle}`,
    forgetTitle: 'Review again soon',
    forgetBadge: 'Round 1 · 1d',
    forgetSub: (colTitle) => `Reset to ${colTitle}`,
    masteredTitle: 'Mastered!',
    masteredBadge: '5/5 · Solid',
    masteredEasyBadge: 'Fast-tracked · 5/5',
    masteredSub: (cardTitle) => `${cardTitle} graduated to Mastered`,
    focusCompleteTitle: 'Focus session complete!',
    focusCompleteBadge: (mins) => `+${mins} min`,
    focusCompleteSub: (breakMins) => `+${breakMins}m of rest went into your Leisure bank: take it now or save it`,
    focusPerfectTitle: 'Perfect Deep Focus!',
    focusPerfectBadge: (pct) => `${pct}% · 0 phone`,
    focusPerfectSub: 'Zero phone pickups and rock-solid focus from start to finish!',
    comboTitle: (n) => `Combo ×${n}!`,
    comboBadge: 'Review streak',
    comboSub: 'Great recall rhythm — keep that momentum going!',
    autoPauseTitle: 'Auto-paused',
    autoPauseBadge: 'Away ≥ 5 min',
    autoPauseSub: 'Timer paused and camera turned off to keep your focus log accurate.',
    drowsyTitle: 'Looking a little sleepy',
    drowsyBadge: 'Quick refresh',
    drowsySub: 'Stand up, stretch, or grab a sip of water to wake your eyes up.',
    postureTitle: 'Gentle posture check',
    postureBadge: 'Sit tall',
    postureSub: 'Sit tall, relax your shoulders, and keep a comfortable distance from the screen.',
    nudgePhoneTitle: 'Set your phone aside',
    nudgePhoneSub: (sec) => `Phone detected for about ${sec}s — let’s get back to your session.`,
    nudgeAwayTitle: 'Come back to your desk',
    nudgeAwaySub: (sec) => `You’ve been away for about ${sec}s while the Focus timer is running.`,
    nudgeLookingTitle: 'Back to focus',
    nudgeLookingSub: (sec) => `Distracted for about ${sec}s — take a breath and jump back in.`,
  },
  focusWarning: {
    badge: (level) => (level >= 3 ? 'Warning 3+' : `Warning ${level}`),
    titlePhone: 'Put the phone away',
    titleAway: 'Back to your desk now',
    titleLooking: 'Eyes back on the screen',
    titleDrowsy: 'Wake up a little',
    bodyPhone: (d) => `You have been on your phone for about ${d}. Set it face down and get back to it.`,
    bodyAway: (d) => `You have been away for about ${d} while your focus session is still running.`,
    bodyLooking: (d) => `Your eyes have been off the screen for about ${d}. Pull your attention back.`,
    bodyDrowsy: (d) => `Your eyes have been heavy for about ${d}. Stretch and sip some water before continuing.`,
    distractedFor: (d) => `Distracted for ${d}`,
    timerPaused: 'The timer is paused until you recommit.',
    timerRunning: 'The timer is still running. Every distracted second is lost study time.',
    holdButton: 'Hold to confirm: I’m back and focused',
    holdingButton: 'Keep holding…',
    waitingCamera: 'Waiting for the camera to see you back…',
    hintHold: 'Press and hold the button (or hold Space) for 1.5 seconds to continue.',
    hintCamera: 'Sit back in front of the camera and look at the screen — the button will unlock.',
    cannotDismiss: 'This warning cannot be dismissed by clicking outside or pressing Esc.',
    resumedToast: 'Welcome back. Your focus session continues.',
    dialogLabel: 'Distraction warning',
    emergencyExit: 'Urgent · Pause session',
    emergencyToast: 'Session paused for something urgent. Come back when you are ready.',
  },
  celebration: {
    goalBadge: (goal) => `Daily goal · ${goal}`,
    allDoneBadge: '100% Today Complete',
    goalTitle: 'Daily Focus Goal Reached!',
    allDoneTitle: 'All Done for Today!',
    goalSub: (goal) =>
      `You focused for ${goal} today — fantastic consistency!`,
    allDoneSub: 'Every card in Today has been reviewed and cleared.',
    statReviewed: (n) => `Reviewed ${n} ${n === 1 ? 'card' : 'cards'}`,
    statFocusPrefix: 'Focus',
    statStreak: (n) => `${n}-${n === 1 ? 'day' : 'days'} streak`,
    continueBtn: 'Continue',
  },
  gesture: {
    holdPalm: 'Hold open palm…',
    armedTitle: 'Close fist to exit Focus',
    armedSub: 'Lower hand to cancel',
    holdFist: 'Hold fist…',
    actionBack: 'Back',
    actionForward: 'Forward',
    actionCloseFocus: 'Closed Focus mode',
  },
  toast: {
    cardAdded: 'Added new card to Backlog',
    cardUpdated: 'Card updated',
    cardDeleted: 'Card deleted',
    movedTo: (colTitle) => `Moved to ${colTitle}`,
    easyMovedTo: (colTitle) => `Easy! Jumped to ${colTitle}`,
    forgotTo: (colTitle) => `Reset to ${colTitle}`,
    dueReturned: (n) => `${n} due ${n === 1 ? 'card' : 'cards'} moved to Today for review`,
    focusCompleted: (mins) => `Completed ${mins} minutes of Focus`,
    breakEnded: 'Break time is over',
    goalReached: (goal) => `Congrats! Reached your ${goal} Focus goal today`,
    goalSet: (goal) => `Daily Focus goal set to ${goal}`,
    testNotifySent: 'Test notification sent',
    dataReset: 'Sample data restored',
    backupExported: 'Exported JSON backup',
    backupImported: (cardCount) =>
      `Restored ${cardCount} ${cardCount === 1 ? 'card' : 'cards'} from backup`,
  },
  notify: {
    dueTitle: (n) => `Time to review: ${n} ${n === 1 ? 'card' : 'cards'}`,
    dueRoundPart: (round, days, count) => `Round ${round} (${days}d): ${count}`,
    dueExtra: (shown, extraCount) => `${shown} and ${extraCount} more`,
    morningTitle: 'Today’s study reminder',
    morningBodyBoth: (rev, nw) => `You have ${rev} review cards and ${nw} tasks today`,
    morningBodyNew: (nw) => `You have ${nw} tasks planned for today`,
    eveningTitle: 'Unfinished reviews today',
    eveningBody: (rev, streak) =>
      `${rev} cards left to review — finish now to keep your ${streak}-day streak`,
    focusEndTitle: 'Focus session complete!',
    focusEndBody: (fMins, bMins) =>
      `Finished ${fMins} minutes. Enjoy a ${bMins}-minute break.`,
    focusGoalTitle: 'Focus Complete & Daily Goal Reached!',
    focusGoalBody: (fMins, goalText) =>
      `Completed ${fMins} minutes and hit your ${goalText} goal today!`,
    breakEndTitle: 'Break is over',
    breakEndBody: 'Jump back to your board or start your next Focus session.',
    goalTitle: 'Daily Focus Goal Reached!',
    goalBody: (goalText) => `You hit your ${goalText} Focus goal today!`,
    allDoneTitle: 'All Done for Today!',
    allDoneBody: 'Amazing work! You cleared every task for today.',
    autoPauseTitle: 'Focus auto-paused',
    autoPauseBody: 'You were away for over 5 minutes, so the timer paused to keep your log accurate.',
    drowsyTitle: 'Time for a quick eye break',
    drowsyBody: 'You looked a bit sleepy — stand up, stretch, and grab some water.',
    postureTitle: 'Gentle posture check',
    postureBody: 'Sit tall and relax your shoulders for a more comfortable study session.',
    testTitle: 'Test notification from LockIn',
    testBody: (hm, todayCount) =>
      `Current time ${hm} · ${todayCount} ${todayCount === 1 ? 'card' : 'cards'} in Today.`,
  },
  appearance: {
    themeLabel: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAuto: 'Auto',
    bgTitle: 'Global Background',
    bgDesc: 'Pick a solid color, gradient, or upload a local image / GIF / video',
    bgUploadBtn: 'Upload Media',
    bgReplaceBtn: 'Replace',
    bgRemoveBtn: 'Remove',
    bgRestoreOriginal: 'Restore original',
    bgFitLabel: 'Display fit',
    bgFitCover: 'Cover',
    bgFitStretch: 'Stretch',
    bgRecWindow: 'Window target',
    bgRecFullscreen: 'Fullscreen target',
    bgBrightness: 'Brightness',
    bgDimming: 'Dimming scrim',
    bgBlur: 'Background blur',
    bgPauseVideo: 'Pause video',
    bgResumeVideo: 'Resume video',
    bgRecent: 'Recently used',
    bgGradients: 'Curated gradients',
    bgSolid: 'Solid color',
    bgSuggestedGlass: 'Suggested glass preset',
    bgUnsupported: 'Unsupported file type or file exceeds size limit.',
    glassTitle: 'Glass Studio',
    glassDesc: 'Tune transparency, blur, and readability protection over any background',
    glassPresets: {
      original: 'Original',
      soft: 'Soft',
      frosted: 'Frosted',
      crystal: 'Crystal',
      midnight: 'Midnight',
      custom: 'Custom',
    },
    transparency: 'Transparency',
    blur: 'Glass blur',
    dimming: 'Backdrop dim',
    tint: 'Tint strength',
    border: 'Border visibility',
    intensity: 'Effect intensity',
    highlights: 'Top edge highlight',
    readability: 'Readability protection',
    resetBtn: 'Reset glass',
  },
  focusGuard2: {
    sectionTitle: 'Study Profiles & AI Camera Rules',
    sectionDesc:
      'Pick your study context so the AI respects your workflow, and toggle each reminder rule independently.',
    profilesLabel: 'Study profile',
    profiles: {
      mixed: {
        title: 'Mixed',
        desc: 'Balanced for switching naturally between your screen, books, and notes.',
      },
      digital: {
        title: 'Digital Screen',
        desc: 'Focused reading, coding, or problem-solving directly on your computer.',
      },
      paper: {
        title: 'Paper & Books',
        desc: 'Looking down to read textbooks or write paper notes is normal study—never nagged.',
      },
      video_lecture: {
        title: 'Video Lecture',
        desc: 'Watching video lessons while taking natural notes.',
      },
      custom: {
        title: 'Custom',
        desc: 'Toggle each rule independently to match your personal study style.',
      },
    },
    rulesLabel: '6 independent guard rules',
    defaultOnBadge: 'Default ON',
    defaultOffBadge: 'Default OFF (opt-in)',
    rules: {
      phone: {
        title: 'Phone pickup detection',
        desc: 'Gentle cue when the AI sees you holding or looking at your phone.',
      },
      away: {
        title: 'Away from desk',
        desc: 'Nudges after stepping away and auto-pauses the timer at ≥5 minutes.',
      },
      lookingAway: {
        title: 'Sideways look-away',
        desc: 'On by default — cues when turning far away from your desk or looking off-task continuously.',
      },
      headDown: {
        title: 'Head-down monitoring',
        desc: 'Off by default so writing paper notes or reading books never triggers false alerts.',
      },
      drowsiness: {
        title: 'Drowsiness detection',
        desc: 'Suggests a quick stretch when prolonged eye closure or head nodding is detected.',
      },
      posture: {
        title: 'Ergonomic posture guard',
        desc: 'Gentle reminder when slouching or tilting your neck for too long.',
      },
    },
    paperCalloutTitle: 'Paper & book study protection',
    paperCalloutDesc:
      'Looking down to write notes or read a book on your desk is normal study and will NOT trigger warnings unless you explicitly turn on Head-down monitoring.',
    migrationNotice:
      'LockIn updated your defaults for calmer study: Phone, Away, and Sideways look-away remain Default ON, while Head-down reading/writing, Drowsiness, and Posture are now Default OFF (opt-in) so paper note-taking stays uninterrupted.',
    migrationDismissBtn: 'Got it',
  },
  rank: {
    pageTitle: 'LockIn Rank Progression',
    pageSubtitle: 'Honoring your consistency through cumulative focused study time',
    honestDisclaimer:
      'Reflects cumulative focused time only — never grades ability, camera signals, or demotes you for resting.',
    heroCumulativeLabel: 'Cumulative focus hours',
    heroCurrentLabel: 'Current rank',
    heroNextLabel: 'Next rank',
    heroRemainingHours: (hoursText) => `${hoursText}h remaining to rank up`,
    heroMaxRankReached: 'Apex reached: Zenith',
    heroHoursUnit: (hoursText) => `${hoursText}h`,
    intensityLabel: 'Effects',
    intensityOff: 'Off',
    intensityMinimal: 'Minimal',
    intensityBalanced: 'Balanced',
    intensityEnhanced: 'Enhanced',
    milestonesTitle: 'Milestones',
    milestones: {
      firstSession: 'First session',
      hours10: '10 hours',
      hours100: '100 hours',
      hours1000: '1,000 hours',
      bestDay: 'Best day',
      streak: 'Study streak',
    },
    milestoneUnlocked: 'Unlocked',
    milestoneLocked: 'Locked',
    collectionTitle: '15-Rank Collection',
    unlockedBadge: 'Unlocked',
    lockedBadge: 'Locked',
    previewBtn: 'Preview',
    replayBtn: 'Replay',
    tierThreshold: (minHours) => `${minHours.toLocaleString('en-US')}h`,
    tiers: {
      rookie: { title: 'Rookie', subtitle: 'A calm beginning—laying down your first block.' },
      spark: { title: 'Spark', subtitle: 'The first spark of daily discipline.' },
      grinder: { title: 'Grinder', subtitle: 'Steady session after session, building momentum.' },
      locked_in: { title: 'Locked-In', subtitle: 'Entering reliable, distraction-resistant focus.' },
      iron_will: { title: 'Iron Will', subtitle: 'Unshaken composure when distractions appear.' },
      flow: { title: 'Flow', subtitle: 'Effortless deep work with crisp mental clarity.' },
      deep_focus: { title: 'Deep Focus', subtitle: 'Commanding attention across long study blocks.' },
      elite: { title: 'Elite', subtitle: 'Refined discipline forged over hundreds of hours.' },
      ascendant: { title: 'Ascendant', subtitle: 'Rising above routine into sustained mastery.' },
      master: { title: 'Master', subtitle: 'Long-term focus craft, calm and repeatable.' },
      grandmaster: { title: 'Grandmaster', subtitle: 'Rare consistency across thousands of hours.' },
      legend: { title: 'Legend', subtitle: 'Deep focus has become your defining standard.' },
      mythic: { title: 'Mythic', subtitle: 'Endurance and clarity at a mythic scale.' },
      immortal: { title: 'Immortal', subtitle: 'Timeless discipline that endures every season.' },
      zenith: { title: 'Zenith', subtitle: 'The 10,000-hour summit of pure deep focus.' },
    },
    celebrationBadge: 'New Rank',
    celebrationTitle: 'Rank Up!',
    celebrationSub: (rankTitle) => `You’ve reached a new rank: ${rankTitle}`,
    celebrationDismissBtn: 'Continue',
    vfxLabels: {
      'metallic-spark': 'Metallic Spark',
      'electric-orbit': 'Electric Orbit',
      'blazing-flame': 'Blazing Flame',
      'solar-inferno': 'Solar Inferno',
      'prismatic-rainbow': 'Prismatic Rainbow',
    },
  },
  ecosystem: {
    focusMissionTitle: 'Active Learning Mission',
    rateUnderstandingCta: 'Rate understanding',
    rateUnderstandingWithTitle: (title) => `Rate understanding: ${title}`,
    openLearningCta: 'Open Learning / Rate understanding →',
    nextStepLabel: 'Next step',
    stepsDone: (done, total) => `${done}/${total} steps`,
  },
  ambientStudio: {
    title: 'Ambient Studio',
    subtitle: 'Blend multiple procedural soundscapes 100% offline with Web Audio',
    badge: 'Offline',
    categories: {
      rain: 'Rain & Storm',
      nature: 'Nature',
      cozy: 'Cozy',
      focus: 'Deep Focus',
    },
    layers: {
      rain: { title: 'Light Rain', desc: 'Steady, gentle rain against the window' },
      heavy_rain: { title: 'Heavy Rain', desc: 'Rich rainfall to mask surrounding noise' },
      thunder: { title: 'Distant Thunder', desc: 'Low, warm rumbles rolling in the distance' },
      forest: { title: 'Pine Forest', desc: 'Soft rustling leaves and calm woodland air' },
      wind: { title: 'Gentle Wind', desc: 'Smooth breeze flowing past the desk' },
      ocean: { title: 'Ocean Waves', desc: 'Rhythmic shoreline swells rising and receding' },
      hearth: { title: 'Fireplace', desc: 'Warm, subtle crackle of an evening hearth' },
      cafe: { title: 'Cozy Café', desc: 'Soft background murmur of a quiet coffee shop' },
      library: { title: 'Quiet Library', desc: 'Hushed room tone with occasional page turns' },
      brown: { title: 'Brown Noise', desc: 'Deep warm low-end to quiet racing thoughts' },
      pink: { title: 'Pink Noise', desc: 'Balanced spectrum for steady alertness' },
      fan: { title: 'Soft Fan', desc: 'Consistent, familiar desk fan hum' },
    },
    presetsLabel: 'Curated mixes',
    presets: {
      rainy_night: 'Rainy Night',
      deep_focus: 'Deep Focus',
      cozy_cafe: 'Cozy Café',
      forest_escape: 'Forest Escape',
      midnight_coding: 'Midnight Coding',
      quiet_library: 'Quiet Library',
      ocean_retreat: 'Ocean Retreat',
      stormy_evening: 'Stormy Evening',
      zen_mode: 'Zen Mode',
    },
    masterVolume: 'Master volume',
    playAll: 'Play',
    pauseAll: 'Pause',
    resetMix: 'Reset mix',
    playingCount: (count) =>
      count > 0 ? `${count} ${count === 1 ? 'layer' : 'layers'} active` : 'Muted',
    offlineNote: 'Synthesized locally in real time — zero internet or large audio files needed.',
    savedMixesTitle: 'Saved mixes',
    saveMixPlaceholder: 'Mix name (e.g. Late Night Study)…',
    saveMixBtn: 'Save mix',
    applyMixBtn: 'Apply',
    deleteMixBtn: 'Delete',
    noSavedMixes: 'No personal mixes saved yet.',
    continuityTitle: 'Focus session continuity',
    startWithFocus: 'Auto-play when Focus starts',
    pauseDuringBreaks: 'Pause during breaks',
    continueAfterFocus: 'Keep playing after session ends',
    autoRestoreOnLaunch: 'Restore mix on app launch',
  },
  studyScenes: {
    title: 'Study Scenes',
    subtitle: 'Switch wallpaper, glass preset, and ambient soundscape in one click',
    builtInLabel: 'Built-in scenes',
    customLabel: 'Your scenes',
    activeBadge: 'Active',
    builtIn: {
      rainy_night: { name: 'Rainy Night', desc: 'Low-glare dark backdrop with light rain and distant thunder' },
      morning_cafe: { name: 'Morning Café', desc: 'Warm morning tones with gentle café ambience' },
      forest_retreat: { name: 'Forest Retreat', desc: 'Calm green hues with forest air and breeze' },
      midnight_coding: { name: 'Midnight Coding', desc: 'Midnight glass with brown noise and soft rain' },
      deep_work: { name: 'Deep Work', desc: 'Clean distraction-free backdrop with steady focus noise' },
      minimal_workspace: { name: 'Minimal Workspace', desc: 'Original crisp theme with quiet ambient balance' },
    },
    createPlaceholder: 'New scene name…',
    saveCurrentBtn: 'Save current look & mix',
    applyBtn: 'Apply',
    renameBtn: 'Rename',
    duplicateBtn: 'Duplicate',
    deleteBtn: 'Delete',
    restorePrevBtn: 'Restore previous',
    safetyNote: 'Study scenes never enable the camera or change your Focus Guard AI rules.',
  },
  performance: {
    title: 'Performance & Motion',
    subtitle: 'Balance glass richness and battery usage for your device',
    profiles: {
      ultra: {
        title: 'Ultra',
        badge: 'Default',
        desc: 'Full glass blur, edge highlights, and smooth video backgrounds.',
      },
      balanced: {
        title: 'Balanced',
        desc: 'Refined glass and smooth motion while keeping GPU load light.',
      },
      battery_saver: {
        title: 'Battery Saver',
        desc: 'Caps GPU blur, disables decorative sheen, and pauses video wallpapers.',
      },
    },
    reducedMotionLabel: 'Reduced motion',
    reducedMotionDesc: 'Minimizes sliding, scaling, and heavy transitions across the app',
    reducedMotionSystem: 'Follow system',
    reducedMotionAlways: 'Always reduce',
  },
  learning: {
    badge: 'Adaptive Learning',
    title: 'Study Goals & Daily Missions',
    subtitle: 'Organize manual study goals, receive one adaptive mission for today, and log honest understanding without cluttering your Plan board or Focus timer',
    activeGoalLabel: 'Active goal',
    noGoalSelected: 'No goal selected',
    todayFocusLabel: 'Focus today',
    dueReviewsLabel: (count) => `${count} ${count === 1 ? 'topic' : 'topics'} due for review`,
    nextAction: {
      resume: 'Continue your active mission',
      study: 'Ready for the next topic',
      resolve: 'Review Plan link warnings',
      rest: 'Caught up for today — optional light review',
    },
    emptyTitle: 'Create your first study goal',
    emptyBody: 'Add a subject, topics one per line, and optional study notes. Each day recommends one focused mission tuned to your mastery and review timing.',
    emptyCta: 'Create learning goal',
    emptyPrefillHint: 'Or start from an open Plan item:',
    goalsTitle: 'Learning goals',
    newGoalBtn: 'New goal',
    pauseGoalBtn: 'Pause',
    resumeGoalBtn: 'Resume',
    finishGoalBtn: 'Mark completed',
    deleteGoalBtn: 'Delete goal',
    deleteGoalConfirm: (title) => `Delete "${title}" along with its missions and Plan links?`,
    goalStatus: {
      queued: 'Paused',
      active: 'Active',
      completed: 'Completed',
      archived: 'Archived',
    },
    formTitle: 'Create learning goal',
    prefillLabel: 'Prefill from open Plan item (optional)',
    prefillNone: '— Enter manually —',
    subjectLabel: 'Subject or skill',
    subjectPlaceholder: 'e.g. CPSC 355 · Computer Architecture',
    outcomeLabel: 'Target outcome',
    outcomePlaceholder: 'e.g. Master ARM64 assembly procedures and pass lab assessments',
    levelLabel: 'Current level',
    levels: {
      beginner: 'Beginner',
      intermediate: 'Intermediate',
      advanced: 'Advanced',
    },
    dailyMinutesLabel: 'Daily target (minutes)',
    deadlineLabel: 'Target date (optional)',
    topicsLabel: 'Topics',
    topicsHelp: 'One topic per line',
    topicsPlaceholder: 'Registers & Stack Frames\nARM64 Recursion\nPointers & Struct Arrays\nInterrupts & Exceptions',
    notesLabel: 'Pasted study notes (optional)',
    notesPlaceholder: 'Paste key formulas, lecture outlines, or plain study notes…',
    createGoalSubmit: 'Create goal',
    cancel: 'Cancel',
    missionTitle: 'Today’s study mission',
    planMissionBtn: 'Plan today’s mission',
    planExtraMissionBtn: 'Plan extra practice',
    acceptReadyHint: 'Adapts automatically to weak topics, due reviews, and your daily target.',
    estimatedMinutes: (minutes) => `~${minutes}m`,
    reasonLabel: 'Why this mission',
    kindLabels: {
      learn: 'Learn',
      practice: 'Practice',
      review: 'Review',
      apply: 'Apply',
    },
    stepsTitle: 'Checklist steps',
    stepsProgress: (done, total) => `${done}/${total} steps`,
    addStepPlaceholder: 'Add a custom study step…',
    addStepBtn: 'Add',
    removeStepAria: 'Remove step',
    sendToPlanBtn: 'Send to Plan',
    linkedPlanBadge: (num, statusLabel) => `Plan #${num} · ${statusLabel}`,
    openPlanBtn: 'View in Plan',
    unlinkPlanBtn: 'Unlink',
    startFocusBtn: 'Start Focus',
    deferBtn: 'Defer to later',
    adjustLabel: 'Adjust',
    adjustEasier: 'Different topic',
    adjustHarder: 'More challenge',
    adjustShorter: 'Shorter (~60%)',
    adjustReview: 'Switch to review',
    completeMissionBtn: 'Complete mission',
    completeDrawerTitle: 'Wrap up & rate understanding',
    completeDrawerHint: 'Pick the option that matches how independently you handled it — tomorrow adapts automatically.',
    evidenceLabel: 'Quick session reflection (optional)',
    evidencePlaceholder: 'What clicked cleanly, or what still needs another pass…',
    feedbackTitle: 'How well did you grasp this?',
    outcomes: {
      weak: {
        label: 'Still unclear',
        hint: 'Needs fundamentals revisited soon',
      },
      assisted: {
        label: 'Needed hints / notes',
        hint: 'Solved with reference notes or examples',
      },
      success: {
        label: 'Solved independently',
        hint: 'Completed accurately without help',
      },
      'strong-success': {
        label: 'Mastered & teachable',
        hint: 'Confident enough to explain from scratch',
      },
    },
    submitCompleteBtn: 'Save completion',
    topicMapTitle: 'Topic mastery map',
    topicCountLabel: (count) => `${count} ${count === 1 ? 'topic' : 'topics'}`,
    masteryStatus: {
      unseen: 'Unseen',
      learning: 'Learning',
      weak: 'Weak',
      comfortable: 'Comfortable',
      mastered: 'Mastered',
    },
    nextReviewPrefix: 'Review',
    attemptsLabel: (count) => `${count}×`,
    notesPanelTitle: 'Goal study notes',
    notesToggleShow: 'Show notes',
    notesToggleHide: 'Hide notes',
    notesEmptyHint: 'No study notes yet. Paste formulas, summaries, or plain study notes anytime.',
    saveNotesBtn: 'Save notes',
    notesSavedToast: 'Study notes saved',
    openPlanHintTitle: 'Plan Board bridge',
    openPlanHintCount: (count) => `${count} open Plan items (moving cards to Done never auto-completes missions)`,
    linkWarningTitle: 'Plan link check',
    linkWarningDesc: (count) => `${count} Plan link(s) need attention (for example, a linked Plan card marked Done before you completed this mission).`,
  },
};

export const STRINGS: Record<AppLanguage, AppStrings> = {
  vi: VI_STRINGS,
  en: EN_STRINGS,
};

export function getStrings(lang: AppLanguage): AppStrings {
  return STRINGS[lang] ?? VI_STRINGS;
}

export const t = getStrings;
