export interface LyricLine {
  timeSec: number;
  text: string;
}

export type LyricMode = 'synced' | 'paced' | 'instrumental';

export interface LyricsResult {
  mode: LyricMode;
  lines: LyricLine[];
  track: string;
  artist: string;
  source: 'lrclib' | 'fallback';
}

export interface ParsedTrackQuery {
  artist: string;
  track: string;
  rawClean: string;
}

interface LrcLibCandidate {
  id?: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const CACHE_KEY = 'lockin_lyrics_cache_v1';
const MAX_CACHE_ENTRIES = 40;
const memoryCache = new Map<string, LyricsResult>();

const NOISE_BRACKETS_RE =
  /\s*[\[(【](?:[^\]】)]*(?:official|music\s*video|lyric(?:s)?(?:\s*video)?|audio|mv|hd|4k|8k|remaster(?:ed)?|live|ver\.?|version|slowed|reverb|speed\s*up|nightcore|visualizer|prod\.?|topic|sub(?:title)?|vietsub|engsub|karaoke)[^\]】)]*)[\])】]/gi;
const TRAILING_PIPE_RE = /\s*[|｜].*$/;
const HASHTAG_RE = /\s+#\S+/g;
const FEAT_SPLIT_RE = /\s+(?:ft\.?|feat\.?|featuring|x)\s+.+$/i;
const AUTHOR_NOISE_RE = /\s*(?:-\s*topic|vevo|official(?:\s*channel)?)$/i;

export function parseYouTubeTitle(rawTitle: string, channelAuthor?: string): ParsedTrackQuery {
  let clean = (rawTitle || '')
    .replace(TRAILING_PIPE_RE, '')
    .replace(NOISE_BRACKETS_RE, ' ')
    .replace(HASHTAG_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip lingering empty brackets or trailing hyphens
  clean = clean.replace(/\s*[-–—:]\s*$/, '').trim();

  const cleanAuthor = (channelAuthor || '')
    .replace(AUTHOR_NOISE_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  const sepMatch = clean.match(/^(.+?)\s+(?:-|–|—)\s+(.+)$/);
  if (sepMatch) {
    const artistPart = sepMatch[1].replace(FEAT_SPLIT_RE, '').trim();
    const trackPart = sepMatch[2].replace(/\s*\([^)]*feat[^)]*\)/gi, '').trim();
    if (artistPart && trackPart) {
      return {
        artist: artistPart,
        track: trackPart,
        rawClean: `${artistPart} - ${trackPart}`,
      };
    }
  }

  return {
    artist: cleanAuthor,
    track: clean || rawTitle.trim(),
    rawClean: clean || rawTitle.trim(),
  };
}

const LRC_TIMESTAMP_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_META_RE = /^\[[a-zA-Z]{1,12}:.*\]$/;

export function parseLrc(lrcText: string): LyricLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const entries: LyricLine[] = [];

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    LRC_TIMESTAMP_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = LRC_TIMESTAMP_RE.exec(trimmed)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      if (Number.isFinite(mins) && Number.isFinite(secs) && Number.isFinite(frac)) {
        timestamps.push(Math.max(0, mins * 60 + secs + frac));
      }
    }

    if (timestamps.length === 0) {
      if (LRC_META_RE.test(trimmed)) continue;
      continue;
    }

    const text = trimmed.replace(LRC_TIMESTAMP_RE, '').trim();
    if (!text) continue;

    for (const timeSec of timestamps) {
      entries.push({ timeSec, text });
    }
  }

  entries.sort((a, b) => a.timeSec - b.timeSec);
  return entries;
}

const SECTION_HEADER_RE = /^\[(?:verse|chorus|bridge|intro|outro|pre-chorus|hook|refrain|solo|instrumental)[^\]]*\]$/i;

export function pacePlainLyrics(plainText: string, durationSec: number): LyricLine[] {
  if (!plainText || typeof plainText !== 'string') return [];
  const rawLines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !SECTION_HEADER_RE.test(l));

  if (rawLines.length === 0) return [];
  const safeDur = Number.isFinite(durationSec) && durationSec > 20 ? durationSec : 210;
  const start = safeDur * 0.06;
  const end = safeDur * 0.92;
  const span = Math.max(10, end - start);

  if (rawLines.length === 1) {
    return [{ timeSec: start, text: rawLines[0] }];
  }

  return rawLines.map((text, idx) => ({
    timeSec: start + (idx / (rawLines.length - 1)) * span,
    text,
  }));
}

export function getActiveLyricLine(
  lines: ReadonlyArray<LyricLine>,
  currentTimeSec: number
): { current: string; next: string; index: number } {
  if (!lines || lines.length === 0) {
    return { current: '', next: '', index: -1 };
  }

  const target = (Number.isFinite(currentTimeSec) ? currentTimeSec : 0) + 0.15;
  let activeIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].timeSec <= target) {
      activeIdx = i;
    } else {
      break;
    }
  }

  if (activeIdx < 0) {
    return { current: '', next: lines[0]?.text ?? '', index: -1 };
  }

  return {
    current: lines[activeIdx]?.text ?? '',
    next: lines[activeIdx + 1]?.text ?? '',
    index: activeIdx,
  };
}

function readPersistentCache(): Record<string, LyricsResult> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LyricsResult>) : {};
  } catch {
    return {};
  }
}

function writePersistentCache(videoId: string, result: LyricsResult): void {
  memoryCache.set(videoId, result);
  if (typeof localStorage === 'undefined') return;
  try {
    const cache = readPersistentCache();
    delete cache[videoId];
    cache[videoId] = result;
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ENTRIES) {
      for (const oldKey of keys.slice(0, keys.length - MAX_CACHE_ENTRIES)) {
        delete cache[oldKey];
      }
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

function pickBestCandidate(
  candidates: LrcLibCandidate[],
  durationSec?: number
): LrcLibCandidate | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const hasDur = Number.isFinite(durationSec) && (durationSec ?? 0) > 15;
  let best: LrcLibCandidate | null = null;
  let bestScore = -1;

  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    let score = 0;
    if (item.syncedLyrics && item.syncedLyrics.trim().length > 0) score += 100;
    else if (item.plainLyrics && item.plainLyrics.trim().length > 0) score += 40;
    else continue;

    if (hasDur && typeof item.duration === 'number' && item.duration > 0) {
      const diff = Math.abs(item.duration - (durationSec as number));
      if (diff <= 5) score += 30;
      else if (diff <= 15) score += 15;
      else if (diff > 45) score -= 20;
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

async function queryLrcLib(params: {
  track: string;
  artist: string;
  q: string;
  durationSec?: number;
}): Promise<LrcLibCandidate[]> {
  if (typeof window !== 'undefined' && window.desktop?.fetchLyrics) {
    try {
      const res = await window.desktop.fetchLyrics(params);
      if (Array.isArray(res)) return res as LrcLibCandidate[];
    } catch {
      // Fall through to browser fetch
    }
  }

  try {
    const search = new URLSearchParams();
    if (params.track) search.set('track_name', params.track);
    if (params.artist) search.set('artist_name', params.artist);
    if (!params.track && params.q) search.set('q', params.q);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(`https://lrclib.net/api/search?${search.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data) ? (data as LrcLibCandidate[]) : [];
  } catch {
    return [];
  }
}

export async function fetchLyricsForTrack(
  videoId: string,
  rawTitle: string,
  channelAuthor?: string,
  durationSec?: number
): Promise<LyricsResult> {
  const safeId = videoId.trim();
  const parsed = parseYouTubeTitle(rawTitle, channelAuthor);
  const fallback: LyricsResult = {
    mode: 'instrumental',
    lines: [],
    track: parsed.track,
    artist: parsed.artist,
    source: 'fallback',
  };

  if (!safeId || !parsed.track) return fallback;

  const memHit = memoryCache.get(safeId);
  if (memHit) return memHit;

  const diskCache = readPersistentCache();
  const diskHit = diskCache[safeId];
  if (diskHit && Array.isArray(diskHit.lines)) {
    memoryCache.set(safeId, diskHit);
    return diskHit;
  }

  let candidates = await queryLrcLib({
    track: parsed.track,
    artist: parsed.artist,
    q: parsed.rawClean,
    durationSec,
  });

  // Broaden search if artist+track returned nothing
  if (candidates.length === 0 && parsed.artist) {
    candidates = await queryLrcLib({
      track: '',
      artist: '',
      q: parsed.rawClean,
      durationSec,
    });
  }

  const best = pickBestCandidate(candidates, durationSec);
  if (!best) {
    writePersistentCache(safeId, fallback);
    return fallback;
  }

  if (best.syncedLyrics) {
    const syncedLines = parseLrc(best.syncedLyrics);
    if (syncedLines.length > 0) {
      const result: LyricsResult = {
        mode: 'synced',
        lines: syncedLines,
        track: best.trackName?.trim() || parsed.track,
        artist: best.artistName?.trim() || parsed.artist,
        source: 'lrclib',
      };
      writePersistentCache(safeId, result);
      return result;
    }
  }

  if (best.plainLyrics) {
    const pacedLines = pacePlainLyrics(best.plainLyrics, durationSec ?? best.duration ?? 210);
    if (pacedLines.length > 0) {
      const result: LyricsResult = {
        mode: 'paced',
        lines: pacedLines,
        track: best.trackName?.trim() || parsed.track,
        artist: best.artistName?.trim() || parsed.artist,
        source: 'lrclib',
      };
      writePersistentCache(safeId, result);
      return result;
    }
  }

  writePersistentCache(safeId, fallback);
  return fallback;
}
