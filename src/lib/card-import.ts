/**
 * Pure parser for bulk flashcard imports from Quizlet, CSV, TSV, and Markdown.
 */

export interface ParsedImportCard {
  title: string;
  note?: string;
  tag?: string;
}

export type ImportDelimiter = 'auto' | 'tab' | 'dash' | 'colon' | 'comma';

export interface ImportParseOptions {
  delimiter?: ImportDelimiter;
  defaultTag?: string;
  existingTitles?: Set<string>;
  skipDuplicates?: boolean;
}

export interface ImportParseResult {
  cards: ParsedImportCard[];
  skippedEmpty: number;
  skippedDuplicates: number;
  format: 'csv' | 'tsv' | 'markdown' | 'delimiter';
}

const MAX_TITLE_LEN = 180;
const MAX_NOTE_LEN = 600;
const MAX_CARDS = 500;

const HEADER_TITLES = new Set([
  'term',
  'front',
  'title',
  'question',
  'word',
  'prompt',
  'thuật ngữ',
  'mặt trước',
  'câu hỏi',
  'tiêu đề',
]);

const HEADER_NOTES = new Set([
  'definition',
  'back',
  'note',
  'answer',
  'meaning',
  'định nghĩa',
  'mặt sau',
  'câu trả lời',
  'nghĩa',
  'ghi chú',
]);

function cleanField(raw: string): string {
  return raw
    .trim()
    .replace(/^\*\*(.+)\*\*$/u, '$1')
    .replace(/^__(.+)__$/u, '$1')
    .replace(/^`(.+)`$/u, '$1')
    .trim();
}

function isHeaderPair(title: string, note?: string): boolean {
  const t = title.toLowerCase();
  const n = (note ?? '').toLowerCase();
  if (!HEADER_TITLES.has(t)) return false;
  return !n || HEADER_NOTES.has(n);
}

/** RFC-4180 aware CSV parser supporting quoted commas, escaped quotes, and multiline quoted cells. */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function stripBulletPrefix(line: string): { text: string; isBullet: boolean } {
  const match = line.match(/^\s*(?:[-*+•]|\d+[.)])\s+(.+)$/u);
  if (match) return { text: match[1].trim(), isBullet: true };
  return { text: line.trim(), isBullet: false };
}

function splitByDelimiter(line: string, delimiter: ImportDelimiter): { title: string; note?: string; usedMarkdown?: boolean } {
  // Markdown pipe row: | Term | Definition |
  if (line.startsWith('|') && line.endsWith('|') && line.length > 2) {
    const cells = line
      .slice(1, -1)
      .split('|')
      .map((c) => cleanField(c));
    if (cells.length >= 2 && cells[0]) {
      return {
        title: cells[0],
        note: cells.slice(1).filter(Boolean).join(' · ') || undefined,
        usedMarkdown: true,
      };
    }
  }

  if (delimiter === 'tab' || (delimiter === 'auto' && line.includes('\t'))) {
    const idx = line.indexOf('\t');
    if (idx !== -1) {
      return {
        title: cleanField(line.slice(0, idx)),
        note: cleanField(line.slice(idx + 1)) || undefined,
      };
    }
  }

  if (delimiter === 'dash' || delimiter === 'auto') {
    const dashMatch = line.match(/^(.+?)\s+(?:—|–|-)\s+(.+)$/u);
    if (dashMatch) {
      return {
        title: cleanField(dashMatch[1]),
        note: cleanField(dashMatch[2]) || undefined,
      };
    }
  }

  if (delimiter === 'colon' || delimiter === 'auto') {
    const colonMatch = line.match(/^(.+?)\s*:\s+(.+)$/u);
    if (colonMatch) {
      return {
        title: cleanField(colonMatch[1]),
        note: cleanField(colonMatch[2]) || undefined,
      };
    }
  }

  if (delimiter === 'comma') {
    const rows = parseCsvRows(line);
    if (rows[0] && rows[0].length >= 1) {
      return {
        title: cleanField(rows[0][0] ?? ''),
        note: cleanField(rows[0].slice(1).filter(Boolean).join(' · ')) || undefined,
      };
    }
  }

  return { title: cleanField(line) };
}

function isMarkdownTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/u.test(line.trim());
}

export function parseBulkCards(rawText: string, options: ImportParseOptions = {}): ImportParseResult {
  const cleanedRaw = (rawText ?? '').replace(/^\uFEFF/, '');
  const delimiter: ImportDelimiter = options.delimiter ?? 'auto';
  const defaultTag = options.defaultTag?.trim() || undefined;
  const skipDuplicates = options.skipDuplicates !== false;
  const seen = new Set<string>(
    skipDuplicates && options.existingTitles
      ? Array.from(options.existingTitles, (t) => t.trim().toLowerCase()).filter(Boolean)
      : []
  );

  const cards: ParsedImportCard[] = [];
  let skippedEmpty = 0;
  let skippedDuplicates = 0;

  const lines = cleanedRaw.split(/\r?\n/);
  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);

  // Detect format
  const hasTabs = nonEmptyLines.some((l) => l.includes('\t'));
  const hasMarkdownSyntax = nonEmptyLines.some(
    (l) => /^\|.+\|$/.test(l) || /^\s*(?:[-*+•]|\d+[.)])\s+/.test(l)
  );
  const looksLikeCsv =
    delimiter === 'comma' ||
    (delimiter === 'auto' &&
      !hasTabs &&
      !hasMarkdownSyntax &&
      nonEmptyLines.length > 0 &&
      nonEmptyLines.every((l) => l.includes(',')) &&
      nonEmptyLines.some((l) => /^".+"|,.+,|^[^-]+,[^-]+$/.test(l)));

  let format: ImportParseResult['format'] = 'delimiter';
  if (hasTabs && (delimiter === 'auto' || delimiter === 'tab')) format = 'tsv';
  else if (looksLikeCsv) format = 'csv';
  else if (hasMarkdownSyntax) format = 'markdown';

  const pushCard = (rawTitle: string, rawNote?: string, rawTag?: string) => {
    if (cards.length >= MAX_CARDS) return;
    const title = cleanField(rawTitle).slice(0, MAX_TITLE_LEN);
    if (!title) {
      skippedEmpty++;
      return;
    }
    const note = rawNote ? cleanField(rawNote).slice(0, MAX_NOTE_LEN) : undefined;
    const norm = title.toLowerCase();
    if (skipDuplicates && seen.has(norm)) {
      skippedDuplicates++;
      return;
    }
    seen.add(norm);
    const tag = (rawTag?.trim() || defaultTag) || undefined;
    cards.push({
      title,
      ...(note ? { note } : {}),
      ...(tag ? { tag } : {}),
    });
  };

  if (format === 'csv') {
    const rows = parseCsvRows(cleanedRaw);
    rows.forEach((cols, idx) => {
      if (cols.every((c) => !c.trim())) {
        skippedEmpty++;
        return;
      }
      const title = cleanField(cols[0] ?? '');
      const note = cleanField(cols[1] ?? '');
      const tag = cleanField(cols[2] ?? '');
      if (idx === 0 && isHeaderPair(title, note)) return;
      pushCard(title, note || undefined, tag || undefined);
    });
    return { cards, skippedEmpty, skippedDuplicates, format };
  }

  let firstRowChecked = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      skippedEmpty++;
      continue;
    }
    if (isMarkdownTableSeparator(trimmed)) continue;
    // Skip markdown headings (`# Topic`)
    if (/^#{1,6}\s+/.test(trimmed)) continue;

    const { text } = stripBulletPrefix(trimmed);
    const parsed = splitByDelimiter(text, delimiter);

    if (!firstRowChecked) {
      firstRowChecked = true;
      if (isHeaderPair(parsed.title, parsed.note)) continue;
    }

    pushCard(parsed.title, parsed.note);
  }

  return { cards, skippedEmpty, skippedDuplicates, format };
}
