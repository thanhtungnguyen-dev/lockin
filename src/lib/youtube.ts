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

const CLEAN_EMBED_PARAMS = 'autoplay=1&rel=0&modestbranding=1&iv_load_policy=3';

export function youtubeEmbedUrl(parsed: ParsedYouTube | null): string | null {
  if (!parsed) return null;
  if (parsed.videoId && parsed.listId) {
    return `https://www.youtube-nocookie.com/embed/${parsed.videoId}?list=${encodeURIComponent(parsed.listId)}&${CLEAN_EMBED_PARAMS}`;
  }
  if (parsed.videoId) {
    return `https://www.youtube-nocookie.com/embed/${parsed.videoId}?${CLEAN_EMBED_PARAMS}&loop=1&playlist=${parsed.videoId}`;
  }
  if (parsed.listId) {
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(parsed.listId)}&${CLEAN_EMBED_PARAMS}`;
  }
  return null;
}
