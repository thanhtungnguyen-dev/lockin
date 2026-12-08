import { addDays, parseDateKey } from './time';
import type { AppLanguage, FocusSession, ReviewLogDay } from '../types';

export interface HeatmapCell {
  dateKey: string;
  focusSec: number;
  reviews: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface StudyHeatmapSummary {
  cells: HeatmapCell[];
  weeks: number;
  activeDays: number;
  longestStreak: number;
  totalFocusSec: number;
}

export function buildStudyHeatmap(
  dailyFocusSec: Record<string, number> | undefined,
  reviewLog: Record<string, ReviewLogDay> | undefined,
  todayKey: string,
  weeks = 26
): StudyHeatmapSummary {
  const safeWeeks = Math.max(4, Math.min(52, Math.round(weeks)));
  const todayParsed = parseDateKey(todayKey);
  const dt = new Date(Date.UTC(todayParsed.year, todayParsed.month - 1, todayParsed.day));
  // JS getUTCDay: 0=Sun..6=Sat -> map to Mon=0..Sun=6
  const dow = (dt.getUTCDay() + 6) % 7;
  const endOfWeek = addDays(todayKey, 6 - dow);
  const totalDays = safeWeeks * 7;
  const startKey = addDays(endOfWeek, -(totalDays - 1));

  const cells: HeatmapCell[] = [];
  let activeDays = 0;
  let longestStreak = 0;
  let currentStreak = 0;
  let totalFocusSec = 0;

  for (let i = 0; i < totalDays; i += 1) {
    const key = addDays(startKey, i);
    const isFuture = key > todayKey;
    const focusSec = !isFuture ? Math.max(0, Number(dailyFocusSec?.[key]) || 0) : 0;
    const rev = !isFuture ? reviewLog?.[key] : undefined;
    const reviews = rev ? (rev.remember || 0) + (rev.easy || 0) + (rev.forget || 0) : 0;

    totalFocusSec += focusSec;
    const score = focusSec / 60 + reviews * 3;
    const level: HeatmapCell['level'] =
      score <= 0 ? 0 : score < 25 ? 1 : score < 60 ? 2 : score < 120 ? 3 : 4;

    if (!isFuture) {
      if (level > 0) {
        activeDays += 1;
        currentStreak += 1;
        if (currentStreak > longestStreak) longestStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    }

    cells.push({ dateKey: key, focusSec, reviews, level });
  }

  return { cells, weeks: safeWeeks, activeDays, longestStreak, totalFocusSec };
}

export interface GoldenFocusWindow {
  windowLabel: string;
  avgQuality: number;
  improvementPct: number | null;
  sessionCount: number;
  insightText: string;
}

const BUCKET_RANGES: Array<{ id: string; startHour: number; endHour: number; labelVi: string; labelEn: string }> = [
  { id: 'morning', startHour: 5, endHour: 12, labelVi: '06:00–12:00 (Buổi sáng)', labelEn: '06:00–12:00 (Morning)' },
  { id: 'afternoon', startHour: 12, endHour: 18, labelVi: '12:00–18:00 (Buổi chiều)', labelEn: '12:00–18:00 (Afternoon)' },
  { id: 'evening', startHour: 18, endHour: 22, labelVi: '18:00–22:00 (Buổi tối)', labelEn: '18:00–22:00 (Evening)' },
  { id: 'night', startHour: 22, endHour: 29, labelVi: '22:00–02:00 (Đêm khuya)', labelEn: '22:00–02:00 (Late night)' },
];

export function computeGoldenFocusHours(
  sessions: ReadonlyArray<FocusSession> | undefined,
  lang: AppLanguage
): GoldenFocusWindow | null {
  if (!sessions || sessions.length === 0) return null;

  const stats = new Map<string, { qSum: number; count: number }>();
  let globalQSum = 0;
  let globalCount = 0;

  for (const s of sessions) {
    if (s.phase !== 'focus' || s.status !== 'done') continue;
    const q = s.quality?.score;
    const hour = new Date(s.startedAt).getHours();
    const normHour = hour < 5 ? hour + 24 : hour;
    const bucket = BUCKET_RANGES.find((b) => normHour >= b.startHour && normHour < b.endHour);
    if (!bucket) continue;

    const score = typeof q === 'number' && Number.isFinite(q) ? q : 80;
    const cur = stats.get(bucket.id) ?? { qSum: 0, count: 0 };
    cur.qSum += score;
    cur.count += 1;
    stats.set(bucket.id, cur);

    globalQSum += score;
    globalCount += 1;
  }

  if (globalCount < 2) return null;

  let bestId = '';
  let bestAvg = -1;
  let bestCount = 0;
  for (const [id, st] of stats.entries()) {
    if (st.count === 0) continue;
    const avg = st.qSum / st.count;
    if (avg > bestAvg || (avg === bestAvg && st.count > bestCount)) {
      bestAvg = avg;
      bestId = id;
      bestCount = st.count;
    }
  }

  const bucket = BUCKET_RANGES.find((b) => b.id === bestId);
  if (!bucket) return null;

  const otherQSum = globalQSum - bestAvg * bestCount;
  const otherCount = globalCount - bestCount;
  const otherAvg = otherCount > 0 ? otherQSum / otherCount : null;
  const improvementPct =
    otherAvg && otherAvg > 0 ? Math.round(((bestAvg - otherAvg) / otherAvg) * 100) : null;

  const avgRounded = Math.round(bestAvg);
  const label = lang === 'en' ? bucket.labelEn : bucket.labelVi;
  const insightText =
    lang === 'en'
      ? `Golden focus window: ${label} (${avgRounded}% quality across ${bestCount} sessions${
          improvementPct && improvementPct > 0 ? `, +${improvementPct}% sharper than other hours` : ''
        }).`
      : `Khung giờ vàng của bạn: ${label} (chất lượng ${avgRounded}% qua ${bestCount} phiên${
          improvementPct && improvementPct > 0 ? `, hiệu quả hơn ${improvementPct}% so với giờ khác` : ''
        }).`;

  return {
    windowLabel: label,
    avgQuality: avgRounded,
    improvementPct,
    sessionCount: bestCount,
    insightText,
  };
}
