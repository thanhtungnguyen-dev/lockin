import type { DistractionCategoryId, WindowGuardMode } from '../types';

export interface DistractionMatch {
  matched: boolean;
  label: string;
}

export const ALL_DISTRACTION_CATEGORIES: readonly DistractionCategoryId[] = [
  'short_video',
  'social',
  'entertainment',
  'shopping',
  'news_forum',
  'games',
];

export const DISTRACTION_CATEGORIES: ReadonlyArray<{
  id: DistractionCategoryId;
  labelVi: string;
  labelEn: string;
  examplesVi: string;
  examplesEn: string;
}> = [
  {
    id: 'short_video',
    labelVi: 'Video ngắn',
    labelEn: 'Short Video',
    examplesVi: 'YouTube Shorts, Reels, TikTok',
    examplesEn: 'YouTube Shorts, Reels, TikTok',
  },
  {
    id: 'social',
    labelVi: 'Mạng xã hội & Chat',
    labelEn: 'Social & Messaging',
    examplesVi: 'Facebook, Instagram, Threads, X, Discord, Messenger, Zalo Web',
    examplesEn: 'Facebook, Instagram, Threads, X, Discord, Messenger, Zalo',
  },
  {
    id: 'entertainment',
    labelVi: 'Phim & Giải trí',
    labelEn: 'Streaming & Anime',
    examplesVi: 'Netflix, Twitch, Bilibili, FPT Play, VieON, phim/truyện',
    examplesEn: 'Netflix, Twitch, Bilibili, anime, manga',
  },
  {
    id: 'shopping',
    labelVi: 'Mua sắm',
    labelEn: 'Shopping',
    examplesVi: 'Shopee, Lazada, Tiki, Sendo',
    examplesEn: 'Shopee, Lazada, Tiki, Sendo',
  },
  {
    id: 'news_forum',
    labelVi: 'Tin tức & Diễn đàn',
    labelEn: 'News & Forums',
    examplesVi: 'Kênh14, Voz, VnExpress, GenK, GameK, 9GAG',
    examplesEn: 'Reddit, 9GAG, Kenh14, Voz, VnExpress',
  },
  {
    id: 'games',
    labelVi: 'Game & Web Game',
    labelEn: 'Games',
    examplesVi: 'Steam, Valorant, LoL, Roblox, Poki, Chess.com',
    examplesEn: 'Steam, Valorant, LoL, Roblox, Poki, Chess.com',
  },
];

export const DEFAULT_DISTRACTION_RULES: ReadonlyArray<{
  pattern: string;
  label: string;
  category: DistractionCategoryId;
}> = [
  { pattern: 'youtube shorts', label: 'YouTube Shorts', category: 'short_video' },
  { pattern: '#shorts', label: 'YouTube Shorts', category: 'short_video' },
  { pattern: 'tiktok', label: 'TikTok', category: 'short_video' },
  { pattern: 'reels', label: 'Reels', category: 'short_video' },
  { pattern: 'facebook', label: 'Facebook', category: 'social' },
  { pattern: 'messenger', label: 'Messenger', category: 'social' },
  { pattern: 'zalo', label: 'Zalo Web', category: 'social' },
  { pattern: 'instagram', label: 'Instagram', category: 'social' },
  { pattern: 'threads', label: 'Threads', category: 'social' },
  { pattern: 'pinterest', label: 'Pinterest', category: 'social' },
  { pattern: 'discord', label: 'Discord', category: 'social' },
  { pattern: 'telegram', label: 'Telegram', category: 'social' },
  { pattern: 'x.com', label: 'X (Twitter)', category: 'social' },
  { pattern: 'twitter', label: 'Twitter', category: 'social' },
  { pattern: 'netflix', label: 'Netflix', category: 'entertainment' },
  { pattern: 'twitch', label: 'Twitch', category: 'entertainment' },
  { pattern: 'bilibili', label: 'Bilibili', category: 'entertainment' },
  { pattern: 'fpt play', label: 'FPT Play', category: 'entertainment' },
  { pattern: 'vieon', label: 'VieON', category: 'entertainment' },
  { pattern: 'truyện tranh', label: 'Truyện tranh', category: 'entertainment' },
  { pattern: 'nettruyen', label: 'NetTruyen', category: 'entertainment' },
  { pattern: 'shopee', label: 'Shopee', category: 'shopping' },
  { pattern: 'lazada', label: 'Lazada', category: 'shopping' },
  { pattern: 'tiki', label: 'Tiki', category: 'shopping' },
  { pattern: 'sendo', label: 'Sendo', category: 'shopping' },
  { pattern: 'reddit', label: 'Reddit', category: 'news_forum' },
  { pattern: 'voz', label: 'Voz', category: 'news_forum' },
  { pattern: 'kenh14', label: 'Kênh14', category: 'news_forum' },
  { pattern: 'kênh 14', label: 'Kênh14', category: 'news_forum' },
  { pattern: 'vnexpress', label: 'VnExpress', category: 'news_forum' },
  { pattern: 'gamek', label: 'GameK', category: 'news_forum' },
  { pattern: 'genk', label: 'GenK', category: 'news_forum' },
  { pattern: '9gag', label: '9GAG', category: 'news_forum' },
  { pattern: 'steam', label: 'Steam', category: 'games' },
  { pattern: 'valorant', label: 'Valorant', category: 'games' },
  { pattern: 'league of legends', label: 'League of Legends', category: 'games' },
  { pattern: 'genshin', label: 'Genshin Impact', category: 'games' },
  { pattern: 'roblox', label: 'Roblox', category: 'games' },
  { pattern: 'poki', label: 'Poki Games', category: 'games' },
  { pattern: 'crazygames', label: 'CrazyGames', category: 'games' },
  { pattern: 'epicgames', label: 'Epic Games', category: 'games' },
  { pattern: 'riotclient', label: 'Riot Client', category: 'games' },
  { pattern: 'minecraft', label: 'Minecraft', category: 'games' },
];

export const SAFE_STUDY_ALLOWLIST: ReadonlyArray<string> = [
  'lockin',
  'visual studio code',
  'vscode',
  'cursor',
  'notion',
  'obsidian',
  'anki',
  'microsoft word',
  'microsoft excel',
  'microsoft powerpoint',
  'adobe acrobat',
  'docs.google',
  'github',
  'stackoverflow',
  'mdn web docs',
  'localhost',
];

export const BROWSER_PROCESSES = new Set([
  'chrome',
  'msedge',
  'brave',
  'firefox',
  'opera',
  'vivaldi',
  'browser',
  'coccoc',
  'arc',
  'waterfox',
  'zen',
]);

export const SYSTEM_SAFE_PROCESSES = new Set([
  'lockin',
  'explorer',
  'shellexperiencehost',
  'startmenuexperiencehost',
  'searchhost',
  'searchapp',
  'lockapp',
  'taskmgr',
  'dwm',
  'snippingtool',
  'screenclippinghost',
  'textinputhost',
  'pickerhost',
  'credentialuibroker',
  'applicationframehost',
]);

export const DEFAULT_ALLOWED_APPS: readonly string[] = [
  'code',
  'cursor',
  'notion',
  'obsidian',
  'anki',
  'winword',
  'excel',
  'powerpnt',
  'acrobat',
  'acrord32',
  'msedge',
  'chrome',
  'brave',
  'firefox',
  'coccoc',
  'windowsterminal',
  'powershell',
  'wt',
];

export const DEFAULT_ALLOWED_SITES: readonly string[] = [
  'github.com',
  'stackoverflow.com',
  'developer.mozilla.org',
  'docs.google.com',
  'drive.google.com',
  'classroom.google.com',
  'notion.so',
  'obsidian.md',
  'chatgpt.com',
  'claude.ai',
  'gemini.google.com',
  'coursera.org',
  'udemy.com',
  'khanacademy.org',
  'leetcode.com',
  'w3schools.com',
  'wikipedia.org',
  'translate.google.com',
  'localhost',
  '127.0.0.1',
];

export const STUDY_APP_PRESETS: ReadonlyArray<{
  id: string;
  labelVi: string;
  labelEn: string;
  apps: readonly string[];
}> = [
  {
    id: 'coding',
    labelVi: 'Lập trình',
    labelEn: 'Coding',
    apps: ['code', 'cursor', 'windowsterminal', 'powershell', 'wt', 'postman', 'pycharm64', 'idea64'],
  },
  {
    id: 'office_notes',
    labelVi: 'Văn phòng & Ghi chú',
    labelEn: 'Office & Notes',
    apps: ['notion', 'obsidian', 'anki', 'winword', 'excel', 'powerpnt', 'acrobat', 'acrord32'],
  },
  {
    id: 'browsers',
    labelVi: 'Trình duyệt',
    labelEn: 'Browsers',
    apps: ['chrome', 'msedge', 'brave', 'firefox', 'coccoc'],
  },
];

export const STUDY_SITE_PRESETS: ReadonlyArray<{
  id: string;
  labelVi: string;
  labelEn: string;
  sites: readonly string[];
}> = [
  {
    id: 'ai_study',
    labelVi: 'AI & Học tập',
    labelEn: 'AI & Study',
    sites: ['chatgpt.com', 'claude.ai', 'gemini.google.com', 'notion.so', 'obsidian.md', 'docs.google.com', 'drive.google.com'],
  },
  {
    id: 'dev',
    labelVi: 'Lập trình',
    labelEn: 'Coding & Docs',
    sites: ['github.com', 'stackoverflow.com', 'developer.mozilla.org', 'leetcode.com', 'w3schools.com', 'localhost', '127.0.0.1'],
  },
  {
    id: 'courses',
    labelVi: 'Khóa học & Tra cứu',
    labelEn: 'Courses & Ref',
    sites: ['coursera.org', 'udemy.com', 'khanacademy.org', 'classroom.google.com', 'wikipedia.org', 'translate.google.com'],
  },
];

const DESKTOP_STUDY_PROCESSES = new Set([
  'lockin',
  'code',
  'cursor',
  'notion',
  'obsidian',
  'anki',
  'winword',
  'excel',
  'powerpnt',
  'acrord32',
  'acrobat',
]);

const SAFE_STUDY_HOSTS: ReadonlyArray<string> = [
  'github.com',
  'stackoverflow.com',
  'developer.mozilla.org',
  'docs.google.com',
  'drive.google.com',
  'classroom.google.com',
  'notion.so',
  'obsidian.md',
  'localhost',
  '127.0.0.1',
  'coursera.org',
  'udemy.com',
  'khanacademy.org',
  'leetcode.com',
  'w3schools.com',
];

const URL_DISTRACTION_RULES: ReadonlyArray<{
  type: 'path' | 'host';
  pattern: string;
  label: string;
  category: DistractionCategoryId;
}> = [
  { type: 'path', pattern: 'youtube.com/shorts', label: 'YouTube Shorts', category: 'short_video' },
  { type: 'path', pattern: 'youtu.be/shorts', label: 'YouTube Shorts', category: 'short_video' },
  { type: 'path', pattern: 'facebook.com/reel', label: 'Facebook Reels', category: 'short_video' },
  { type: 'path', pattern: 'instagram.com/reel', label: 'Instagram Reels', category: 'short_video' },
  { type: 'host', pattern: 'tiktok.com', label: 'TikTok', category: 'short_video' },
  { type: 'host', pattern: 'facebook.com', label: 'Facebook', category: 'social' },
  { type: 'host', pattern: 'fb.com', label: 'Facebook', category: 'social' },
  { type: 'host', pattern: 'messenger.com', label: 'Messenger', category: 'social' },
  { type: 'host', pattern: 'chat.zalo.me', label: 'Zalo Web', category: 'social' },
  { type: 'host', pattern: 'zalo.me', label: 'Zalo Web', category: 'social' },
  { type: 'host', pattern: 'web.telegram.org', label: 'Telegram Web', category: 'social' },
  { type: 'host', pattern: 'web.whatsapp.com', label: 'WhatsApp Web', category: 'social' },
  { type: 'host', pattern: 'discord.com', label: 'Discord', category: 'social' },
  { type: 'host', pattern: 'instagram.com', label: 'Instagram', category: 'social' },
  { type: 'host', pattern: 'threads.net', label: 'Threads', category: 'social' },
  { type: 'host', pattern: 'threads.com', label: 'Threads', category: 'social' },
  { type: 'host', pattern: 'pinterest.com', label: 'Pinterest', category: 'social' },
  { type: 'host', pattern: 'x.com', label: 'X (Twitter)', category: 'social' },
  { type: 'host', pattern: 'twitter.com', label: 'X (Twitter)', category: 'social' },
  { type: 'host', pattern: 'netflix.com', label: 'Netflix', category: 'entertainment' },
  { type: 'host', pattern: 'twitch.tv', label: 'Twitch', category: 'entertainment' },
  { type: 'host', pattern: 'bilibili.com', label: 'Bilibili', category: 'entertainment' },
  { type: 'host', pattern: 'bilibili.tv', label: 'Bilibili', category: 'entertainment' },
  { type: 'host', pattern: 'fptplay.vn', label: 'FPT Play', category: 'entertainment' },
  { type: 'host', pattern: 'vieon.vn', label: 'VieON', category: 'entertainment' },
  { type: 'host', pattern: 'tv360.vn', label: 'TV360', category: 'entertainment' },
  { type: 'host', pattern: 'motchill', label: 'Phim Online', category: 'entertainment' },
  { type: 'host', pattern: 'nettruyen', label: 'NetTruyen', category: 'entertainment' },
  { type: 'host', pattern: 'shopee.vn', label: 'Shopee', category: 'shopping' },
  { type: 'host', pattern: 'shopee.com', label: 'Shopee', category: 'shopping' },
  { type: 'host', pattern: 'lazada.vn', label: 'Lazada', category: 'shopping' },
  { type: 'host', pattern: 'lazada.com', label: 'Lazada', category: 'shopping' },
  { type: 'host', pattern: 'tiki.vn', label: 'Tiki', category: 'shopping' },
  { type: 'host', pattern: 'sendo.vn', label: 'Sendo', category: 'shopping' },
  { type: 'host', pattern: 'reddit.com', label: 'Reddit', category: 'news_forum' },
  { type: 'host', pattern: 'voz.vn', label: 'Voz', category: 'news_forum' },
  { type: 'host', pattern: 'kenh14.vn', label: 'Kênh14', category: 'news_forum' },
  { type: 'host', pattern: 'vnexpress.net', label: 'VnExpress', category: 'news_forum' },
  { type: 'host', pattern: 'dantri.com.vn', label: 'Dân Trí', category: 'news_forum' },
  { type: 'host', pattern: 'tuoitre.vn', label: 'Tuổi Trẻ', category: 'news_forum' },
  { type: 'host', pattern: 'thanhnien.vn', label: 'Thanh Niên', category: 'news_forum' },
  { type: 'host', pattern: 'gamek.vn', label: 'GameK', category: 'news_forum' },
  { type: 'host', pattern: 'genk.vn', label: 'GenK', category: 'news_forum' },
  { type: 'host', pattern: '9gag.com', label: '9GAG', category: 'news_forum' },
  { type: 'host', pattern: 'roblox.com', label: 'Roblox', category: 'games' },
  { type: 'host', pattern: 'poki.com', label: 'Poki Games', category: 'games' },
  { type: 'host', pattern: 'crazygames.com', label: 'CrazyGames', category: 'games' },
  { type: 'host', pattern: 'chess.com', label: 'Chess.com', category: 'games' },
  { type: 'host', pattern: 'lichess.org', label: 'Lichess', category: 'games' },
];

const YT_STUDY_TITLE_KEYWORDS: ReadonlyArray<string> = [
  'lecture',
  'tutorial',
  'course',
  'lesson',
  'bài giảng',
  'ôn thi',
  'giải đề',
  'luyện thi',
  'hướng dẫn',
  'kiến thức',
  'toán',
  'vật lý',
  'hóa học',
  'tiếng anh',
  'ielts',
  'toeic',
  'cs50',
  'algorithm',
  'calculus',
  'physics',
  'chemistry',
  'lập trình',
  'programming',
  'study with me',
  'lofi',
  'ambient',
  'pomodoro',
  'crash course',
  'khan academy',
  'mit ocw',
  'stanford',
  'harvard',
];

const YT_ENTERTAINMENT_TITLE_KEYWORDS: ReadonlyArray<string> = [
  'official mv',
  'official music video',
  'music video',
  'gameplay',
  'highlights',
  'reaction',
  'livestream',
  'vlog',
  'mukbang',
  'drama',
  'full tập',
  'tập full',
  'vietsub',
  'trailer',
  'prank',
  'challenge',
  'meme',
  'speedrun',
  'unboxing',
  'review phim',
  'tóm tắt phim',
  'nhạc remix',
  'gala cười',
  'rap việt',
  'parody',
];

export function classifyYoutubeTitle(rawTitle: string): 'allow' | 'block' | 'neutral' {
  const title = normalizeText(rawTitle);
  if (!title) return 'neutral';
  if (YT_STUDY_TITLE_KEYWORDS.some((kw) => title.includes(kw))) return 'allow';
  if (YT_ENTERTAINMENT_TITLE_KEYWORDS.some((kw) => title.includes(kw))) return 'block';
  return 'neutral';
}

const X_TITLE_REGEX = /(^|\s)\/\s*x(\s|$|-|—|–)/i;
const INTERNAL_BROWSER_URL_RE =
  /^(?:about:|chrome:|chrome-extension:|edge:|extension:|brave:|opera:|vivaldi:|moz-extension:|file:)/i;
const NEUTRAL_TAB_TITLE_RE =
  /^(?:new tab|tab mới|start page|cài đặt|settings|extensions|tiện ích|downloads|tệp đã tải xuống|history|lịch sử|untitled)$/i;

function normalizeText(raw: string | undefined | null): string {
  return (raw || '').normalize('NFC').toLowerCase().trim();
}

export function isBrowserProcess(proc: string | undefined | null): boolean {
  return BROWSER_PROCESSES.has(normalizeAppEntry(proc || ''));
}

export function normalizeAppEntry(raw: string | undefined | null): string {
  let clean = normalizeText(raw);
  if (!clean) return '';
  clean = clean.replace(/\.exe$/i, '').trim();
  return clean;
}

export function normalizeSiteEntry(raw: string | undefined | null): string {
  let clean = normalizeText(raw);
  if (!clean) return '';
  clean = clean.replace(/^https?:\/\//, '');
  if (clean.startsWith('www.')) clean = clean.slice(4);
  if (clean.startsWith('m.')) clean = clean.slice(2);
  const cut = clean.search(/[?#]/);
  if (cut >= 0) clean = clean.slice(0, cut);
  clean = clean.replace(/\/+$/, '');
  const slash = clean.indexOf('/');
  if (slash >= 0) {
    const host = clean.slice(0, slash).replace(/:\d+$/, '');
    const pathPart = clean.slice(slash);
    return pathPart === '/' ? host : `${host}${pathPart}`;
  }
  return clean.replace(/:\d+$/, '');
}

export function parseNormalizedUrl(rawUrl: string | undefined | null): {
  host: string;
  hostAndPath: string;
} {
  let clean = normalizeText(rawUrl);
  if (!clean) return { host: '', hostAndPath: '' };
  clean = clean.replace(/^https?:\/\//, '');
  if (clean.startsWith('www.')) clean = clean.slice(4);
  if (clean.startsWith('m.')) clean = clean.slice(2);
  const cut = clean.search(/[?#]/);
  const hostAndPath = cut >= 0 ? clean.slice(0, cut) : clean;
  const slash = hostAndPath.indexOf('/');
  const host = (slash >= 0 ? hostAndPath.slice(0, slash) : hostAndPath).replace(/:\d+$/, '');
  return { host, hostAndPath };
}

function hostMatches(host: string, domain: string): boolean {
  return Boolean(host) && (host === domain || host.endsWith(`.${domain}`));
}

function pathMatches(hostAndPath: string, pattern: string): boolean {
  return Boolean(hostAndPath) && (hostAndPath.startsWith(pattern) || hostAndPath.includes(`.${pattern}`));
}

function siteEntryMatchesUrl(entry: string, host: string, hostAndPath: string): boolean {
  const norm = normalizeSiteEntry(entry);
  if (!norm) return false;
  if (norm.includes('/')) {
    return pathMatches(hostAndPath, norm);
  }
  return hostMatches(host, norm);
}

export function parseDistractionKeywords(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.normalize('NFC').trim().toLowerCase())
    .filter((s) => s.length >= 2)
    .slice(0, 30);
}

export interface WindowGuardConfig {
  mode: WindowGuardMode;
  allowedApps?: ReadonlyArray<string>;
  allowedSites?: ReadonlyArray<string>;
  blockedSites?: ReadonlyArray<string>;
  enabledCategories?: ReadonlyArray<DistractionCategoryId>;
  allowYoutubeStudy?: boolean;
  smartYoutubeFilter?: boolean;
  customKeywords?: ReadonlyArray<string>;
  lang?: 'vi' | 'en';
}

export interface WindowGuardDecision {
  blocked: boolean;
  action: 'allow' | 'nudge' | 'hard_block';
  label: string;
  reason: string;
  matchedUrl?: string;
  category?: DistractionCategoryId;
  allowSuggestion?: { kind: 'app' | 'site'; value: string };
}

export function evaluateWindowGuard(
  info: { proc: string; title: string; url?: string },
  cfg: WindowGuardConfig
): WindowGuardDecision {
  const proc = normalizeAppEntry(info.proc);
  const displayProc = (info.proc || '').trim() || 'App';
  const title = normalizeText(info.title);
  const rawUrl = (info.url || '').trim();
  const en = cfg.lang === 'en';
  const mode: WindowGuardMode = cfg.mode || 'nudge';
  const action: 'nudge' | 'hard_block' = mode === 'nudge' ? 'nudge' : 'hard_block';
  const allowedApps = (cfg.allowedApps ?? DEFAULT_ALLOWED_APPS)
    .map((a) => normalizeAppEntry(a))
    .filter(Boolean);
  const allowedSites = (cfg.allowedSites ?? DEFAULT_ALLOWED_SITES)
    .map((s) => normalizeSiteEntry(s))
    .filter(Boolean);
  const blockedSites = (cfg.blockedSites ?? [])
    .map((s) => normalizeSiteEntry(s))
    .filter(Boolean);
  const enabledCatSet = new Set<DistractionCategoryId>(
    cfg.enabledCategories && cfg.enabledCategories.length > 0
      ? cfg.enabledCategories
      : ALL_DISTRACTION_CATEGORIES
  );
  const allowYoutubeStudy = cfg.allowYoutubeStudy !== false;
  const smartYoutubeFilter = cfg.smartYoutubeFilter !== false;
  const customKws = (cfg.customKeywords ?? []).map((k) => normalizeText(k)).filter((k) => k.length >= 2);

  if (SYSTEM_SAFE_PROCESSES.has(proc) || title.startsWith('lockin')) {
    return { blocked: false, action: 'allow', label: '', reason: '' };
  }

  const browser = isBrowserProcess(proc);
  const { host, hostAndPath } = parseNormalizedUrl(rawUrl);

  if (browser) {
    if (INTERNAL_BROWSER_URL_RE.test(rawUrl)) {
      return { blocked: false, action: 'allow', label: '', reason: '' };
    }
    if (!rawUrl && NEUTRAL_TAB_TITLE_RE.test(title.replace(/\s*-\s*(?:google chrome|microsoft edge|brave|cốc cốc|mozilla firefox).*$/i, '').trim())) {
      return { blocked: false, action: 'allow', label: '', reason: '' };
    }

    const isShortsOrReels =
      pathMatches(hostAndPath, 'youtube.com/shorts') ||
      pathMatches(hostAndPath, 'youtu.be/shorts') ||
      pathMatches(hostAndPath, 'facebook.com/reel') ||
      pathMatches(hostAndPath, 'instagram.com/reel');

    if (isShortsOrReels && enabledCatSet.has('short_video')) {
      const explicitAllowed = allowedSites.some((s) => s.includes('/') && pathMatches(hostAndPath, s));
      if (!explicitAllowed) {
        const label = pathMatches(hostAndPath, 'facebook.com/reel')
          ? 'Facebook Reels'
          : pathMatches(hostAndPath, 'instagram.com/reel')
            ? 'Instagram Reels'
            : 'YouTube Shorts';
        return {
          blocked: true,
          action,
          label,
          matchedUrl: hostAndPath || host,
          category: 'short_video',
          reason: en ? `${label} is blocked during Focus` : `${label} đang bị chặn khi Focus`,
          allowSuggestion: { kind: 'site', value: hostAndPath.split('?')[0] },
        };
      }
    }

    if (host && blockedSites.some((entry) => siteEntryMatchesUrl(entry, host, hostAndPath))) {
      return {
        blocked: true,
        action,
        label: host,
        matchedUrl: hostAndPath || host,
        reason: en ? `${host} is in your blocked sites` : `${host} nằm trong danh sách web bị chặn`,
        allowSuggestion: { kind: 'site', value: host },
      };
    }

    const isYtWatch =
      (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be')) &&
      !pathMatches(hostAndPath, 'youtube.com/shorts') &&
      !pathMatches(hostAndPath, 'youtu.be/shorts');
    if (isYtWatch && allowYoutubeStudy && smartYoutubeFilter && classifyYoutubeTitle(title) === 'block') {
      const explicitYtAllowed = allowedSites.some((s) => s.includes('/') && pathMatches(hostAndPath, s));
      if (!explicitYtAllowed) {
        return {
          blocked: true,
          action,
          label: 'YouTube Entertainment',
          matchedUrl: hostAndPath || host,
          category: 'entertainment',
          reason: en
            ? 'Entertainment video detected on YouTube'
            : 'Phát hiện video giải trí trên YouTube',
          allowSuggestion: { kind: 'site', value: hostAndPath.split('?')[0] || 'youtube.com' },
        };
      }
    }

    if (mode === 'strict_allowlist') {
      if (host) {
        const isYtStudy =
          allowYoutubeStudy &&
          (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be') || hostMatches(host, 'music.youtube.com'));
        const matchedSite = allowedSites.some((entry) => siteEntryMatchesUrl(entry, host, hostAndPath));
        if (matchedSite || isYtStudy) {
          // Even in allowlist, custom keywords override if explicitly added by user
          const kwHit = customKws.find((kw) => `${title} ${hostAndPath}`.includes(kw));
          if (kwHit) {
            return {
              blocked: true,
              action,
              label: kwHit,
              reason: en ? `Matched blocked keyword "${kwHit}"` : `Khớp từ khóa chặn "${kwHit}"`,
              allowSuggestion: { kind: 'site', value: host },
            };
          }
          return { blocked: false, action: 'allow', label: '', reason: '' };
        }
        return {
          blocked: true,
          action,
          label: host,
          matchedUrl: hostAndPath || host,
          reason: en
            ? `${host} is not in your allowed websites`
            : `${host} không nằm trong danh sách web cho phép`,
          allowSuggestion: { kind: 'site', value: host },
        };
      }

      // Empty browser URL fallback: check distraction rules + custom keywords, allow neutral/allowed title
      for (const kw of customKws) {
        if (title.includes(kw)) {
          return {
            blocked: true,
            action,
            label: kw,
            reason: en ? `Matched blocked keyword "${kw}"` : `Khớp từ khóa chặn "${kw}"`,
          };
        }
      }
      if (X_TITLE_REGEX.test(title) && enabledCatSet.has('social')) {
        return {
          blocked: true,
          action,
          label: 'X (Twitter)',
          category: 'social',
          reason: en ? 'X (Twitter) is blocked during Focus' : 'X (Twitter) không nằm trong danh sách cho phép',
          allowSuggestion: { kind: 'site', value: 'x.com' },
        };
      }
      for (const rule of DEFAULT_DISTRACTION_RULES) {
        if (!enabledCatSet.has(rule.category)) continue;
        if (title.includes(rule.pattern)) {
          return {
            blocked: true,
            action,
            label: rule.label,
            category: rule.category,
            reason: en
              ? `${rule.label} is not in your allowed websites`
              : `${rule.label} không nằm trong danh sách web cho phép`,
          };
        }
      }
      return { blocked: false, action: 'allow', label: '', reason: '' };
    }

    // nudge or strict_blocklist for browser
    const explicitlyAllowed =
      allowedSites.some((entry) => siteEntryMatchesUrl(entry, host, hostAndPath)) ||
      (allowYoutubeStudy &&
        (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be') || hostMatches(host, 'music.youtube.com')));
    if (explicitlyAllowed) {
      const kwHit = customKws.find((kw) => `${title} ${hostAndPath}`.includes(kw));
      if (!kwHit) {
        return { blocked: false, action: 'allow', label: '', reason: '' };
      }
    }

    for (const rule of URL_DISTRACTION_RULES) {
      if (!enabledCatSet.has(rule.category)) continue;
      if (rule.type === 'path' ? pathMatches(hostAndPath, rule.pattern) : hostMatches(host, rule.pattern)) {
        return {
          blocked: true,
          action,
          label: rule.label,
          matchedUrl: hostAndPath || host,
          category: rule.category,
          reason: en ? `${rule.label} is blocked during Focus` : `${rule.label} đang bị chặn khi Focus`,
          allowSuggestion: host ? { kind: 'site', value: host } : undefined,
        };
      }
    }
    const fullBrowserSearch = `${proc} ${title} ${hostAndPath}`.trim();
    for (const kw of customKws) {
      if (fullBrowserSearch.includes(kw)) {
        return {
          blocked: true,
          action,
          label: kw,
          matchedUrl: hostAndPath || host || undefined,
          reason: en ? `Matched blocked keyword "${kw}"` : `Khớp từ khóa chặn "${kw}"`,
          allowSuggestion: host ? { kind: 'site', value: host } : undefined,
        };
      }
    }
    if (X_TITLE_REGEX.test(title) && enabledCatSet.has('social')) {
      return {
        blocked: true,
        action,
        label: 'X (Twitter)',
        category: 'social',
        reason: en ? 'X (Twitter) is blocked during Focus' : 'X (Twitter) đang bị chặn khi Focus',
        allowSuggestion: { kind: 'site', value: 'x.com' },
      };
    }
    for (const rule of DEFAULT_DISTRACTION_RULES) {
      if (!enabledCatSet.has(rule.category)) continue;
      if (title.includes(rule.pattern)) {
        return {
          blocked: true,
          action,
          label: rule.label,
          matchedUrl: hostAndPath || host || undefined,
          category: rule.category,
          reason: en ? `${rule.label} is blocked during Focus` : `${rule.label} đang bị chặn khi Focus`,
          allowSuggestion: host ? { kind: 'site', value: host } : undefined,
        };
      }
    }
    return { blocked: false, action: 'allow', label: '', reason: '' };
  }

  // Non-browser desktop app
  const isAllowedDesktopApp =
    allowedApps.includes(proc) ||
    allowedApps.some((a) => a.length >= 3 && (proc.includes(a) || title.includes(a)));

  if (mode === 'strict_allowlist') {
    if (!isAllowedDesktopApp && proc) {
      return {
        blocked: true,
        action,
        label: displayProc,
        reason: en
          ? `App "${displayProc}" is not in your allowed apps`
          : `Ứng dụng "${displayProc}" không nằm trong danh sách cho phép`,
        allowSuggestion: { kind: 'app', value: proc },
      };
    }
    return { blocked: false, action: 'allow', label: '', reason: '' };
  }

  if (isAllowedDesktopApp) {
    return { blocked: false, action: 'allow', label: '', reason: '' };
  }

  const combined = `${proc} ${title}`.trim();
  for (const kw of customKws) {
    if (combined.includes(kw)) {
      return {
        blocked: true,
        action,
        label: kw,
        reason: en ? `Matched blocked keyword "${kw}"` : `Khớp từ khóa chặn "${kw}"`,
        allowSuggestion: proc ? { kind: 'app', value: proc } : undefined,
      };
    }
  }
  for (const rule of DEFAULT_DISTRACTION_RULES) {
    if (!enabledCatSet.has(rule.category)) continue;
    if (combined.includes(rule.pattern)) {
      return {
        blocked: true,
        action,
        label: rule.label,
        category: rule.category,
        reason: en ? `${rule.label} is blocked during Focus` : `${rule.label} đang bị chặn khi Focus`,
        allowSuggestion: proc ? { kind: 'app', value: proc } : undefined,
      };
    }
  }
  return { blocked: false, action: 'allow', label: '', reason: '' };
}

export function matchDistractingWindow(
  procName: string,
  windowTitle: string,
  customKeywords: ReadonlyArray<string> = [],
  windowUrl = ''
): DistractionMatch {
  const proc = normalizeText(procName);
  const title = normalizeText(windowTitle);
  const { host, hostAndPath } = parseNormalizedUrl(windowUrl);
  const combined = `${proc} ${title}`.trim();
  if (!combined && !hostAndPath) return { matched: false, label: '' };

  if (proc === 'lockin' || title.startsWith('lockin')) {
    return { matched: false, label: '' };
  }

  if (DESKTOP_STUDY_PROCESSES.has(proc)) {
    return { matched: false, label: '' };
  }

  for (const safeHost of SAFE_STUDY_HOSTS) {
    if (hostMatches(host, safeHost)) {
      return { matched: false, label: '' };
    }
  }

  for (const rule of URL_DISTRACTION_RULES) {
    if (rule.type === 'path' ? pathMatches(hostAndPath, rule.pattern) : hostMatches(host, rule.pattern)) {
      return { matched: true, label: rule.label };
    }
  }

  for (const safe of SAFE_STUDY_ALLOWLIST) {
    if (combined.includes(safe)) {
      return { matched: false, label: '' };
    }
  }

  const fullSearch = `${combined} ${hostAndPath}`.trim();
  for (const kw of customKeywords) {
    const clean = kw.normalize('NFC').trim().toLowerCase();
    if (clean.length >= 2 && fullSearch.includes(clean)) {
      return { matched: true, label: kw.trim() };
    }
  }

  if (X_TITLE_REGEX.test(title)) {
    return { matched: true, label: 'X (Twitter)' };
  }

  for (const rule of DEFAULT_DISTRACTION_RULES) {
    if (combined.includes(rule.pattern)) {
      return { matched: true, label: rule.label };
    }
  }

  return { matched: false, label: '' };
}
