import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CameraOff,
  Check,
  Coffee,
  EyeOff,
  Gauge,
  Minimize2,
  Moon,
  PiggyBank,
  Music,
  PictureInPicture2,
  Play,
  RotateCcw,
  Shield,
  Shrink,
  Square,
  Target,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  useFocusGuard,
  type FocusGuardAutoPauseEvent,
  type FocusGuardState,
} from '../hooks/useFocusGuard';
import { FocusAudioPanel } from './focus/FocusAudioPanel';
import { FocusSessionReceipt } from './focus/FocusSessionReceipt';
import { ExamToggle } from './ExamToggle';
import { GlassSelect, type GlassSelectItem } from './GlassSelect';
import { LeisurePopoverPill } from './LeisureFund';
import { FocusPauseControl } from './FocusPet';
import {
  countTodayCompletedSessions,
  FOCUS_PRESETS,
  focusRemainingMs,
  getActiveFocusSession,
  resolvePresetDurations,
} from '../lib/focus';
import { getDistractionCopy, type FocusGuardAlert } from '../lib/focus-guard';
import { formatDuration, formatGoal, getStrings } from '../lib/i18n';
import { getPostureCopy, type PostureAlert } from '../lib/posture';
import { ensureAudio, playPop } from '../lib/sound';
import { addDays, formatCountdown, formatHm, getZonedParts } from '../lib/time';
import {
  fetchLyricsForTrack,
  filterCaptionLines,
  getActiveChapter,
  getActiveLyricLine,
  getTrackLyricOffset,
  setTrackLyricOffset,
  type LyricsResult,
  type VideoChapter,
} from '../lib/lyrics';
import { parseMusicUrl, youtubeThumbnailUrl, type ParsedMusicEmbed } from '../lib/youtube';
import {
  extrapolatePlaybackTime,
  fetchSpotifyOEmbed,
  fetchYouTubeOEmbed,
  getPlaybackTelemetrySnapshot,
  parseSpotifyMessage,
  parseYouTubeMessage,
  sendYouTubeCommand,
  syncPlaybackTelemetryState,
  updateDirectVideoTelemetry,
  type DynamicIslandMusicState,
} from '../lib/youtube-bridge';
import { LAYOUT_SPRING, MOTION_EASE } from '../motion';
import type { DailyMission } from '../domain/learning/types';
import type { AppState, FocusPresetKey } from '../types';

const YT_VALID_DEBOUNCE_MS = 250;
const YT_ERROR_DEBOUNCE_MS = 500;
const INTENTION_STORAGE_KEY = 'ontap:focus-intention:v1';

const DIAL_TICKS = Array.from({ length: 60 }, (_, idx) => {
  const angle = (idx / 60) * 2 * Math.PI - Math.PI / 2;
  const isMajor = idx % 5 === 0;
  const inner = isMajor ? 132 : 135;
  const outer = 140;
  return {
    idx,
    isMajor,
    x1: (144 + inner * Math.cos(angle)).toFixed(2),
    y1: (144 + inner * Math.sin(angle)).toFixed(2),
    x2: (144 + outer * Math.cos(angle)).toFixed(2),
    y2: (144 + outer * Math.sin(angle)).toFixed(2),
  };
});

function loadStoredIntention(sessionId: string | null): string {
  try {
    const raw = window.sessionStorage.getItem(INTENTION_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { sessionId?: string | null; text?: string };
    if (typeof parsed.text !== 'string') return '';
    if (!sessionId && !parsed.sessionId) return parsed.text;
    if (sessionId && (parsed.sessionId === sessionId || parsed.sessionId === null)) {
      return parsed.text;
    }
  } catch {
    // Ignore storage issues
  }
  return '';
}

function saveStoredIntention(sessionId: string | null, text: string): void {
  try {
    window.sessionStorage.setItem(
      INTENTION_STORAGE_KEY,
      JSON.stringify({ sessionId, text })
    );
  } catch {
    // Ignore storage issues
  }
}

export type { DynamicIslandMusicState };

interface FocusRoomProps {
  open: boolean;
  state: AppState;
  now: number;
  todayKey: string;
  liveFocusSec: number;
  streak: number;
  isDesktop?: boolean;
  onToggleExam:()=>void;
  onMinimize: () => void;
  onPopOutMiniClock?: () => void;
  /** True while the room is fullscreen / immersive. */
  immersive?: boolean;
  onExitImmersive?: () => void;
  onStart: (preset: FocusPresetKey, taskId?: string) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onStartBreak: () => void;
  onSkipBreak: () => void;
  onStartLeisure: (sec: number) => void;
  onExtendLeisure: (sec: number) => void;
  onStopLeisure: () => void;
  onUpdateSettings: (partial: Partial<AppState['settings']>) => void;
  onYoutubeActiveChange: (active: boolean) => void;
  onMusicStateChange?: (music: DynamicIslandMusicState) => void;
  musicActionRef?: MutableRefObject<
    ((action: 'music-toggle' | 'music-next' | 'music-prev' | { action: 'music-sync-playing'; playing: boolean }) => void) | null
  >;
  onTogglePlanCheck?: (planId: string, checkId: string) => void;
  /** Pre-selects a Plan item in the task picker each time `nonce` changes (Plan card Focus button). */
  preselect?: { id: string; nonce: number } | null;
  /** Optional externally managed FocusGuard state (e.g. hoisted in App.tsx). */
  guardState?: FocusGuardState;
  /** Optional callback fired when internally managed FocusGuard emits a distraction alert. */
  onFocusGuardAlert?: (alert: FocusGuardAlert) => void;
  /** Optional callback fired when internally managed FocusGuard requests 5-min away auto-pause. */
  onFocusGuardAutoPause?: (event: FocusGuardAutoPauseEvent) => void;
  /** Optional callback fired when internally managed FocusGuard emits an ergonomic posture reminder. */
  onFocusGuardPostureAlert?: (alert: PostureAlert) => void;
  /** Optional active Learning mission for today, synced with the Learning tab. */
  activeLearningMission?: DailyMission | null;
  onToggleLearningStep?: (missionId: string, stepId: string, completed: boolean) => void;
  onOpenLearning?: () => void;
  onSaveReflection?: (sessionId: string, reflection: string) => void;
  rankVfxStyle?: string;
}

function FocusRoomImpl({
  open,
  state,
  now,
  todayKey,
  liveFocusSec,
  streak,
  isDesktop = false,
  onToggleExam,onMinimize,
  onPopOutMiniClock,
  immersive = false,
  onExitImmersive,
  onStart,
  onPause,
  onResume,
  onStop,
  onStartBreak,
  onSkipBreak,
  onStartLeisure,
  onExtendLeisure,
  onStopLeisure,
  onUpdateSettings,
  onYoutubeActiveChange,
  onMusicStateChange,
  musicActionRef,
  onTogglePlanCheck,
  preselect = null,
  guardState,
  onFocusGuardAlert,
  onFocusGuardAutoPause,
  onFocusGuardPostureAlert,
  activeLearningMission = null,
  onToggleLearningStep,
  onOpenLearning,
  onSaveReflection,
  rankVfxStyle = 'metallic-spark',
}: FocusRoomProps) {
  const prefersReduced = useReducedMotion();
  const dialGradId = useId().replace(/:/g, '');
  const [sparkingStepId, setSparkingStepId] = useState<string | null>(null);
  const sparkTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (sparkTimerRef.current !== null) window.clearTimeout(sparkTimerRef.current);
    };
  }, []);
  const lang = state.settings.language ?? 'vi';
  const s = getStrings(lang);

  const activeSession = getActiveFocusSession(state.focus.sessions);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  // Adjust state during render (no effect): apply each new Plan-card "Focus" request once.
  const [appliedPreselect, setAppliedPreselect] = useState<number | undefined>(preselect?.nonce);
  if (preselect && preselect.nonce !== appliedPreselect) {
    setAppliedPreselect(preselect.nonce);
    setSelectedTaskId(preselect.id);
  }
  const [intention, setIntention] = useState<string>(() =>
    loadStoredIntention(activeSession?.id ?? null)
  );
  const [soundTab, setSoundTab] = useState<'ambient' | 'youtube'>(() =>
    state.settings.youtubeUrl?.trim() ? 'youtube' : 'ambient'
  );
  const [ytSlept, setYtSlept] = useState(false);
  const [dismissedReceiptId, setDismissedReceiptId] = useState<string | null>(null);

  const [youtubeInput, setYoutubeInput] = useState(state.settings.youtubeUrl || '');
  const [activeEmbedUrl, setActiveEmbedUrl] = useState<string | null>(null);
  const [activeMusicEmbed, setActiveMusicEmbed] = useState<ParsedMusicEmbed | null>(null);
  const [youtubeInvalid, setYoutubeInvalid] = useState(false);
  const youtubeInputRef = useRef<HTMLInputElement>(null);
  const musicIframeRef = useRef<HTMLIFrameElement>(null);
  const hasEditedYoutubeRef = useRef(false);
  const lastActivatedRawRef = useRef<string | null>(null);

  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [musicThumb, setMusicThumb] = useState('');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicTimeSec, setMusicTimeSec] = useState(0);
  const [musicDurationSec, setMusicDurationSec] = useState(0);
  const [activeVideoId, setActiveVideoId] = useState('');
  const [videoChapters, setVideoChapters] = useState<VideoChapter[]>([]);
  const [wholeVideoLyrics, setWholeVideoLyrics] = useState<LyricsResult | null>(null);
  const [chapterLyricsResult, setChapterLyricsResult] = useState<LyricsResult | null>(null);
  const [liveDomCaption, setLiveDomCaption] = useState('');
  const [showLyrics, setShowLyrics] = useState(true);
  const [liveLyricTimeSec, setLiveLyricTimeSec] = useState(0);
  const [lyricOffsetSec, setLyricOffsetSec] = useState(0);
  const lastTelemetrySyncRef = useRef(0);
  const musicTimeSecRef = useRef(0);
  const prefetchedChapterKeyRef = useRef('');
  musicTimeSecRef.current = musicTimeSec;

  useEffect(() => {
    onYoutubeActiveChange(Boolean(activeEmbedUrl && !ytSlept));
  }, [activeEmbedUrl, ytSlept, onYoutubeActiveChange]);

  // Listen to YouTube & Spotify iframe telemetry messages
  useEffect(() => {
    if (!activeEmbedUrl) return;
    const onMessage = (event: MessageEvent) => {
      const yt = parseYouTubeMessage(event);
      if (yt) {
        if (typeof yt.playerState === 'number') {
          setMusicPlaying(yt.playerState === 1);
        }
        if (typeof yt.currentTime === 'number') {
          setMusicTimeSec(yt.currentTime);
          lastTelemetrySyncRef.current = performance.now();
        }
        if (typeof yt.duration === 'number' && yt.duration > 0) {
          setMusicDurationSec(yt.duration);
        }
        if (yt.title) setMusicTitle(yt.title);
        if (yt.author) setMusicArtist(yt.author);
        if (yt.videoId) {
          setActiveVideoId((prev) => (yt.videoId !== prev ? yt.videoId! : prev));
          setMusicThumb(youtubeThumbnailUrl(yt.videoId));
        }
        return;
      }

      const sp = parseSpotifyMessage(event);
      if (sp) {
        if (typeof sp.playerState === 'number') {
          setMusicPlaying(sp.playerState === 1);
        }
        if (typeof sp.currentTime === 'number') {
          setMusicTimeSec(sp.currentTime);
          lastTelemetrySyncRef.current = performance.now();
        }
        if (typeof sp.duration === 'number' && sp.duration > 0) {
          setMusicDurationSec(sp.duration);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeEmbedUrl]);

  // Smooth 250ms playhead interpolation between iframe updates (web/Spotify fallback)
  useEffect(() => {
    if (!activeEmbedUrl || !musicPlaying) return;
    if (
      activeMusicEmbed?.provider === 'youtube' &&
      typeof window !== 'undefined' &&
      typeof window.desktop?.pollYoutubePlayback === 'function'
    ) {
      return;
    }
    lastTelemetrySyncRef.current = performance.now();
    const id = window.setInterval(() => {
      const nowPerf = performance.now();
      const dt = (nowPerf - lastTelemetrySyncRef.current) / 1000;
      lastTelemetrySyncRef.current = nowPerf;
      if (dt > 0 && dt < 2) {
        setMusicTimeSec((prev) => prev + dt);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [activeEmbedUrl, musicPlaying, activeMusicEmbed]);

  // Fetch OEmbed metadata when a YouTube or Spotify embed activates
  useEffect(() => {
    if (!activeMusicEmbed) {
      setMusicTitle('');
      setMusicArtist('');
      setMusicThumb('');
      setMusicPlaying(false);
      setMusicTimeSec(0);
      setMusicDurationSec(0);
      setActiveVideoId('');
      setVideoChapters([]);
      setWholeVideoLyrics(null);
      setChapterLyricsResult(null);
      setLiveDomCaption('');
      return;
    }

    let cancelled = false;
    setMusicTimeSec(0);
    setLiveLyricTimeSec(0);
    setMusicPlaying(false);
    setVideoChapters([]);
    setWholeVideoLyrics(null);
    setChapterLyricsResult(null);
    setLiveDomCaption('');
    prefetchedChapterKeyRef.current = '';

    if (activeMusicEmbed.provider === 'youtube' && activeMusicEmbed.videoId) {
      const vid = activeMusicEmbed.videoId;
      setActiveVideoId(vid);
      setMusicThumb(youtubeThumbnailUrl(vid));
      void fetchYouTubeOEmbed(vid).then((meta) => {
        if (cancelled || !meta) return;
        setMusicTitle((prev) => prev || meta.title);
        setMusicArtist((prev) => prev || meta.author);
        setMusicThumb(meta.thumbnail);
      });
    } else if (activeMusicEmbed.provider === 'spotify' && activeMusicEmbed.spotify) {
      setActiveVideoId('');
      void fetchSpotifyOEmbed(activeMusicEmbed.spotify.url).then((meta) => {
        if (cancelled || !meta) return;
        setMusicTitle((prev) => prev || meta.title);
        setMusicArtist((prev) => prev || meta.author);
        if (meta.thumbnail) setMusicThumb(meta.thumbnail);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeMusicEmbed]);

  // Fetch YouTube chapters whenever the active video changes (supports playlists too)
  useEffect(() => {
    if (!activeVideoId) {
      setVideoChapters([]);
      return;
    }
    let cancelled = false;
    setVideoChapters([]);
    prefetchedChapterKeyRef.current = '';
    void window.desktop?.fetchYoutubeChapters?.(activeVideoId).then((chapData) => {
      if (cancelled || !chapData) return;
      if (Array.isArray(chapData.chapters) && chapData.chapters.length >= 2) {
        setVideoChapters(chapData.chapters);
      }
      if (typeof chapData.durationSec === 'number' && chapData.durationSec > 0) {
        setMusicDurationSec((prev) => (prev > 0 ? prev : chapData.durationSec!));
      }
      if (chapData.title) setMusicTitle((prev) => prev || chapData.title!);
      if (chapData.author) setMusicArtist((prev) => prev || chapData.author!);
    });
    return () => {
      cancelled = true;
    };
  }, [activeVideoId]);

  // Direct Electron <video> ground-truth clock (0 ms drift, pauses on buffer & ads, detects playlist switch)
  useEffect(() => {
    if (!activeEmbedUrl || ytSlept || activeMusicEmbed?.provider !== 'youtube') return;
    const pollDirect = window.desktop?.pollYoutubePlayback;
    if (!pollDirect) return;
    let cancelled = false;
    let inFlight = false;
    const sample = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const p = await pollDirect();
        if (cancelled || !p) return;
        updateDirectVideoTelemetry({
          videoId: p.videoId || activeMusicEmbed?.videoId,
          currentTime: p.currentTime,
          duration: p.duration,
          paused: p.paused,
          readyState: p.readyState,
          playbackRate: p.playbackRate,
          adShowing: p.adShowing,
        });
        const nextPlaying = !p.paused && !p.adShowing && p.readyState >= 2;
        setMusicPlaying(nextPlaying);
        setMusicTimeSec(p.currentTime);
        lastTelemetrySyncRef.current = performance.now();
        if (p.duration > 0) setMusicDurationSec(p.duration);
        if (p.title) setMusicTitle((prev) => (p.title !== prev ? p.title : prev));
        if (p.author) setMusicArtist((prev) => (p.author !== prev ? p.author : prev));
        if (p.videoId) {
          setActiveVideoId((prev) => (p.videoId !== prev ? p.videoId : prev));
          setMusicThumb(youtubeThumbnailUrl(p.videoId));
        }
        const rawCap = typeof p.liveCaption === 'string' ? p.liveCaption.trim() : '';
        if (rawCap && nextPlaying) {
          const filtered = filterCaptionLines([{ timeSec: 0, text: rawCap }]);
          setLiveDomCaption(filtered[0]?.text ?? '');
        } else {
          setLiveDomCaption('');
        }
      } finally {
        inFlight = false;
      }
    };
    void sample();
    const id = window.setInterval(() => {
      void sample();
    }, 300);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [activeEmbedUrl, ytSlept, activeMusicEmbed]);

  // Fetch whole-video lyrics first (YouTube Auto/Manual Captions #1 priority, even for compilations)
  const baseTrackCacheKey =
    activeVideoId ||
    activeMusicEmbed?.videoId ||
    (activeMusicEmbed?.spotify ? `sp:${activeMusicEmbed.spotify.id}` : '');
  const activeChapter = useMemo(
    () => getActiveChapter(videoChapters, liveLyricTimeSec),
    [videoChapters, liveLyricTimeSec]
  );

  useEffect(() => {
    if (!baseTrackCacheKey || !musicTitle) return;
    let cancelled = false;
    void fetchLyricsForTrack(
      baseTrackCacheKey,
      musicTitle,
      musicArtist,
      musicDurationSec || undefined
    ).then((res) => {
      if (!cancelled) setWholeVideoLyrics(res);
    });
    return () => {
      cancelled = true;
    };
  }, [baseTrackCacheKey, musicTitle, musicArtist, musicDurationSec]);

  const useChapterMode = Boolean(
    activeChapter && wholeVideoLyrics && wholeVideoLyrics.source !== 'youtube-captions'
  );
  const trackCacheKey =
    useChapterMode && activeChapter && baseTrackCacheKey
      ? `${baseTrackCacheKey}#ch:${activeChapter.startSec}`
      : baseTrackCacheKey;

  useEffect(() => {
    setLyricOffsetSec(trackCacheKey ? getTrackLyricOffset(trackCacheKey) : 0);
  }, [trackCacheKey]);

  useEffect(() => {
    if (!useChapterMode || !activeChapter || !baseTrackCacheKey) {
      setChapterLyricsResult(null);
      return;
    }
    let cancelled = false;
    const chKey = `${baseTrackCacheKey}#ch:${activeChapter.startSec}`;
    void fetchLyricsForTrack(
      chKey,
      activeChapter.title,
      '',
      Math.max(30, activeChapter.endSec - activeChapter.startSec),
      { isChapter: true, skipYouTubeCaptions: true }
    ).then((res) => {
      if (!cancelled) setChapterLyricsResult(res);
    });
    return () => {
      cancelled = true;
    };
  }, [useChapterMode, activeChapter, baseTrackCacheKey]);

  // Prefetch next compilation chapter 18s before it starts so track switches are instant
  useEffect(() => {
    if (!useChapterMode || !activeChapter || !baseTrackCacheKey || videoChapters.length < 2) return;
    if (activeChapter.endSec - liveLyricTimeSec > 18) return;
    const idx = videoChapters.findIndex((c) => c.startSec === activeChapter.startSec);
    const nextCh = idx >= 0 ? videoChapters[idx + 1] : undefined;
    if (!nextCh) return;
    const nextKey = `${baseTrackCacheKey}#ch:${nextCh.startSec}`;
    if (prefetchedChapterKeyRef.current === nextKey) return;
    prefetchedChapterKeyRef.current = nextKey;
    void fetchLyricsForTrack(nextKey, nextCh.title, '', Math.max(30, nextCh.endSec - nextCh.startSec), {
      isChapter: true,
      skipYouTubeCaptions: true,
    });
  }, [useChapterMode, activeChapter, baseTrackCacheKey, videoChapters, liveLyricTimeSec]);

  const lyricsResult = useChapterMode ? chapterLyricsResult : wholeVideoLyrics;
  const effectiveTrackTitle = useChapterMode && activeChapter ? activeChapter.title : musicTitle;

  // Video-locked 150ms lyric clock honoring playbackRate, buffering & ads (capped extrapolation)
  useEffect(() => {
    if (!activeEmbedUrl) {
      setLiveLyricTimeSec(0);
      return;
    }
    const updateClock = () => {
      const snap = getPlaybackTelemetrySnapshot();
      if (snap.hasTelemetry) {
        setLiveLyricTimeSec(
          extrapolatePlaybackTime(
            snap.currentTime,
            snap.updatedAtMs,
            Date.now(),
            snap.playing,
            snap.duration || undefined,
            snap.playbackRate,
            2.5
          )
        );
      } else {
        setLiveLyricTimeSec(musicTimeSecRef.current);
      }
    };
    updateClock();
    const id = window.setInterval(updateClock, 150);
    return () => window.clearInterval(id);
  }, [activeEmbedUrl, musicPlaying]);

  const nudgeLyricOffset = (deltaSec: number) => {
    if (!trackCacheKey) return;
    const next = deltaSec === 0 ? 0 : lyricOffsetSec + deltaSec;
    setLyricOffsetSec(setTrackLyricOffset(trackCacheKey, next));
  };

  const chapterElapsedSec = useChapterMode && activeChapter
    ? Math.max(0, liveLyricTimeSec - activeChapter.startSec)
    : liveLyricTimeSec;
  const computedLyric =
    lyricsResult && lyricsResult.lines.length > 0
      ? getActiveLyricLine(lyricsResult.lines, chapterElapsedSec, lyricOffsetSec)
      : { current: '', next: '', index: -1 };
  const hasLiveDomCaption = Boolean(liveDomCaption);
  const activeLyric = hasLiveDomCaption
    ? { current: liveDomCaption, next: computedLyric.next, index: computedLyric.index }
    : computedLyric;

  // Emit live music + lyric telemetry to App / Dynamic Island
  useEffect(() => {
    if (!onMusicStateChange) return;
    if (!activeEmbedUrl) {
      onMusicStateChange({
        active: false,
        playing: false,
        title: '',
        artist: '',
        thumbnail: '',
        lyric: '',
        nextLyric: '',
        lyricMode: 'instrumental',
      });
      return;
    }
    onMusicStateChange({
      active: true,
      playing: musicPlaying,
      title: effectiveTrackTitle || (activeMusicEmbed?.provider === 'spotify' ? 'Spotify' : 'YouTube Music'),
      artist: useChapterMode && activeChapter ? musicTitle || musicArtist : musicArtist,
      thumbnail: musicThumb,
      lyric: activeLyric.current,
      nextLyric: activeLyric.next,
      lyricMode: hasLiveDomCaption ? 'synced' : (lyricsResult?.mode ?? 'instrumental'),
      chapterStartSec: useChapterMode && activeChapter ? activeChapter.startSec : 0,
      chapterTrackKey: trackCacheKey,
      liveCaptionActive: hasLiveDomCaption,
    });
  }, [
    onMusicStateChange,
    activeEmbedUrl,
    activeMusicEmbed,
    musicPlaying,
    effectiveTrackTitle,
    useChapterMode,
    activeChapter,
    musicTitle,
    musicArtist,
    musicThumb,
    activeLyric.current,
    activeLyric.next,
    hasLiveDomCaption,
    lyricsResult?.mode,
    trackCacheKey,
  ]);

  // Auto-unload YouTube/Spotify iframe after 60s when paused & switched to Ambient tab to free ~180–250 MB RAM
  useEffect(() => {
    if (!activeEmbedUrl || ytSlept) return;
    if (soundTab !== 'ambient' || musicPlaying) return;
    const timer = window.setTimeout(() => {
      setMusicPlaying(false);
      setYtSlept(true);
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [activeEmbedUrl, soundTab, musicPlaying, ytSlept]);

  // Remote play/pause/next/prev commands from Dynamic Island
  useEffect(() => {
    if (!musicActionRef) return;
    musicActionRef.current = (action) => {
      if (action && typeof action === 'object' && action.action === 'music-sync-playing') {
        setMusicPlaying(action.playing);
        syncPlaybackTelemetryState(action.playing, activeMusicEmbed?.videoId);
        return;
      }
      if (!activeEmbedUrl || activeMusicEmbed?.provider !== 'youtube') return;
      if (ytSlept) {
        if (action === 'music-toggle') {
          setYtSlept(false);
          setSoundTab('youtube');
        }
        return;
      }
      const iframe = musicIframeRef.current;
      if (action === 'music-toggle') {
        const snap = getPlaybackTelemetrySnapshot();
        const currentlyPlaying = snap.hasTelemetry ? snap.playing : musicPlaying;
        const nextPlaying = !currentlyPlaying;
        sendYouTubeCommand(iframe, currentlyPlaying ? 'pauseVideo' : 'playVideo');
        setMusicPlaying(nextPlaying);
        syncPlaybackTelemetryState(nextPlaying, activeMusicEmbed?.videoId);
      } else if (action === 'music-next') {
        sendYouTubeCommand(iframe, 'nextVideo');
      } else if (action === 'music-prev') {
        sendYouTubeCommand(iframe, 'previousVideo');
      }
    };
    return () => {
      musicActionRef.current = null;
    };
  }, [musicActionRef, activeEmbedUrl, activeMusicEmbed, musicPlaying, ytSlept]);

  // Persist intention from draft into active session, and reset cleanly after session finishes
  const activeSessionId = activeSession?.id ?? null;
  const prevSessionIdRef = useRef<string | null>(activeSessionId);
  useEffect(() => {
    const prevId = prevSessionIdRef.current;
    prevSessionIdRef.current = activeSessionId;
    if (prevId && !activeSessionId) {
      setIntention('');
      saveStoredIntention(null, '');
    } else if (!prevId && activeSessionId) {
      saveStoredIntention(activeSessionId, intention);
    }
  }, [activeSessionId, intention]);

  const handleToggleAmbientMute = useCallback(() => {
    ensureAudio();
    const cur = state.settings.ambient;
    const hasLayers = Object.values(cur.layers).some((v) => (v ?? 0) > 0);
    if (cur.playing) {
      onUpdateSettings({ ambient: { ...cur, playing: false } });
    } else {
      onUpdateSettings({
        ambient: {
          ...cur,
          playing: true,
          layers: hasLayers ? cur.layers : { brown: 0.6 },
        },
      });
    }
  }, [state.settings.ambient, onUpdateSettings]);

  const activateYouTubeUrl = (rawValue: string): boolean => {
    const trimmed = rawValue.trim();
    const parsed = parseMusicUrl(trimmed);
    if (!parsed) return false;

    ensureAudio();
    setYoutubeInvalid(false);
    setYtSlept(false);
    setActiveMusicEmbed(parsed);
    setActiveEmbedUrl((prev) => (prev === parsed.embedUrl ? prev : parsed.embedUrl));
    lastActivatedRawRef.current = trimmed;
    if (state.settings.youtubeUrl !== trimmed) {
      onUpdateSettings({ youtubeUrl: trimmed });
    }
    return true;
  };

  // Auto-open YouTube/Spotify player after a short debounce when user types/fills a valid URL,
  // and show inline error only after the user stops typing an invalid non-empty URL.
  useEffect(() => {
    if (!hasEditedYoutubeRef.current) return;

    const trimmed = youtubeInput.trim();
    if (!trimmed) return;
    if (trimmed === lastActivatedRawRef.current && activeEmbedUrl) return;

    const parsed = parseMusicUrl(trimmed);

    if (parsed) {
      const timer = window.setTimeout(() => {
        ensureAudio();
        setYoutubeInvalid(false);
        setActiveMusicEmbed(parsed);
        setActiveEmbedUrl((prev) => (prev === parsed.embedUrl ? prev : parsed.embedUrl));
        lastActivatedRawRef.current = trimmed;
        if (state.settings.youtubeUrl !== trimmed) {
          onUpdateSettings({ youtubeUrl: trimmed });
        }
      }, YT_VALID_DEBOUNCE_MS);
      return () => window.clearTimeout(timer);
    }

    const errTimer = window.setTimeout(() => {
      setYoutubeInvalid(true);
    }, YT_ERROR_DEBOUNCE_MS);
    return () => window.clearTimeout(errTimer);
  }, [youtubeInput, activeEmbedUrl, onUpdateSettings, state.settings.youtubeUrl]);

  // The scene's drifting light only animates while the window is actually visible.
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const preset = state.settings.focusPreset;
  const resolved = resolvePresetDurations(preset, state.settings);

  const isBreak = activeSession?.phase === 'break';
  const isBreakOffer = activeSession?.status === 'break-offer';
  const isRunning = activeSession?.status === 'active';
  const isPaused = activeSession?.status === 'paused';
  const isFocusActive = Boolean(
    activeSession && activeSession.phase === 'focus' && activeSession.status === 'active'
  );

  // Room keyboard shortcuts: Space = start/pause/resume, M = mute/unmute ambient
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.closest('button, a, input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if (e.code === 'Space') {
        if (!activeSession) {
          e.preventDefault();
          ensureAudio();
          onStart(preset, selectedTaskId || undefined);
        } else if (isRunning) {
          e.preventDefault();
          onPause();
        } else if (isPaused) {
          e.preventDefault();
          onResume();
        }
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleAmbientMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    activeSession,
    isRunning,
    isPaused,
    preset,
    selectedTaskId,
    onStart,
    onPause,
    onResume,
    handleToggleAmbientMute,
  ]);

  const internalGuard = useFocusGuard({
    isFocusActive,
    enabled: guardState === undefined && state.settings.focusGuardEnabled,
    thresholdSec: state.settings.focusGuardThresholdSec,
    phoneThresholdSec: state.settings.phoneThresholdSec ?? 15,
    postureGuardEnabled: state.settings.postureGuardEnabled,
    postureThresholdSec: state.settings.postureThresholdSec,
    sessionId: activeSession?.id ?? null,
    language: lang,
    onAlert: onFocusGuardAlert,
    onAutoPause: onFocusGuardAutoPause,
    onPostureAlert: onFocusGuardPostureAlert,
    registerDebug: guardState === undefined,
  });
  const effectiveGuard = guardState ?? internalGuard;
  const petEnabled = state.settings.focusPetEnabled;
  const petAlert = isFocusActive && state.settings.focusGuardEnabled && (
    effectiveGuard.status === 'distracted' || effectiveGuard.drowsy ||
    (state.settings.postureGuardEnabled && Boolean(effectiveGuard.postureIssue))
  );

  const totalPhaseMs = activeSession
    ? (isBreak ? activeSession.breakMinutes : activeSession.focusMinutes) * 60_000
    : resolved.focusMinutes * 60_000;

  const remainingMs = activeSession
    ? isBreakOffer
      ? 0
      : focusRemainingMs(activeSession, now)
    : resolved.focusMinutes * 60_000;

  const progressRatio = Math.max(
    0,
    Math.min(1, (totalPhaseMs - remainingMs) / Math.max(1, totalPhaseMs))
  );

  const ringRadius = 122;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const tipAngle = -Math.PI / 2 + progressRatio * 2 * Math.PI;
  const tipX = 144 + ringRadius * Math.cos(tipAngle);
  const tipY = 144 + ringRadius * Math.sin(tipAngle);

  const selectableTasks = useMemo(
    () => state.cards.filter((c) => c.column === 'today' || c.column === 'backlog'),
    [state.cards]
  );

  // Plan items you are about to work on come first (In progress → Ready), ordered by priority.
  const selectablePlan = useMemo(() => {
    const priRank = { top: 0, high: 1, low: 2 } as const;
    return state.plan.items
      .filter((i) => i.status === 'in_progress' || i.status === 'ready')
      .sort(
        (a, b) =>
          (a.status === 'in_progress' ? 0 : 1) - (b.status === 'in_progress' ? 0 : 1) ||
          (a.priority ? priRank[a.priority] : 3) - (b.priority ? priRank[b.priority] : 3)
      );
  }, [state.plan.items]);

  const focusTaskSelectItems = useMemo<GlassSelectItem[]>(() => {
    const out: GlassSelectItem[] = [{ value: '', label: s.focus.taskNone }];
    if (selectablePlan.length > 0) {
      out.push({
        label: 'Plan',
        options: selectablePlan.map((i) => ({
          value: i.id,
          label: `${
            i.status === 'in_progress'
              ? lang === 'en'
                ? '[In progress] '
                : '[Đang làm] '
              : lang === 'en'
                ? '[Ready] '
                : '[Sẵn sàng] '
          }#${i.number} ${i.title}`,
        })),
      });
    }
    if (selectableTasks.length > 0) {
      const memoryOptions = selectableTasks.map((c) => ({
        value: c.id,
        label: `${
          c.column === 'today'
            ? lang === 'en'
              ? '[Today] '
              : '[Hôm nay] '
            : lang === 'en'
              ? '[Backlog] '
              : '[Việc] '
        }${c.title}`,
      }));
      out.push({
        label: lang === 'en' ? 'Memory' : 'Ghi nhớ',
        options: memoryOptions,
      });
    }
    return out;
  }, [lang, s.focus.taskNone, selectablePlan, selectableTasks]);

  const activeTask = activeSession?.taskId
    ? state.cards.find((c) => c.id === activeSession.taskId) ??
      state.plan.items.find((i) => i.id === activeSession.taskId)
    : undefined;

  const activePlanItem = activeSession?.taskId
    ? state.plan.items.find((i) => i.id === activeSession.taskId)
    : selectedTaskId
      ? state.plan.items.find((i) => i.id === selectedTaskId)
      : undefined;

  const completedSessionsToday = countTodayCompletedSessions(
    state.focus.sessions,
    todayKey
  );

  const goalSec = Math.max(60, state.focus.goalMinutes * 60);
  const goalPct = Math.min(100, Math.round((liveFocusSec / goalSec) * 100));

  const etaStr =
    isRunning && activeSession
      ? formatHm(getZonedParts(now + remainingMs, state.settings.tz))
      : null;

  let statusText = s.focus.statusIdle;
  if (isBreakOffer) statusText = s.focus.statusBreakOffer;
  else if (isBreak) statusText = s.focus.statusBreak;
  else if (isRunning) statusText = s.focus.statusActive;
  else if (isPaused) statusText = s.focus.statusPaused;

  const phaseSubKey = activeSession
    ? `${lang}-${isBreak ? 'break' : 'focus'}-${activeSession.status}`
    : `${lang}-idle-${resolved.focusMinutes}-${resolved.breakMinutes}`;

  const controlsKey = `${lang}-${activeSession ? activeSession.status : 'idle'}`;

  const handleYoutubePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    const trimmed = pasted.trim();
    if (parseMusicUrl(trimmed)) {
      hasEditedYoutubeRef.current = true;
      activateYouTubeUrl(trimmed);
    }
  };

  const handleLoadYoutube = (e: FormEvent) => {
    e.preventDefault();
    hasEditedYoutubeRef.current = true;
    const trimmed = youtubeInput.trim();
    if (!trimmed) {
      setYoutubeInvalid(false);
      return;
    }
    if (!activateYouTubeUrl(trimmed)) {
      setYoutubeInvalid(true);
    }
  };

  const handleChangeYoutubeLink = () => {
    const input = youtubeInputRef.current;
    if (input) {
      input.focus();
      input.select();
    }
  };

  const handleStopYoutube = () => {
    setActiveEmbedUrl(null);
    setActiveMusicEmbed(null);
    setYoutubeInvalid(false);
    lastActivatedRawRef.current = null;
  };

  const quickTransition = prefersReduced
    ? { duration: 0.01 }
    : { duration: 0.24, ease: MOTION_EASE };

  const guardEnabled = state.settings.focusGuardEnabled;
  const guardPill: {
    key: string;
    modifierClass: string;
    label: string;
    tooltip: string;
    icon: ReactNode;
    showDot?: boolean;
    isAlertStatus?: boolean;
  } = (() => {
    // Privacy truthfulness: NEVER claim camera is off while `cameraActive === true` (e.g. hand gestures).
    if (!guardEnabled) {
      if (effectiveGuard.cameraActive) {
        return {
          key: 'guard-gestures-camera',
          modifierClass: 'is-watching',
          label: s.focus.guardCameraOnly,
          tooltip:
            lang === 'en'
              ? 'Local camera active for hand gestures (no video shown or recorded)'
              : 'Camera đang bật cục bộ cho điều khiển cử chỉ tay (không hiển thị hay lưu hình ảnh)',
          icon: <Camera size={13} strokeWidth={2} aria-hidden="true" />,
          showDot: true,
        };
      }
      if (effectiveGuard.status === 'denied') {
        return {
          key: 'guard-denied',
          modifierClass: 'is-denied',
          label:
            lang === 'en'
              ? 'Hand Gestures · Camera permission denied'
              : 'Cử chỉ tay · Chưa cấp quyền camera',
          tooltip:
            effectiveGuard.errorMessage ??
            (lang === 'en'
              ? 'Allow camera access to use hand gestures'
              : 'Hãy cấp quyền camera để dùng cử chỉ tay'),
          icon: <CameraOff size={13} strokeWidth={2} aria-hidden="true" />,
          isAlertStatus: true,
        };
      }
      if (effectiveGuard.status === 'unsupported' || effectiveGuard.status === 'error') {
        return {
          key: `guard-${effectiveGuard.status}`,
          modifierClass: 'is-error',
          label:
            effectiveGuard.status === 'unsupported'
              ? lang === 'en'
                ? 'Hand Gestures · No camera found'
                : 'Cử chỉ tay · Không tìm thấy camera'
              : lang === 'en'
                ? 'Hand Gestures · Camera error'
                : 'Cử chỉ tay · Lỗi camera',
          tooltip:
            effectiveGuard.errorMessage ??
            (lang === 'en'
              ? 'Could not open camera for hand gestures'
              : 'Không thể mở camera cho cử chỉ tay'),
          icon: <CameraOff size={13} strokeWidth={2} aria-hidden="true" />,
          isAlertStatus: true,
        };
      }
      return {
        key: 'guard-off',
        modifierClass: 'is-off',
        label: s.focus.guardOff,
        tooltip:
          lang === 'en'
            ? 'Enable Focus Guard in Settings for gentle distraction reminders'
            : 'Bật Giám sát tập trung trong Cài đặt để nhận nhắc nhở khi mất tập trung',
        icon: <EyeOff size={13} strokeWidth={2} aria-hidden="true" />,
      };
    }

    switch (effectiveGuard.status) {
      case 'starting':
        return {
          key: 'guard-starting',
          modifierClass: 'is-starting',
          label: s.focus.guardStarting,
          tooltip:
            lang === 'en'
              ? 'Starting local AI camera (nothing is shown, saved, or uploaded)'
              : 'Đang khởi động camera cục bộ (không lưu hay hiển thị hình ảnh)',
          icon: <Camera size={13} strokeWidth={2} aria-hidden="true" />,
        };
      case 'watching':
        if (state.settings.postureGuardEnabled && effectiveGuard.postureIssue) {
          const pCopy = getPostureCopy(
            effectiveGuard.postureIssue,
            effectiveGuard.postureSec,
            lang
          );
          const pSec = Math.floor(effectiveGuard.postureSec);
          return {
            key: `guard-posture-${effectiveGuard.postureIssue}`,
            modifierClass: 'is-distracted',
            label: pSec >= 5 ? `${pCopy.badge} (${pSec}s)` : pCopy.badge,
            tooltip: pCopy.body,
            icon: <TriangleAlert size={13} strokeWidth={2} aria-hidden="true" />,
          };
        }
        return {
          key: 'guard-watching',
          modifierClass: 'is-watching',
          label: s.focus.guardWatching,
          tooltip:
            lang === 'en'
              ? '100% on-device processing — zero camera preview or recording'
              : 'Xử lý 100% cục bộ trên máy, không hiển thị hay gửi hình ảnh camera',
          icon: <Camera size={13} strokeWidth={2} aria-hidden="true" />,
          showDot: true,
        };
      case 'distracted': {
        const copy = effectiveGuard.reason
          ? getDistractionCopy(effectiveGuard.reason, effectiveGuard.distractedSec, lang)
          : null;
        const elapsed = Math.floor(effectiveGuard.distractedSec);
        const prefix = lang === 'en' ? 'Guard' : 'Giám sát';
        const label = copy
          ? elapsed >= 5
            ? `${prefix} · ${copy.shortLabel} (${elapsed}s)`
            : `${prefix} · ${copy.shortLabel}`
          : s.focus.guardDistractedLooking;
        const activeLimit =
          effectiveGuard.reason === 'phone'
            ? effectiveGuard.phoneThresholdSec
            : effectiveGuard.thresholdSec;
        return {
          key: `guard-distracted-${effectiveGuard.reason ?? 'unknown'}`,
          modifierClass: 'is-distracted',
          label,
          tooltip:
            effectiveGuard.reason === 'phone'
              ? lang === 'en'
                ? `Will nudge gently after ${activeLimit}s of holding your phone`
                : `Sẽ nhắc nhẹ sau ${activeLimit} giây cầm điện thoại liên tục`
              : lang === 'en'
                ? `Will nudge gently after ${activeLimit}s of continuous distraction`
                : `Sẽ nhắc nhẹ sau ${activeLimit} giây mất tập trung liên tục`,
          icon: <TriangleAlert size={13} strokeWidth={2} aria-hidden="true" />,
        };
      }
      case 'denied':
        return {
          key: 'guard-denied',
          modifierClass: 'is-denied',
          label: s.focus.guardDenied,
          tooltip: effectiveGuard.errorMessage ?? s.focus.guardDenied,
          icon: <CameraOff size={13} strokeWidth={2} aria-hidden="true" />,
          isAlertStatus: true,
        };
      case 'unsupported':
        return {
          key: 'guard-unsupported',
          modifierClass: 'is-error',
          label: s.focus.guardUnsupported,
          tooltip: effectiveGuard.errorMessage ?? s.focus.guardUnsupported,
          icon: <CameraOff size={13} strokeWidth={2} aria-hidden="true" />,
          isAlertStatus: true,
        };
      case 'error':
        return {
          key: 'guard-error',
          modifierClass: 'is-error',
          label: s.focus.guardError,
          tooltip: effectiveGuard.errorMessage ?? s.focus.guardError,
          icon: <CameraOff size={13} strokeWidth={2} aria-hidden="true" />,
          isAlertStatus: true,
        };
      case 'idle':
      default:
        if (effectiveGuard.cameraActive) {
          return {
            key: 'guard-gestures-camera',
            modifierClass: 'is-watching',
            label: s.focus.guardCameraOnly,
            tooltip:
              lang === 'en'
                ? 'Local camera active for hand gestures (no video shown or recorded)'
                : 'Camera đang bật cục bộ cho điều khiển cử chỉ tay (không hiển thị hay lưu hình ảnh)',
            icon: <Camera size={13} strokeWidth={2} aria-hidden="true" />,
            showDot: true,
          };
        }
        return {
          key: 'guard-idle',
          modifierClass: 'is-idle',
          label: s.focus.guardIdle,
          tooltip:
            lang === 'en'
              ? 'Camera only runs locally during active Focus and turns off immediately on pause or break'
              : 'Camera chỉ bật cục bộ khi phiên tập trung đang chạy và tắt ngay khi tạm dừng hoặc nghỉ',
          icon: <Shield size={13} strokeWidth={2} aria-hidden="true" />,
        };
    }
  })();

  const phaseSubText = activeSession
    ? lang === 'en'
      ? `${isBreak ? 'Break' : 'Focus'} · ${isBreak ? activeSession.breakMinutes : activeSession.focusMinutes} min`
      : `${isBreak ? 'Nghỉ' : 'Tập trung'} · ${isBreak ? activeSession.breakMinutes : activeSession.focusMinutes} phút`
    : lang === 'en'
      ? `${resolved.focusMinutes}m focus · ${resolved.breakMinutes}m break`
      : `${resolved.focusMinutes} phút tập trung · ${resolved.breakMinutes} phút nghỉ`;

  // Deep-focus scene: a calm night look while a session is live (running / paused / break).
  const scene: 'running' | 'paused' | 'break' | 'off' = !activeSession
    ? 'off'
    : isBreak && activeSession.status !== 'break-offer'
      ? 'break'
      : isPaused
        ? 'paused'
        : isRunning
          ? 'running'
          : 'off';
  const sceneAnimating = open && scene !== 'off' && pageVisible;

  return (
    <motion.section
      className={`focus-room-overlay${open ? ' is-open' : ' is-hidden'}`}
      data-scene={scene}
      data-scene-animating={sceneAnimating ? 'true' : 'false'}
      aria-label={s.focus.badge}
      aria-hidden={!open || undefined}
      inert={!open ? true : undefined}
      initial={false}
      animate={
        prefersReduced
          ? { opacity: open ? 1 : 0 }
          : {
              opacity: open ? 1 : 0,
              scale: open ? 1 : 0.97,
            }
      }
      transition={prefersReduced ? { duration: 0.01 } : { duration: 0.22, ease: MOTION_EASE }}
    >
      <div className="focus-scene" aria-hidden="true">
        <span className="focus-scene-blob is-coral" />
        <span className="focus-scene-blob is-teal" />
        <span className="focus-scene-blob is-violet" />
        <span className="focus-scene-vignette" />
      </div>
      <div className="focus-room-topbar">
        <div className="focus-room-topbar-left">
          <div className="focus-room-badge">
            <Timer size={15} strokeWidth={2} aria-hidden="true" />
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={statusText}
                initial={prefersReduced ? false : { opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                transition={quickTransition}
              >
                {statusText}
              </motion.span>
            </AnimatePresence>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.button
              type="button"
              key={`${lang}-${guardPill.key}`}
              className={`focus-guard-pill ${guardPill.modifierClass}`}
              data-testid="focus-guard-toggle"
              aria-pressed={guardEnabled}
              data-guard-status={guardEnabled ? effectiveGuard.status : 'off'}
              data-guard-reason={effectiveGuard.reason ?? ''}
              data-posture-issue={effectiveGuard.postureIssue ?? ''}
              data-camera-active={effectiveGuard.cameraActive ? 'true' : 'false'}
              title={
                lang === 'en'
                  ? `${guardPill.tooltip} — Click to turn camera ${guardEnabled ? 'OFF' : 'ON'}`
                  : `${guardPill.tooltip} — Bấm để ${guardEnabled ? 'tắt' : 'bật'} camera`
              }
              onClick={() => onUpdateSettings({ focusGuardEnabled: !guardEnabled })}
              initial={prefersReduced ? false : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
              transition={quickTransition}
            >
              {guardPill.showDot && (
                <span className="focus-guard-dot" aria-hidden="true" />
              )}
              {guardPill.icon}
              <span>{guardPill.label}</span>
            </motion.button>
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {guardEnabled && effectiveGuard.drowsy && (
              <motion.span
                key="drowsy-chip"
                className="focus-gesture-chip is-drowsy"
                role="status"
                data-testid="drowsy-chip"
                title={
                  lang === 'en'
                    ? 'Heavy eyelids detected — will nudge gently if sustained'
                    : 'Phát hiện mắt lim dim — sẽ nhắc nhẹ nếu kéo dài'
                }
                initial={prefersReduced ? false : { opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                transition={quickTransition}
              >
                <Moon size={13} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  {lang === 'en' ? 'Sleepy' : 'Lim dim'}
                  {effectiveGuard.drowsySec >= 1 ? ` · ${Math.floor(effectiveGuard.drowsySec)}s` : ''}
                </span>
              </motion.span>
            )}
            {isRunning && !isBreak && guardEnabled && effectiveGuard.sessionQuality.totalSec >= 10 && (
              <motion.span
                key="focus-quality-chip"
                className="focus-quality-chip tabular-nums"
                data-testid="focus-quality-chip"
                title={s.focus.qualityLabel}
                initial={prefersReduced ? false : { opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                transition={quickTransition}
              >
                <Gauge size={13} strokeWidth={2} aria-hidden="true" />
                <span>{s.focus.qualityScore(effectiveGuard.sessionQuality.score)}</span>
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className="focus-room-topbar-actions">
          <LeisurePopoverPill
            leisure={state.leisure}
            now={now}
            todayKey={todayKey}
            yesterdayKey={addDays(todayKey, -1)}
            tz={state.settings.tz}
            daySec={liveFocusSec}
            goalMinutes={state.focus.goalMinutes}
            language={lang}
            blocked={Boolean(activeSession)}
            onStart={onStartLeisure}
            onExtend={onExtendLeisure}
            onStop={onStopLeisure}
          />
          {/* The title bar already has the Exam switch; fullscreen hides the title bar. */}
          {immersive && <ExamToggle on={Boolean(state.rewards?.exam)} onToggle={onToggleExam} language={lang} />}
          {immersive && onExitImmersive && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onExitImmersive}
              title={lang === 'en' ? 'Exit fullscreen (Esc)' : 'Thoát toàn màn hình (Esc)'}
              data-testid="exit-immersive"
            >
              <Shrink size={15} strokeWidth={2} aria-hidden="true" />
              <span>{lang === 'en' ? 'Exit fullscreen' : 'Thoát toàn màn hình'}</span>
              <kbd className="focus-kbd">Esc</kbd>
            </button>
          )}
          {isDesktop && activeSession && (isRunning || isPaused) && onPopOutMiniClock && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onPopOutMiniClock}
              title={s.focus.floatClockTitle}
              data-testid="float-mini-clock"
            >
              <PictureInPicture2 size={15} strokeWidth={2} aria-hidden="true" />
              <span>{s.focus.floatClock}</span>
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={onMinimize}
            title={s.focus.minimize}
            data-testid="focus-minimize-btn"
          >
            <Minimize2 size={15} strokeWidth={2} aria-hidden="true" />
            <span>{lang === 'en' ? 'Minimize' : 'Thu nhỏ'}</span>
          </button>
        </div>
      </div>

      <div className="focus-room-grid">
        <div className="focus-room-left">
          <div className="focus-ring-stage focus-dial-wrap" data-rank-vfx={rankVfxStyle}>
            <div
              className={`focus-dial-halo${isRunning && !isBreak ? ' is-breathing' : ''}${isBreak ? ' is-break' : ''}${isPaused ? ' is-paused' : ''}`}
              aria-hidden="true"
            />
            <svg className="focus-svg-ring" width="288" height="288" viewBox="0 0 288 288" aria-hidden="true">
              <defs>
                <linearGradient id={dialGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  {rankVfxStyle === 'prismatic-rainbow' ? (
                    <>
                      <stop offset="0%" stopColor="#ff3b30" />
                      <stop offset="16%" stopColor="#ff9500" />
                      <stop offset="33%" stopColor="#ffcc00" />
                      <stop offset="50%" stopColor="#34c759" />
                      <stop offset="66%" stopColor="#00c7be" />
                      <stop offset="83%" stopColor="#007aff" />
                      <stop offset="100%" stopColor="#af52de" />
                    </>
                  ) : rankVfxStyle === 'blazing-flame' || rankVfxStyle === 'solar-inferno' ? (
                    <>
                      <stop offset="0%" stopColor="#fb7185" />
                      <stop offset="50%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#facc15" />
                    </>
                  ) : rankVfxStyle === 'electric-orbit' ? (
                    <>
                      <stop offset="0%" stopColor="#22d3ee" />
                      <stop offset="50%" stopColor="#3b82f6" />
                      <stop offset="100%" stopColor="#818cf8" />
                    </>
                  ) : (
                    <>
                      <stop offset="0%" stopColor="#e86a42" />
                      <stop offset="55%" stopColor="#fb923c" />
                      <stop offset="100%" stopColor="#f59e0b" />
                    </>
                  )}
                </linearGradient>
              </defs>
              {DIAL_TICKS.map((t) => (
                <line
                  key={t.idx}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={t.isMajor ? 'oklch(74% 0.032 33)' : 'oklch(86% 0.019 33)'}
                  strokeWidth={t.isMajor ? '1.6' : '1'}
                  strokeLinecap="round"
                />
              ))}
              <circle
                cx="144"
                cy="144"
                r={ringRadius}
                fill="none"
                stroke="oklch(90% 0.035 33)"
                strokeWidth="10"
              />
              <motion.circle
                cx="144"
                cy="144"
                r={ringRadius}
                fill="none"
                stroke={
                  isPaused
                    ? 'oklch(61% 0.166 75)'
                    : isBreak
                      ? 'oklch(57% 0.168 155)'
                      : `url(#${dialGradId})`
                }
                strokeWidth="10"
                strokeLinecap="round"
                transform="rotate(-90 144 144)"
                strokeDasharray={ringCircumference}
                animate={{ strokeDashoffset: ringCircumference * (1 - progressRatio) }}
                transition={prefersReduced ? { duration: 0.01 } : { duration: 0.4, ease: MOTION_EASE }}
              />
              {progressRatio > 0.005 && (
                <circle
                  className="focus-dial-spark-dot"
                  cx={tipX}
                  cy={tipY}
                  r="6"
                  fill={
                    isBreak
                      ? 'oklch(57% 0.168 155)'
                      : rankVfxStyle === 'electric-orbit'
                        ? '#22d3ee'
                        : rankVfxStyle === 'prismatic-rainbow'
                          ? '#ff9500'
                          : 'oklch(63% 0.205 33)'
                  }
                  stroke="oklch(97.6% 0.009 80)"
                  strokeWidth="2.5"
                />
              )}
            </svg>
            <div className="focus-countdown-center">
              <time className="focus-countdown-text tabular-nums" data-testid="focus-room-countdown">
                {formatCountdown(remainingMs)}
              </time>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={phaseSubKey}
                  className="focus-phase-sub tabular-nums"
                  initial={prefersReduced ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  transition={quickTransition}
                >
                  {phaseSubText}
                </motion.span>
              </AnimatePresence>
              {etaStr && (
                <span className="focus-eta-pill tabular-nums" data-testid="focus-eta-pill">
                  {s.focus.endsAt(etaStr)}
                </span>
              )}
            </div>
          </div>

          {!activeSession && (
            <div className="focus-presets-row" role="group" aria-label={s.focus.presetLabel}>
              {(['25/5', '50/10', '90/15', 'custom'] as FocusPresetKey[]).map((key) => {
                const isSelected = preset === key;
                const label =
                  key === 'custom'
                    ? s.focus.presetCustom
                    : lang === 'en'
                      ? `${FOCUS_PRESETS[key].focusMinutes} / ${FOCUS_PRESETS[key].breakMinutes}m`
                      : FOCUS_PRESETS[key].label;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`preset-chip${isSelected ? ' is-active' : ''}`}
                    onClick={() => onUpdateSettings({ focusPreset: key })}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="focus-preset-active"
                        className="preset-chip-bg"
                        transition={prefersReduced ? { duration: 0.01 } : LAYOUT_SPRING}
                      />
                    )}
                    <span className="preset-chip-label">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <AnimatePresence initial={false}>
            {preset === 'custom' && !activeSession && (
              <motion.div
                key="custom-inputs"
                className="focus-custom-inputs"
                initial={prefersReduced ? false : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
                transition={quickTransition}
              >
                <div className="custom-num-field">
                  <label htmlFor="custom-focus-mins">{s.focus.focusMinLabel}</label>
                  <input
                    id="custom-focus-mins"
                    type="number"
                    min={5}
                    max={180}
                    value={state.settings.customFocus}
                    onChange={(e) =>
                      onUpdateSettings({ customFocus: Math.max(5, Number(e.target.value) || 25) })
                    }
                  />
                </div>
                <div className="custom-num-field">
                  <label htmlFor="custom-break-mins">{s.focus.breakMinLabel}</label>
                  <input
                    id="custom-break-mins"
                    type="number"
                    min={1}
                    max={60}
                    value={state.settings.customBreak}
                    onChange={(e) =>
                      onUpdateSettings({ customBreak: Math.max(1, Number(e.target.value) || 5) })
                    }
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="focus-task-picker">
            <label htmlFor="focus-task-select">{s.focus.taskLabel}</label>
            {activeSession ? (
              <div className="focus-active-task-box">
                {activeTask
                  ? activeTask.title
                  : lang === 'en'
                    ? 'Free focus'
                    : 'Tập trung tự do'}
              </div>
            ) : (
              <GlassSelect
                id="focus-task-select"
                className="field-select"
                value={selectedTaskId}
                onChange={setSelectedTaskId}
                ariaLabel={s.focus.taskLabel}
                items={focusTaskSelectItems}
              />
            )}
          </div>

          {activePlanItem && activePlanItem.checklist && activePlanItem.checklist.length > 0 ? (
            <div className="focus-checklist-card" data-testid="focus-plan-checklist">
              <div className="focus-checklist-head">
                <span className="focus-intention-label">
                  <Target size={13} strokeWidth={2} aria-hidden="true" />
                  <span>#{activePlanItem.number} {activePlanItem.title}</span>
                </span>
                <span className="focus-checklist-progress tabular-nums">
                  {s.focus.checklistDone(
                    activePlanItem.checklist.filter((c) => c.done).length,
                    activePlanItem.checklist.length
                  )}
                </span>
              </div>
              <div className="focus-checklist-items">
                {activePlanItem.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`focus-check-row${item.done ? ' is-done' : ''}`}
                    onClick={() => {
                      ensureAudio();
                      playPop();
                      onTogglePlanCheck?.(activePlanItem.id, item.id);
                    }}
                  >
                    <span className="focus-check-box" aria-hidden="true">
                      {item.done && <Check size={11} strokeWidth={2.5} />}
                    </span>
                    <span className="focus-check-text">{item.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="focus-intention-box">
              <label htmlFor="focus-intention-input" className="focus-intention-label">
                <Target size={13} strokeWidth={2} aria-hidden="true" />
                <span>{s.focus.intentionLabel}</span>
              </label>
              <input
                id="focus-intention-input"
                type="text"
                maxLength={120}
                className="field-input focus-intention-input"
                aria-label={s.focus.intentionLabel}
                placeholder={s.focus.intentionPlaceholder}
                value={intention}
                onChange={(e) => {
                  const val = e.target.value;
                  setIntention(val);
                  saveStoredIntention(activeSessionId, val);
                }}
              />
            </div>
          )}

          {isBreak && isRunning && !state.rewards?.exam && state.settings.breathingPulseEnabled !== false &&
            now - activeSession.startedAt <= 135_000 && (
              <div
                className="focus-breathing-guide"
                role="status"
                aria-label={lang === 'en' ? '4-4-4 recovery breathing guide' : 'Nhịp thở phục hồi 4-4-4'}
              >
                <span className="focus-breathing-orb" aria-hidden="true" />
                <span className="focus-breathing-text">
                  {(() => {
                    const phaseSec = ((now - activeSession.startedAt) / 1000) % 12;
                    if (phaseSec < 4) return lang === 'en' ? 'Inhale 4s…' : 'Hít vào 4s…';
                    if (phaseSec < 8) return lang === 'en' ? 'Hold 4s…' : 'Giữ hơi 4s…';
                    return lang === 'en' ? 'Exhale 4s…' : 'Thở ra 4s…';
                  })()}
                </span>
              </div>
            )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={controlsKey}
              className={`focus-controls-row${petEnabled && (isRunning || isPaused) ? ' has-focus-pet' : ''}`}
              initial={prefersReduced ? false : { opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
              transition={quickTransition}
            >
              {!activeSession && (
                <button
                  type="button"
                  className="btn btn-primary focus-main-btn"
                  data-testid="focus-start-btn"
                  title={s.focus.shortcutHint}
                  onClick={() => {
                    ensureAudio();
                    onStart(preset, selectedTaskId || undefined);
                  }}
                >
                  <Play size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>{s.focus.startBtn}</span>
                </button>
              )}

              {isRunning && (
                <>
                  <FocusPauseControl
                    petEnabled={open && petEnabled}
                    label={s.focus.pauseBtn}
                    language={lang}
                    still={Boolean(prefersReduced) || state.settings.reducedMotionPref === 'reduce' ||
                      state.settings.performanceProfile === 'battery_saver'}
                    onBreak={isBreak}
                    alert={petAlert}
                    onPause={onPause}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    data-testid="focus-stop-btn"
                    onClick={onStop}
                  >
                    <Square size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{s.focus.stopBtn}</span>
                  </button>
                </>
              )}

              {isPaused && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary focus-main-btn"
                    data-testid="focus-resume-btn"
                    onClick={onResume}
                  >
                    <RotateCcw size={16} strokeWidth={2.1} aria-hidden="true" />
                    <span>{s.focus.resumeBtn}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    data-testid="focus-stop-btn"
                    onClick={onStop}
                  >
                    <Square size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{s.focus.stopBtn}</span>
                  </button>
                </>
              )}

              {isBreakOffer && activeSession && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary focus-main-btn"
                    onClick={onStartBreak}
                  >
                    <Coffee size={16} strokeWidth={2.1} aria-hidden="true" />
                    <span>{s.focus.startBreakBtn(activeSession.breakMinutes)}</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={onSkipBreak}
                    data-testid="focus-bank-break-btn"
                  >
                    <PiggyBank size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{s.focus.skipBreakBtn}</span>
                  </button>
                  <p className="focus-break-bank-note">
                    <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? `+${activeSession.breakMinutes}m is already in your Leisure bank`
                        : `+${activeSession.breakMinutes} phút đã vào Quỹ giải trí`}
                    </span>
                  </p>
                </>
              )}
            </motion.div>
          </AnimatePresence>

          {activeEmbedUrl && !state.rewards?.exam && (
            <div className="focus-lyric-strip-wrap">
              <div className="focus-lyric-toggle-row">
                <button
                  type="button"
                  className="focus-lyric-toggle-btn"
                  aria-pressed={showLyrics}
                  onClick={() => setShowLyrics((v) => !v)}
                >
                  <Music size={12} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {showLyrics
                      ? lang === 'en'
                        ? 'Hide Lyrics'
                        : 'Ẩn lời nhạc'
                      : lang === 'en'
                        ? 'Show Lyrics'
                        : 'Hiện lời nhạc'}
                  </span>
                </button>
                {showLyrics && lyricsResult && lyricsResult.mode !== 'instrumental' && (
                  <div
                    className="focus-lyric-sync-group"
                    role="group"
                    aria-label={lang === 'en' ? 'Lyric timing sync adjustment' : 'Chỉnh nhịp đồng bộ lời nhạc'}
                    title={
                      lyricsResult.alignedWithVideo
                        ? lang === 'en'
                          ? 'Auto-aligned to video captions'
                          : 'Đã tự động khớp nhịp theo video'
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      className="focus-lyric-nudge-btn"
                      onClick={() => nudgeLyricOffset(-0.25)}
                      title={lang === 'en' ? 'Delay lyrics 0.25s' : 'Làm lời chậm lại 0.25s'}
                      aria-label={lang === 'en' ? 'Delay lyrics 0.25 seconds' : 'Làm lời chậm lại 0.25 giây'}
                    >
                      −0.25s
                    </button>
                    <button
                      type="button"
                      className={`focus-lyric-nudge-btn${lyricOffsetSec !== 0 ? ' is-adjusted' : ''}`}
                      onClick={() => nudgeLyricOffset(0)}
                      title={lang === 'en' ? 'Reset lyric sync offset to 0s' : 'Đưa lệch nhịp lời về 0s'}
                      aria-label={lang === 'en' ? 'Reset lyric sync offset' : 'Đưa lệch nhịp lời về 0 giây'}
                    >
                      {lyricOffsetSec === 0
                        ? lyricsResult.alignedWithVideo
                          ? lang === 'en'
                            ? 'Synced'
                            : 'Đã khớp'
                          : 'Sync'
                        : `${lyricOffsetSec > 0 ? '+' : ''}${lyricOffsetSec.toFixed(2)}s`}
                    </button>
                    <button
                      type="button"
                      className="focus-lyric-nudge-btn"
                      onClick={() => nudgeLyricOffset(0.25)}
                      title={lang === 'en' ? 'Advance lyrics 0.25s' : 'Đẩy lời nhanh hơn 0.25s'}
                      aria-label={lang === 'en' ? 'Advance lyrics 0.25 seconds' : 'Đẩy lời nhanh hơn 0.25 giây'}
                    >
                      +0.25s
                    </button>
                  </div>
                )}
              </div>
              <AnimatePresence initial={false}>
                {showLyrics && (
                  <motion.div
                    key="focus-lyric-strip"
                    className="focus-lyric-strip"
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    transition={quickTransition}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={activeLyric.current || musicTitle || 'verse-idle'}
                        className="focus-lyric-current"
                        initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={prefersReduced ? { duration: 0.01 } : { duration: 0.22, ease: MOTION_EASE }}
                      >
                        {activeLyric.current
                          ? `♪ ${activeLyric.current}`
                          : musicTitle
                            ? `♪ ${musicTitle}`
                            : lang === 'en'
                              ? '♪ Listening...'
                              : '♪ Đang phát nhạc...'}
                      </motion.span>
                    </AnimatePresence>
                    {activeLyric.next && (
                      <span className="focus-lyric-next">{activeLyric.next}</span>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

        </div>

        <div className="focus-room-right">
          {(() => {
            if (state.rewards?.exam || !onSaveReflection) return null;
            const latestDone = [...state.focus.sessions]
              .reverse()
              .find((sess) => sess.phase === 'focus' && sess.status === 'done');
            if (!latestDone || latestDone.id === dismissedReceiptId || latestDone.reflection) {
              return null;
            }
            const isRecent = now - (latestDone.endsAt || latestDone.startedAt) < 15 * 60_000;
            if (!isRecent && activeSession?.phase !== 'break' && activeSession?.status !== 'break-offer') {
              return null;
            }
            return (
              <AnimatePresence initial={false}>
                <FocusSessionReceipt
                  key={latestDone.id}
                  session={latestDone}
                  language={lang}
                  lastXP={state.rewards?.lastXP ?? 0}
                  lastLeisureMin={
                    latestDone.focusMinutes >= 25
                      ? state.settings.focusPreset === '90/15'
                        ? 15
                        : state.settings.focusPreset === '50/10'
                          ? 10
                          : 5
                      : 0
                  }
                  onSaveReflection={onSaveReflection}
                  onDismiss={() => setDismissedReceiptId(latestDone.id)}
                />
              </AnimatePresence>
            );
          })()}

          <div className="focus-side-card focus-rhythm-card">
            <div className="focus-rhythm-head">
              <h3 className="focus-today-heading">
                {lang === 'en' ? 'Today' : 'Hôm nay'}
              </h3>
              <span className="focus-goal-pct-badge tabular-nums">
                {s.focus.todayGoalPct(goalPct)}
              </span>
            </div>

            <div className="focus-goal-bar-track" aria-hidden="true">
              <motion.div
                className={`focus-goal-bar-fill${goalPct >= 100 ? ' is-complete' : ''}`}
                initial={false}
                animate={{ width: `${goalPct}%` }}
                transition={prefersReduced ? { duration: 0.01 } : { duration: 0.45, ease: MOTION_EASE }}
              />
            </div>

            <div className="focus-today-metrics">
              <div>
                <span className="focus-metric-label">
                  {lang === 'en' ? 'Total time' : 'Tổng thời gian'}
                </span>
                <strong className="focus-metric-val tabular-nums">
                  {formatDuration(liveFocusSec, lang)} / {formatGoal(state.focus.goalMinutes, lang)}
                </strong>
              </div>
              <div>
                <span className="focus-metric-label">
                  {lang === 'en' ? 'Completed & streak' : 'Số phiên & chuỗi'}
                </span>
                <strong className="focus-metric-val tabular-nums">
                  {completedSessionsToday} · {s.focus.todayStreak(streak)}
                </strong>
              </div>
            </div>

          </div>

          <FocusAudioPanel
            lang={lang}
            soundTab={soundTab}
            setSoundTab={setSoundTab}
            ambient={state.settings.ambient}
            onUpdateAmbient={(next) => onUpdateSettings({ ambient: next })}
            isDesktop={isDesktop}
            youtubeInput={youtubeInput}
            youtubeInputRef={youtubeInputRef}
            youtubeInvalid={youtubeInvalid}
            activeEmbedUrl={activeEmbedUrl}
            activeMusicEmbed={activeMusicEmbed}
            musicIframeRef={musicIframeRef}
            musicTitle={musicTitle}
            ytSlept={ytSlept}
            onSleepYoutube={() => {
              setMusicPlaying(false);
              setYtSlept(true);
            }}
            onWakeYoutube={() => {
              setYtSlept(false);
            }}
            onSubmitYoutube={handleLoadYoutube}
            onPasteYoutube={handleYoutubePaste}
            onYoutubeInputChange={(val) => {
              hasEditedYoutubeRef.current = true;
              setYoutubeInput(val);
              if (youtubeInvalid) setYoutubeInvalid(false);
            }}
            onChangeYoutubeLink={handleChangeYoutubeLink}
            onStopYoutube={() => {
              setYtSlept(false);
              handleStopYoutube();
            }}
            musicVfxMode={state.settings.musicVfxMode}
            musicVfxIntensity={state.settings.musicVfxIntensity}
            musicVfxShake={state.settings.musicVfxShake}
            onUpdateMusicVfx={(partial) => onUpdateSettings(partial)}
          />

          {activeLearningMission && (
            <div className="focus-side-card focus-learning-card" data-testid="focus-learning-card">
              <div className="focus-side-header">
                <span className="focus-side-title-row">
                  <BookOpen size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{s.ecosystem.focusMissionTitle}</span>
                </span>
                <span className="focus-learning-progress tabular-nums">
                  {s.ecosystem.stepsDone(
                    activeLearningMission.steps.filter((st) => st.completed).length,
                    activeLearningMission.steps.length
                  )}
                </span>
              </div>
              <p className="focus-learning-mission-title">{activeLearningMission.title}</p>
              {activeLearningMission.steps.length > 0 && (
                <ul className="focus-learning-steps">
                  {activeLearningMission.steps.map((step) => (
                    <li key={step.id}>
                      <label
                        className={`focus-learning-step-label${sparkingStepId === step.id ? ' is-sparking' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={step.completed}
                          aria-label={step.title}
                          disabled={!onToggleLearningStep}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            if (nextChecked) {
                              if (sparkTimerRef.current !== null) {
                                window.clearTimeout(sparkTimerRef.current);
                              }
                              setSparkingStepId(step.id);
                              sparkTimerRef.current = window.setTimeout(() => {
                                setSparkingStepId((cur) => (cur === step.id ? null : cur));
                                sparkTimerRef.current = null;
                              }, 450);
                            }
                            onToggleLearningStep?.(
                              activeLearningMission.id,
                              step.id,
                              nextChecked
                            );
                          }}
                        />
                        <span className={step.completed ? 'is-done' : undefined}>{step.title}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {onOpenLearning && (
                <button
                  type="button"
                  className="btn btn-sm focus-learning-cta"
                  data-testid="focus-open-learning-btn"
                  onClick={() => {
                    onMinimize();
                    onOpenLearning();
                  }}
                >
                  <span>{s.ecosystem.openLearningCta}</span>
                  <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}

export const FocusRoom = memo(FocusRoomImpl);
