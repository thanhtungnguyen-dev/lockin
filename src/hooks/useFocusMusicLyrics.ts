import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type MutableRefObject,
} from 'react';
import type {
  ChapterRepairResult,
  LyricsResult,
  VideoChapter,
} from '../lib/lyrics';

type LyricsModule = typeof import('../lib/lyrics');
import { ensureAudio } from '../lib/sound';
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
import type { AppState } from '../types';

const YT_VALID_DEBOUNCE_MS = 250;
const YT_ERROR_DEBOUNCE_MS = 500;

export type MusicControlAction =
  | 'music-toggle'
  | 'music-next'
  | 'music-prev'
  | { action: 'music-sync-playing'; playing: boolean };

interface UseFocusMusicLyricsOptions {
  initialYoutubeUrl?: string;
  settingsYoutubeUrl?: string;
  soundTab: 'ambient' | 'youtube';
  setSoundTab: (tab: 'ambient' | 'youtube') => void;
  onUpdateSettings: (partial: Partial<AppState['settings']>) => void;
  onYoutubeActiveChange: (active: boolean) => void;
  onMusicStateChange?: (music: DynamicIslandMusicState) => void;
  musicActionRef?: MutableRefObject<((action: MusicControlAction) => void) | null>;
}

const EMPTY_CHAPTERS: VideoChapter[] = [];

export function useFocusMusicLyrics({
  initialYoutubeUrl = '',
  settingsYoutubeUrl,
  soundTab,
  setSoundTab,
  onUpdateSettings,
  onYoutubeActiveChange,
  onMusicStateChange,
  musicActionRef,
}: UseFocusMusicLyricsOptions) {
  const [ytSlept, setYtSlept] = useState(false);
  const [youtubeInput, setYoutubeInput] = useState(initialYoutubeUrl);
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
  const [lyricsMod, setLyricsMod] = useState<LyricsModule | null>(null);
  const [videoChaptersEntry, setVideoChaptersEntry] = useState<{
    videoId: string;
    chapters: VideoChapter[];
  }>({ videoId: '', chapters: EMPTY_CHAPTERS });
  const [wholeVideoLyricsEntry, setWholeVideoLyricsEntry] = useState<{
    key: string;
    result: LyricsResult | null;
  }>({ key: '', result: null });
  const [chapterLyricsEntry, setChapterLyricsEntry] = useState<{
    key: string;
    result: LyricsResult | null;
  }>({ key: '', result: null });
  const [repairedChapterMap, setRepairedChapterMap] = useState<Record<string, ChapterRepairResult>>({});
  const [liveDomCaptionRaw, setLiveDomCaptionRaw] = useState('');
  const [showLyrics, setShowLyrics] = useState(true);
  const [liveLyricTimeSec, setLiveLyricTimeSec] = useState(0);
  const [lyricOffsetEntry, setLyricOffsetEntry] = useState<{ key: string; value: number } | null>(
    null
  );
  const lastTelemetrySyncRef = useRef(0);
  const musicTimeSecRef = useRef(0);
  const prefetchedChapterKeyRef = useRef('');

  useEffect(() => {
    musicTimeSecRef.current = musicTimeSec;
  }, [musicTimeSec]);

  // Lazy-load 82.5 KB lyrics engine only when music playback/embed is active
  useEffect(() => {
    if (!activeEmbedUrl && !activeMusicEmbed) return;
    if (lyricsMod) return;
    let cancelled = false;
    void import('../lib/lyrics').then((mod) => {
      if (!cancelled) setLyricsMod(mod);
    });
    return () => {
      cancelled = true;
    };
  }, [activeEmbedUrl, activeMusicEmbed, lyricsMod]);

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
    if (!activeMusicEmbed) return;

    let cancelled = false;
    prefetchedChapterKeyRef.current = '';

    if (activeMusicEmbed.provider === 'youtube' && activeMusicEmbed.videoId) {
      const vid = activeMusicEmbed.videoId;
      void fetchYouTubeOEmbed(vid).then((meta) => {
        if (cancelled) return;
        setActiveVideoId(vid);
        setMusicThumb(youtubeThumbnailUrl(vid));
        if (!meta) return;
        setMusicTitle((prev) => prev || meta.title);
        setMusicArtist((prev) => prev || meta.author);
        setMusicThumb(meta.thumbnail);
      });
    } else if (activeMusicEmbed.provider === 'spotify' && activeMusicEmbed.spotify) {
      void fetchSpotifyOEmbed(activeMusicEmbed.spotify.url).then((meta) => {
        if (cancelled) return;
        setActiveVideoId('');
        if (!meta) return;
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
    if (!activeVideoId) return;
    let cancelled = false;
    prefetchedChapterKeyRef.current = '';
    void window.desktop?.fetchYoutubeChapters?.(activeVideoId).then((chapData) => {
      if (cancelled || !chapData) return;
      if (Array.isArray(chapData.chapters) && chapData.chapters.length >= 2) {
        setVideoChaptersEntry({ videoId: activeVideoId, chapters: chapData.chapters });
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
        setLiveDomCaptionRaw(rawCap && nextPlaying ? rawCap : '');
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

  const effectiveLiveLyricTimeSec = activeEmbedUrl ? liveLyricTimeSec : 0;
  const videoChapters =
    activeVideoId && videoChaptersEntry.videoId === activeVideoId
      ? videoChaptersEntry.chapters
      : EMPTY_CHAPTERS;

  const baseTrackCacheKey =
    activeVideoId ||
    activeMusicEmbed?.videoId ||
    (activeMusicEmbed?.spotify ? `sp:${activeMusicEmbed.spotify.id}` : '');
  const activeChapter = useMemo(
    () => (lyricsMod ? lyricsMod.getActiveChapter(videoChapters, effectiveLiveLyricTimeSec) : undefined),
    [lyricsMod, videoChapters, effectiveLiveLyricTimeSec]
  );

  useEffect(() => {
    if (!lyricsMod || !baseTrackCacheKey || !musicTitle) return;
    let cancelled = false;
    void lyricsMod
      .fetchLyricsForTrack(
        baseTrackCacheKey,
        musicTitle,
        musicArtist,
        musicDurationSec || undefined
      )
      .then((res) => {
        if (!cancelled) {
          setWholeVideoLyricsEntry({ key: baseTrackCacheKey, result: res });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lyricsMod, baseTrackCacheKey, musicTitle, musicArtist, musicDurationSec]);

  const wholeVideoLyrics =
    baseTrackCacheKey && wholeVideoLyricsEntry.key === baseTrackCacheKey
      ? wholeVideoLyricsEntry.result
      : null;

  const useChapterMode = Boolean(
    activeChapter && wholeVideoLyrics && wholeVideoLyrics.source !== 'youtube-captions'
  );
  const trackCacheKey =
    useChapterMode && activeChapter && baseTrackCacheKey
      ? `${baseTrackCacheKey}#ch:${activeChapter.startSec}`
      : baseTrackCacheKey;

  const lyricOffsetSec = trackCacheKey
    ? lyricOffsetEntry?.key === trackCacheKey
      ? lyricOffsetEntry.value
      : (lyricsMod?.getTrackLyricOffset(trackCacheKey) ?? 0)
    : 0;

  const activeChapterKey =
    useChapterMode && activeChapter && baseTrackCacheKey
      ? `${baseTrackCacheKey}#ch:${activeChapter.startSec}`
      : '';

  useEffect(() => {
    if (!lyricsMod || !useChapterMode || !activeChapter || !baseTrackCacheKey || !activeChapterKey) {
      return;
    }
    let cancelled = false;
    void lyricsMod
      .fetchLyricsForTrack(
        activeChapterKey,
        activeChapter.title,
        '',
        Math.max(30, activeChapter.endSec - activeChapter.startSec),
        { isChapter: true, skipYouTubeCaptions: true }
      )
      .then((res) => {
        if (!cancelled) {
          setChapterLyricsEntry({ key: activeChapterKey, result: res });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lyricsMod, useChapterMode, activeChapter, baseTrackCacheKey, activeChapterKey]);

  const chapterLyricsResult =
    activeChapterKey && chapterLyricsEntry.key === activeChapterKey
      ? chapterLyricsEntry.result
      : null;

  // Prefetch next compilation chapter 18s before it starts so track switches are instant
  useEffect(() => {
    if (
      !lyricsMod ||
      !useChapterMode ||
      !activeChapter ||
      !baseTrackCacheKey ||
      videoChapters.length < 2
    ) {
      return;
    }
    if (activeChapter.endSec - effectiveLiveLyricTimeSec > 18) return;
    const idx = videoChapters.findIndex((c) => c.startSec === activeChapter.startSec);
    const nextCh = idx >= 0 ? videoChapters[idx + 1] : undefined;
    if (!nextCh) return;
    const nextKey = `${baseTrackCacheKey}#ch:${nextCh.startSec}`;
    if (prefetchedChapterKeyRef.current === nextKey) return;
    prefetchedChapterKeyRef.current = nextKey;
    void lyricsMod.fetchLyricsForTrack(
      nextKey,
      nextCh.title,
      '',
      Math.max(30, nextCh.endSec - nextCh.startSec),
      {
        isChapter: true,
        skipYouTubeCaptions: true,
      }
    );
  }, [lyricsMod, useChapterMode, activeChapter, baseTrackCacheKey, videoChapters, effectiveLiveLyricTimeSec]);

  // Repair YouTube Auto-CC spelling per compilation Chapter using Word-Stream + LRCLIB/NetEase/KuGou
  const canRepairAutoChapters = Boolean(
    wholeVideoLyrics?.source === 'youtube-captions' &&
      wholeVideoLyrics.isAutoCaption &&
      activeChapter &&
      baseTrackCacheKey
  );
  const activeRepairedKey =
    canRepairAutoChapters && activeChapter ? `${baseTrackCacheKey}#chrep:${activeChapter.startSec}` : '';

  useEffect(() => {
    if (
      !lyricsMod ||
      !canRepairAutoChapters ||
      !activeChapter ||
      !wholeVideoLyrics ||
      !baseTrackCacheKey
    ) {
      return;
    }
    if (repairedChapterMap[activeRepairedKey]) return;
    let cancelled = false;
    const chapSlice = wholeVideoLyrics.lines.filter(
      (l) => l.timeSec >= activeChapter.startSec - 1 && l.timeSec <= activeChapter.endSec + 1
    );
    const dur = Math.max(30, activeChapter.endSec - activeChapter.startSec);
    void lyricsMod
      .repairChapterCaptionsWithOfficialLyrics(
        baseTrackCacheKey,
        activeChapter.startSec,
        activeChapter.title,
        dur,
        chapSlice
      )
      .then((res) => {
        if (!cancelled) {
          setRepairedChapterMap((prev) =>
            prev[activeRepairedKey] ? prev : { ...prev, [activeRepairedKey]: res }
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lyricsMod, canRepairAutoChapters, activeChapter, wholeVideoLyrics, baseTrackCacheKey, activeRepairedKey, repairedChapterMap]);

  // Prefetch next compilation chapter Auto-CC spelling repair 20s before it starts
  useEffect(() => {
    if (
      !lyricsMod ||
      !canRepairAutoChapters ||
      !activeChapter ||
      !wholeVideoLyrics ||
      !baseTrackCacheKey ||
      videoChapters.length < 2
    ) {
      return;
    }
    if (activeChapter.endSec - effectiveLiveLyricTimeSec > 20) return;
    const idx = videoChapters.findIndex((c) => c.startSec === activeChapter.startSec);
    const nextCh = idx >= 0 ? videoChapters[idx + 1] : undefined;
    if (!nextCh) return;
    const nextKey = `${baseTrackCacheKey}#chrep:${nextCh.startSec}`;
    if (repairedChapterMap[nextKey] || prefetchedChapterKeyRef.current === nextKey) return;
    prefetchedChapterKeyRef.current = nextKey;
    const chapSlice = wholeVideoLyrics.lines.filter(
      (l) => l.timeSec >= nextCh.startSec - 1 && l.timeSec <= nextCh.endSec + 1
    );
    const dur = Math.max(30, nextCh.endSec - nextCh.startSec);
    void lyricsMod
      .repairChapterCaptionsWithOfficialLyrics(
        baseTrackCacheKey,
        nextCh.startSec,
        nextCh.title,
        dur,
        chapSlice
      )
      .then((res) => {
        setRepairedChapterMap((prev) => (prev[nextKey] ? prev : { ...prev, [nextKey]: res }));
      });
  }, [lyricsMod, canRepairAutoChapters, activeChapter, wholeVideoLyrics, baseTrackCacheKey, videoChapters, effectiveLiveLyricTimeSec, repairedChapterMap]);

  const activeRepairedChapter = activeRepairedKey ? repairedChapterMap[activeRepairedKey] : undefined;
  const lyricsResult = useChapterMode ? chapterLyricsResult : wholeVideoLyrics;
  const effectiveTrackTitle =
    (useChapterMode || canRepairAutoChapters) && activeChapter ? activeChapter.title : musicTitle;

  // Video-locked 150ms lyric clock honoring playbackRate, buffering & ads (capped extrapolation)
  useEffect(() => {
    if (!activeEmbedUrl) return;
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
    if (!trackCacheKey || !lyricsMod) return;
    const next = deltaSec === 0 ? 0 : lyricOffsetSec + deltaSec;
    const saved = lyricsMod.setTrackLyricOffset(trackCacheKey, next);
    setLyricOffsetEntry({ key: trackCacheKey, value: saved });
  };

  const chapterElapsedSec =
    useChapterMode && activeChapter
      ? Math.max(0, effectiveLiveLyricTimeSec - activeChapter.startSec)
      : effectiveLiveLyricTimeSec;
  const activeSearchLines =
    activeRepairedChapter && activeRepairedChapter.spellingCorrected && activeRepairedChapter.lines.length > 0
      ? activeRepairedChapter.lines
      : (lyricsResult?.lines ?? []);
  const activeLookupTimeSec =
    activeRepairedChapter && activeRepairedChapter.spellingCorrected
      ? effectiveLiveLyricTimeSec
      : chapterElapsedSec;

  const computedLyric =
    lyricsMod && activeSearchLines.length > 0
      ? lyricsMod.getActiveLyricLine(activeSearchLines, activeLookupTimeSec, lyricOffsetSec)
      : { current: '', next: '', index: -1 };

  // Only fall back to mutating DOM Live CC when no timed lyrics/captions exist yet.
  const liveDomCaption =
    !lyricsMod || activeSearchLines.length > 0
      ? ''
      : lyricsMod.correctLiveCaptionLine(liveDomCaptionRaw, activeSearchLines, computedLyric.index);
  const hasLiveDomCaption = Boolean(liveDomCaption);
  const activeLyric = hasLiveDomCaption
    ? { current: liveDomCaption, next: computedLyric.next, index: computedLyric.index }
    : computedLyric;
  const activeLyricCurrent = activeLyric.current;
  const activeLyricNext = activeLyric.next;

  const lastEmittedSigRef = useRef('');

  // Emit live music + lyric telemetry to App / Dynamic Island (deduped)
  useEffect(() => {
    if (!onMusicStateChange) return;
    if (!activeEmbedUrl) {
      if (lastEmittedSigRef.current === 'inactive') return;
      lastEmittedSigRef.current = 'inactive';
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
    const resolvedTitle =
      effectiveTrackTitle || (activeMusicEmbed?.provider === 'spotify' ? 'Spotify' : 'YouTube Music');
    const resolvedArtist = useChapterMode && activeChapter ? musicTitle || musicArtist : musicArtist;
    const resolvedMode = hasLiveDomCaption ? 'synced' : (lyricsResult?.mode ?? 'instrumental');
    const resolvedChapterStart = useChapterMode && activeChapter ? activeChapter.startSec : 0;
    const resolvedTrackKey = activeRepairedChapter?.spellingCorrected ? activeRepairedKey : trackCacheKey;
    const sig = [
      musicPlaying ? '1' : '0',
      resolvedTitle,
      resolvedArtist,
      musicThumb,
      activeLyricCurrent,
      activeLyricNext,
      resolvedMode,
      resolvedTrackKey,
      hasLiveDomCaption ? '1' : '0',
    ].join('|');
    if (lastEmittedSigRef.current === sig) return;
    lastEmittedSigRef.current = sig;

    onMusicStateChange({
      active: true,
      playing: musicPlaying,
      title: resolvedTitle,
      artist: resolvedArtist,
      thumbnail: musicThumb,
      lyric: activeLyricCurrent,
      nextLyric: activeLyricNext,
      lyricMode: resolvedMode,
      chapterStartSec: resolvedChapterStart,
      chapterTrackKey: resolvedTrackKey,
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
    activeLyricCurrent,
    activeLyricNext,
    hasLiveDomCaption,
    lyricsResult?.mode,
    trackCacheKey,
    activeRepairedChapter?.spellingCorrected,
    activeRepairedKey,
  ]);

  // Auto-unload YouTube/Spotify iframe after 60s when paused & switched to Ambient tab to free ~180-250 MB RAM
  useEffect(() => {
    if (!activeEmbedUrl || ytSlept) return;
    if (soundTab !== 'ambient' || musicPlaying) return;
    const timer = window.setTimeout(() => {
      setMusicPlaying(false);
      setYtSlept(true);
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [activeEmbedUrl, soundTab, musicPlaying, ytSlept]);

  // Remote play/pause/next/prev commands from Dynamic Island (supports Chapter seek!)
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
      } else if (action === 'music-next' || action === 'music-prev') {
        if (videoChapters.length >= 2 && typeof window.desktop?.seekYoutubeTo === 'function') {
          const curIdx = activeChapter
            ? videoChapters.findIndex((c) => c.startSec === activeChapter.startSec)
            : 0;
          const safeIdx = curIdx >= 0 ? curIdx : 0;
          let targetSec: number;
          if (action === 'music-next') {
            targetSec = videoChapters[Math.min(safeIdx + 1, videoChapters.length - 1)].startSec;
          } else {
            const elapsedInChap = effectiveLiveLyricTimeSec - videoChapters[safeIdx].startSec;
            targetSec =
              elapsedInChap > 4
                ? videoChapters[safeIdx].startSec
                : videoChapters[Math.max(0, safeIdx - 1)].startSec;
          }
          void window.desktop.seekYoutubeTo(targetSec);
          return;
        }
        sendYouTubeCommand(iframe, action === 'music-next' ? 'nextVideo' : 'previousVideo');
      }
    };
    return () => {
      musicActionRef.current = null;
    };
  }, [
    musicActionRef,
    activeEmbedUrl,
    activeMusicEmbed,
    musicPlaying,
    ytSlept,
    setSoundTab,
    videoChapters,
    activeChapter,
    effectiveLiveLyricTimeSec,
  ]);

  const resetMusicTrackState = () => {
    setMusicTitle('');
    setMusicArtist('');
    setMusicThumb('');
    setMusicPlaying(false);
    setMusicTimeSec(0);
    setMusicDurationSec(0);
    setActiveVideoId('');
    setVideoChaptersEntry({ videoId: '', chapters: EMPTY_CHAPTERS });
    setWholeVideoLyricsEntry({ key: '', result: null });
    setChapterLyricsEntry({ key: '', result: null });
    setRepairedChapterMap({});
    setLiveDomCaptionRaw('');
    setLiveLyricTimeSec(0);
  };

  const activateYouTubeUrl = (rawValue: string): boolean => {
    const trimmed = rawValue.trim();
    const parsed = parseMusicUrl(trimmed);
    if (!parsed) return false;

    ensureAudio();
    resetMusicTrackState();
    setYoutubeInvalid(false);
    setYtSlept(false);
    setActiveMusicEmbed(parsed);
    setActiveEmbedUrl((prev) => (prev === parsed.embedUrl ? prev : parsed.embedUrl));
    lastActivatedRawRef.current = trimmed;
    if (settingsYoutubeUrl !== trimmed) {
      onUpdateSettings({ youtubeUrl: trimmed });
    }
    return true;
  };

  useEffect(() => {
    if (!hasEditedYoutubeRef.current) return;

    const trimmed = youtubeInput.trim();
    if (!trimmed) return;
    if (trimmed === lastActivatedRawRef.current && activeEmbedUrl) return;

    const parsed = parseMusicUrl(trimmed);

    if (parsed) {
      const timer = window.setTimeout(() => {
        ensureAudio();
        resetMusicTrackState();
        setYoutubeInvalid(false);
        setActiveMusicEmbed(parsed);
        setActiveEmbedUrl((prev) => (prev === parsed.embedUrl ? prev : parsed.embedUrl));
        lastActivatedRawRef.current = trimmed;
        if (settingsYoutubeUrl !== trimmed) {
          onUpdateSettings({ youtubeUrl: trimmed });
        }
      }, YT_VALID_DEBOUNCE_MS);
      return () => window.clearTimeout(timer);
    }

    const errTimer = window.setTimeout(() => {
      setYoutubeInvalid(true);
    }, YT_ERROR_DEBOUNCE_MS);
    return () => window.clearTimeout(errTimer);
  }, [youtubeInput, activeEmbedUrl, onUpdateSettings, settingsYoutubeUrl]);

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
    resetMusicTrackState();
  };

  return {
    ytSlept,
    setYtSlept,
    youtubeInput,
    setYoutubeInput,
    activeEmbedUrl,
    activeMusicEmbed,
    youtubeInvalid,
    setYoutubeInvalid,
    youtubeInputRef,
    musicIframeRef,
    hasEditedYoutubeRef,
    musicTitle,
    musicArtist,
    musicPlaying,
    setMusicPlaying,
    showLyrics,
    setShowLyrics,
    lyricsResult,
    lyricOffsetSec,
    nudgeLyricOffset,
    activeLyric,
    effectiveTrackTitle,
    handleLoadYoutube,
    handleYoutubePaste,
    handleChangeYoutubeLink,
    handleStopYoutube,
  };
}
