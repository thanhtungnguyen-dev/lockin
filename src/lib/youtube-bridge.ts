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
  videoId?: string;
  title?: string;
  author?: string;
}

const YOUTUBE_EMBED_ORIGINS = new Set([
  'https://www.youtube.com',
  'https://youtube.com',
  'https://www.youtube-nocookie.com',
  'https://youtube-nocookie.com',
]);

export function sendYouTubeCommand(
  iframe: HTMLIFrameElement | null,
  func: YouTubeControlCommand
): void {
  const win = iframe?.contentWindow;
  if (!win) return;
  try {
    win.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
  } catch {
    // Ignore cross-origin postMessage errors if iframe is unloading
  }
}

export function subscribeYouTubeIframe(iframe: HTMLIFrameElement | null): void {
  const win = iframe?.contentWindow;
  if (!win) return;
  try {
    win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
    win.postMessage(
      JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
      '*'
    );
  } catch {
    // Ignore
  }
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

  if (msg.event === 'onStateChange' && typeof msg.info === 'number') {
    return { playerState: msg.info };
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
