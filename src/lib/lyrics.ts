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
  source: 'lrclib' | 'youtube-captions' | 'lyrics-ovh' | 'fallback';
}

export interface ParsedTrackQuery {
  artist: string;
  track: string;
  rawClean: string;
}

export interface LyricsSearchCandidate {
  track?: string;
  artist?: string;
  q?: string;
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

export const CACHE_KEY = 'lockin_lyrics_cache_v2';
const MAX_CACHE_ENTRIES = 60;
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

// Confirmed synced/paced hits keyed by videoId; session misses keyed by track+title+author so retries work.
const memoryHitCache = new Map<string, LyricsResult>();
const memoryMissCache = new Map<string, LyricsResult>();

const NOISE_BRACKETS_RE =
  /\s*[[(【『「](?:[^\]】』」)]*(?:official|music\s*video|m\/v|lyric(?:s)?(?:\s*video)?|audio|mv|hd|4k|8k|remaster(?:ed)?|live|ver\.?|version|slowed|reverb|speed\s*up|sped\s*up|nightcore|visualizer|prod\.?|topic|sub(?:title)?|vietsub|engsub|karaoke|cover|remix|lofi|lo-fi|acoustic|piano|guitar|mashup|full|1\s*hour|tiktok|trending|bgm|ost|nhạc\s*trẻ|bản\s*gốc)[^\]】』」)]*)[\])】』」]/giu;
const PROD_INLINE_RE = /\s*(?:[([【])?\bprod\.?\s*(?:by\s+)?[^|\-–—()[\]【】]+(?:[)\]】])?/giu;
const HASHTAG_RE = /(?:^|\s)#\S+/g;
const FEAT_SPLIT_RE = /\s+(?:ft\.?|feat\.?|featuring|x)\s+.+$/iu;
const AUTHOR_NOISE_RE = /\s*(?:-\s*topic|vevo|official(?:\s*(?:music\s*)?channel)?)$/i;
const EMOJI_OR_DECOR_SPLIT_RE =
  /(?:\s*(?:[|｜•~★☆♪♫♬♩❄☃✿❀❁✦✧♡♥❤❥✨]+|\/\/|\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D]*)\s*)+/gu;
const EMOJI_DECOR_STRIP_RE =
  /\p{Extended_Pictographic}|\uFE0F|\u200D|[•★☆♪♫♬♩❄☃✿❀❁✦✧♡♥❤❥✨]/gu;
const TRAILING_NOISE_TAG_RE =
  /(?:\s+(?:official\s*(?:mv|music\s*video|audio|lyric\s*video)|lyrics?\s*video|cover|remix|lofi|lo-fi|acoustic|speed\s*up|sped\s*up|slowed(?:\s*\+?\s*reverb)?|nightcore|vietsub|engsub|karaoke|4k|hd))+$/iu;
const PURE_NOISE_SEGMENT_RE =
  /^(?:official(?:\s*(?:mv|music\s*video|audio|video))?|lyrics?(?:\s*video)?|cover|remix|lofi|lo-fi|acoustic|speed\s*up|sped\s*up|slowed(?:\s*\+?\s*reverb)?|nightcore|vietsub|engsub|karaoke|mashup|piano|guitar|audio|mv|hd|4k|8k|trending|tiktok|nhạc\s*trẻ|nhạc\s*chill|chill|vibes?|playlist|mix)$/iu;
const GENERIC_CHANNEL_RE =
  /(?:^|\s)(?:music|lyrics?|lofi|lo-fi|chill|audio|vibes?|covers?|remix(?:es)?|playlists?|records?|entertainment|official|channel|media|studio|radio|beats?|sounds?|mix(?:es)?|mood|ambient|tv|fm|nh[aạ]c)(?:\s|$)/iu;
const VIETNAMESE_DIACRITICS_RE =
  /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
const CLEARLY_INSTRUMENTAL_RE =
  /\b(?:rain\s+sounds?|white\s+noise|brown\s+noise|pink\s+noise|asmr|thunderstorm|fireplace\s+sounds?|study\s+beats|beats\s+to\s+(?:relax|study)|sleep\s+(?:sounds?|music)|meditation\s+music|ambient\s+sounds?|no\s+vocals?|nhạc\s+không\s+lời|tiếng\s+mưa|không\s+lời)\b/iu;

function wordCount(str: string): number {
  const trimmed = str.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function cleanSegmentText(segment: string): string {
  return segment
    .replace(EMOJI_DECOR_STRIP_RE, ' ')
    .replace(NOISE_BRACKETS_RE, ' ')
    .replace(PROD_INLINE_RE, ' ')
    .replace(HASHTAG_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-–—:|｜•~\s]+|[-–—:|｜•~\s]+$/g, '')
    .replace(TRAILING_NOISE_TAG_RE, '')
    .replace(/\s*[-–—:]\s*$/, '')
    .trim();
}

export function isGenericMusicChannel(channelAuthor?: string): boolean {
  const raw = (channelAuthor || '').replace(EMOJI_DECOR_STRIP_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!raw) return true;
  const stripped = raw.replace(AUTHOR_NOISE_RE, '').replace(/\s+/g, ' ').trim();
  if (!stripped) return true;
  return GENERIC_CHANNEL_RE.test(stripped);
}

export function cleanChannelAuthor(channelAuthor?: string): string {
  const raw = (channelAuthor || '').replace(EMOJI_DECOR_STRIP_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const stripped = raw.replace(AUTHOR_NOISE_RE, '').replace(/\s+/g, ' ').trim();
  if (!stripped || GENERIC_CHANNEL_RE.test(stripped)) return '';
  return stripped;
}

export function isClearlyInstrumentalTitle(rawTitle: string): boolean {
  if (!rawTitle) return false;
  return CLEARLY_INSTRUMENTAL_RE.test(rawTitle);
}

function splitCompoundSegments(rawTitle: string): string[] {
  const preCleaned = (rawTitle || '')
    .replace(HASHTAG_RE, '')
    .replace(NOISE_BRACKETS_RE, ' ')
    .replace(PROD_INLINE_RE, ' ')
    .trim();

  if (!preCleaned) return [];

  const parts = preCleaned
    .split(EMOJI_OR_DECOR_SPLIT_RE)
    .map((part) => cleanSegmentText(part))
    .filter((part) => part.length > 0 && !PURE_NOISE_SEGMENT_RE.test(part));

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique;
}

interface DashSplitResult {
  primaryTrack: string;
  primaryArtist: string;
  altTrack: string;
  altArtist: string;
  confidentOrientation: boolean;
}

function splitDashSegment(
  segment: string,
  cleanAuthor: string,
  isCompoundTitle: boolean
): DashSplitResult | null {
  const sepMatch = segment.match(/^(.+?)\s+(?:-|–|—)\s+(.+)$/);
  if (!sepMatch) return null;

  const leftRaw = sepMatch[1].trim();
  const rightRaw = sepMatch[2].trim();
  if (!leftRaw || !rightRaw) return null;

  const leftHasFeat = FEAT_SPLIT_RE.test(leftRaw);
  const rightHasFeat = FEAT_SPLIT_RE.test(rightRaw);

  const leftNoFeat = leftRaw.replace(FEAT_SPLIT_RE, '').replace(/\s*\([^)]*feat[^)]*\)/gi, '').trim();
  const rightNoFeat = rightRaw.replace(FEAT_SPLIT_RE, '').replace(/\s*\([^)]*feat[^)]*\)/gi, '').trim();
  if (!leftNoFeat || !rightNoFeat) return null;

  const authorLower = cleanAuthor.toLowerCase();
  const leftMatchesAuthor = Boolean(authorLower) && (leftNoFeat.toLowerCase().includes(authorLower) || authorLower.includes(leftNoFeat.toLowerCase()));
  const rightMatchesAuthor = Boolean(authorLower) && (rightNoFeat.toLowerCase().includes(authorLower) || authorLower.includes(rightNoFeat.toLowerCase()));

  let isTrackFirst = false;
  let confident = false;

  if (leftHasFeat && !rightHasFeat) {
    isTrackFirst = false;
    confident = true;
  } else if (rightHasFeat && !leftHasFeat) {
    isTrackFirst = true;
    confident = true;
  } else if (rightMatchesAuthor && !leftMatchesAuthor) {
    isTrackFirst = true;
    confident = true;
  } else if (leftMatchesAuthor && !rightMatchesAuthor) {
    isTrackFirst = false;
    confident = true;
  } else {
    const leftWords = wordCount(leftNoFeat);
    const rightWords = wordCount(rightNoFeat);
    const hasVi = VIETNAMESE_DIACRITICS_RE.test(segment);
    // Vietnamese & compound emoji YouTube titles overwhelmingly use "Track Name - Artist"
    if (leftWords >= 4 && rightWords <= 3 && (isCompoundTitle || hasVi)) {
      isTrackFirst = true;
      confident = true;
    } else if (isCompoundTitle && leftWords > rightWords && rightWords <= 3) {
      isTrackFirst = true;
    }
  }

  if (isTrackFirst) {
    return {
      primaryTrack: leftNoFeat,
      primaryArtist: rightNoFeat,
      altTrack: rightNoFeat,
      altArtist: leftNoFeat,
      confidentOrientation: confident,
    };
  }

  return {
    primaryTrack: rightNoFeat,
    primaryArtist: leftNoFeat,
    altTrack: leftNoFeat,
    altArtist: rightNoFeat,
    confidentOrientation: confident,
  };
}

export function parseYouTubeTitle(rawTitle: string, channelAuthor?: string): ParsedTrackQuery {
  const cleanAuthor = cleanChannelAuthor(channelAuthor);
  const segments = splitCompoundSegments(rawTitle);
  const isCompound = segments.length > 1;

  // Prefer a segment containing a dash separator (e.g. "Track - Artist" after a lyric hook + emoji)
  for (const segment of segments) {
    const dashed = splitDashSegment(segment, cleanAuthor, isCompound);
    if (dashed) {
      return {
        artist: dashed.primaryArtist,
        track: dashed.primaryTrack,
        rawClean: `${dashed.primaryArtist} - ${dashed.primaryTrack}`,
      };
    }
  }

  const fallbackTrack = segments[0] || cleanSegmentText(rawTitle) || (rawTitle || '').trim();
  return {
    artist: cleanAuthor,
    track: fallbackTrack,
    rawClean: cleanAuthor ? `${cleanAuthor} - ${fallbackTrack}` : fallbackTrack,
  };
}

export function buildLyricsSearchCandidates(
  rawTitle: string,
  channelAuthor?: string
): LyricsSearchCandidate[] {
  const cleanAuthor = cleanChannelAuthor(channelAuthor);
  const segments = splitCompoundSegments(rawTitle);
  const isCompound = segments.length > 1;
  const parsed = parseYouTubeTitle(rawTitle, channelAuthor);

  const candidates: LyricsSearchCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (c: LyricsSearchCandidate) => {
    const track = c.track?.trim() || '';
    const artist = c.artist?.trim() || '';
    const q = c.q?.trim() || '';
    if (!track && !q) return;
    const key = `${track.toLowerCase()}|${artist.toLowerCase()}|${q.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    const out: LyricsSearchCandidate = {};
    if (track) out.track = track;
    if (artist) out.artist = artist;
    if (q) out.q = q;
    candidates.push(out);
  };

  // Prioritize segments with a clear "A - B" separator first
  const dashedSegments: Array<{ segment: string; split: DashSplitResult }> = [];
  const plainSegments: string[] = [];

  for (const segment of segments) {
    const split = splitDashSegment(segment, cleanAuthor, isCompound);
    if (split) {
      dashedSegments.push({ segment, split });
    } else {
      plainSegments.push(segment);
    }
  }

  for (const { split } of dashedSegments) {
    pushCandidate({ track: split.primaryTrack, artist: split.primaryArtist });
    pushCandidate({ q: `${split.primaryTrack} ${split.primaryArtist}` });
    pushCandidate({ q: split.primaryTrack });
    if (!split.confidentOrientation && wordCount(split.altArtist) <= 4) {
      pushCandidate({ track: split.altTrack, artist: split.altArtist });
    }
  }

  if (dashedSegments.length === 0) {
    if (parsed.track && parsed.artist) {
      pushCandidate({ track: parsed.track, artist: parsed.artist });
      pushCandidate({ q: `${parsed.track} ${parsed.artist}` });
    }
    if (parsed.track) {
      pushCandidate({ q: parsed.track });
    }
  }

  for (const seg of plainSegments) {
    if (cleanAuthor) {
      pushCandidate({ track: seg, artist: cleanAuthor });
    }
    pushCandidate({ q: seg });
  }

  return candidates.slice(0, 6);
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

const CAPTION_NOISE_RE =
  /^(?:[[(【*♪♫\s]*(?:music|âm\s*nhạc|nhạc(?:\s*(?:nền|dạo|không\s*lời))?|tiếng\s*nhạc|applause|vỗ\s*tay|laughter|cười|cheering|instrumental|silence|im\s*lặng|foreign|singing|humming|sound(?:\s*effects?)?|sfx|intro|outro|beat|beats)[\])】*♪♫\s.!…-]*)+$/iu;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

export function filterCaptionLines(rawLines: ReadonlyArray<LyricLine>): LyricLine[] {
  if (!Array.isArray(rawLines) || rawLines.length === 0) return [];

  const cleaned: LyricLine[] = [];
  for (const item of rawLines) {
    if (!item || typeof item.text !== 'string' || !Number.isFinite(item.timeSec)) continue;
    let text = decodeHtmlEntities(item.text)
      .replace(/\r?\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!text) continue;
    if (CAPTION_NOISE_RE.test(text)) continue;

    // Strip wrapping musical note symbols from real lyric lines
    text = text.replace(/^[♪♫♬♩\s]+|[♪♫♬♩\s]+$/g, '').trim();
    if (!text || CAPTION_NOISE_RE.test(text)) continue;

    // Require at least one letter or digit (drop pure punctuation/symbols)
    if (!/[\p{L}\p{N}]/u.test(text)) continue;

    const timeSec = Math.max(0, item.timeSec);
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.text.toLowerCase() === text.toLowerCase() && Math.abs(prev.timeSec - timeSec) < 0.5) {
      continue;
    }
    cleaned.push({ timeSec, text });
  }

  cleaned.sort((a, b) => a.timeSec - b.timeSec);
  return cleaned;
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
  // NEVER permanently persist instrumental misses to localStorage
  if (result.mode === 'instrumental' || result.lines.length === 0) return;

  memoryHitCache.set(videoId, result);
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

/** Synchronous cache lookup for live playback extrapolation in App / Dynamic Island. */
export function getCachedLyrics(videoId: string): LyricsResult | null {
  const safeId = (videoId || '').trim();
  if (!safeId) return null;
  const mem = memoryHitCache.get(safeId);
  if (mem && mem.mode !== 'instrumental' && mem.lines.length > 0) return mem;
  const disk = readPersistentCache()[safeId];
  if (disk && disk.mode !== 'instrumental' && Array.isArray(disk.lines) && disk.lines.length > 0) {
    memoryHitCache.set(safeId, disk);
    return disk;
  }
  return null;
}

export function clearLyricsSessionCache(): void {
  memoryHitCache.clear();
  memoryMissCache.clear();
}

function normalizeTokens(str: string): Set<string> {
  const tokens = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  return new Set(tokens);
}

function pickBestCandidate(
  candidates: LrcLibCandidate[],
  durationSec?: number,
  queryHint?: string
): LrcLibCandidate | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const hasDur = Number.isFinite(durationSec) && (durationSec ?? 0) > 15;
  const hintTokens = queryHint ? normalizeTokens(queryHint) : new Set<string>();
  let best: LrcLibCandidate | null = null;
  let bestScore = -1;

  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    if (item.instrumental === true) continue;

    let score = 0;
    if (item.syncedLyrics && item.syncedLyrics.trim().length > 0) score += 100;
    else if (item.plainLyrics && item.plainLyrics.trim().length > 0) score += 40;
    else continue;

    if (hintTokens.size > 0) {
      const candTokens = normalizeTokens(`${item.trackName || ''} ${item.artistName || ''}`);
      let overlap = 0;
      for (const tok of hintTokens) {
        if (candTokens.has(tok)) overlap += 1;
      }
      if (overlap === 0) continue;
      score += Math.min(25, Math.round((overlap / hintTokens.size) * 25));
    }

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
    if (!search.toString()) return [];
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

async function queryLyricsOvh(artist: string, track: string): Promise<string | null> {
  const cleanArtist = artist.trim();
  const cleanTrack = track.trim();
  if (!cleanArtist || !cleanTrack) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTrack)}`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as { lyrics?: unknown };
    if (typeof data?.lyrics === 'string' && data.lyrics.trim().length > 20) {
      return data.lyrics.trim();
    }
    return null;
  } catch {
    return null;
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

  const memHit = memoryHitCache.get(safeId);
  if (memHit && memHit.mode !== 'instrumental' && memHit.lines.length > 0) {
    return memHit;
  }

  const diskCache = readPersistentCache();
  const diskHit = diskCache[safeId];
  if (diskHit && diskHit.mode !== 'instrumental' && Array.isArray(diskHit.lines) && diskHit.lines.length > 0) {
    memoryHitCache.set(safeId, diskHit);
    return diskHit;
  }

  const missKey = `${safeId}::${rawTitle.trim()}::${(channelAuthor || '').trim()}`;
  const memMiss = memoryMissCache.get(missKey);
  if (memMiss) return memMiss;

  if (isClearlyInstrumentalTitle(rawTitle)) {
    memoryMissCache.set(missKey, fallback);
    return fallback;
  }

  const searchCandidates = buildLyricsSearchCandidates(rawTitle, channelAuthor);
  let bestPlainFallback: {
    plainLyrics: string;
    track: string;
    artist: string;
    duration?: number;
  } | null = null;

  // Stage 1: LRCLIB prioritized search cascade (prefer syncedLyrics; remember best plainLyrics)
  for (const cand of searchCandidates) {
    const trackParam = cand.track || '';
    const artistParam = cand.artist || '';
    const qParam = cand.q || '';
    const hint = [trackParam, artistParam, qParam].filter(Boolean).join(' ');

    const rows = await queryLrcLib({
      track: trackParam,
      artist: artistParam,
      q: qParam,
      durationSec,
    });

    const best = pickBestCandidate(rows, durationSec, hint);
    if (!best) continue;

    if (best.syncedLyrics) {
      const syncedLines = parseLrc(best.syncedLyrics);
      if (syncedLines.length >= 2) {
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

    if (best.plainLyrics && !bestPlainFallback) {
      bestPlainFallback = {
        plainLyrics: best.plainLyrics,
        track: best.trackName?.trim() || parsed.track,
        artist: best.artistName?.trim() || parsed.artist,
        duration: best.duration,
      };
    }
  }

  // Stage 2: YouTube timed captions (real lyric/subtitle tracks via Electron IPC)
  if (
    YOUTUBE_VIDEO_ID_RE.test(safeId) &&
    typeof window !== 'undefined' &&
    typeof window.desktop?.fetchYoutubeCaptions === 'function'
  ) {
    try {
      const captions = await window.desktop.fetchYoutubeCaptions(safeId);
      if (captions && Array.isArray(captions.lines)) {
        const cleanedLines = filterCaptionLines(captions.lines);
        if (cleanedLines.length >= 3) {
          const result: LyricsResult = {
            mode: 'synced',
            lines: cleanedLines,
            track: parsed.track,
            artist: parsed.artist,
            source: 'youtube-captions',
          };
          writePersistentCache(safeId, result);
          return result;
        }
      }
    } catch {
      // Fall through to plain lyrics
    }
  }

  // Stage 3: Plain lyrics -> paced smooth scrolling (LRCLIB plain first, then lyrics.ovh)
  if (bestPlainFallback) {
    const pacedLines = pacePlainLyrics(
      bestPlainFallback.plainLyrics,
      durationSec ?? bestPlainFallback.duration ?? 210
    );
    if (pacedLines.length >= 2) {
      const result: LyricsResult = {
        mode: 'paced',
        lines: pacedLines,
        track: bestPlainFallback.track,
        artist: bestPlainFallback.artist,
        source: 'lrclib',
      };
      writePersistentCache(safeId, result);
      return result;
    }
  }

  const pairCand = searchCandidates.find((c) => c.track && c.artist);
  if (pairCand?.track && pairCand.artist) {
    const ovhPlain = await queryLyricsOvh(pairCand.artist, pairCand.track);
    if (ovhPlain) {
      const pacedLines = pacePlainLyrics(ovhPlain, durationSec ?? 210);
      if (pacedLines.length >= 2) {
        const result: LyricsResult = {
          mode: 'paced',
          lines: pacedLines,
          track: pairCand.track,
          artist: pairCand.artist,
          source: 'lyrics-ovh',
        };
        writePersistentCache(safeId, result);
        return result;
      }
    }
  }

  // Stage 4: Honest instrumental fallback (session memory only, NEVER localStorage)
  memoryMissCache.set(missKey, fallback);
  return fallback;
}
