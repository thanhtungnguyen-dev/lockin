import type { AppState, ExamCountdown } from '../types';
import { parseDateKey } from './time';

export type ExamPaceStatus = 'done' | 'green' | 'amber' | 'red' | 'past';

export interface ExamPaceSummary {
  exam: ExamCountdown;
  daysLeft: number;
  blocksDone: number;
  blocksTarget: number;
  blocksRemaining: number;
  blocksPerDay: number;
  cardsDone: number;
  cardsTarget: number;
  cardsRemaining: number;
  cardsPerDay: number;
  status: ExamPaceStatus;
  progressPct: number;
}

function dateKeyDiffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`));
}

export function normalizeExams(raw: unknown): ExamCountdown[] {
  if (!Array.isArray(raw)) return [];
  const out: ExamCountdown[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const x = item as Partial<ExamCountdown>;
    const id = typeof x.id === 'string' && x.id.trim() ? x.id.trim() : '';
    const title = typeof x.title === 'string' ? x.title.trim().slice(0, 80) : '';
    if (!id || !title || !isValidDateKey(x.examDate) || seen.has(id)) continue;
    seen.add(id);
    const targetBlocks =
      typeof x.targetBlocks === 'number' && Number.isFinite(x.targetBlocks)
        ? Math.max(1, Math.min(200, Math.round(x.targetBlocks)))
        : 10;
    const completedBlocks =
      typeof x.completedBlocks === 'number' && Number.isFinite(x.completedBlocks)
        ? Math.max(0, Math.min(200, Math.round(x.completedBlocks)))
        : 0;
    const targetCards =
      typeof x.targetCards === 'number' && Number.isFinite(x.targetCards) && x.targetCards > 0
        ? Math.max(1, Math.min(2000, Math.round(x.targetCards)))
        : 0;
    out.push({
      id,
      title,
      examDate: x.examDate,
      ...(typeof x.subject === 'string' && x.subject.trim()
        ? { subject: x.subject.trim().slice(0, 40) }
        : {}),
      targetBlocks,
      ...(completedBlocks > 0 ? { completedBlocks } : {}),
      ...(targetCards > 0 ? { targetCards } : {}),
      createdAt: isValidDateKey(x.createdAt) ? x.createdAt : x.examDate,
    });
    if (out.length >= 20) break;
  }
  return out.sort((a, b) => a.examDate.localeCompare(b.examDate));
}

export function computeExamPace(
  exam: ExamCountdown,
  todayKey: string,
  state: Pick<AppState, 'cards' | 'focus' | 'plan'>
): ExamPaceSummary {
  const daysLeft = dateKeyDiffDays(todayKey, exam.examDate);
  const blocksTarget = Math.max(1, exam.targetBlocks ?? 10);
  const cardsTarget = Math.max(0, exam.targetCards ?? 0);

  const createdParsed = parseDateKey(exam.createdAt);
  const createdStartMs = Date.UTC(createdParsed.year, createdParsed.month - 1, createdParsed.day);

  const subjectNorm = exam.subject?.trim().toLowerCase() ?? '';
  const planTagById = new Map<string, string>();
  if (subjectNorm && state.plan?.items) {
    for (const p of state.plan.items) {
      if (p.tag) planTagById.set(p.id, p.tag.trim().toLowerCase());
    }
  }

  let autoBlocks = 0;
  for (const sess of state.focus.sessions) {
    if (sess.phase !== 'focus' || sess.status !== 'done') continue;
    if (sess.startedAt < createdStartMs) continue;
    if (subjectNorm) {
      const taskTag = sess.taskId ? planTagById.get(sess.taskId) ?? '' : '';
      if (taskTag !== subjectNorm) continue;
    }
    autoBlocks += 1;
  }
  const blocksDone = Math.min(blocksTarget, autoBlocks + (exam.completedBlocks ?? 0));
  const blocksRemaining = Math.max(0, blocksTarget - blocksDone);

  let cardsDone = 0;
  if (cardsTarget > 0) {
    for (const card of state.cards) {
      if (subjectNorm && (card.tag?.trim().toLowerCase() ?? '') !== subjectNorm) continue;
      if (card.stage >= 1 || card.column === 'done') cardsDone += 1;
    }
    cardsDone = Math.min(cardsTarget, cardsDone);
  }
  const cardsRemaining = Math.max(0, cardsTarget - cardsDone);

  const effectiveDays = Math.max(1, daysLeft);
  const blocksPerDay =
    blocksRemaining === 0
      ? 0
      : Math.ceil((blocksRemaining / effectiveDays) * 10) / 10;
  const cardsPerDay =
    cardsRemaining === 0
      ? 0
      : Math.ceil((cardsRemaining / effectiveDays) * 10) / 10;

  const totalUnits = blocksTarget + cardsTarget;
  const doneUnits = blocksDone + cardsDone;
  const progressPct = totalUnits > 0 ? Math.min(100, Math.round((doneUnits / totalUnits) * 100)) : 100;

  let status: ExamPaceStatus;
  if (progressPct >= 100) {
    status = 'done';
  } else if (daysLeft < 0) {
    status = 'past';
  } else if (blocksPerDay <= 2 && cardsPerDay <= 15) {
    status = 'green';
  } else if (blocksPerDay <= 4 && cardsPerDay <= 35) {
    status = 'amber';
  } else {
    status = 'red';
  }

  return {
    exam,
    daysLeft,
    blocksDone,
    blocksTarget,
    blocksRemaining,
    blocksPerDay,
    cardsDone,
    cardsTarget,
    cardsRemaining,
    cardsPerDay,
    status,
    progressPct,
  };
}
