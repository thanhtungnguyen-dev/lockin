import { youtubeThumbnailUrl } from './youtube';

export interface DynamicIslandMusicState {
  active: boolean;
  playing: boolean;
  title: string;
  artist: string;
  thumbnail: string;
  lyric: string;
  nextLyric: string;
  lyricMode: 'synced' | 'paced' | 'instrumental';
  chapterStartSec?: number;
  chapterTrackKey?: string;
  liveCaptionActive?: boolean;
}

export interface YouTubePlaybackState {
  active: boolean;
  provider?: 'youtube' | 'spotify';
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  playing: boolean;
  currentTime: number;
  duration: number;
}

export type YouTubeControlCommand = 'playVideo' | 'pauseVideo' | 'nextVideo' | 'previousVideo';

export interface YouTubeMessageUpdate {
  playerState?: number;
  currentTime?: number;
  duration?: number;
  playbackRate?: number;
  videoId?: string;
  title?: string;
  author?: string;
}

export interface PlaybackTelemetrySnapshot {
  videoId: string;
  playing: boolean;
  playerState?: number;
  currentTime: number;
  duration: number;
  playbackRate: number;
  updatedAtMs: number;
  hasTelemetry: boolean;
  adShowing?: boolean;
}

const YOUTUBE_EMBED_ORIGINS = new Set([
  'https://www.youtube.com',
  'https://youtube.com',
  'https://music.youtube.com',
  'https://www.youtube-nocookie.com',
  'https://youtube-nocookie.com',
]);

// Track iframe windows that have completed YouTube postMessage handshake so retries stop immediately.
const activeYouTubeWindows = new WeakSet<Window>();
const handshakeTimers = new WeakMap<HTMLIFrameElement, number[]>();

let telemetrySnapshot: PlaybackTelemetrySnapshot = {
  videoId: '',
  playing: false,
  playerState: undefined,
  currentTime: 0,
  duration: 0,
  playbackRate: 1,
  updatedAtMs: 0,
  hasTelemetry: false,
};

/**
 * Pure wall-clock playback time extrapolation: keeps lyrics advancing smoothly
 * between iframe telemetry ticks (or if YouTube postMessage infoDelivery pauses/throttles),
 * honoring active playbackRate (e.g. 0.75x, 1.25x, 1.5x).
 */
export function extrapolatePlaybackTime(
  anchorTimeSec: number,
  anchorWallMs: number,
  nowWallMs: number,
  playing: boolean,
  durationSec?: number,
  playbackRate = 1,
  maxExtrapolateSec?: number
): number {
  const safeAnchor = Number.isFinite(anchorTimeSec) && anchorTimeSec >= 0 ? anchorTimeSec : 0;
  if (!playing) return safeAnchor;
  if (!Number.isFinite(anchorWallMs) || anchorWallMs <= 0 || !Number.isFinite(nowWallMs)) {
    return safeAnchor;
  }
  const safeRate =
    Number.isFinite(playbackRate) && playbackRate >= 0.25 && playbackRate <= 3 ? playbackRate : 1;
  let elapsedSec = Math.max(0, (nowWallMs - anchorWallMs) / 1000) * safeRate;
  if (typeof maxExtrapolateSec === 'number' && Number.isFinite(maxExtrapolateSec) && maxExtrapolateSec >= 0) {
    elapsedSec = Math.min(elapsedSec, maxExtrapolateSec * safeRate);
  }
  const raw = safeAnchor + elapsedSec;
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 5 && raw > durationSec) {
    return raw % durationSec;
  }
  return raw;
}

export function getPlaybackTelemetrySnapshot(): PlaybackTelemetrySnapshot {
  return { ...telemetrySnapshot };
}

let lastDirectTelemetryAtMs = 0;

export function hasDirectVideoTelemetry(nowMs = Date.now()): boolean {
  return lastDirectTelemetryAtMs > 0 && nowMs - lastDirectTelemetryAtMs <= 2500;
}

export function resetPlaybackTelemetry(videoId = '', playing = false, nowMs = Date.now()): void {
  telemetrySnapshot = {
    videoId: videoId.trim(),
    playing,
    playerState: undefined,
    currentTime: 0,
    duration: 0,
    playbackRate: 1,
    updatedAtMs: nowMs,
    hasTelemetry: false,
    adShowing: false,
  };
}

/** Ground-truth clock update from direct `<video>` element inspection inside YouTube frame. */
export function updateDirectVideoTelemetry(
  sample: {
    videoId?: string;
    currentTime: number;
    duration?: number;
    paused: boolean;
    readyState?: number;
    playbackRate?: number;
    adShowing?: boolean;
  },
  nowMs = Date.now()
): void {
  const nextId = typeof sample.videoId === 'string' && sample.videoId.trim()
    ? sample.videoId.trim()
    : telemetrySnapshot.videoId;
  const playing =
    !sample.paused &&
    !sample.adShowing &&
    (sample.readyState === undefined || sample.readyState >= 2);
  lastDirectTelemetryAtMs = nowMs;
  telemetrySnapshot = {
    videoId: nextId,
    playing,
    playerState: playing ? 1 : 2,
    currentTime: Number.isFinite(sample.currentTime) && sample.currentTime >= 0 ? sample.currentTime : 0,
    duration: typeof sample.duration === 'number' && Number.isFinite(sample.duration) && sample.duration > 0
      ? sample.duration
      : telemetrySnapshot.duration,
    playbackRate: typeof sample.playbackRate === 'number' && Number.isFinite(sample.playbackRate)
      ? Math.max(0.25, Math.min(3, sample.playbackRate))
      : 1,
    updatedAtMs: nowMs,
    hasTelemetry: true,
    adShowing: Boolean(sample.adShowing),
  };
}

export function syncPlaybackTelemetryState(
  playing: boolean,
  videoId?: string,
  nowMs = Date.now()
): void {
  const nextId = typeof videoId === 'string' ? videoId.trim() : telemetrySnapshot.videoId;
  if (nextId && telemetrySnapshot.videoId && nextId !== telemetrySnapshot.videoId) {
    resetPlaybackTelemetry(nextId, false, nowMs);
    return;
  }
  // Never rush ahead before YouTube/Spotify sends real playback telemetry
  if (!telemetrySnapshot.hasTelemetry) {
    telemetrySnapshot = {
      ...telemetrySnapshot,
      videoId: nextId || telemetrySnapshot.videoId,
      playing: false,
      currentTime: 0,
      updatedAtMs: nowMs,
    };
    return;
  }
  const current = extrapolatePlaybackTime(
    telemetrySnapshot.currentTime,
    telemetrySnapshot.updatedAtMs,
    nowMs,
    telemetrySnapshot.playing,
    telemetrySnapshot.duration || undefined,
    telemetrySnapshot.playbackRate
  );
  telemetrySnapshot = {
    ...telemetrySnapshot,
    videoId: nextId || telemetrySnapshot.videoId,
    playing,
    currentTime: current,
    updatedAtMs: nowMs,
  };
}

function recordTelemetryUpdate(update: YouTubeMessageUpdate, nowMs = Date.now()): void {
  // When Electron is directly polling <video>, never let slower postMessage ticks overwrite clock/playing
  if (hasDirectVideoTelemetry(nowMs)) {
    return;
  }
  const currentExtrapolated = extrapolatePlaybackTime(
    telemetrySnapshot.currentTime,
    telemetrySnapshot.updatedAtMs,
    nowMs,
    telemetrySnapshot.playing,
    telemetrySnapshot.duration || undefined,
    telemetrySnapshot.playbackRate
  );

  const nextVideoId = update.videoId || telemetrySnapshot.videoId;
  const switchedTrack = Boolean(update.videoId && telemetrySnapshot.videoId && update.videoId !== telemetrySnapshot.videoId);
  const nextPlayerState =
    typeof update.playerState === 'number' ? update.playerState : telemetrySnapshot.playerState;
  const nextPlaying =
    typeof update.playerState === 'number'
      ? update.playerState === 1
      : telemetrySnapshot.playing;
  const nextRate =
    typeof update.playbackRate === 'number' && Number.isFinite(update.playbackRate)
      ? Math.max(0.25, Math.min(3, update.playbackRate))
      : switchedTrack
        ? 1
        : telemetrySnapshot.playbackRate;
  const nextTime =
    typeof update.currentTime === 'number'
      ? update.currentTime
      : switchedTrack
        ? 0
        : currentExtrapolated;
  const nextDuration =
    typeof update.duration === 'number' && update.duration > 0
      ? update.duration
      : switchedTrack
        ? 0
        : telemetrySnapshot.duration;

  telemetrySnapshot = {
    videoId: nextVideoId,
    playing: nextPlaying,
    playerState: nextPlayerState,
    currentTime: nextTime,
    duration: nextDuration,
    playbackRate: nextRate,
    updatedAtMs: nowMs,
    hasTelemetry: true,
  };
}

export function sendYouTubeCommand(
  iframe: HTMLIFrameElement | null,
  func: YouTubeControlCommand
): void {
  const win = iframe?.contentWindow;
  if (!win) return;
  try {
    if (!activeYouTubeWindows.has(win)) {
      postYouTubeHandshake(win);
    }
    win.postMessage(
      JSON.stringify({ event: 'command', func, args: [], id: 1, channel: 'widget' }),
      '*'
    );
  } catch {
    // Ignore cross-origin postMessage errors if iframe is unloading
  }
}

function postYouTubeHandshake(win: Window): void {
  try {
    win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
    win.postMessage(
      JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onReady'] }),
      '*'
    );
    win.postMessage(
      JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
      '*'
    );
  } catch {
    // Ignore cross-origin postMessage errors if iframe is unloading
  }
}

export function subscribeYouTubeIframe(iframe: HTMLIFrameElement | null): void {
  if (!iframe) return;
  const win = iframe.contentWindow;
  if (!win) return;

  const prevTimers = handshakeTimers.get(iframe);
  if (prevTimers && typeof window !== 'undefined') {
    for (const id of prevTimers) window.clearTimeout(id);
  }

  postYouTubeHandshake(win);

  if (typeof window === 'undefined') return;
  // Retry handshake briefly until YouTube widget JS boots and replies with infoDelivery/onReady.
  const delays = [350, 900, 1800, 3500];
  const timers: number[] = [];
  for (const delay of delays) {
    const id = window.setTimeout(() => {
      if (!iframe.isConnected) return;
      const curWin = iframe.contentWindow;
      if (!curWin || activeYouTubeWindows.has(curWin)) return;
      postYouTubeHandshake(curWin);
    }, delay);
    timers.push(id);
  }
  handshakeTimers.set(iframe, timers);
}

export function parseYouTubeMessage(event: MessageEvent): YouTubeMessageUpdate | null {
  if (!YOUTUBE_EMBED_ORIGINS.has(event.origin)) return null;
  let payload: unknown = event.data;
  if (typeof payload === 'string') {
    if (!payload.startsWith('{')) return null;
    try {
      payload = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;
  const msg = payload as Record<string, unknown>;

  if (event.source && typeof event.source === 'object') {
    try {
      activeYouTubeWindows.add(event.source as Window);
    } catch {
      // Ignore non-Window MessageEventSource (e.g. unit test mocks)
    }
  }

  if (msg.event === 'onReady') {
    return null;
  }

  if (msg.event === 'onStateChange' && typeof msg.info === 'number') {
    const update: YouTubeMessageUpdate = { playerState: msg.info };
    recordTelemetryUpdate(update);
    return update;
  }

  if (msg.event !== 'infoDelivery' && msg.event !== 'initialDelivery') return null;
  const info = msg.info;
  if (!info || typeof info !== 'object') return null;
  const rec = info as Record<string, unknown>;

  const update: YouTubeMessageUpdate = {};
  if (typeof rec.playerState === 'number') update.playerState = rec.playerState;
  if (typeof rec.currentTime === 'number' && Number.isFinite(rec.currentTime)) {
    update.currentTime = Math.max(0, rec.currentTime);
  }
  if (typeof rec.duration === 'number' && Number.isFinite(rec.duration)) {
    update.duration = Math.max(0, rec.duration);
  }
  if (typeof rec.playbackRate === 'number' && Number.isFinite(rec.playbackRate)) {
    update.playbackRate = Math.max(0.25, Math.min(3, rec.playbackRate));
  }

  const videoData = rec.videoData;
  if (videoData && typeof videoData === 'object') {
    const vd = videoData as Record<string, unknown>;
    if (typeof vd.video_id === 'string' && vd.video_id.trim()) {
      update.videoId = vd.video_id.trim();
    }
    if (typeof vd.title === 'string' && vd.title.trim()) {
      update.title = vd.title.trim();
    }
    if (typeof vd.author === 'string' && vd.author.trim()) {
      update.author = vd.author.trim();
    }
  }

  if (
    update.playerState === undefined &&
    update.currentTime === undefined &&
    update.duration === undefined &&
    !update.videoId &&
    !update.title
  ) {
    return null;
  }

  recordTelemetryUpdate(update);
  return update;
}

const oembedCache = new Map<string, { title: string; author: string; thumbnail: string }>();

export async function fetchYouTubeOEmbed(
  videoId: string
): Promise<{ title: string; author: string; thumbnail: string } | null> {
  const cleanId = videoId.trim();
  if (!cleanId) return null;
  const cached = oembedCache.get(cleanId);
  if (cached) return cached;

  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${cleanId}`
    )}&format=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as Record<string, unknown>;
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const author = typeof data.author_name === 'string' ? data.author_name.trim() : '';
    if (!title) return null;
    const res = { title, author, thumbnail: youtubeThumbnailUrl(cleanId) };
    oembedCache.set(cleanId, res);
    return res;
  } catch {
    return null;
  }
}

export function parseSpotifyMessage(event: MessageEvent): YouTubeMessageUpdate | null {
  if (event.origin !== 'https://open.spotify.com') return null;
  let payload: unknown = event.data;
  if (typeof payload === 'string') {
    if (!payload.startsWith('{')) return null;
    try {
      payload = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;
  const msg = payload as Record<string, unknown>;
  if (msg.type !== 'playback_update') return null;
  const data = msg.payload;
  if (!data || typeof data !== 'object') return null;
  const rec = data as Record<string, unknown>;

  const update: YouTubeMessageUpdate = {};
  if (typeof rec.isPaused === 'boolean') {
    update.playerState = rec.isPaused ? 2 : 1;
  }
  if (typeof rec.position === 'number' && Number.isFinite(rec.position)) {
    update.currentTime = Math.max(0, rec.position / 1000);
  }
  if (typeof rec.duration === 'number' && Number.isFinite(rec.duration)) {
    update.duration = Math.max(0, rec.duration / 1000);
  }
  recordTelemetryUpdate(update);
  return update;
}

export async function fetchSpotifyOEmbed(
  spotifyUrl: string
): Promise<{ title: string; author: string; thumbnail: string } | null> {
  const cleanUrl = spotifyUrl.trim();
  if (!cleanUrl) return null;
  const cached = oembedCache.get(cleanUrl);
  if (cached) return cached;

  try {
    const url = `https://open.spotify.com/oembed?url=${encodeURIComponent(cleanUrl)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as Record<string, unknown>;
    const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
    const author = typeof data.author_name === 'string' ? data.author_name.trim() : '';
    const thumb = typeof data.thumbnail_url === 'string' ? data.thumbnail_url.trim() : '';
    if (!rawTitle) return null;
    const res = { title: rawTitle, author, thumbnail: thumb };
    oembedCache.set(cleanUrl, res);
    return res;
  } catch {
    return null;
  }
}
