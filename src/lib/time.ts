export type TzSetting = { mode: 'auto' } | { mode: 'offset'; minutes: number };

export interface ZonedParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0=Sun..6=Sat
  offsetMinutes: number;
}

export interface TzOption {
  minutes: number;
  cities: string;
}

export const TZ_OPTIONS: TzOption[] = [
  { minutes: -720, cities: 'Đảo Baker' },
  { minutes: -660, cities: 'Pago Pago, Midway' },
  { minutes: -600, cities: 'Honolulu' },
  { minutes: -540, cities: 'Anchorage' },
  { minutes: -480, cities: 'Los Angeles, Vancouver' },
  { minutes: -420, cities: 'Denver, Phoenix' },
  { minutes: -360, cities: 'Chicago, Mexico City' },
  { minutes: -300, cities: 'New York, Toronto' },
  { minutes: -240, cities: 'Santiago, Halifax' },
  { minutes: -210, cities: 'Newfoundland' },
  { minutes: -180, cities: 'São Paulo, Buenos Aires' },
  { minutes: -120, cities: 'Nam Đại Tây Dương' },
  { minutes: -60, cities: 'Azores, Cabo Verde' },
  { minutes: 0, cities: 'London, Lisbon' },
  { minutes: 60, cities: 'Paris, Berlin, Rome' },
  { minutes: 120, cities: 'Athens, Cairo, Helsinki' },
  { minutes: 180, cities: 'Moscow, Riyadh, Nairobi' },
  { minutes: 210, cities: 'Tehran' },
  { minutes: 240, cities: 'Dubai, Baku' },
  { minutes: 270, cities: 'Kabul' },
  { minutes: 300, cities: 'Karachi, Tashkent' },
  { minutes: 330, cities: 'Ấn Độ (Mumbai, Delhi)' },
  { minutes: 345, cities: 'Kathmandu' },
  { minutes: 360, cities: 'Dhaka, Almaty' },
  { minutes: 390, cities: 'Yangon' },
  { minutes: 420, cities: 'Hà Nội, Bangkok, Jakarta' },
  { minutes: 480, cities: 'Singapore, Bắc Kinh, Perth' },
  { minutes: 540, cities: 'Tokyo, Seoul' },
  { minutes: 570, cities: 'Adelaide, Darwin' },
  { minutes: 600, cities: 'Sydney, Melbourne' },
  { minutes: 660, cities: 'Nouméa, Solomon' },
  { minutes: 720, cities: 'Auckland, Fiji' },
  { minutes: 780, cities: 'Nukuʻalofa, Samoa' },
  { minutes: 840, cities: 'Quần đảo Line' },
];

export function getZonedParts(ms: number, tz: TzSetting): ZonedParts {
  if (tz.mode === 'auto') {
    const d = new Date(ms);
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
      second: d.getSeconds(),
      weekday: d.getDay(),
      offsetMinutes: -d.getTimezoneOffset(),
    };
  }
  const d = new Date(ms + tz.minutes * 60_000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    weekday: d.getUTCDay(),
    offsetMinutes: tz.minutes,
  };
}

export function dateKeyFrom(ms: number, tz: TzSetting): string {
  const p = getZonedParts(ms, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [y, m, d] = key.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function addDays(key: string, n: number): string {
  const { year, month, day } = parseDateKey(key);
  const utc = Date.UTC(year, month - 1, day + n);
  const d = new Date(utc);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

export function weekdayOf(key: string): number {
  const { year, month, day } = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

export function formatVietnameseDate(key: string): string {
  const { month, day } = parseDateKey(key);
  const wd = WEEKDAYS_VI[weekdayOf(key)];
  return `${wd}, ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

export function formatShortDateVi(key: string): string {
  const { month, day } = parseDateKey(key);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

export function formatClock(parts: ZonedParts): string {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}:${String(parts.second).padStart(2, '0')}`;
}

export function formatHm(parts: ZonedParts): string {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function formatGmt(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (m === 0) return `GMT${sign}${h}`;
  return `GMT${sign}${h}:${String(m).padStart(2, '0')}`;
}

export function getAutoTzLabel(ms: number): string {
  const offset = -new Date(ms).getTimezoneOffset();
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    zone = '';
  }
  const gmt = formatGmt(offset);
  return zone ? `Tự động – ${gmt} (${zone})` : `Tự động – ${gmt}`;
}

export function formatDurationVi(totalSeconds: number): string {
  const mins = Math.max(0, Math.floor(totalSeconds / 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}g ${m}p`;
  if (h > 0) return `${h}g`;
  return `${m}p`;
}

export function formatGoalVi(goalMinutes: number): string {
  const h = Math.floor(goalMinutes / 60);
  const m = goalMinutes % 60;
  if (h > 0 && m > 0) return `${h}g ${m}p`;
  if (h > 0) return `${h}g`;
  return `${m}p`;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
