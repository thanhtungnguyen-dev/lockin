import { addDays } from './time';
import type { AppState } from '../types';

export type AppLogoMood =
  | 'neutral'
  | 'focus-1'
  | 'focus-3'
  | 'focus-5'
  | 'focus-7'
  | 'miss-1'
  | 'miss-3'
  | 'miss-5'
  | 'miss-7';

export const ALL_APP_LOGO_MOODS: readonly AppLogoMood[] = [
  'neutral',
  'focus-1',
  'focus-3',
  'focus-5',
  'focus-7',
  'miss-1',
  'miss-3',
  'miss-5',
  'miss-7',
] as const;

export interface AppLogoState {
  mood: AppLogoMood;
  consecutiveFocusDays: number;
  consecutiveMissedDays: number;
  tooltip: string;
}

export interface MoodTheme {
  bgTop: string;
  bgMid: string;
  bgBot: string;
  muzzle: string;
  muzzleOpacity: number;
  earInner: string;
  cheek: string;
  cheekOpacity: number;
  rim: string;
  label: string;
}

export const MOOD_THEMES: Record<AppLogoMood, MoodTheme> = {
  neutral: {
    bgTop: '#FFB84D',
    bgMid: '#FF7E29',
    bgBot: '#E05212',
    muzzle: '#FFF7ED',
    muzzleOpacity: 0.36,
    earInner: '#FDA4AF',
    cheek: '#FB7185',
    cheekOpacity: 0.56,
    rim: 'rgba(255,255,255,0.4)',
    label: 'LockIn — Ready to focus',
  },
  'focus-1': {
    bgTop: '#4ADE80',
    bgMid: '#10B981',
    bgBot: '#059669',
    muzzle: '#ECFDF5',
    muzzleOpacity: 0.36,
    earInner: '#F9A8D4',
    cheek: '#FB7185',
    cheekOpacity: 0.6,
    rim: 'rgba(255,255,255,0.4)',
    label: 'LockIn — 1-day focus streak!',
  },
  'focus-3': {
    bgTop: '#38BDF8',
    bgMid: '#2563EB',
    bgBot: '#1D4ED8',
    muzzle: '#EFF6FF',
    muzzleOpacity: 0.3,
    earInner: '#93C5FD',
    cheek: '#F472B6',
    cheekOpacity: 0.5,
    rim: 'rgba(186,230,253,0.48)',
    label: 'LockIn — 3-day focus streak!',
  },
  'focus-5': {
    bgTop: '#FDE047',
    bgMid: '#F97316',
    bgBot: '#DC2626',
    muzzle: '#FFFBEB',
    muzzleOpacity: 0.34,
    earInner: '#FDA4AF',
    cheek: '#EF4444',
    cheekOpacity: 0.55,
    rim: 'rgba(254,240,138,0.54)',
    label: 'LockIn — 5-day blazing streak!',
  },
  'focus-7': {
    bgTop: '#C084FC',
    bgMid: '#7C3AED',
    bgBot: '#4C1D95',
    muzzle: '#FAF5FF',
    muzzleOpacity: 0.3,
    earInner: '#F472B6',
    cheek: '#FB7185',
    cheekOpacity: 0.54,
    rim: 'rgba(253,224,71,0.62)',
    label: 'LockIn — 7+ day legendary streak!',
  },
  'miss-1': {
    bgTop: '#A5B4FC',
    bgMid: '#64748B',
    bgBot: '#475569',
    muzzle: '#F8FAFC',
    muzzleOpacity: 0.28,
    earInner: '#CBD5E1',
    cheek: '#94A3B8',
    cheekOpacity: 0.32,
    rim: 'rgba(255,255,255,0.28)',
    label: 'LockIn — 1 day without focus',
  },
  'miss-3': {
    bgTop: '#818CF8',
    bgMid: '#4F46E5',
    bgBot: '#312E81',
    muzzle: '#EEF2FF',
    muzzleOpacity: 0.26,
    earInner: '#A5B4FC',
    cheek: '#60A5FA',
    cheekOpacity: 0.38,
    rim: 'rgba(165,180,252,0.36)',
    label: 'LockIn — 3 days without focus',
  },
  'miss-5': {
    bgTop: '#EF4444',
    bgMid: '#B91C1C',
    bgBot: '#450A0A',
    muzzle: '#FEE2E2',
    muzzleOpacity: 0.2,
    earInner: '#F87171',
    cheek: '#EF4444',
    cheekOpacity: 0.38,
    rim: 'rgba(248,113,113,0.44)',
    label: 'LockIn — 5 days without focus!',
  },
  'miss-7': {
    bgTop: '#1E1B4B',
    bgMid: '#0F172A',
    bgBot: '#09090B',
    muzzle: '#E0F2FE',
    muzzleOpacity: 0,
    earInner: '#93C5FD',
    cheek: '#A5B4FC',
    cheekOpacity: 0.45,
    rim: 'rgba(125,211,252,0.4)',
    label: 'LockIn — 7+ days ghost mode!',
  },
};

export function isFocusDay(state: AppState, dateKey: string): boolean {
  const focusSec = state.focus?.daily?.[dateKey] ?? 0;
  const rewardBlocks = state.rewards?.days?.[dateKey]?.blocks ?? 0;
  return focusSec > 0 || rewardBlocks > 0;
}

function daysBetween(fromKey: string, toKey: string): number {
  const fromMs = Date.parse(`${fromKey}T00:00:00Z`);
  const toMs = Date.parse(`${toKey}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86400000);
}

export function resolveAppLogoState(state: AppState, todayKey: string): AppLogoState {
  const allKeys = new Set<string>([
    ...Object.keys(state.focus?.daily ?? {}),
    ...Object.keys(state.rewards?.days ?? {}),
  ]);

  const activeFocusDays = Array.from(allKeys)
    .filter((k) => k <= todayKey && isFocusDay(state, k))
    .sort();

  if (activeFocusDays.length === 0) {
    return {
      mood: 'neutral',
      consecutiveFocusDays: 0,
      consecutiveMissedDays: 0,
      tooltip: MOOD_THEMES.neutral.label,
    };
  }

  if (isFocusDay(state, todayKey)) {
    let streak = 0;
    while (isFocusDay(state, addDays(todayKey, -streak))) {
      streak += 1;
    }
    const mood: AppLogoMood =
      streak >= 7 ? 'focus-7' : streak >= 5 ? 'focus-5' : streak >= 3 ? 'focus-3' : 'focus-1';
    return {
      mood,
      consecutiveFocusDays: streak,
      consecutiveMissedDays: 0,
      tooltip: `LockIn — ${streak} day${streak > 1 ? 's' : ''} focus streak`,
    };
  }

  const lastFocusKey = activeFocusDays[activeFocusDays.length - 1];
  const missed = Math.max(1, daysBetween(lastFocusKey, todayKey));
  const mood: AppLogoMood =
    missed >= 7 ? 'miss-7' : missed >= 5 ? 'miss-5' : missed >= 3 ? 'miss-3' : 'miss-1';

  return {
    mood,
    consecutiveFocusDays: 0,
    consecutiveMissedDays: missed,
    tooltip: `LockIn — ${missed} day${missed > 1 ? 's' : ''} since last focus`,
  };
}

function renderGhostSvgBody(uid: string): string {
  const t = MOOD_THEMES['miss-7'];
  return `<defs>
      <linearGradient id="${uid}-bg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${t.bgTop}" />
        <stop offset="55%" stop-color="${t.bgMid}" />
        <stop offset="100%" stop-color="${t.bgBot}" />
      </linearGradient>
      <radialGradient id="${uid}-ecto" cx="50%" cy="52%" r="50%">
        <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.48" />
        <stop offset="65%" stop-color="#818CF8" stop-opacity="0.22" />
        <stop offset="100%" stop-color="#09090B" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="${uid}-ghost" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FFFFFF" />
        <stop offset="68%" stop-color="#E0F2FE" />
        <stop offset="100%" stop-color="#BAE6FD" stop-opacity="0.92" />
      </linearGradient>
      <clipPath id="${uid}-clip">
        <rect x="16" y="16" width="480" height="480" rx="116" />
      </clipPath>
    </defs>
    <g clip-path="url(#${uid}-clip)">
      <rect x="16" y="16" width="480" height="480" rx="116" fill="url(#${uid}-bg)" />
      <circle cx="256" cy="268" r="228" fill="url(#${uid}-ecto)" />

      <!-- Floating hitodama spirit wisps -->
      <path d="M84 136 C84 106 112 96 108 76 C126 92 128 116 122 136 C118 150 100 156 90 148 C84 144 84 140 84 136 Z" fill="#67E8F9" opacity="0.82" />
      <circle cx="102" cy="134" r="9" fill="#ECFEFF" />
      <path d="M402 148 C402 118 426 110 422 90 C440 106 442 128 436 148 C432 162 414 166 406 158 C402 154 402 150 402 148 Z" fill="#67E8F9" opacity="0.82" />
      <circle cx="418" cy="146" r="8" fill="#ECFEFF" />

      <!-- Golden tilted halo -->
      <ellipse cx="260" cy="68" rx="68" ry="17" transform="rotate(-7 260 68)" fill="none" stroke="#FDE047" stroke-width="11" opacity="0.95" />
      <ellipse cx="260" cy="68" rx="68" ry="17" transform="rotate(-7 260 68)" fill="none" stroke="#FEF9C3" stroke-width="4" />

      <!-- Cute raised ghost paws ("Boo~") -->
      <ellipse cx="94" cy="306" rx="44" ry="30" transform="rotate(-24 94 306)" fill="url(#${uid}-ghost)" />
      <ellipse cx="418" cy="306" rx="44" ry="30" transform="rotate(24 418 306)" fill="url(#${uid}-ghost)" />

      <!-- Iconic Ghost Mochi body with cat ears & scalloped wavy tail hem -->
      <path d="M126 184 C112 126 144 108 192 154 Q256 134 320 154 C368 108 400 126 386 184 C412 222 416 292 406 448 Q382 478 356 446 Q330 416 306 448 Q280 480 256 446 Q232 416 206 448 Q182 480 156 446 Q130 416 106 448 C96 292 100 222 126 184 Z" fill="url(#${uid}-ghost)" />
      <path d="M138 176 C130 138 152 128 180 158 Z" fill="#93C5FD" opacity="0.72" />
      <path d="M374 176 C382 138 360 128 332 158 Z" fill="#93C5FD" opacity="0.72" />

      <!-- Soft icy-lavender cheeks -->
      <ellipse cx="144" cy="302" rx="32" ry="19" fill="${t.cheek}" opacity="${t.cheekOpacity}" />
      <ellipse cx="368" cy="302" rx="32" ry="19" fill="${t.cheek}" opacity="${t.cheekOpacity}" />

      <!-- Classic hollow adorable ghost eyes -->
      <ellipse cx="192" cy="248" rx="40" ry="48" fill="#0F172A" />
      <ellipse cx="320" cy="248" rx="40" ry="48" fill="#0F172A" />
      <circle cx="179" cy="230" r="13" fill="#FFFFFF" />
      <circle cx="307" cy="230" r="13" fill="#FFFFFF" />
      <circle cx="204" cy="264" r="6" fill="#BAE6FD" opacity="0.85" />
      <circle cx="332" cy="264" r="6" fill="#BAE6FD" opacity="0.85" />

      <!-- Classic "Oooo~" ghost mouth with tiny pink tongue -->
      <ellipse cx="256" cy="340" rx="28" ry="36" fill="#0F172A" />
      <ellipse cx="256" cy="356" rx="16" ry="13" fill="#FB7185" />

      <rect x="20" y="20" width="472" height="472" rx="112" fill="none" stroke="${t.rim}" stroke-width="8" />
    </g>`;
}

function renderSvgBody(mood: AppLogoMood, uid: string): string {
  if (mood === 'miss-7') {
    return renderGhostSvgBody(uid);
  }

  const t = MOOD_THEMES[mood];
  const isCrown = mood === 'focus-7';
  const eyeY = isCrown ? 268 : 242;
  const noseY = isCrown ? 314 : 292;
  const cheekY = isCrown ? 344 : 324;
  const mouthY = isCrown ? 348 : 328;

  let extras = '';
  if (mood === 'neutral') {
    extras = `<path d="M430 104 L438 122 L456 130 L438 138 L430 156 L422 138 L404 130 L422 122 Z" fill="#FEF3C7" opacity="0.95" />`;
  } else if (mood === 'focus-1') {
    extras = `<g transform="translate(396 86)">
      <path d="M18 54 Q16 20 20 8" fill="none" stroke="#065F46" stroke-width="9" stroke-linecap="round" />
      <path d="M18 22 C-8 14 -14 -8 12 -6 C26 -4 26 14 18 22 Z" fill="#BEF264" stroke="#065F46" stroke-width="5" />
      <path d="M20 26 C46 14 54 -6 28 -4 C14 -2 12 16 20 26 Z" fill="#86EFAC" stroke="#065F46" stroke-width="5" />
    </g>`;
  } else if (mood === 'focus-5') {
    extras = `<path d="M126 16 C158 58 206 74 256 44 C306 74 354 58 386 16 L496 16 L496 108 C422 130 330 112 256 88 C182 112 90 130 16 108 L16 16 Z" fill="url(#${uid}-aura)" opacity="0.38" />`;
  } else if (mood === 'focus-7') {
    extras = `<g transform="translate(256 96)">
      <path d="M-86 30 L-100 -42 L-38 -8 L0 -58 L38 -8 L100 -42 L86 30 Z" fill="url(#${uid}-gold)" stroke="#92400E" stroke-width="7" stroke-linejoin="round" />
      <rect x="-88" y="24" width="176" height="24" rx="11" fill="#F59E0B" stroke="#92400E" stroke-width="6" />
      <circle cx="0" cy="-14" r="10" fill="#EF4444" />
      <circle cx="-54" cy="4" r="8" fill="#38BDF8" />
      <circle cx="54" cy="4" r="8" fill="#34D399" />
    </g>
    <path d="M84 140 L92 158 L110 166 L92 174 L84 192 L76 174 L58 166 L76 158 Z" fill="#FDE047" />
    <path d="M428 140 L436 158 L454 166 L436 174 L428 192 L420 174 L402 166 L420 158 Z" fill="#FDE047" />`;
  } else if (mood === 'miss-5') {
    extras = `<g transform="translate(414 126)" stroke="#FCA5A5" stroke-width="11" stroke-linecap="round" fill="none">
      <path d="M-22 -8 Q-4 -4 -8 -24" />
      <path d="M22 -8 Q4 -4 8 -24" />
      <path d="M-22 16 Q-4 12 -8 32" />
      <path d="M22 16 Q4 12 8 32" />
    </g>`;
  }

  let eyesMarkup = '';
  if (mood === 'neutral') {
    eyesMarkup = `
      <ellipse cx="164" cy="${eyeY}" rx="54" ry="60" fill="#181412" />
      <ellipse cx="348" cy="${eyeY}" rx="54" ry="60" fill="#181412" />
      <circle cx="144" cy="${eyeY - 20}" r="18" fill="#FFFFFF" />
      <circle cx="328" cy="${eyeY - 20}" r="18" fill="#FFFFFF" />
      <circle cx="182" cy="${eyeY + 18}" r="8" fill="#FFFFFF" opacity="0.88" />
      <circle cx="366" cy="${eyeY + 18}" r="8" fill="#FFFFFF" opacity="0.88" />`;
  } else if (mood === 'focus-1') {
    eyesMarkup = `
      <path d="M112 ${eyeY + 12} Q164 ${eyeY - 46} 216 ${eyeY + 12}" fill="none" stroke="#064E3B" stroke-width="18" stroke-linecap="round" />
      <path d="M296 ${eyeY + 12} Q348 ${eyeY - 46} 400 ${eyeY + 12}" fill="none" stroke="#064E3B" stroke-width="18" stroke-linecap="round" />`;
  } else if (mood === 'focus-3') {
    eyesMarkup = `
      <path d="M74 ${eyeY - 28} L438 ${eyeY - 28}" stroke="#0F172A" stroke-width="14" stroke-linecap="round" />
      <path d="M88 ${eyeY - 34} L228 ${eyeY - 34} Q236 ${eyeY + 46} 158 ${eyeY + 46} Q80 ${eyeY + 46} 88 ${eyeY - 34} Z" fill="#0F172A" stroke="#1E293B" stroke-width="8" />
      <path d="M284 ${eyeY - 34} L424 ${eyeY - 34} Q432 ${eyeY + 46} 354 ${eyeY + 46} Q276 ${eyeY + 46} 284 ${eyeY - 34} Z" fill="#0F172A" stroke="#1E293B" stroke-width="8" />
      <path d="M226 ${eyeY - 22} Q256 ${eyeY - 34} 286 ${eyeY - 22}" fill="none" stroke="#0F172A" stroke-width="12" />
      <path d="M114 ${eyeY - 20} L150 ${eyeY - 20} L124 ${eyeY + 26} L102 ${eyeY + 26} Z" fill="#FFFFFF" opacity="0.42" />
      <path d="M310 ${eyeY - 20} L346 ${eyeY - 20} L320 ${eyeY + 26} L298 ${eyeY + 26} Z" fill="#FFFFFF" opacity="0.42" />
      <path d="M402 ${eyeY - 54} L408 ${eyeY - 40} L422 ${eyeY - 34} L408 ${eyeY - 28} L402 ${eyeY - 14} L396 ${eyeY - 28} L382 ${eyeY - 34} L396 ${eyeY - 40} Z" fill="#FEF08A" />`;
  } else if (mood === 'focus-5') {
    eyesMarkup = `
      <path d="M106 ${eyeY - 68} L216 ${eyeY - 42}" stroke="#451A03" stroke-width="16" stroke-linecap="round" />
      <path d="M406 ${eyeY - 68} L296 ${eyeY - 42}" stroke="#451A03" stroke-width="16" stroke-linecap="round" />
      <ellipse cx="164" cy="${eyeY + 2}" rx="56" ry="60" fill="#FFFFFF" stroke="#451A03" stroke-width="8" />
      <ellipse cx="348" cy="${eyeY + 2}" rx="56" ry="60" fill="#FFFFFF" stroke="#451A03" stroke-width="8" />
      <path d="M164 ${eyeY - 36} C186 ${eyeY - 10} 196 ${eyeY + 14} 184 ${eyeY + 36} C174 ${eyeY + 46} 154 ${eyeY + 46} 144 ${eyeY + 36} C132 ${eyeY + 14} 142 ${eyeY - 10} 164 ${eyeY - 36} Z" fill="#F97316" />
      <path d="M348 ${eyeY - 36} C370 ${eyeY - 10} 380 ${eyeY + 14} 368 ${eyeY + 36} C358 ${eyeY + 46} 338 ${eyeY + 46} 328 ${eyeY + 36} C316 ${eyeY + 14} 326 ${eyeY - 10} 348 ${eyeY - 36} Z" fill="#F97316" />
      <ellipse cx="164" cy="${eyeY + 14}" rx="14" ry="20" fill="#FEF08A" />
      <ellipse cx="348" cy="${eyeY + 14}" rx="14" ry="20" fill="#FEF08A" />`;
  } else if (mood === 'focus-7') {
    eyesMarkup = `
      <ellipse cx="164" cy="${eyeY}" rx="56" ry="62" fill="#1E1B4B" />
      <ellipse cx="348" cy="${eyeY}" rx="56" ry="62" fill="#1E1B4B" />
      <path d="M164 ${eyeY - 38} L176 ${eyeY - 12} L204 ${eyeY} L176 ${eyeY + 12} L164 ${eyeY + 38} L152 ${eyeY + 12} L124 ${eyeY} L152 ${eyeY - 12} Z" fill="#FDE047" />
      <path d="M348 ${eyeY - 38} L360 ${eyeY - 12} L388 ${eyeY} L360 ${eyeY + 12} L348 ${eyeY + 38} L336 ${eyeY + 12} L308 ${eyeY} L336 ${eyeY - 12} Z" fill="#FDE047" />
      <circle cx="138" cy="${eyeY - 24}" r="10" fill="#FFFFFF" />
      <circle cx="322" cy="${eyeY - 24}" r="10" fill="#FFFFFF" />`;
  } else if (mood === 'miss-1') {
    eyesMarkup = `
      <ellipse cx="164" cy="${eyeY + 6}" rx="54" ry="52" fill="#FFFFFF" stroke="#1E293B" stroke-width="8" />
      <ellipse cx="348" cy="${eyeY + 6}" rx="54" ry="52" fill="#FFFFFF" stroke="#1E293B" stroke-width="8" />
      <circle cx="192" cy="${eyeY + 10}" r="24" fill="#0F172A" />
      <circle cx="376" cy="${eyeY + 10}" r="24" fill="#0F172A" />
      <circle cx="184" cy="${eyeY + 2}" r="8" fill="#FFFFFF" />
      <circle cx="368" cy="${eyeY + 2}" r="8" fill="#FFFFFF" />
      <path d="M104 ${eyeY - 6} L224 ${eyeY - 6} L224 ${eyeY - 54} L104 ${eyeY - 54} Z" fill="url(#${uid}-bg)" />
      <path d="M288 ${eyeY - 6} L408 ${eyeY - 6} L408 ${eyeY - 54} L288 ${eyeY - 54} Z" fill="url(#${uid}-bg)" />
      <path d="M108 ${eyeY - 6} L220 ${eyeY - 6}" fill="none" stroke="#1E293B" stroke-width="14" stroke-linecap="round" />
      <path d="M292 ${eyeY - 6} L404 ${eyeY - 6}" fill="none" stroke="#1E293B" stroke-width="14" stroke-linecap="round" />
      <path d="M418 112 C418 112 444 150 444 166 C444 180 432 192 418 192 C404 192 392 180 392 166 C392 150 418 112 418 112 Z" fill="#38BDF8" />`;
  } else if (mood === 'miss-3') {
    eyesMarkup = `
      <rect x="130" y="${eyeY + 24}" width="64" height="236" rx="24" fill="#60A5FA" opacity="0.86" />
      <rect x="318" y="${eyeY + 24}" width="64" height="236" rx="24" fill="#60A5FA" opacity="0.86" />
      <rect x="148" y="${eyeY + 34}" width="16" height="214" rx="8" fill="#BAE6FD" opacity="0.7" />
      <rect x="336" y="${eyeY + 34}" width="16" height="214" rx="8" fill="#BAE6FD" opacity="0.7" />
      <path d="M108 ${eyeY - 54} Q156 ${eyeY - 74} 208 ${eyeY - 60}" fill="none" stroke="#1E1B4B" stroke-width="14" stroke-linecap="round" />
      <path d="M404 ${eyeY - 54} Q356 ${eyeY - 74} 304 ${eyeY - 60}" fill="none" stroke="#1E1B4B" stroke-width="14" stroke-linecap="round" />
      <ellipse cx="164" cy="${eyeY + 4}" rx="54" ry="56" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="8" />
      <ellipse cx="348" cy="${eyeY + 4}" rx="54" ry="56" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="8" />
      <circle cx="164" cy="${eyeY + 6}" r="34" fill="#1E1B4B" />
      <circle cx="348" cy="${eyeY + 6}" r="34" fill="#1E1B4B" />
      <circle cx="150" cy="${eyeY - 10}" r="14" fill="#FFFFFF" />
      <circle cx="334" cy="${eyeY - 10}" r="14" fill="#FFFFFF" />`;
  } else {
    // miss-5: unhinged Duolingo manic eyes
    eyesMarkup = `
      <ellipse cx="164" cy="${eyeY + 14}" rx="66" ry="58" fill="#2B0808" opacity="0.48" />
      <ellipse cx="348" cy="${eyeY + 14}" rx="66" ry="58" fill="#2B0808" opacity="0.48" />
      <path d="M104 ${eyeY - 62} L218 ${eyeY - 34}" stroke="#18181B" stroke-width="16" stroke-linecap="round" />
      <path d="M408 ${eyeY - 62} L294 ${eyeY - 34}" stroke="#18181B" stroke-width="16" stroke-linecap="round" />
      <ellipse cx="164" cy="${eyeY + 2}" rx="54" ry="56" fill="#FFFFFF" stroke="#18181B" stroke-width="8" />
      <ellipse cx="348" cy="${eyeY + 2}" rx="54" ry="56" fill="#FFFFFF" stroke="#18181B" stroke-width="8" />
      <circle cx="170" cy="${eyeY + 2}" r="15" fill="#18181B" />
      <circle cx="342" cy="${eyeY + 2}" r="15" fill="#18181B" />
      <circle cx="166" cy="${eyeY - 2}" r="5" fill="#EF4444" />
      <circle cx="338" cy="${eyeY - 2}" r="5" fill="#EF4444" />`;
  }

  let mouthMarkup = '';
  if (mood === 'neutral') {
    mouthMarkup = `
      <path d="M234 ${mouthY + 10} Q256 ${mouthY + 48} 278 ${mouthY + 10} Z" fill="#FB7185" stroke="#181412" stroke-width="8" stroke-linejoin="round" />
      <path d="M214 ${mouthY} Q235 ${mouthY + 24} 256 ${mouthY + 6} Q277 ${mouthY + 24} 298 ${mouthY}" fill="none" stroke="#181412" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" />`;
  } else if (mood === 'focus-1') {
    mouthMarkup = `<path d="M204 ${mouthY - 2} Q256 ${mouthY + 58} 308 ${mouthY - 2} Z" fill="#FB7185" stroke="#064E3B" stroke-width="12" stroke-linejoin="round" />`;
  } else if (mood === 'focus-3') {
    mouthMarkup = `<path d="M216 ${mouthY + 10} Q262 ${mouthY + 34} 308 ${mouthY - 4}" fill="none" stroke="#0F172A" stroke-width="14" stroke-linecap="round" />`;
  } else if (mood === 'focus-5' || mood === 'focus-7') {
    mouthMarkup = `<path d="M204 ${mouthY - 4} Q256 ${mouthY + 56} 308 ${mouthY - 4} Z" fill="#FB7185" stroke="#181412" stroke-width="12" stroke-linejoin="round" />`;
  } else if (mood === 'miss-1') {
    mouthMarkup = `<path d="M222 ${mouthY + 12} Q240 ${mouthY + 2} 256 ${mouthY + 12} Q272 ${mouthY + 22} 290 ${mouthY + 12}" fill="none" stroke="#1E293B" stroke-width="13" stroke-linecap="round" />`;
  } else if (mood === 'miss-3') {
    mouthMarkup = `<path d="M214 ${mouthY + 28} Q256 ${mouthY - 8} 298 ${mouthY + 28} Z" fill="#1E1B4B" stroke="#1E1B4B" stroke-width="10" stroke-linejoin="round" />`;
  } else {
    mouthMarkup = `<path d="M204 ${mouthY + 18} Q230 ${mouthY - 2} 256 ${mouthY + 18} Q282 ${mouthY - 2} 308 ${mouthY + 18}" fill="none" stroke="#18181B" stroke-width="14" stroke-linecap="round" />`;
  }

  return `<defs>
      <linearGradient id="${uid}-bg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${t.bgTop}" />
        <stop offset="55%" stop-color="${t.bgMid}" />
        <stop offset="100%" stop-color="${t.bgBot}" />
      </linearGradient>
      <linearGradient id="${uid}-aura" x1="0%" y1="100%" x2="0%" y2="0%">
        <stop offset="0%" stop-color="#F97316" />
        <stop offset="100%" stop-color="#FEF08A" />
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#FEF08A" />
        <stop offset="55%" stop-color="#FACC15" />
        <stop offset="100%" stop-color="#D97706" />
      </linearGradient>
      <clipPath id="${uid}-clip">
        <rect x="16" y="16" width="480" height="480" rx="116" />
      </clipPath>
    </defs>
    <g clip-path="url(#${uid}-clip)">
      <rect x="16" y="16" width="480" height="480" rx="116" fill="url(#${uid}-bg)" />
      <ellipse cx="256" cy="404" rx="252" ry="175" fill="${t.muzzle}" opacity="${t.muzzleOpacity}" />
      <ellipse cx="256" cy="116" rx="180" ry="70" fill="#FFFFFF" opacity="0.18" />
      <path d="M52 56 C90 50 132 76 146 116 C106 120 64 96 52 56 Z" fill="${t.earInner}" opacity="0.68" />
      <path d="M460 56 C422 50 380 76 366 116 C406 120 448 96 460 56 Z" fill="${t.earInner}" opacity="0.68" />
      ${extras}
      <ellipse cx="92" cy="${cheekY}" rx="46" ry="28" fill="${t.cheek}" opacity="${t.cheekOpacity}" />
      <ellipse cx="420" cy="${cheekY}" rx="46" ry="28" fill="${t.cheek}" opacity="${t.cheekOpacity}" />
      ${eyesMarkup}
      <ellipse cx="256" cy="${noseY}" rx="14" ry="9" fill="#181412" opacity="0.88" />
      ${mouthMarkup}
      <rect x="20" y="20" width="472" height="472" rx="112" fill="none" stroke="${t.rim}" stroke-width="8" />
    </g>`;
}

export function getAppLogoAssetUrl(mood: AppLogoMood): string {
  return `./app-logos/${mood}.png`;
}

export function renderAppLogoSvgString(mood: AppLogoMood, uid = 'lockin-logo'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${renderSvgBody(mood, uid)}</svg>`;
}
