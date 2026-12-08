const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_LIST_ID = /^[A-Za-z0-9_-]{10,}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const BARE_YOUTUBE_PREFIX =
  /^(?:(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com|youtu\.be)\//i;

export interface ParsedYouTube {
  videoId?: string;
  listId?: string;
}

export function parseYouTube(value: string): ParsedYouTube | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const normalized = BARE_YOUTUBE_PREFIX.test(trimmed) ? `https://${trimmed}` : trimmed;

  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

    const hostname = url.hostname.toLowerCase();
    const segments = url.pathname.split('/').filter(Boolean);
    const listParam = url.searchParams.get('list');
    const listId = listParam && YOUTUBE_LIST_ID.test(listParam) ? listParam : undefined;

    let videoCandidate: string | null = null;
    if (hostname === 'youtu.be') {
      videoCandidate = segments[0] ?? null;
    } else if (YOUTUBE_HOSTS.has(hostname)) {
      if (url.pathname === '/watch') {
        videoCandidate = url.searchParams.get('v');
      } else if (
        segments[0] === 'shorts' ||
        segments[0] === 'embed' ||
        segments[0] === 'live' ||
        segments[0] === 'v'
      ) {
        videoCandidate = segments[1] ?? null;
      }
    } else {
      return null;
    }

    const videoId =
      videoCandidate && YOUTUBE_VIDEO_ID.test(videoCandidate) ? videoCandidate : undefined;

    if (!videoId && !listId) return null;
    return { videoId, listId };
  } catch {
    return null;
  }
}

const CLEAN_EMBED_PARAMS = 'autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1';

function buildEmbedSuffix(): string {
  if (typeof window !== 'undefined' && /^https?:/.test(window.location.origin)) {
    return `${CLEAN_EMBED_PARAMS}&origin=${encodeURIComponent(window.location.origin)}`;
  }
  return CLEAN_EMBED_PARAMS;
}

export function youtubeThumbnailUrl(videoId: string): string {
  const clean = videoId.trim();
  return clean ? `https://i.ytimg.com/vi/${clean}/mqdefault.jpg` : '';
}

export function youtubeEmbedUrl(parsed: ParsedYouTube | null): string | null {
  if (!parsed) return null;
  const suffix = buildEmbedSuffix();
  if (parsed.videoId && parsed.listId) {
    return `https://www.youtube-nocookie.com/embed/${parsed.videoId}?list=${encodeURIComponent(parsed.listId)}&${suffix}`;
  }
  if (parsed.videoId) {
    return `https://www.youtube-nocookie.com/embed/${parsed.videoId}?${suffix}&loop=1&playlist=${parsed.videoId}`;
  }
  if (parsed.listId) {
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(parsed.listId)}&${suffix}`;
  }
  return null;
}

export type SpotifyEntityType = 'track' | 'playlist' | 'album' | 'episode' | 'show';

export interface ParsedSpotify {
  type: SpotifyEntityType;
  id: string;
  url: string;
}

const SPOTIFY_TYPES = new Set<SpotifyEntityType>(['track', 'playlist', 'album', 'episode', 'show']);
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{10,40}$/;

export function parseSpotify(value: string): ParsedSpotify | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:(track|playlist|album|episode|show):([A-Za-z0-9]{10,40})$/i);
  if (uriMatch) {
    const type = uriMatch[1].toLowerCase() as SpotifyEntityType;
    const id = uriMatch[2];
    return { type, id, url: `https://open.spotify.com/${type}/${id}` };
  }

  const normalized = /^(?:open\.)?spotify\.com\//i.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase();
    if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null;

    const segments = url.pathname.split('/').filter(Boolean);
    const offset = segments[0] && /^intl-[a-z-]+$/i.test(segments[0]) ? 1 : 0;
    const rawType = segments[offset]?.toLowerCase() as SpotifyEntityType | undefined;
    const rawId = segments[offset + 1];
    if (!rawType || !SPOTIFY_TYPES.has(rawType) || !rawId || !SPOTIFY_ID_RE.test(rawId)) {
      return null;
    }
    return {
      type: rawType,
      id: rawId,
      url: `https://open.spotify.com/${rawType}/${rawId}`,
    };
  } catch {
    return null;
  }
}

export function spotifyEmbedUrl(parsed: ParsedSpotify | null): string | null {
  if (!parsed) return null;
  return `https://open.spotify.com/embed/${parsed.type}/${parsed.id}?utm_source=generator&theme=0`;
}

export interface ParsedMusicEmbed {
  provider: 'youtube' | 'spotify';
  embedUrl: string;
  videoId?: string;
  listId?: string;
  spotify?: ParsedSpotify;
}

export function parseMusicUrl(value: string): ParsedMusicEmbed | null {
  const yt = parseYouTube(value);
  if (yt) {
    const embedUrl = youtubeEmbedUrl(yt);
    if (embedUrl) {
      return {
        provider: 'youtube',
        embedUrl,
        videoId: yt.videoId,
        listId: yt.listId,
      };
    }
  }
  const sp = parseSpotify(value);
  if (sp) {
    const embedUrl = spotifyEmbedUrl(sp);
    if (embedUrl) {
      return {
        provider: 'spotify',
        embedUrl,
        spotify: sp,
      };
    }
  }
  return null;
}
