import type { WindowGuardMode } from '../types';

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
  { pattern: '#shorts', label: 'YouTube Shorts' },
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
  allowYoutubeStudy?: boolean;
  customKeywords?: ReadonlyArray<string>;
  lang?: 'vi' | 'en';
}

export interface WindowGuardDecision {
  blocked: boolean;
  action: 'allow' | 'nudge' | 'hard_block';
  label: string;
  reason: string;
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
  const allowYoutubeStudy = cfg.allowYoutubeStudy !== false;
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

    if (isShortsOrReels) {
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
          reason: en ? `${label} is blocked during Focus` : `${label} đang bị chặn khi Focus`,
          allowSuggestion: { kind: 'site', value: hostAndPath.split('?')[0] },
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
      if (X_TITLE_REGEX.test(title)) {
        return {
          blocked: true,
          action,
          label: 'X (Twitter)',
          reason: en ? 'X (Twitter) is blocked during Focus' : 'X (Twitter) không nằm trong danh sách cho phép',
          allowSuggestion: { kind: 'site', value: 'x.com' },
        };
      }
      for (const rule of DEFAULT_DISTRACTION_RULES) {
        if (title.includes(rule.pattern)) {
          return {
            blocked: true,
            action,
            label: rule.label,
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
      if (rule.type === 'path' ? pathMatches(hostAndPath, rule.pattern) : hostMatches(host, rule.pattern)) {
        return {
          blocked: true,
          action,
          label: rule.label,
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
          reason: en ? `Matched blocked keyword "${kw}"` : `Khớp từ khóa chặn "${kw}"`,
          allowSuggestion: host ? { kind: 'site', value: host } : undefined,
        };
      }
    }
    if (X_TITLE_REGEX.test(title)) {
      return {
        blocked: true,
        action,
        label: 'X (Twitter)',
        reason: en ? 'X (Twitter) is blocked during Focus' : 'X (Twitter) đang bị chặn khi Focus',
        allowSuggestion: { kind: 'site', value: 'x.com' },
      };
    }
    for (const rule of DEFAULT_DISTRACTION_RULES) {
      if (title.includes(rule.pattern)) {
        return {
          blocked: true,
          action,
          label: rule.label,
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
    if (combined.includes(rule.pattern)) {
      return {
        blocked: true,
        action,
        label: rule.label,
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
