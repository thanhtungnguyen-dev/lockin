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
  source: 'lrclib' | 'netease' | 'youtube-captions' | 'lyrics-ovh' | 'fallback';
  durationSec?: number;
  videoDurationSec?: number;
  autoOffsetSec?: number;
  alignedWithVideo?: boolean;
  qualityScore?: number;
}

export interface VideoChapter {
  startSec: number;
  endSec: number;
  title: string;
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

export const CACHE_KEY = 'lockin_lyrics_cache_v5';
export const LYRIC_OFFSET_KEY = 'lockin_lyric_offsets_v1';
const MAX_CACHE_ENTRIES = 60;
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CJK_OR_NON_LATIN_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff]/;
const MODIFIER_RE = /\b(speed\s*up|sped\s*up|slowed|remix|nightcore|live|acoustic|karaoke|instrumental|cover)\b/gi;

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

const COMPILATION_TITLE_RE =
  /\b(?:tuyển\s*tập|list\s*nhạc|nhạc\s*tổng\s*hợp|tổng\s*hợp\s*nhạc|nonstop|1\s*hour|1\s*giờ|2\s*hours?|playlist|medley|mashup|mix\s*20\d\d|full\s*album|nhạc\s*chill\s*học\s*bài)\b/iu;

export function isCompilationTitle(rawTitle: string, durationSec?: number): boolean {
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 660) {
    return true;
  }
  return COMPILATION_TITLE_RE.test(rawTitle || '');
}

export function parseDescriptionChapters(
  description: string,
  totalDurationSec?: number
): VideoChapter[] {
  if (!description || typeof description !== 'string') return [];
  const tsRe = /(?:\[\s*|\(\s*)?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\s*\]|\s*\))?/;
  const raw: Array<{ startSec: number; title: string }> = [];
  for (const rawLine of description.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(tsRe);
    if (!m) continue;
    const hrs = m[1] ? Number(m[1]) : 0;
    const mins = Number(m[2]);
    const secs = Number(m[3]);
    if (!Number.isFinite(hrs) || !Number.isFinite(mins) || !Number.isFinite(secs) || secs >= 60) continue;
    const startSec = hrs * 3600 + mins * 60 + secs;
    const title = line
      .replace(tsRe, ' ')
      .replace(/^\s*(?:\d{1,2}\s*[.)、]|[-–—|•·[\]()【】])+\s*/u, '')
      .replace(/\s*(?:[-–—|•·[\]()【】])+\s*$/u, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!title || title.length < 2) continue;
    raw.push({ startSec, title });
  }
  if (raw.length < 2) return [];
  raw.sort((a, b) => a.startSec - b.startSec);
  const deduped: Array<{ startSec: number; title: string }> = [];
  for (const item of raw) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.startSec - item.startSec) < 3) continue;
    deduped.push(item);
  }
  if (deduped.length < 2) return [];
  const safeTotal = Number.isFinite(totalDurationSec) && (totalDurationSec ?? 0) > 0 ? (totalDurationSec as number) : 0;
  return deduped.map((ch, idx) => {
    const next = deduped[idx + 1];
    const fallbackEnd = safeTotal > ch.startSec + 10 ? safeTotal : ch.startSec + 240;
    return {
      startSec: ch.startSec,
      endSec: next ? next.startSec : fallbackEnd,
      title: ch.title.slice(0, 140),
    };
  });
}

export function getActiveChapter(
  chapters: ReadonlyArray<VideoChapter>,
  currentTimeSec: number
): VideoChapter | null {
  if (!chapters || chapters.length < 2) return null;
  const t = Number.isFinite(currentTimeSec) && currentTimeSec >= 0 ? currentTimeSec : 0;
  let active: VideoChapter | null = null;
  for (const ch of chapters) {
    if (ch.startSec <= t + 0.25) {
      active = ch;
    } else {
      break;
    }
  }
  return active;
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
const ENHANCED_WORD_TAG_RE = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g;
const LRC_META_RE = /^\[([a-zA-Z]{1,16}):([^\]]*)\]$/;

export function parseLrc(lrcText: string): LyricLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const rawEntries: LyricLine[] = [];
  let offsetSec = 0;

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const metaMatch = trimmed.match(LRC_META_RE);
    if (metaMatch) {
      const tag = metaMatch[1].toLowerCase();
      if (tag === 'offset') {
        const ms = Number(metaMatch[2].trim());
        if (Number.isFinite(ms)) {
          offsetSec = ms / 1000;
        }
      }
      continue;
    }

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

    if (timestamps.length === 0) continue;

    const text = trimmed
      .replace(LRC_TIMESTAMP_RE, '')
      .replace(ENHANCED_WORD_TAG_RE, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    // Drop standalone LRC credit/tag lines at 0s if formatted like "ti:..."
    if (/^(?:ti|ar|al|au|by|length|re|ve|tool):/i.test(text)) continue;

    for (const timeSec of timestamps) {
      rawEntries.push({ timeSec, text });
    }
  }

  const shifted = rawEntries.map((e) => ({
    timeSec: Math.max(0, Number((e.timeSec - offsetSec).toFixed(3))),
    text: e.text,
  }));
  shifted.sort((a, b) => a.timeSec - b.timeSec);

  const deduped: LyricLine[] = [];
  for (const entry of shifted) {
    const prev = deduped[deduped.length - 1];
    if (
      prev &&
      prev.text.toLowerCase() === entry.text.toLowerCase() &&
      Math.abs(entry.timeSec - prev.timeSec) < 0.35
    ) {
      continue;
    }
    deduped.push(entry);
  }
  return deduped;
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
  currentTimeSec: number,
  offsetSec = 0
): { current: string; next: string; index: number } {
  if (!lines || lines.length === 0) {
    return { current: '', next: '', index: -1 };
  }

  const base = Number.isFinite(currentTimeSec) ? currentTimeSec : 0;
  const shift = Number.isFinite(offsetSec) ? offsetSec : 0;
  const target = base + shift;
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

  const activeLine = lines[activeIdx];
  const nextLine = lines[activeIdx + 1];
  // Clear stale line cleanly during long (>16s) instrumental solos while previewing upcoming verse
  if (
    activeLine &&
    nextLine &&
    nextLine.timeSec - activeLine.timeSec > 16 &&
    target - activeLine.timeSec > 7.5 &&
    nextLine.timeSec - target > 2.5
  ) {
    return {
      current: '',
      next: nextLine.text,
      index: activeIdx,
    };
  }

  return {
    current: activeLine?.text ?? '',
    next: nextLine?.text ?? '',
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

const offsetListeners = new Set<() => void>();
const memoryOffsetMap = new Map<string, number>();

export function getTrackLyricOffset(videoId: string): number {
  const safeId = (videoId || '').trim();
  if (!safeId) return 0;
  if (memoryOffsetMap.has(safeId)) return memoryOffsetMap.get(safeId) ?? 0;
  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(LYRIC_OFFSET_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const val = Number(map?.[safeId]);
    if (Number.isFinite(val)) {
      const clamped = Math.max(-30, Math.min(30, Math.round(val * 10) / 10));
      memoryOffsetMap.set(safeId, clamped);
      return clamped;
    }
  } catch {
    // Ignore storage parse errors
  }
  return 0;
}

export function setTrackLyricOffset(videoId: string, offsetSec: number): number {
  const safeId = (videoId || '').trim();
  const clamped = Math.max(-30, Math.min(30, Math.round((Number.isFinite(offsetSec) ? offsetSec : 0) * 10) / 10));
  if (!safeId) return clamped;
  if (clamped === 0) memoryOffsetMap.delete(safeId);
  else memoryOffsetMap.set(safeId, clamped);
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(LYRIC_OFFSET_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      if (clamped === 0) delete map[safeId];
      else map[safeId] = clamped;
      localStorage.setItem(LYRIC_OFFSET_KEY, JSON.stringify(map));
    } catch {
      // Ignore quota errors
    }
  }
  for (const fn of offsetListeners) {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  }
  return clamped;
}

export function subscribeLyricOffsetChanges(fn: () => void): () => void {
  offsetListeners.add(fn);
  return () => {
    offsetListeners.delete(fn);
  };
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

function extractModifierTags(str: string): Set<string> {
  const tags = new Set<string>();
  const matches = str.toLowerCase().match(MODIFIER_RE);
  if (!matches) return tags;
  for (const m of matches) {
    const norm = m.replace(/\s+/g, '');
    tags.add(norm === 'spedup' ? 'speedup' : norm);
  }
  return tags;
}

export interface LrcCandidateScore {
  score: number;
  parsedLines: LyricLine[];
  durationDiffSec: number | null;
}

/**
 * Bilingual (Vietnamese + English) LRC candidate scorer across 5 dimensions:
 * 1. Title/Artist + modifier match
 * 2. Duration proximity
 * 3. Line completeness, time-span coverage & zero large blank gaps
 * 4. Language script fidelity (VN diacritics vs clean EN Latin)
 * 5. Synced preference over plain lyrics
 */
export function scoreLrcCandidate(
  item: LrcLibCandidate,
  opts: { durationSec?: number; queryHint?: string; rawTitle?: string } = {}
): LrcCandidateScore {
  if (!item || typeof item !== 'object' || item.instrumental === true) {
    return { score: -1, parsedLines: [], durationDiffSec: null };
  }

  const hasSynced = Boolean(item.syncedLyrics && item.syncedLyrics.trim().length > 0);
  const hasPlain = Boolean(item.plainLyrics && item.plainLyrics.trim().length > 0);
  if (!hasSynced && !hasPlain) {
    return { score: -1, parsedLines: [], durationDiffSec: null };
  }

  const parsedLines = hasSynced && item.syncedLyrics ? parseLrc(item.syncedLyrics) : [];
  if (hasSynced && parsedLines.length < 2 && !hasPlain) {
    return { score: -1, parsedLines: [], durationDiffSec: null };
  }

  let score = hasSynced && parsedLines.length >= 2 ? 100 : 40;
  const queryTitle = opts.rawTitle || opts.queryHint || '';
  const hintTokens = opts.queryHint ? normalizeTokens(opts.queryHint) : new Set<string>();
  const candMeta = `${item.trackName || ''} ${item.artistName || ''}`;

  // 1. Title/Artist token match + modifier mismatch guard
  if (hintTokens.size > 0) {
    const candTokens = normalizeTokens(candMeta);
    let overlap = 0;
    for (const tok of hintTokens) {
      if (candTokens.has(tok)) overlap += 1;
    }
    if (overlap === 0) {
      return { score: -1, parsedLines, durationDiffSec: null };
    }
    score += Math.min(28, Math.round((overlap / hintTokens.size) * 28));
  }

  if (queryTitle) {
    const queryMods = extractModifierTags(queryTitle);
    const candMods = extractModifierTags(candMeta);
    for (const mod of candMods) {
      if (!queryMods.has(mod) && mod !== 'cover') {
        score -= 22;
      }
    }
  }

  // 2. Duration proximity
  const hasDur = Number.isFinite(opts.durationSec) && (opts.durationSec ?? 0) > 15;
  let durationDiffSec: number | null = null;
  if (hasDur && typeof item.duration === 'number' && item.duration > 0) {
    durationDiffSec = Math.abs(item.duration - (opts.durationSec as number));
    if (durationDiffSec <= 3) score += 36;
    else if (durationDiffSec <= 8) score += 24;
    else if (durationDiffSec <= 15) score += 12;
    else if (durationDiffSec > 60) score -= 55;
    else if (durationDiffSec > 30) score -= 25;
  }

  // 3. Completeness & zero-missing-segments
  if (parsedLines.length >= 2) {
    const count = parsedLines.length;
    if (count >= 30) score += 28;
    else if (count >= 20) score += 18;
    else if (count >= 12) score += 8;
    else if (count < 10) score -= 35;

    const refDur =
      hasDur && (opts.durationSec ?? 0) > 20
        ? (opts.durationSec as number)
        : typeof item.duration === 'number' && item.duration > 20
          ? item.duration
          : 0;
    if (refDur > 20) {
      const spanRatio =
        (parsedLines[parsedLines.length - 1].timeSec - parsedLines[0].timeSec) / refDur;
      if (spanRatio >= 0.62) score += 22;
      else if (spanRatio >= 0.48) score += 10;
      else if (spanRatio < 0.4) score -= 28;
    }

    let maxGap = 0;
    for (let i = 1; i < parsedLines.length; i++) {
      const gap = parsedLines[i].timeSec - parsedLines[i - 1].timeSec;
      if (gap > maxGap) maxGap = gap;
    }
    if (maxGap > 55) score -= 24;
    else if (maxGap > 40) score -= 12;

    // 4. Language script fidelity (Vietnamese vs English)
    const sample = parsedLines.slice(0, 30);
    if (VIETNAMESE_DIACRITICS_RE.test(queryTitle)) {
      let viLines = 0;
      for (const l of sample) {
        if (VIETNAMESE_DIACRITICS_RE.test(l.text)) viLines += 1;
      }
      const viRatio = viLines / Math.max(1, sample.length);
      if (viRatio >= 0.35) score += 18;
      else if (viRatio < 0.1) score -= 18;
    } else if (queryTitle && !CJK_OR_NON_LATIN_RE.test(queryTitle)) {
      let nonLatinLines = 0;
      for (const l of sample) {
        if (CJK_OR_NON_LATIN_RE.test(l.text)) nonLatinLines += 1;
      }
      const nonLatinRatio = nonLatinLines / Math.max(1, sample.length);
      if (nonLatinRatio <= 0.1) score += 12;
      else if (nonLatinRatio > 0.35) score -= 14;
    }
  }

  return { score, parsedLines, durationDiffSec };
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface LyricAlignmentReport {
  lines: LyricLine[];
  offsetSec: number;
  rate: number;
  matchedAnchors: number;
  gapFilledCount: number;
  aligned: boolean;
}

/**
 * Cross-correlates LRC lines against real YouTube timed captions to recover MV intro offsets
 * & slight speed/tempo differences, plus splices missing caption verses into >28s LRC gaps.
 */
export function alignLyricsWithCaptions(
  lrcLines: ReadonlyArray<LyricLine>,
  captionLines: ReadonlyArray<LyricLine>,
  videoDurationSec?: number,
  lrcDurationSec?: number
): LyricAlignmentReport {
  const baseLines = lrcLines.map((l) => ({ timeSec: l.timeSec, text: l.text }));
  const tryCrossLanguageIntroAlign = (): LyricAlignmentReport | null => {
    if (
      baseLines.length < 3 ||
      captionLines.length < 3 ||
      !Number.isFinite(videoDurationSec) ||
      !Number.isFinite(lrcDurationSec) ||
      (videoDurationSec as number) <= 30 ||
      (lrcDurationSec as number) <= 30
    ) {
      return null;
    }
    const durDiff = (videoDurationSec as number) - (lrcDurationSec as number);
    const vocalDiff = captionLines[0].timeSec - baseLines[0].timeSec;
    if (
      durDiff >= 5 &&
      durDiff <= 50 &&
      vocalDiff >= 3 &&
      vocalDiff <= 55 &&
      Math.abs(vocalDiff - durDiff) <= 6
    ) {
      const shifted = baseLines.map((l) => ({
        timeSec: Math.max(0, Number((l.timeSec + vocalDiff).toFixed(3))),
        text: l.text,
      }));
      return {
        lines: shifted,
        offsetSec: Number(vocalDiff.toFixed(3)),
        rate: 1,
        matchedAnchors: 1,
        gapFilledCount: 0,
        aligned: true,
      };
    }
    return null;
  };
  if (baseLines.length < 3 || captionLines.length < 3) {
    return { lines: baseLines, offsetSec: 0, rate: 1, matchedAnchors: 0, gapFilledCount: 0, aligned: false };
  }

  const capTokenSets = captionLines.map((c) => normalizeTokens(c.text));
  // 1-second-bin offset histogram in [-12s, +45s] prevents repeated choruses from pulling offset negative
  const candidatePairs: Array<{ lrcTime: number; capTime: number; offset: number; score: number }> = [];

  for (const lrc of baseLines) {
    const lrcTokens = normalizeTokens(lrc.text);
    if (lrcTokens.size < 2) continue;

    for (let j = 0; j < captionLines.length; j++) {
      const cap = captionLines[j];
      const delta = cap.timeSec - lrc.timeSec;
      if (delta < -12 || delta > 45) continue;
      const capTokens = capTokenSets[j];
      if (capTokens.size < 2) continue;

      let overlap = 0;
      for (const tok of lrcTokens) {
        if (capTokens.has(tok)) overlap += 1;
      }
      if (overlap < 2) continue;

      const contain = overlap / Math.min(lrcTokens.size, capTokens.size);
      const jaccard = overlap / (lrcTokens.size + capTokens.size - overlap);
      const sim = contain * 0.65 + jaccard * 0.35;
      if (sim >= 0.4) {
        candidatePairs.push({ lrcTime: lrc.timeSec, capTime: cap.timeSec, offset: delta, score: sim });
      }
    }
  }

  if (candidatePairs.length < 3) {
    return (
      tryCrossLanguageIntroAlign() ?? {
        lines: baseLines,
        offsetSec: 0,
        rate: 1,
        matchedAnchors: 0,
        gapFilledCount: 0,
        aligned: false,
      }
    );
  }

  const bins = new Map<number, number>();
  for (const p of candidatePairs) {
    const b = Math.round(p.offset);
    bins.set(b, (bins.get(b) ?? 0) + p.score);
  }
  let bestBin = 0;
  let bestBinWeight = -1;
  for (const [b, w] of bins.entries()) {
    const neighborhood = (bins.get(b - 1) ?? 0) * 0.5 + w + (bins.get(b + 1) ?? 0) * 0.5;
    if (neighborhood > bestBinWeight) {
      bestBinWeight = neighborhood;
      bestBin = b;
    }
  }

  const bestByLrc = new Map<number, { lrcTime: number; capTime: number; score: number; rank: number }>();
  for (const p of candidatePairs) {
    // Prefer high similarity first, breaking repeated-chorus ties toward the dominant histogram offset
    const rank = p.score - Math.min(0.25, Math.abs(p.offset - bestBin) * 0.008);
    const prev = bestByLrc.get(p.lrcTime);
    if (!prev || rank > prev.rank) {
      bestByLrc.set(p.lrcTime, { lrcTime: p.lrcTime, capTime: p.capTime, score: p.score, rank });
    }
  }
  const rawAnchors = Array.from(bestByLrc.values())
    .map(({ lrcTime, capTime, score }) => ({ lrcTime, capTime, score }))
    .sort((a, b) => a.lrcTime - b.lrcTime);

  if (rawAnchors.length < 3) {
    return { lines: baseLines, offsetSec: 0, rate: 1, matchedAnchors: 0, gapFilledCount: 0, aligned: false };
  }

  // Enforce monotonic capTime order across matched anchors
  const ordered: typeof rawAnchors = [];
  for (const a of rawAnchors) {
    const prev = ordered[ordered.length - 1];
    if (!prev || a.capTime >= prev.capTime - 0.5) {
      ordered.push(a);
    }
  }
  if (ordered.length < 3) {
    return (
      tryCrossLanguageIntroAlign() ?? {
        lines: baseLines,
        offsetSec: 0,
        rate: 1,
        matchedAnchors: 0,
        gapFilledCount: 0,
        aligned: false,
      }
    );
  }

  // Model A: constant shift only
  const constMedian = medianOf(ordered.map((a) => a.capTime - a.lrcTime));
  const constInliers = ordered.filter(
    (a) => Math.abs(a.capTime - a.lrcTime - constMedian) <= 3.5
  );
  const constOffset = constInliers.length >= 3 ? medianOf(constInliers.map((a) => a.capTime - a.lrcTime)) : constMedian;
  const constMad = medianOf(
    (constInliers.length >= 3 ? constInliers : ordered).map((a) => Math.abs(a.capTime - (a.lrcTime + constOffset)))
  );

  // Model B: Theil-Sen tempo scaling + shift (when >= 6 anchors span > 55s)
  let rate = 1;
  let finalOffset = constOffset;
  let activeInliers = constInliers;
  const span = ordered[ordered.length - 1].lrcTime - ordered[0].lrcTime;

  if (ordered.length >= 6 && span > 55) {
    const slopes: number[] = [];
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const dt = ordered[j].lrcTime - ordered[i].lrcTime;
        if (dt >= 20) {
          slopes.push((ordered[j].capTime - ordered[i].capTime) / dt);
        }
      }
    }
    if (slopes.length >= 3) {
      const candRate = Math.max(0.85, Math.min(1.22, medianOf(slopes)));
      if (Math.abs(candRate - 1) >= 0.015) {
        const candOffset = medianOf(ordered.map((a) => a.capTime - candRate * a.lrcTime));
        const linInliers = ordered.filter(
          (a) => Math.abs(a.capTime - (candRate * a.lrcTime + candOffset)) <= 3.5
        );
        if (linInliers.length >= 5) {
          const linMad = medianOf(
            linInliers.map((a) => Math.abs(a.capTime - (candRate * a.lrcTime + candOffset)))
          );
          if (
            linMad <= 1.5 &&
            (linInliers.length > constInliers.length || linMad <= constMad * 0.75)
          ) {
            rate = candRate;
            finalOffset = medianOf(linInliers.map((a) => a.capTime - candRate * a.lrcTime));
            activeInliers = linInliers;
          }
        }
      }
    }
  }

  if (activeInliers.length < 3) {
    return (
      tryCrossLanguageIntroAlign() ?? {
        lines: baseLines,
        offsetSec: 0,
        rate: 1,
        matchedAnchors: 0,
        gapFilledCount: 0,
        aligned: false,
      }
    );
  }

  const finalResidual = medianOf(
    activeInliers.map((a) => Math.abs(a.capTime - (rate * a.lrcTime + finalOffset)))
  );
  if (finalResidual > 1.8) {
    return { lines: baseLines, offsetSec: 0, rate: 1, matchedAnchors: activeInliers.length, gapFilledCount: 0, aligned: false };
  }
  // Guard against spurious negative shifts (lyrics jumping ahead) unless strongly corroborated
  if (finalOffset < -2.5 && (activeInliers.length < 5 || finalResidual > 1.0)) {
    return { lines: baseLines, offsetSec: 0, rate: 1, matchedAnchors: activeInliers.length, gapFilledCount: 0, aligned: false };
  }

  const shifted: LyricLine[] = baseLines.map((l) => ({
    timeSec: Math.max(0, Number((l.timeSec * rate + finalOffset).toFixed(3))),
    text: l.text,
  }));
  shifted.sort((a, b) => a.timeSec - b.timeSec);

  // Gap-fill surgery: splice missing caption lines into >12s gaps
  const additions: LyricLine[] = [];
  for (let i = 1; i < shifted.length; i++) {
    const gapStart = shifted[i - 1].timeSec;
    const gapEnd = shifted[i].timeSec;
    if (gapEnd - gapStart <= 12) continue;

    const missing = captionLines.filter(
      (c) => c.timeSec > gapStart + 2.5 && c.timeSec < gapEnd - 2.5
    );
    if (missing.length >= 2) {
      for (const m of missing) {
        additions.push({ timeSec: m.timeSec, text: m.text });
      }
    }
  }

  const merged = additions.length > 0 ? [...shifted, ...additions] : shifted;
  merged.sort((a, b) => a.timeSec - b.timeSec);

  return {
    lines: merged,
    offsetSec: Number(finalOffset.toFixed(3)),
    rate: Number(rate.toFixed(4)),
    matchedAnchors: activeInliers.length,
    gapFilledCount: additions.length,
    aligned: true,
  };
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

function fillGapsWithSecondarySource(
  primaryLines: ReadonlyArray<LyricLine>,
  secondaryLines: ReadonlyArray<LyricLine>
): LyricLine[] {
  if (primaryLines.length < 3 || secondaryLines.length < 3) return [...primaryLines];
  const additions: LyricLine[] = [];
  for (let i = 1; i < primaryLines.length; i++) {
    const gapStart = primaryLines[i - 1].timeSec;
    const gapEnd = primaryLines[i].timeSec;
    if (gapEnd - gapStart <= 12) continue;
    const missing = secondaryLines.filter(
      (s) => s.timeSec > gapStart + 2.5 && s.timeSec < gapEnd - 2.5
    );
    if (missing.length >= 2) {
      additions.push(...missing);
    }
  }
  if (additions.length === 0) return [...primaryLines];
  const merged = [...primaryLines, ...additions];
  merged.sort((a, b) => a.timeSec - b.timeSec);
  return merged;
}

async function queryNeteaseLyrics(q: string): Promise<LrcLibCandidate[]> {
  if (typeof window === 'undefined' || typeof window.desktop?.fetchNeteaseLyrics !== 'function') {
    return [];
  }
  const clean = q.trim();
  if (!clean) return [];
  try {
    const rows = await window.desktop.fetchNeteaseLyrics(clean);
    return Array.isArray(rows) ? (rows as LrcLibCandidate[]) : [];
  } catch {
    return [];
  }
}

export async function fetchLyricsForTrack(
  videoId: string,
  rawTitle: string,
  channelAuthor?: string,
  durationSec?: number,
  opts?: { isChapter?: boolean; skipYouTubeCaptions?: boolean }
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

  const hasDurationNow = Number.isFinite(durationSec) && (durationSec ?? 0) > 15;
  const shouldUpgradeCached = (hit: LyricsResult | undefined) =>
    Boolean(hit && hasDurationNow && !hit.videoDurationSec && !hit.alignedWithVideo);

  const memHit = memoryHitCache.get(safeId);
  if (memHit && memHit.mode !== 'instrumental' && memHit.lines.length > 0 && !shouldUpgradeCached(memHit)) {
    return memHit;
  }

  const diskCache = readPersistentCache();
  const diskHit = diskCache[safeId];
  if (
    diskHit &&
    diskHit.mode !== 'instrumental' &&
    Array.isArray(diskHit.lines) &&
    diskHit.lines.length > 0 &&
    !shouldUpgradeCached(diskHit)
  ) {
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

  const baseId = safeId.includes('#ch:') ? safeId.split('#ch:')[0] : safeId;
  const searchCandidates = buildLyricsSearchCandidates(rawTitle, channelAuthor);
  const langHint: 'vi' | 'en' = VIETNAMESE_DIACRITICS_RE.test(rawTitle) ? 'vi' : 'en';

  // Fetch YouTube timed captions in parallel with LRCLIB & NetEase when available
  const captionsPromise: Promise<{ lang: string; isAuto: boolean; lines: LyricLine[] } | null> =
    !opts?.skipYouTubeCaptions &&
    YOUTUBE_VIDEO_ID_RE.test(baseId) &&
    typeof window !== 'undefined' &&
    typeof window.desktop?.fetchYoutubeCaptions === 'function'
      ? window.desktop
          .fetchYoutubeCaptions({ videoId: baseId, langHint })
          .then((res) => {
            if (!res || !Array.isArray(res.lines)) return null;
            const cleaned = filterCaptionLines(res.lines);
            return cleaned.length >= 3 ? { lang: res.lang, isAuto: res.isAuto, lines: cleaned } : null;
          })
          .catch(() => null)
      : Promise.resolve(null);

  // Compilation/mix videos without chapters: only use real YouTube captions if present, never force a 3-min track onto a 45-min mix
  if (!opts?.isChapter && isCompilationTitle(rawTitle, durationSec)) {
    const ytCapOnly = await captionsPromise;
    if (ytCapOnly && ytCapOnly.lines.length >= 3) {
      const result: LyricsResult = {
        mode: 'synced',
        lines: ytCapOnly.lines,
        track: parsed.track,
        artist: parsed.artist,
        source: 'youtube-captions',
        durationSec: durationSec || undefined,
        videoDurationSec: hasDurationNow ? durationSec : undefined,
        alignedWithVideo: true,
        qualityScore: ytCapOnly.isAuto ? 82 : 94,
      };
      writePersistentCache(safeId, result);
      return result;
    }
    return fallback;
  }

  const primaryNeteaseQuery = [parsed.track, parsed.artist].filter(Boolean).join(' ') || parsed.track;
  const neteasePromise = queryNeteaseLyrics(primaryNeteaseQuery);

  const state: {
    bestSynced: {
      candidate: LrcLibCandidate;
      scored: LrcCandidateScore;
      track: string;
      artist: string;
      source: 'lrclib' | 'netease';
    } | null;
    secondarySyncedLines: LyricLine[] | null;
    bestPlainFallback: {
      plainLyrics: string;
      track: string;
      artist: string;
      duration?: number;
      score: number;
    } | null;
  } = {
    bestSynced: null,
    secondarySyncedLines: null,
    bestPlainFallback: null,
  };

  const considerRow = (
    row: LrcLibCandidate,
    hint: string,
    src: 'lrclib' | 'netease'
  ) => {
    const scored = scoreLrcCandidate(row, { durationSec, queryHint: hint, rawTitle });
    if (scored.score < 0) return;
    if (scored.parsedLines.length >= 2) {
      if (!state.bestSynced || scored.score > state.bestSynced.scored.score) {
        if (state.bestSynced && state.bestSynced.source !== src) {
          state.secondarySyncedLines = state.bestSynced.scored.parsedLines;
        }
        state.bestSynced = {
          candidate: row,
          scored,
          track: row.trackName?.trim() || parsed.track,
          artist: row.artistName?.trim() || parsed.artist,
          source: src,
        };
      } else if (
        state.bestSynced.source !== src &&
        (!state.secondarySyncedLines || scored.parsedLines.length > state.secondarySyncedLines.length)
      ) {
        state.secondarySyncedLines = scored.parsedLines;
      }
    } else if (row.plainLyrics && (!state.bestPlainFallback || scored.score > state.bestPlainFallback.score)) {
      state.bestPlainFallback = {
        plainLyrics: row.plainLyrics,
        track: row.trackName?.trim() || parsed.track,
        artist: row.artistName?.trim() || parsed.artist,
        duration: row.duration,
        score: scored.score,
      };
    }
  };

  // Stage 1: Multi-query LRCLIB search cascade
  for (let idx = 0; idx < searchCandidates.length; idx++) {
    const cand = searchCandidates[idx];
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

    for (const row of rows) {
      considerRow(row, hint, 'lrclib');
    }

    if (
      state.bestSynced &&
      state.bestSynced.scored.score >= 185 &&
      state.bestSynced.scored.parsedLines.length >= 20 &&
      (state.bestSynced.scored.durationDiffSec === null || state.bestSynced.scored.durationDiffSec <= 6)
    ) {
      break;
    }
  }

  // Fold in NetEase Cloud Music results (great for V-Pop / C-Pop / K-Pop missing verses)
  const neteaseRows = await neteasePromise;
  for (const row of neteaseRows) {
    considerRow(row, primaryNeteaseQuery, 'netease');
  }

  const ytCaptions = await captionsPromise;

  // Prefer full manual YouTube captions over an incomplete (<14 line) LRCLIB/NetEase draft
  if (
    ytCaptions &&
    !ytCaptions.isAuto &&
    ytCaptions.lines.length >= 20 &&
    (!state.bestSynced || state.bestSynced.scored.parsedLines.length < 14)
  ) {
    const result: LyricsResult = {
      mode: 'synced',
      lines: ytCaptions.lines,
      track: parsed.track,
      artist: parsed.artist,
      source: 'youtube-captions',
      durationSec: durationSec || undefined,
      videoDurationSec: hasDurationNow ? durationSec : undefined,
      alignedWithVideo: true,
      qualityScore: 95,
    };
    writePersistentCache(safeId, result);
    return result;
  }

  if (state.bestSynced) {
    let finalLines = state.bestSynced.scored.parsedLines;
    if (state.secondarySyncedLines && state.secondarySyncedLines.length >= 3) {
      finalLines = fillGapsWithSecondarySource(finalLines, state.secondarySyncedLines);
    }
    let autoOffsetSec = 0;
    let alignedWithVideo = false;
    if (ytCaptions && ytCaptions.lines.length >= 4) {
      const report = alignLyricsWithCaptions(
        finalLines,
        ytCaptions.lines,
        durationSec,
        state.bestSynced.candidate.duration
      );
      if (report.aligned) {
        finalLines = report.lines;
        autoOffsetSec = report.offsetSec;
        alignedWithVideo = true;
      }
    }
    const result: LyricsResult = {
      mode: 'synced',
      lines: finalLines,
      track: state.bestSynced.track,
      artist: state.bestSynced.artist,
      source: state.bestSynced.source,
      durationSec: durationSec || state.bestSynced.candidate.duration || undefined,
      videoDurationSec: hasDurationNow ? durationSec : undefined,
      autoOffsetSec,
      alignedWithVideo,
      qualityScore: Math.min(100, Math.round((state.bestSynced.scored.score / 200) * 100)),
    };
    writePersistentCache(safeId, result);
    return result;
  }

  // Stage 2: YouTube timed captions fallback
  if (ytCaptions && ytCaptions.lines.length >= 3) {
    const result: LyricsResult = {
      mode: 'synced',
      lines: ytCaptions.lines,
      track: parsed.track,
      artist: parsed.artist,
      source: 'youtube-captions',
      durationSec: durationSec || undefined,
      videoDurationSec: hasDurationNow ? durationSec : undefined,
      alignedWithVideo: true,
      qualityScore: ytCaptions.isAuto ? 82 : 94,
    };
    writePersistentCache(safeId, result);
    return result;
  }

  // Stage 3: Plain lyrics -> paced smooth scrolling (LRCLIB plain first, then lyrics.ovh)
  if (state.bestPlainFallback) {
    const pacedLines = pacePlainLyrics(
      state.bestPlainFallback.plainLyrics,
      durationSec ?? state.bestPlainFallback.duration ?? 210
    );
    if (pacedLines.length >= 2) {
      const result: LyricsResult = {
        mode: 'paced',
        lines: pacedLines,
        track: state.bestPlainFallback.track,
        artist: state.bestPlainFallback.artist,
        source: 'lrclib',
        durationSec: durationSec ?? state.bestPlainFallback.duration ?? undefined,
        videoDurationSec: hasDurationNow ? durationSec : undefined,
        qualityScore: 68,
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
          durationSec: durationSec || undefined,
          videoDurationSec: hasDurationNow ? durationSec : undefined,
          qualityScore: 65,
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
