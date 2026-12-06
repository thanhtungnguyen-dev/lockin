import { normalizeLeisure } from './leisure';
import { readRewards } from './collection';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../store';
import { normalizeLearningState, type LearningState } from './learning-host';
import { normalizeReviewCap } from './review-cap';
import { isPlanStatus } from './plan';
import { isValidPriority } from './priority';
import type {
  AppLanguage,
  AppState,
  Card,
  CardHistoryEntry,
  ColumnId,
  FocusSession,
  ImportableState,
  PlanItem,
  ReviewLogDay,
  ReviewResult,
  Settings,
} from '../types';

export interface BackupEnvelope {
  version: 2;
  exportedAt: string;
  app: 'lockin' | 'OnTap' | 'ontap';
  state: AppState;
}

export type BackupValidationError = 'invalid_json' | 'invalid_schema';

export type BackupParseResult =
  | { ok: true; state: ImportableState }
  | { ok: false; error: BackupValidationError };

const VALID_COLUMNS = new Set<ColumnId>([
  'backlog',
  'today',
  'r1',
  'r3',
  'r7',
  'r14',
  'r30',
  'done',
]);

const VALID_RESULTS = new Set<ReviewResult>(['remember', 'forget', 'easy', 'move']);
const VALID_PHASES = new Set<FocusSession['phase']>(['focus', 'break']);
const VALID_STATUSES = new Set<FocusSession['status']>([
  'active',
  'paused',
  'break-offer',
  'done',
  'cancelled',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidColumnId(value: unknown): value is ColumnId {
  return typeof value === 'string' && VALID_COLUMNS.has(value as ColumnId);
}

function isValidReviewResult(value: unknown): value is ReviewResult {
  return typeof value === 'string' && VALID_RESULTS.has(value as ReviewResult);
}

function isValidHistoryEntry(value: unknown): value is CardHistoryEntry {
  if (!isRecord(value)) return false;
  return typeof value.date === 'string' && isValidReviewResult(value.result);
}

function isValidCard(value: unknown): value is Card {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.trim().length === 0) return false;
  if (typeof value.title !== 'string') return false;
  if (value.note !== undefined && typeof value.note !== 'string') return false;
  if (value.tag !== undefined && typeof value.tag !== 'string') return false;
  if (
    value.priority !== undefined &&
    value.priority !== 'top' &&
    value.priority !== 'high' &&
    value.priority !== 'low'
  ) {
    return false;
  }
  if (!isValidColumnId(value.column)) return false;
  if (typeof value.stage !== 'number' || !Number.isFinite(value.stage)) return false;
  if (value.dueAt !== undefined && typeof value.dueAt !== 'string') return false;
  if (value.cameFrom !== undefined && !isValidColumnId(value.cameFrom)) return false;
  if (value.isReview !== undefined && typeof value.isReview !== 'boolean') return false;
  if (typeof value.createdAt !== 'string') return false;
  if (!Array.isArray(value.history) || !value.history.every(isValidHistoryEntry)) return false;
  return true;
}

function isValidPlanItem(value: unknown): value is PlanItem {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.trim().length === 0) return false;
  if (typeof value.title !== 'string') return false;
  if (typeof value.number !== 'number' || !Number.isFinite(value.number)) return false;
  if (!isPlanStatus(value.status)) return false;
  if (typeof value.createdAt !== 'string') return false;
  for (const key of ['note', 'tag', 'doneAt'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'string') return false;
  }
  if (value.priority !== undefined && !isValidPriority(value.priority)) return false;
  if (value.estimate !== undefined && !isFiniteNonNeg(value.estimate)) return false;
  if (value.focusedSec !== undefined && !isFiniteNonNeg(value.focusedSec)) return false;
  if (value.checklist !== undefined) {
    if (!Array.isArray(value.checklist)) return false;
    for (const c of value.checklist) {
      if (!isRecord(c) || typeof c.id !== 'string' || typeof c.text !== 'string' || typeof c.done !== 'boolean') {
        return false;
      }
    }
  }
  return true;
}

function isValidFocusSession(value: unknown): value is FocusSession {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.trim().length === 0) return false;
  if (typeof value.phase !== 'string' || !VALID_PHASES.has(value.phase as FocusSession['phase'])) {
    return false;
  }
  if (
    typeof value.status !== 'string' ||
    !VALID_STATUSES.has(value.status as FocusSession['status'])
  ) {
    return false;
  }
  if (!isFiniteNonNeg(value.focusMinutes)) return false;
  if (!isFiniteNonNeg(value.breakMinutes)) return false;
  if (typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt)) return false;
  if (typeof value.endsAt !== 'number' || !Number.isFinite(value.endsAt)) return false;
  if (value.remainingMs !== undefined && !isFiniteNonNeg(value.remainingMs)) return false;
  if (value.taskId !== undefined && typeof value.taskId !== 'string') return false;
  if (!isFiniteNonNeg(value.creditedSec)) return false;
  if (value.emergencyExits !== undefined && !isFiniteNonNeg(value.emergencyExits)) return false;
  if (value.completedFocusDay !== undefined && typeof value.completedFocusDay !== 'string') {
    return false;
  }
  return true;
}

function isValidReviewLogDay(value: unknown): value is ReviewLogDay {
  if (!isRecord(value)) return false;
  return (
    isFiniteNonNeg(value.remember) &&
    isFiniteNonNeg(value.forget) &&
    isFiniteNonNeg(value.easy)
  );
}

function validateAndMergeSettings(raw: unknown): Settings | null {
  if (!isRecord(raw)) return null;
  if (raw.language !== undefined && raw.language !== 'vi' && raw.language !== 'en') return null;
  if (raw.volume !== undefined && (typeof raw.volume !== 'number' || !Number.isFinite(raw.volume))) {
    return null;
  }
  if (raw.tz !== undefined) {
    if (!isRecord(raw.tz)) return null;
    if (raw.tz.mode !== 'auto' && raw.tz.mode !== 'fixed') return null;
    if (
      raw.tz.mode === 'fixed' &&
      (typeof raw.tz.offsetMinutes !== 'number' || !Number.isFinite(raw.tz.offsetMinutes))
    ) {
      return null;
    }
  }
  const lang: AppLanguage = raw.language === 'en' ? 'en' : 'vi';
  const defaults = createDefaultSettings(lang);
  const merged = mergeSettingsWithDefaults(defaults, raw as Partial<Settings>, { migrateEffects: true });
  const resolvedTheme =
    merged.themeMode === 'dark' || merged.themeMode === 'auto' ? merged.themeMode : 'light';
  return {
    ...merged,
    dailyReviewCap: normalizeReviewCap(merged.dailyReviewCap),
    theme: resolvedTheme,
    themeMode: resolvedTheme,
    language: lang,
    volume:
      typeof raw.volume === 'number'
        ? Math.max(0, Math.min(1, raw.volume))
        : defaults.volume,
  };
}

export function exportBackupJson(state: AppState): string {
  const envelope: BackupEnvelope = {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'lockin',
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

export function downloadBackupFile(state: AppState, todayKey: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const json = exportBackupJson(state);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lockin-backup-${todayKey}.json`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isSupportedBackupApp(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === 'lockin' || normalized === 'ontap';
}

export function parseAndValidateBackup(raw: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'invalid_schema' };
  }

  let candidate: unknown;
  if ('state' in parsed) {
    if (parsed.version !== 2 || !isSupportedBackupApp(parsed.app) || !isRecord(parsed.state)) {
      return { ok: false, error: 'invalid_schema' };
    }
    candidate = parsed.state;
  } else {
    candidate = parsed;
  }

  if (!isRecord(candidate)) {
    return { ok: false, error: 'invalid_schema' };
  }

  // Validate cards
  if (!Array.isArray(candidate.cards) || !candidate.cards.every(isValidCard)) {
    return { ok: false, error: 'invalid_schema' };
  }

  // Validate settings
  const settings = validateAndMergeSettings(candidate.settings);
  if (!settings) {
    return { ok: false, error: 'invalid_schema' };
  }

  // Validate focus
  if (!isRecord(candidate.focus)) {
    return { ok: false, error: 'invalid_schema' };
  }
  const rawFocus = candidate.focus;
  if (
    !Array.isArray(rawFocus.sessions) ||
    !rawFocus.sessions.every(isValidFocusSession) ||
    !isRecord(rawFocus.daily) ||
    typeof rawFocus.goalMinutes !== 'number' ||
    !Number.isFinite(rawFocus.goalMinutes) ||
    rawFocus.goalMinutes <= 0
  ) {
    return { ok: false, error: 'invalid_schema' };
  }

  const daily: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawFocus.daily)) {
    if (!isFiniteNonNeg(v)) return { ok: false, error: 'invalid_schema' };
    daily[k] = v;
  }

  let dailyQuality: Record<string, { scoreSum: number; count: number }> | undefined;
  if (rawFocus.dailyQuality !== undefined) {
    if (!isRecord(rawFocus.dailyQuality)) return { ok: false, error: 'invalid_schema' };
    dailyQuality = {};
    for (const [k, v] of Object.entries(rawFocus.dailyQuality)) {
      if (!isRecord(v) || !isFiniteNonNeg(v.scoreSum) || !isFiniteNonNeg(v.count)) {
        return { ok: false, error: 'invalid_schema' };
      }
      dailyQuality[k] = { scoreSum: v.scoreSum, count: v.count };
    }
  }

  // Validate stats
  if (!isRecord(candidate.stats)) {
    return { ok: false, error: 'invalid_schema' };
  }
  const rawStats = candidate.stats;
  if (!isRecord(rawStats.reviewLog) || !isRecord(rawStats.notified)) {
    return { ok: false, error: 'invalid_schema' };
  }
  if (
    rawStats.celebratedAllDone !== undefined &&
    typeof rawStats.celebratedAllDone !== 'string'
  ) {
    return { ok: false, error: 'invalid_schema' };
  }
  if (rawStats.celebratedGoal !== undefined && typeof rawStats.celebratedGoal !== 'string') {
    return { ok: false, error: 'invalid_schema' };
  }

  const reviewLog: Record<string, ReviewLogDay> = {};
  for (const [k, v] of Object.entries(rawStats.reviewLog)) {
    if (!isValidReviewLogDay(v)) return { ok: false, error: 'invalid_schema' };
    reviewLog[k] = { remember: v.remember, forget: v.forget, easy: v.easy };
  }

  const notified: Record<string, true> = {};
  for (const [k, v] of Object.entries(rawStats.notified)) {
    if (v !== true) return { ok: false, error: 'invalid_schema' };
    notified[k] = true;
  }

  // Plan board (optional: older backups have none → current plan is kept on import)
  let plan: AppState['plan'] | undefined;
  if (candidate.plan !== undefined) {
    if (
      !isRecord(candidate.plan) ||
      !Array.isArray(candidate.plan.items) ||
      !candidate.plan.items.every(isValidPlanItem)
    ) {
      return { ok: false, error: 'invalid_schema' };
    }
    const items = candidate.plan.items as PlanItem[];
    const maxNum = items.reduce((m, i) => Math.max(m, i.number), 0);
    const rawNext = candidate.plan.nextNumber;
    plan = {
      items,
      nextNumber: Math.max(typeof rawNext === 'number' && Number.isFinite(rawNext) ? rawNext : 1, maxNum + 1),
    };
  }

  let learning: LearningState | undefined;
  if (candidate.learning !== undefined) {
    if (!isRecord(candidate.learning)) {
      return { ok: false, error: 'invalid_schema' };
    }
    learning = normalizeLearningState(candidate.learning);
  }

  const validatedState: ImportableState = {
    rewards: readRewards(candidate.rewards),
    ...(candidate.leisure !== undefined ? { leisure: normalizeLeisure(candidate.leisure) } : {}),
    ...(plan ? { plan } : {}),
    ...(learning ? { learning } : {}),
    cards: candidate.cards,
    settings,
    focus: {
      sessions: rawFocus.sessions,
      daily,
      goalMinutes: Math.max(15, Math.min(720, Math.round(rawFocus.goalMinutes))),
      ...(dailyQuality !== undefined ? { dailyQuality } : {}),
    },
    stats: {
      reviewLog,
      celebratedAllDone: rawStats.celebratedAllDone as string | undefined,
      celebratedGoal: rawStats.celebratedGoal as string | undefined,
      notified,
    },
  };

  return { ok: true, state: validatedState };
}

export interface BulkCardDraft {
  title: string;
  note?: string;
  tag?: string;
}

const BULLET_PREFIX_RE = /^(?:[-*•]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/;
const HEADER_COL0_RE = /^(?:title|front|question|term|card|tiêu đề|câu hỏi|mặt trước)$/i;
const HEADER_COL1_RE = /^(?:note|back|answer|definition|detail|ghi chú|đáp án|mặt sau)$/i;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function buildDraft(titleRaw: string, noteRaw?: string, tagRaw?: string): BulkCardDraft | null {
  const title = titleRaw.trim();
  if (!title) return null;
  const note = noteRaw?.trim() || undefined;
  const tag = tagRaw?.trim() || undefined;
  return {
    title,
    ...(note ? { note } : {}),
    ...(tag ? { tag } : {}),
  };
}

/**
 * Parses bulk card imports from CSV (`title,note,tag` with quoted commas),
 * TSV (`front\tback[\ttag]`), Markdown bullets (`- Q :: A`, `- Q — A`, `- Title`),
 * or plain newline-separated titles.
 */
export function parseBulkCardsImport(rawText: string): BulkCardDraft[] {
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  const results: BulkCardDraft[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Markdown bullet or numbered list item
    if (BULLET_PREFIX_RE.test(line)) {
      const body = line.replace(BULLET_PREFIX_RE, '').trim();
      if (!body) continue;

      const colonIdx = body.indexOf('::');
      if (colonIdx !== -1) {
        const draft = buildDraft(body.slice(0, colonIdx), body.slice(colonIdx + 2));
        if (draft) results.push(draft);
        continue;
      }

      const dashMatch = body.match(/\s+[—–]\s+/);
      if (dashMatch && dashMatch.index !== undefined) {
        const draft = buildDraft(
          body.slice(0, dashMatch.index),
          body.slice(dashMatch.index + dashMatch[0].length)
        );
        if (draft) results.push(draft);
        continue;
      }

      const draft = buildDraft(body);
      if (draft) results.push(draft);
      continue;
    }

    // 2. TSV (tab-separated)
    if (line.includes('\t')) {
      const cols = line.split('\t').map((c) => c.trim());
      if (i === 0 && HEADER_COL0_RE.test(cols[0] ?? '') && HEADER_COL1_RE.test(cols[1] ?? '')) {
        continue;
      }
      const draft = buildDraft(cols[0] ?? '', cols[1], cols[2]);
      if (draft) results.push(draft);
      continue;
    }

    // 3. CSV (comma-separated, supporting quoted commas & escaped quotes)
    if (line.includes(',')) {
      const cols = parseCsvLine(line);
      if (i === 0 && HEADER_COL0_RE.test(cols[0] ?? '') && HEADER_COL1_RE.test(cols[1] ?? '')) {
        continue;
      }
      const draft = buildDraft(cols[0] ?? '', cols[1], cols[2]);
      if (draft) results.push(draft);
      continue;
    }

    // 4. Plain single-title line
    const draft = buildDraft(line);
    if (draft) results.push(draft);
  }

  return results;
}
