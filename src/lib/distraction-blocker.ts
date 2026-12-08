export interface DistractionMatch {
  matched: boolean;
  label: string;
}

export const DEFAULT_DISTRACTION_RULES: ReadonlyArray<{ pattern: string; label: string }> = [
  { pattern: 'tiktok', label: 'TikTok' },
  { pattern: 'facebook', label: 'Facebook' },
  { pattern: 'instagram', label: 'Instagram' },
  { pattern: 'threads', label: 'Threads' },
  { pattern: 'reddit', label: 'Reddit' },
  { pattern: 'netflix', label: 'Netflix' },
  { pattern: 'twitch', label: 'Twitch' },
  { pattern: 'discord', label: 'Discord' },
  { pattern: 'steam', label: 'Steam' },
  { pattern: 'valorant', label: 'Valorant' },
  { pattern: 'league of legends', label: 'League of Legends' },
  { pattern: 'genshin', label: 'Genshin Impact' },
  { pattern: 'youtube shorts', label: 'YouTube Shorts' },
  { pattern: 'reels', label: 'Reels' },
  { pattern: 'x.com', label: 'X (Twitter)' },
  { pattern: 'twitter', label: 'Twitter' },
  { pattern: 'shopee', label: 'Shopee' },
  { pattern: 'lazada', label: 'Lazada' },
  { pattern: 'voz', label: 'Voz' },
  { pattern: 'kenh14', label: 'Kênh14' },
  { pattern: 'kênh 14', label: 'Kênh14' },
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

const URL_DISTRACTION_RULES: ReadonlyArray<{ type: 'path' | 'host'; pattern: string; label: string }> = [
  { type: 'path', pattern: 'youtube.com/shorts', label: 'YouTube Shorts' },
  { type: 'path', pattern: 'youtu.be/shorts', label: 'YouTube Shorts' },
  { type: 'path', pattern: 'facebook.com/reel', label: 'Facebook Reels' },
  { type: 'path', pattern: 'instagram.com/reel', label: 'Instagram Reels' },
  { type: 'host', pattern: 'tiktok.com', label: 'TikTok' },
  { type: 'host', pattern: 'facebook.com', label: 'Facebook' },
  { type: 'host', pattern: 'fb.com', label: 'Facebook' },
  { type: 'host', pattern: 'instagram.com', label: 'Instagram' },
  { type: 'host', pattern: 'threads.net', label: 'Threads' },
  { type: 'host', pattern: 'threads.com', label: 'Threads' },
  { type: 'host', pattern: 'x.com', label: 'X (Twitter)' },
  { type: 'host', pattern: 'twitter.com', label: 'X (Twitter)' },
  { type: 'host', pattern: 'reddit.com', label: 'Reddit' },
  { type: 'host', pattern: 'netflix.com', label: 'Netflix' },
  { type: 'host', pattern: 'twitch.tv', label: 'Twitch' },
  { type: 'host', pattern: 'shopee.vn', label: 'Shopee' },
  { type: 'host', pattern: 'shopee.com', label: 'Shopee' },
  { type: 'host', pattern: 'lazada.vn', label: 'Lazada' },
  { type: 'host', pattern: 'lazada.com', label: 'Lazada' },
  { type: 'host', pattern: 'voz.vn', label: 'Voz' },
  { type: 'host', pattern: 'kenh14.vn', label: 'Kênh14' },
];

const X_TITLE_REGEX = /(^|\s)\/\s*x(\s|$|-|—|–)/i;

function normalizeText(raw: string | undefined | null): string {
  return (raw || '').normalize('NFC').toLowerCase().trim();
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

export function parseDistractionKeywords(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.normalize('NFC').trim().toLowerCase())
    .filter((s) => s.length >= 2)
    .slice(0, 30);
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
