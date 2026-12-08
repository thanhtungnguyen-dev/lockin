export interface DistractionMatch {
  matched: boolean;
  label: string;
}

export const DEFAULT_DISTRACTION_RULES: ReadonlyArray<{ pattern: string; label: string }> = [
  { pattern: 'tiktok', label: 'TikTok' },
  { pattern: 'facebook', label: 'Facebook' },
  { pattern: 'instagram', label: 'Instagram' },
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

export function parseDistractionKeywords(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2)
    .slice(0, 30);
}

export function matchDistractingWindow(
  procName: string,
  windowTitle: string,
  customKeywords: ReadonlyArray<string> = []
): DistractionMatch {
  const proc = (procName || '').toLowerCase().trim();
  const title = (windowTitle || '').toLowerCase().trim();
  const combined = `${proc} ${title}`.trim();
  if (!combined) return { matched: false, label: '' };

  if (proc === 'lockin' || title.startsWith('lockin')) {
    return { matched: false, label: '' };
  }

  for (const safe of SAFE_STUDY_ALLOWLIST) {
    if (combined.includes(safe)) {
      return { matched: false, label: '' };
    }
  }

  for (const kw of customKeywords) {
    const clean = kw.trim().toLowerCase();
    if (clean.length >= 2 && combined.includes(clean)) {
      return { matched: true, label: kw.trim() };
    }
  }

  for (const rule of DEFAULT_DISTRACTION_RULES) {
    if (combined.includes(rule.pattern)) {
      return { matched: true, label: rule.label };
    }
  }

  return { matched: false, label: '' };
}
