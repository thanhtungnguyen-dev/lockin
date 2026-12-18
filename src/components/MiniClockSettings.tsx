/**
 * Settings -> Focus & Audio -> "Dynamic Island Studio":
 * Live interactive preview + full customization (style, size, accent, custom wallpaper, transparency, verse, waveform, status line).
 */
import { ChevronDown, ImagePlus, Music, Pause, PictureInPicture2, Play, SkipBack, SkipForward, Sparkles, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  MINI_CLOCK_CUSTOM_MAX,
  miniClockStatusLine,
  resolveMiniClockPrefs,
  type IslandAccentId,
  type IslandAnchorId,
  type IslandBgPresetId,
  type IslandLayoutId,
  type IslandLedGlow,
  type IslandLedMode,
  type IslandLedSpeed,
  type IslandReactionFrequency,
  type IslandReactionKind,
  type IslandReactionStyle,
  type IslandSizeId,
  type IslandStyleId,
  type IslandVisibilityMode,
  type MiniClockPrefs,
  type MiniClockStatusMode,
} from '../lib/mini-clock-status';
import {
  MOTION_EASE,
  MOTION_ISLAND_COLLAPSE_SPRING,
  MOTION_ISLAND_SPRING,
  MOTION_SPRING,
} from '../motion';
import type { AppLanguage, Settings } from '../types';
import { ToggleSwitch } from './ToggleSwitch';

const MODES: MiniClockStatusMode[] = ['fun', 'calm', 'custom', 'off'];
const LAYOUTS: IslandLayoutId[] = ['alcove_split', 'music_stage', 'cinema_bar'];
const ANCHORS: IslandAnchorId[] = ['top_center', 'below_tabs', 'bottom_center', 'bottom_right'];
const VISIBILITY_MODES: IslandVisibilityMode[] = ['always', 'auto_slim', 'event_only'];
function visibilityLabel(v: IslandVisibilityMode, en: boolean) {
  if (v === 'auto_slim') return en ? 'Auto-Slim 8s' : 'Vạch mảnh 8s';
  if (v === 'event_only') return en ? 'Event-Only' : 'Chỉ hiện sự kiện';
  return en ? 'Always' : 'Luôn hiện';
}

function anchorLabel(a: IslandAnchorId, en: boolean) {
  switch (a) {
    case 'below_tabs':
      return en ? 'Below tabs (+44px)' : 'Dưới thanh tab';
    case 'bottom_center':
      return en ? 'Bottom center' : 'Đáy giữa';
    case 'bottom_right':
      return en ? 'Bottom right' : 'Góc dưới phải';
    default:
      return en ? 'Top edge' : 'Mép trên';
  }
}
const STYLES: IslandStyleId[] = ['dark_glass', 'liquid_clear', 'obsidian', 'aurora_edge'];
const SIZES: IslandSizeId[] = ['compact', 'standard', 'wide'];
const ACCENTS: IslandAccentId[] = ['auto', 'ice', 'amber', 'cyan', 'lavender'];
const BG_PRESETS: IslandBgPresetId[] = ['none', 'midnight_glass', 'sakura_mist', 'aurora_borealis', 'sunset_ember'];
const REACTION_STYLES: IslandReactionStyle[] = ['lively', 'minimal', 'milestones'];
const REACTION_FREQUENCIES: IslandReactionFrequency[] = ['low', 'balanced', 'frequent'];
const LED_MODES: Array<{ id: IslandLedMode; labelVi: string; labelEn: string; dot: string }> = [
  { id: 'off', labelVi: 'Tắt', labelEn: 'Off', dot: 'rgba(148, 163, 184, 0.5)' },
  {
    id: 'rainbow',
    labelVi: '7 sắc cầu vồng',
    labelEn: 'Rainbow',
    dot: 'conic-gradient(#ff3b30, #ff9500, #ffcc00, #34c759, #007aff, #af52de, #ff3b30)',
  },
  { id: 'siri', labelVi: 'Siri Glow', labelEn: 'Siri Glow', dot: 'linear-gradient(135deg, #f472b6, #a855f7, #38bdf8)' },
  { id: 'cyber', labelVi: 'Cyber Neon', labelEn: 'Cyber', dot: 'linear-gradient(135deg, #06b6d4, #e879f9)' },
  { id: 'aurora', labelVi: 'Aurora', labelEn: 'Aurora', dot: 'linear-gradient(135deg, #10b981, #0ea5e9)' },
  { id: 'sunset', labelVi: 'Sunset', labelEn: 'Sunset', dot: 'linear-gradient(135deg, #f97316, #ec4899)' },
  { id: 'comet', labelVi: 'Sao băng', labelEn: 'Comet', dot: 'linear-gradient(135deg, #ffffff, #fb923c)' },
];
const LED_SPEEDS: IslandLedSpeed[] = ['slow', 'normal', 'fast'];
const LED_GLOWS: IslandLedGlow[] = ['subtle', 'normal', 'vivid'];

function ledSpeedLabel(sp: IslandLedSpeed, en: boolean) {
  if (sp === 'slow') return en ? 'Slow' : 'Chậm';
  if (sp === 'fast') return en ? 'Fast' : 'Nhanh';
  return en ? 'Normal' : 'Vừa';
}

function ledGlowLabel(gl: IslandLedGlow, en: boolean) {
  if (gl === 'subtle') return en ? 'Subtle' : 'Nhẹ';
  if (gl === 'vivid') return en ? 'Vivid' : 'Rực';
  return en ? 'Balanced' : 'Vừa';
}

function reactionStyleLabel(st: IslandReactionStyle, en: boolean) {
  if (st === 'minimal') return en ? 'Minimal' : 'Tối giản';
  if (st === 'milestones') return en ? 'Milestones only' : 'Chỉ mốc lớn';
  return en ? 'Lively' : 'Sống động';
}

function reactionFreqLabel(freq: IslandReactionFrequency, en: boolean) {
  if (freq === 'balanced') return en ? 'Balanced · 15m' : 'Vừa · 15p';
  if (freq === 'frequent') return en ? 'More · 6m' : 'Thường · 6p';
  return en ? 'Quiet (Rec.)' : 'Ít (Khuyên dùng)';
}

const REACTION_TEST_ITEMS: Array<{
  kind: IslandReactionKind;
  glyph: string;
  labelVi: string;
  labelEn: string;
  titleVi: string;
  titleEn: string;
  subVi: string;
  subEn: string;
  ctaVi?: string;
  ctaEn?: string;
}> = [
  {
    kind: 'focus_complete',
    glyph: '👍',
    labelVi: 'Like 3D + Pháo hoa',
    labelEn: '3D Like + Confetti',
    titleVi: 'Đỉnh quá! +25 phút',
    titleEn: 'Nice work! +25m',
    subVi: 'Nghỉ ngơi chút nhé?',
    subEn: 'Ready for a quick break?',
    ctaVi: 'Nghỉ 5p',
    ctaEn: 'Break 5m',
  },
  {
    kind: 'shield_blocked',
    glyph: 'ಠ_ಠ',
    labelVi: 'Mắt liếc chặn',
    labelEn: 'Glare block',
    titleVi: 'Đã chặn TikTok!',
    titleEn: 'Blocked TikTok!',
    subVi: 'Lá chắn thu nhỏ cửa sổ · Giữ chuỗi an toàn',
    subEn: 'Shield minimized window · Streak protected',
  },
  {
    kind: 'focus_patrol',
    glyph: '👀',
    labelVi: 'Canh chừng Focus',
    labelEn: 'Patrol mode',
    titleVi: 'Đang quan sát bạn học đó nha...',
    titleEn: 'Watching you study...',
    subVi: 'Tập trung rất tốt · Cứ giữ nhịp nhé!',
    subEn: 'Mochi is on patrol with binoculars!',
  },
  {
    kind: 'idle_curious',
    glyph: '👋',
    labelVi: 'Đang làm gì vậy ta?',
    labelEn: 'Idle curious',
    titleVi: 'Đang làm gì vậy ta? 👀',
    titleEn: 'Whatcha up to? 👀',
    subVi: 'Rảnh tay làm nhẹ 1 hiệp 25p nhé!',
    subEn: 'Kick off a quick 25m focus?',
    ctaVi: 'Bắt đầu Focus',
    ctaEn: 'Start Focus',
  },
  {
    kind: 'music_vibe',
    glyph: '🎧',
    labelVi: 'Quẩy nhạc',
    labelEn: 'Music Vibe',
    titleVi: 'Nhạc cuốn quá! Quẩy nhẹ thôi 🎧',
    titleEn: 'Vibing to the beat! 🎧',
    subVi: 'Beat này vô bài cực mượt luôn',
    subEn: 'Riding the rhythm while studying',
  },
  {
    kind: 'last_minute',
    glyph: '⚡',
    labelVi: 'Nước rút',
    labelEn: 'Final 60s',
    titleVi: 'Còn 1 phút cuối!',
    titleEn: 'Final 60s sprint!',
    subVi: 'Nước rút chốt hạ thật đẹp nào!',
    subEn: 'Finish strong on this round',
  },
  {
    kind: 'paused_reminder',
    glyph: '💤',
    labelVi: 'Ngủ gật',
    labelEn: 'Paused zZz',
    titleVi: 'Nghỉ tay 5 phút rồi nè',
    titleEn: 'Paused for 5 minutes',
    subVi: 'Quay lại làm tiếp một nhịp nhé?',
    subEn: 'Ready to jump back in?',
    ctaVi: 'Tiếp tục',
    ctaEn: 'Resume',
  },
  {
    kind: 'break_done',
    glyph: '☕',
    labelVi: 'Hết giờ nghỉ',
    labelEn: 'Break over',
    titleVi: 'Hết giờ nghỉ rồi!',
    titleEn: 'Break over — ready!',
    subVi: 'Làm tiếp một hiệp tập trung nhé?',
    subEn: 'Start your next focus round?',
    ctaVi: 'Bắt đầu ngay',
    ctaEn: 'Start now',
  },
  {
    kind: 'streak_up',
    glyph: '🏆',
    labelVi: 'Lên hạng',
    labelEn: 'Streak / Rank',
    titleVi: 'Đạt mục tiêu hôm nay!',
    titleEn: 'Daily goal reached!',
    subVi: 'Chuỗi tập trung 7 ngày liên tiếp!',
    subEn: '7-day focus streak unlocked',
    ctaVi: 'Nghỉ 5p',
    ctaEn: 'Break 5m',
  },
];

const BG_GRADIENTS: Record<Exclude<IslandBgPresetId, 'none'>, string> = {
  midnight_glass: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 52%, #090d16 100%)',
  sakura_mist: 'linear-gradient(135deg, #3b1d38 0%, #702459 48%, #26142c 100%)',
  aurora_borealis: 'linear-gradient(135deg, #064e3b 0%, #0f172a 52%, #1d4ed8 100%)',
  sunset_ember: 'linear-gradient(135deg, #431407 0%, #9a3412 48%, #1c1917 100%)',
};

function bgPresetLabel(b: IslandBgPresetId, en: boolean) {
  switch (b) {
    case 'midnight_glass':
      return en ? 'Midnight' : 'Đêm sâu';
    case 'sakura_mist':
      return 'Sakura';
    case 'aurora_borealis':
      return 'Aurora';
    case 'sunset_ember':
      return en ? 'Sunset' : 'Hoàng hôn';
    default:
      return en ? 'None' : 'Không';
  }
}

function layoutLabel(l: IslandLayoutId) {
  switch (l) {
    case 'music_stage':
      return 'Apple Music';
    case 'cinema_bar':
      return 'Cinema Bar';
    default:
      return 'Alcove Split';
  }
}

function modeLabel(m: MiniClockStatusMode, en: boolean) {
  switch (m) {
    case 'fun':
      return en ? 'Playful' : 'Vui nhộn';
    case 'calm':
      return en ? 'Simple' : 'Ngắn gọn';
    case 'custom':
      return en ? 'My own' : 'Tự viết';
    default:
      return en ? 'Off' : 'Tắt';
  }
}

function styleLabel(s: IslandStyleId, en: boolean) {
  switch (s) {
    case 'liquid_clear':
      return en ? 'Liquid Clear' : 'Trong suốt';
    case 'obsidian':
      return 'Obsidian';
    case 'aurora_edge':
      return 'Aurora Edge';
    default:
      return 'Dark Glass';
  }
}

function sizeLabel(sz: IslandSizeId, en: boolean) {
  switch (sz) {
    case 'compact':
      return en ? 'Compact' : 'Gọn';
    case 'wide':
      return en ? 'Wide' : 'Rộng';
    default:
      return en ? 'Standard' : 'Vừa';
  }
}

function accentLabel(a: IslandAccentId, en: boolean) {
  switch (a) {
    case 'ice':
      return en ? 'Ice' : 'Băng';
    case 'amber':
      return en ? 'Amber' : 'Hổ phách';
    case 'cyan':
      return 'Cyan';
    case 'lavender':
      return en ? 'Lavender' : 'Tím dịu';
    default:
      return en ? 'Auto' : 'Tự động';
  }
}

function accentHex(a: IslandAccentId): string {
  switch (a) {
    case 'ice':
      return '#38bdf8';
    case 'amber':
      return '#f59e0b';
    case 'cyan':
      return '#06b6d4';
    case 'lavender':
      return '#a78bfa';
    default:
      return '#fb923c';
  }
}

async function compressIslandWallpaper(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const w = 880;
        const h = 440;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const scale = Math.max(w / Math.max(1, img.naturalWidth), h / Math.max(1, img.naturalHeight));
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        const webp = canvas.toDataURL('image/webp', 0.84);
        if (webp.length <= 240_000) {
          resolve(webp);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(null);
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

interface IslandInstantPreset {
  id: 'minimal' | 'standard' | 'music_chill' | 'ultra_quiet';
  viLabel: string;
  enLabel: string;
  viDesc: string;
  enDesc: string;
  patch: Partial<MiniClockPrefs>;
}

const ISLAND_INSTANT_PRESETS: IslandInstantPreset[] = [
  {
    id: 'minimal',
    viLabel: 'Tối giản',
    enLabel: 'Minimal',
    viDesc: 'Gọn nhẹ, tự thu mảnh',
    enDesc: 'Compact, auto-slim pill',
    patch: {
      style: 'obsidian',
      layout: 'alcove_split',
      size: 'compact',
      visibilityMode: 'auto_slim',
      ledMode: 'off',
      reactionsEnabled: true,
      reactionStyle: 'minimal',
      calmMode: true,
      showCompactLyrics: false,
      showWaveform: false,
    },
  },
  {
    id: 'standard',
    viLabel: 'Tiêu chuẩn',
    enLabel: 'Standard',
    viDesc: 'Cân bằng đồng hồ & phản hồi',
    enDesc: 'Balanced timer & reactions',
    patch: {
      style: 'dark_glass',
      layout: 'alcove_split',
      size: 'standard',
      visibilityMode: 'always',
      ledMode: 'off',
      reactionsEnabled: true,
      reactionStyle: 'lively',
      calmMode: false,
      showCompactLyrics: true,
      showWaveform: true,
    },
  },
  {
    id: 'music_chill',
    viLabel: 'Chill Nhạc',
    enLabel: 'Chill Music',
    viDesc: 'Sân khấu rộng & viền Aurora',
    enDesc: 'Wide stage, aurora & lyrics',
    patch: {
      style: 'aurora_edge',
      layout: 'music_stage',
      size: 'wide',
      visibilityMode: 'always',
      ledMode: 'aurora',
      ledSpeed: 'slow',
      ledGlow: 'normal',
      reactionsEnabled: true,
      reactionStyle: 'lively',
      calmMode: false,
      showCompactLyrics: true,
      showWaveform: true,
    },
  },
  {
    id: 'ultra_quiet',
    viLabel: 'Siêu Yên Tĩnh',
    enLabel: 'Ultra Quiet',
    viDesc: 'Chỉ hiện sự kiện & mốc lớn',
    enDesc: 'Event-only & milestones',
    patch: {
      style: 'dark_glass',
      layout: 'alcove_split',
      size: 'compact',
      visibilityMode: 'event_only',
      ledMode: 'off',
      reactionsEnabled: true,
      reactionStyle: 'milestones',
      calmMode: true,
      smartGhost: true,
      hideOnFullscreen: true,
      showCompactLyrics: false,
      showWaveform: false,
    },
  },
];

export function MiniClockSettings({
  settings,
  lang,
  theme,
  onUpdateSettings,
  onPreviewReaction,
}: {
  settings: Settings;
  lang: AppLanguage;
  theme: 'light' | 'dark';
  onUpdateSettings: (partial: Partial<Settings>) => void;
  onPreviewReaction?: (kind: IslandReactionKind) => void;
}) {
  const en = lang === 'en';
  const reduced = useReducedMotion();
  const prefs = resolveMiniClockPrefs(settings.miniClock);
  const [draft, setDraft] = useState(prefs.customStatus);
  const [seed, setSeed] = useState(0);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [previewReaction, setPreviewReaction] = useState<IslandReactionKind | null>(null);
  const previewReactionTimerRef = useRef<number | null>(null);
  const [stageWidth, setStageWidth] = useState(520);
  const [measuredCompact, setMeasuredCompact] = useState<{ w: number; h: number } | null>(null);
  const [measuredExpandedH, setMeasuredExpandedH] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const islandRef = useRef<HTMLDivElement | null>(null);
  const compactRef = useRef<HTMLDivElement | null>(null);
  const expRef = useRef<HTMLDivElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefs.statusMode !== 'fun' || reduced) return;
    const t = window.setInterval(() => setSeed((n) => n + 1), 3200);
    return () => window.clearInterval(t);
  }, [prefs.statusMode, reduced]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setStageWidth((prev) => (prev === w ? prev : w));
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const save = (patch: Partial<MiniClockPrefs>) =>
    onUpdateSettings({ miniClock: { ...prefs, ...patch } });

  const handleTestReaction = (kind: IslandReactionKind) => {
    setPreviewReaction(kind);
    setPreviewExpanded(true);
    if (previewReactionTimerRef.current !== null) {
      window.clearTimeout(previewReactionTimerRef.current);
    }
    previewReactionTimerRef.current = window.setTimeout(() => {
      previewReactionTimerRef.current = null;
      setPreviewReaction(null);
      setPreviewExpanded(false);
    }, 3600);
    onPreviewReaction?.(kind);
  };

  useEffect(() => {
    return () => {
      if (previewReactionTimerRef.current !== null) {
        window.clearTimeout(previewReactionTimerRef.current);
      }
    };
  }, []);

  const handleUploadBg = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await compressIslandWallpaper(file);
    if (dataUrl) {
      save({ bgImage: dataUrl, bgPreset: 'none' });
    }
  };

  const name = settings.profileName?.trim() ?? '';
  const line = miniClockStatusLine({
    prefs: { ...prefs, customStatus: draft },
    name,
    phase: 'focus',
    status: 'active',
    lang,
    seed,
  });
  const initials = name
    ? name.split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase()
    : '';
  const g = settings.glass;
  const hasCustomBg = Boolean(prefs.bgImage || (prefs.bgPreset && prefs.bgPreset !== 'none'));
  const previewBgCss = prefs.bgImage
    ? prefs.bgTransparent
      ? `linear-gradient(180deg, rgba(6, 9, 16, 0.24) 0%, rgba(6, 9, 16, 0.44) 100%), url("${prefs.bgImage}")`
      : `linear-gradient(180deg, rgba(6, 9, 16, 0.32) 0%, rgba(6, 9, 16, 0.48) 100%), url("${prefs.bgImage}")`
    : prefs.bgPreset !== 'none'
      ? BG_GRADIENTS[prefs.bgPreset]
      : undefined;

  const maxAllowedW = Math.max(240, stageWidth - 20);
  const presetExpandedW =
    prefs.layout === 'cinema_bar'
      ? prefs.size === 'compact'
        ? 452
        : prefs.size === 'wide'
          ? 524
          : 496
      : prefs.layout === 'music_stage'
        ? prefs.size === 'compact'
          ? 416
          : prefs.size === 'wide'
            ? 488
            : 458
        : prefs.size === 'compact'
          ? 440
          : prefs.size === 'wide'
            ? 512
            : 484;
  const expandedW = Math.min(presetExpandedW, maxAllowedW);

  useLayoutEffect(() => {
    const cEl = compactRef.current;
    if (cEl) {
      const w = Math.ceil(cEl.offsetWidth) + 2;
      const h = Math.ceil(cEl.offsetHeight) + 2;
      if (w > 2 && h > 2) {
        setMeasuredCompact((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
      }
    }
    const eEl = expRef.current;
    if (eEl) {
      const h = Math.ceil(eEl.offsetHeight) + 2;
      if (h > 2) {
        setMeasuredExpandedH((prev) => (prev === h ? prev : h));
      }
    }
  }, [
    prefs.layout,
    prefs.size,
    prefs.showAvatar,
    prefs.showCompactLyrics,
    prefs.showWaveform,
    expandedW,
    line,
    lang,
    settings.profileAvatar,
  ]);

  const fallbackCompactW = Math.max(
    108,
    Math.min(
      332,
      maxAllowedW,
      74
        + (prefs.showAvatar ? 34 : 0)
        + (prefs.showCompactLyrics ? 156 : 0)
        + (prefs.showWaveform ? 26 : 0)
        + (prefs.showCompactLyrics || prefs.showWaveform ? 14 : 0),
    ),
  );
  const fallbackExpandedH =
    prefs.layout === 'cinema_bar' ? 56 : prefs.layout === 'music_stage' ? 110 : 80;
  const compactW = Math.max(108, Math.min(332, maxAllowedW, measuredCompact?.w ?? fallbackCompactW));
  const compactH = Math.max(36, measuredCompact?.h ?? 36);
  const expandedH = Math.max(52, measuredExpandedH ?? fallbackExpandedH);
  const compactRadius = Math.round(compactH / 2);
  const expandedRadius = prefs.layout === 'cinema_bar' ? Math.round(expandedH / 2) : 22;

  const islandTransition = reduced
    ? { duration: 0.01 }
    : previewExpanded
      ? MOTION_ISLAND_SPRING
      : MOTION_ISLAND_COLLAPSE_SPRING;

  const t = prefs.transparency;
  const darkSilkAlpha = (
    t <= 0.82 ? 0.94 - (t / 0.82) * 0.08 : 0.86 - ((t - 0.82) / 0.18) * 0.28
  ).toFixed(2);
  const darkAlphaTop = Math.min(0.96, Number(darkSilkAlpha) + 0.02).toFixed(2);
  const darkAlphaBot = Math.max(0.56, Number(darkSilkAlpha) - 0.02).toFixed(2);
  const liqAlpha1 = Math.max(0.50, Math.min(0.84, 0.84 - t * 0.32)).toFixed(2);
  const liqAlpha2 = Math.max(0.32, Math.min(0.68, 0.68 - t * 0.34)).toFixed(2);
  const liqAlpha3 = Math.max(0.24, Math.min(0.56, 0.56 - t * 0.30)).toFixed(2);
  const obsAlpha = Math.max(0.82, Math.min(0.98, 0.98 - t * 0.14)).toFixed(2);
  const bgOpacity = prefs.bgTransparent
    ? Math.max(0.22, Math.min(0.70, 0.72 - t * 0.46)).toFixed(2)
    : '0.90';
  const bgVeilAlpha = prefs.bgTransparent
    ? Math.max(0.24, Math.min(0.56, 0.56 - t * 0.30)).toFixed(2)
    : '0.84';

  const previewStyle = {
    '--mcp-accent': accentHex(prefs.accent),
    '--mcp-dark-top': darkAlphaTop,
    '--mcp-dark-bot': darkAlphaBot,
    '--mcp-liq-1': liqAlpha1,
    '--mcp-liq-2': liqAlpha2,
    '--mcp-liq-3': liqAlpha3,
    '--mcp-obs-alpha': obsAlpha,
    '--mcp-bg-opacity': bgOpacity,
    '--mcp-bg-veil': bgVeilAlpha,
    '--mcp-tint': String(g.tintStrength),
    '--mcp-border': String(g.borderVisibility),
  } as CSSProperties;

  const handleIslandMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = islandRef.current;
    if (!el || reduced) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const mx = ((e.clientX - rect.left) / rect.width) * 100;
    const my = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    el.style.setProperty('--my', `${my.toFixed(1)}%`);
  };

  const handleIslandKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setPreviewExpanded((v) => !v);
    } else if (e.key === 'Escape' && previewExpanded) {
      e.preventDefault();
      setPreviewExpanded(false);
    }
  };

  return (
    <section className="settings-card" aria-labelledby="sec-mini-clock" data-testid="settings-mini-clock">
      <div className="settings-card-head">
        <PictureInPicture2 size={17} strokeWidth={2} aria-hidden="true" />
        <h3 id="sec-mini-clock">Dynamic Island Studio</h3>
      </div>

      <div className="mcp-presets-strip" data-testid="island-instant-presets" role="group" aria-label={en ? '1-click presets' : 'Mẫu cài nhanh 1 chạm'}>
        {ISLAND_INSTANT_PRESETS.map((preset) => {
          const isActive =
            prefs.style === preset.patch.style &&
            prefs.layout === preset.patch.layout &&
            prefs.visibilityMode === preset.patch.visibilityMode &&
            prefs.calmMode === preset.patch.calmMode;
          return (
            <button
              key={preset.id}
              type="button"
              className={`mcp-preset-pill${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
              data-testid={`island-preset-${preset.id}`}
              title={en ? preset.enDesc : preset.viDesc}
              onClick={() => save(preset.patch)}
            >
              <span className="mcp-preset-title">{en ? preset.enLabel : preset.viLabel}</span>
              <span className="mcp-preset-desc">{en ? preset.enDesc : preset.viDesc}</span>
            </button>
          );
        })}
      </div>

      <div
        ref={stageRef}
        className="mcp-stage"
        data-theme={theme}
        data-highlights={g.highlights ? 'true' : 'false'}
        style={previewStyle}
      >
        <motion.div
          ref={islandRef}
          role="button"
          tabIndex={0}
          aria-expanded={previewExpanded}
          className={`mcp-island${previewExpanded ? ' is-expanded' : ''}${hasCustomBg ? ' has-bg' : ''}${hasCustomBg && prefs.bgTransparent ? ' is-bg-transparent' : ''}`}
          data-layout={prefs.layout}
          data-style={prefs.style}
          data-led={prefs.ledMode}
          data-led-speed={prefs.ledSpeed}
          data-led-glow={prefs.ledGlow}
          data-size={prefs.size}
          aria-label={en ? 'Dynamic Island interactive preview' : 'Xem trước Dynamic Island tương tác'}
          initial={false}
          animate={{
            width: previewExpanded ? expandedW : compactW,
            height: previewExpanded ? expandedH : compactH,
            borderRadius: previewExpanded ? expandedRadius : compactRadius,
          }}
          transition={islandTransition}
          onMouseEnter={() => {
            if (prefs.hoverExpand) setPreviewExpanded(true);
          }}
          onMouseLeave={() => {
            if (prefs.hoverExpand && !previewReaction) setPreviewExpanded(false);
          }}
          onMouseMove={handleIslandMouseMove}
          onClick={() => {
            if (!prefs.hoverExpand) setPreviewExpanded((v) => !v);
          }}
          onKeyDown={handleIslandKeyDown}
        >
          {previewBgCss && (
            <motion.span
              className="mcp-island-bg"
              style={{ backgroundImage: previewBgCss }}
              initial={false}
              animate={{ scale: previewExpanded ? 1 : 1.06 }}
              transition={islandTransition}
              aria-hidden="true"
            />
          )}
          <span className="mcp-led-ring" aria-hidden="true" />

          <div className="mcp-layer-anchor" aria-hidden={previewExpanded}>
            <motion.div
              className="mcp-compact-layer"
              initial={false}
              animate={{
                opacity: previewExpanded ? 0 : 1,
                scale: previewExpanded ? 0.92 : 1,
                y: previewExpanded ? -3 : 0,
                filter: previewExpanded ? 'blur(4px)' : 'blur(0px)',
              }}
              transition={
                reduced
                  ? { duration: 0.01 }
                  : previewExpanded
                    ? { duration: 0.16, ease: MOTION_EASE }
                    : { duration: 0.24, delay: 0.06, ease: MOTION_EASE }
              }
              style={{ pointerEvents: previewExpanded ? 'none' : 'auto' }}
            >
              <div ref={compactRef} className="mcp-compact-row">
                <div className="mcp-compact-left">
                  {prefs.showAvatar && (
                    <span className="mcp-ring-sm" aria-hidden="true">
                      <svg viewBox="0 0 28 28">
                        <circle className="mcp-ring-bg" cx="14" cy="14" r="11.5" />
                        <circle className="mcp-ring-fg" cx="14" cy="14" r="11.5" />
                      </svg>
                      <span className="mcp-avatar-sm">
                        {settings.profileAvatar ? (
                          <img src={settings.profileAvatar} alt="" width={20} height={20} />
                        ) : (
                          initials || 'M'
                        )}
                      </span>
                    </span>
                  )}
                  <span className="mcp-time-sm">24:35</span>
                </div>
                {(prefs.showCompactLyrics || prefs.showWaveform) && (
                  <div className="mcp-compact-right">
                    {prefs.showCompactLyrics && (
                      <span className="mcp-compact-verse">♪ Habataitara modoranai...</span>
                    )}
                    {prefs.showWaveform && (
                      <span className="mcp-wave" aria-hidden="true">
                        <span /><span /><span /><span /><span />
                      </span>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          <div className="mcp-layer-anchor" aria-hidden={!previewExpanded}>
            <motion.div
              className="mcp-exp-layer"
              initial={false}
              animate={{
                opacity: previewExpanded ? 1 : 0,
                scale: previewExpanded ? 1 : 0.94,
                y: previewExpanded ? 0 : -8,
                filter: previewExpanded ? 'blur(0px)' : 'blur(5px)',
              }}
              transition={
                reduced
                  ? { duration: 0.01 }
                  : previewExpanded
                    ? { duration: 0.28, delay: 0.07, ease: MOTION_EASE }
                    : { duration: 0.15, ease: MOTION_EASE }
              }
              style={{ pointerEvents: previewExpanded ? 'auto' : 'none' }}
            >
              <div
                ref={expRef}
                className={`mcp-exp-wrap is-${prefs.layout}`}
                style={{ width: Math.max(220, expandedW - 2) }}
              >
                {prefs.layout === 'alcove_split' && (
                  <div className="mcp-alcove-grid">
                    <div className="mcp-alcove-left">
                      {prefs.showAvatar && (
                        <span className="mcp-ring" aria-hidden="true">
                          <svg viewBox="0 0 36 36">
                            <circle className="mcp-ring-bg" cx="18" cy="18" r="15.5" />
                            <circle className="mcp-ring-fg" cx="18" cy="18" r="15.5" />
                          </svg>
                          <span className="mcp-avatar">
                            {settings.profileAvatar ? (
                              <img src={settings.profileAvatar} alt="" width={26} height={26} />
                            ) : (
                              initials || 'M'
                            )}
                          </span>
                        </span>
                      )}
                      <div className="mcp-text">
                        <span className="mcp-time">24:35</span>
                        <span className="mcp-status">{line || (en ? 'Deep Focus' : 'Tập trung sâu')}</span>
                      </div>
                      <span className="mcp-pause-pill" aria-hidden="true">
                        <Pause size={11} />
                      </span>
                    </div>

                    <span className="mcp-v-divider" aria-hidden="true" />

                    <div className="mcp-alcove-right">
                      <span className="mcp-album is-lg" aria-hidden="true">
                        <Music size={15} />
                      </span>
                      <div className="mcp-track">
                        <strong>Blue Bird</strong>
                        <span className="mcp-lyric-inline">♪ Habataitara modoranai to itte</span>
                      </div>
                      <div className="mcp-glyph-row" aria-hidden="true">
                        <span className="mcp-glyph-btn"><SkipBack size={12} /></span>
                        <span className="mcp-glyph-btn is-primary"><Play size={12} /></span>
                        <span className="mcp-glyph-btn"><SkipForward size={12} /></span>
                        <span className="mcp-glyph-btn is-subtle"><Sparkles size={11} /></span>
                      </div>
                    </div>
                  </div>
                )}

                {prefs.layout === 'music_stage' && (
                  <div className="mcp-stage-layout">
                    <div className="mcp-whisper-strip">
                      <div className="mcp-whisper-left">
                        {prefs.showAvatar && (
                          <span className="mcp-ring-xs" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                              <circle className="mcp-ring-bg" cx="12" cy="12" r="9.5" />
                              <circle className="mcp-ring-fg" cx="12" cy="12" r="9.5" />
                            </svg>
                            <span className="mcp-avatar-xs">
                              {settings.profileAvatar ? (
                                <img src={settings.profileAvatar} alt="" width={16} height={16} />
                              ) : (
                                initials || 'M'
                              )}
                            </span>
                          </span>
                        )}
                        <span className="mcp-time-whisper">24:35</span>
                        <span className="mcp-dot-sep" aria-hidden="true" />
                        <span className="mcp-status">{line || (en ? 'Deep Focus' : 'Tập trung sâu')}</span>
                      </div>
                      <div className="mcp-glyph-row" aria-hidden="true">
                        <span className="mcp-pause-pill is-sm"><Pause size={10} /></span>
                        <span className="mcp-glyph-btn is-subtle"><Sparkles size={11} /></span>
                      </div>
                    </div>

                    <span className="mcp-h-divider" aria-hidden="true" />

                    <div className="mcp-music-body">
                      <span className="mcp-album is-stage" aria-hidden="true">
                        <Music size={17} />
                      </span>
                      <div className="mcp-stage-center">
                        <div className="mcp-stage-meta">
                          <strong>Blue Bird</strong>
                          <small>Ikimonogakari</small>
                        </div>
                        <div className="mcp-exp-verse">
                          <span>Habataitara modoranai to itte</span>
                          <small>Mezashita no wa aoi aoi ano sora</small>
                        </div>
                      </div>
                      <div className="mcp-glyph-row" aria-hidden="true">
                        <span className="mcp-glyph-btn"><SkipBack size={12} /></span>
                        <span className="mcp-glyph-btn is-primary"><Play size={13} /></span>
                        <span className="mcp-glyph-btn"><SkipForward size={12} /></span>
                      </div>
                    </div>
                  </div>
                )}

                {prefs.layout === 'cinema_bar' && (
                  <div className="mcp-cinema-row">
                    <div className="mcp-cinema-left">
                      {prefs.showAvatar && (
                        <span className="mcp-ring-cinema" aria-hidden="true">
                          <svg viewBox="0 0 32 32">
                            <circle className="mcp-ring-bg" cx="16" cy="16" r="13.5" />
                            <circle className="mcp-ring-fg" cx="16" cy="16" r="13.5" />
                          </svg>
                          <span className="mcp-avatar-cinema">
                            {settings.profileAvatar ? (
                              <img src={settings.profileAvatar} alt="" width={22} height={22} />
                            ) : (
                              initials || 'M'
                            )}
                          </span>
                        </span>
                      )}
                      <span className="mcp-time-cinema">24:35</span>
                      <span className="mcp-pause-pill is-sm" aria-hidden="true">
                        <Pause size={10} />
                      </span>
                    </div>

                    <span className="mcp-v-divider is-short" aria-hidden="true" />

                    <div className="mcp-cinema-center">
                      <span className="mcp-album is-sm" aria-hidden="true">
                        <Music size={13} />
                      </span>
                      <div className="mcp-track">
                        <strong>Blue Bird</strong>
                        <span className="mcp-lyric-inline">♪ Habataitara modoranai...</span>
                      </div>
                      {prefs.showWaveform && (
                        <span className="mcp-wave" aria-hidden="true">
                          <span /><span /><span /><span /><span />
                        </span>
                      )}
                    </div>

                    <div className="mcp-glyph-row" aria-hidden="true">
                      <span className="mcp-glyph-btn"><SkipBack size={11} /></span>
                      <span className="mcp-glyph-btn is-primary"><Play size={12} /></span>
                      <span className="mcp-glyph-btn"><SkipForward size={11} /></span>
                    </div>
                  </div>
                )}

                {previewReaction && (() => {
                  const meta = REACTION_TEST_ITEMS.find((it) => it.kind === previewReaction) ?? REACTION_TEST_ITEMS[0];
                  const ctaLabel = en ? meta.ctaEn : meta.ctaVi;
                  return (
                    <div className={`mcp-reaction-preview is-${meta.kind}`}>
                      <span className="mcp-rx-emblem" aria-hidden="true">{meta.glyph}</span>
                      <div className="mcp-rx-copy">
                        <strong>{en ? meta.titleEn : meta.titleVi}</strong>
                        <span>{en ? meta.subEn : meta.subVi}</span>
                      </div>
                      {ctaLabel && <span className="mcp-rx-cta">{ctaLabel}</span>}
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        </motion.div>
        <span className="mcp-stage-hint">
          {prefs.hoverExpand
            ? en
              ? 'Hover to preview expanded Dynamic Island'
              : 'Rê chuột vào để xem thử Dynamic Island mở rộng'
            : en
              ? 'Click to toggle preview'
              : 'Bấm vào để xem thử mở rộng'}
        </span>
      </div>

      {/* Island Reactions (Thumbs-Up Like, Glare, Music Vibe, Patrol & Preview) — Front & Center */}
      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-reactions" className="settings-label">
            {en ? 'Expressive pop-up reactions (Like 👍)' : 'Chế độ biểu cảm Dynamic Island'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Animated Mochi expressions, music vibe, binoculars patrol, glare & 1-click previews.'
              : 'Biểu cảm Mochi 60fps: Like 3D, Quẩy nhạc, Ống nhòm canh chừng, Mắt liếc & nút xem thử.'}
          </p>
        </div>
        <div className="settings-row-actions">
          <ToggleSwitch
            id="toggle-island-reactions"
            checked={prefs.reactionsEnabled}
            label={en ? 'Expressive pop-up reactions' : 'Chế độ biểu cảm Dynamic Island'}
            onChange={(next) => save({ reactionsEnabled: next })}
          />
        </div>
      </div>

      {prefs.reactionsEnabled && (
        <div className="settings-subpanel">
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label" id="island-reaction-style-label">
                {en ? 'Expression personality' : 'Phong cách biểu cảm'}
              </span>
            </div>
            <div className="segmented-track" role="radiogroup" aria-labelledby="island-reaction-style-label">
              {REACTION_STYLES.map((st) => {
                const active = prefs.reactionStyle === st;
                return (
                  <button
                    key={st}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`segmented-btn${active ? ' is-active' : ''}`}
                    onClick={() => save({ reactionStyle: st })}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-island-rx-style-pill"
                        className="segmented-pill"
                        transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label">{reactionStyleLabel(st, en)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-row mcp-row-wrap">
            <div className="settings-row-info">
              <span className="settings-label" id="island-reaction-freq-label">
                {en ? 'Expression frequency' : 'Tần suất xuất hiện'}
              </span>
              <p className="settings-hint">
                {en
                  ? 'Quiet: only key milestones (Focus complete, Streak, Distraction). Balanced/More: calm ambient pop-ups.'
                  : 'Ít: chỉ hiện ở các mốc quan trọng (Hoàn thành Focus, Lên chuỗi, Cảnh báo URL), không tự bật làm phiền.'}
              </p>
            </div>
            <div className="segmented-track mcp-segmented-nowrap" role="radiogroup" aria-labelledby="island-reaction-freq-label">
              {REACTION_FREQUENCIES.map((freq) => {
                const active = prefs.reactionFrequency === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`segmented-btn${active ? ' is-active' : ''}`}
                    onClick={() => save({ reactionFrequency: freq })}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-island-rx-freq-pill"
                        className="segmented-pill"
                        transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label">{reactionFreqLabel(freq, en)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-island-compact-secondary" className="settings-label">
                {en ? 'Keep ambient reactions compact (pill only)' : 'Hiện gọn biểu cảm phụ (không tự bung to)'}
              </label>
              <p className="settings-hint">
                {en
                  ? 'Secondary reactions (Patrol, Music vibe, Idle greeting) stay as a compact badge; milestones still expand fully.'
                  : 'Biểu cảm phụ (Canh chừng, Quẩy nhạc, Hỏi thăm) chỉ hiện gọn trên thanh nhỏ; mốc lớn vẫn bung Showtime.'}
              </p>
            </div>
            <ToggleSwitch
              id="toggle-island-compact-secondary"
              checked={prefs.reactionCompactSecondary}
              label={en ? 'Keep ambient reactions compact' : 'Hiện gọn biểu cảm phụ'}
              onChange={(next) => save({ reactionCompactSecondary: next })}
            />
          </div>

          <div className="mcp-rx-tray" role="group" aria-label={en ? 'Test island reactions' : 'Xem trước các hiệu ứng biểu cảm'}>
            {REACTION_TEST_ITEMS.map((item) => (
              <button
                key={item.kind}
                type="button"
                className={`mcp-rx-chip${previewReaction === item.kind ? ' is-active' : ''}`}
                onClick={() => handleTestReaction(item.kind)}
                data-testid={item.kind === 'focus_complete' ? 'preview-island-reaction' : `preview-rx-${item.kind}`}
              >
                <span className="mcp-rx-chip-glyph" aria-hidden="true">{item.glyph}</span>
                <span>{en ? item.labelEn : item.labelVi}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MacBook Layout */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-layout-label">
            {en ? 'MacBook layout' : 'Bố cục MacBook'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-layout-label">
          {LAYOUTS.map((lt) => {
            const active = prefs.layout === lt;
            return (
              <button
                key={lt}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ layout: lt })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-layout-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{layoutLabel(lt)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Island Material Style */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-style-label">
            {en ? 'Glass style' : 'Chất liệu kính'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-style-label">
          {STYLES.map((st) => {
            const active = prefs.style === st;
            return (
              <button
                key={st}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ style: st })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-style-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{styleLabel(st, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated LED Border Mode (7-Color Rainbow & Multi-Color) */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-led-label">
            {en ? 'LED running border' : 'Viền LED chạy quanh đảo'}
          </span>
          <p className="settings-hint">
            {en
              ? 'Smooth GPU-accelerated 7-color rainbow or themed running glow around the pill.'
              : 'Viền sáng 7 sắc cầu vồng hoặc dải màu chạy vòng quanh Dynamic Island.'}
          </p>
        </div>
        <div className="mcp-led-grid" role="radiogroup" aria-labelledby="island-led-label">
          {LED_MODES.map((lm) => {
            const active = prefs.ledMode === lm.id;
            return (
              <button
                key={lm.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`island-led-${lm.id}`}
                className={`mcp-led-chip${active ? ' is-active' : ''}`}
                onClick={() => save({ ledMode: lm.id })}
              >
                <span className="mcp-led-dot" style={{ background: lm.dot }} aria-hidden="true" />
                <span>{en ? lm.labelEn : lm.labelVi}</span>
              </button>
            );
          })}
        </div>
      </div>

      {prefs.ledMode !== 'off' && (
        <div className="settings-subpanel">
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label" id="island-led-speed-label">
                {en ? 'LED speed' : 'Tốc độ chạy LED'}
              </span>
            </div>
            <div className="segmented-track" role="radiogroup" aria-labelledby="island-led-speed-label">
              {LED_SPEEDS.map((sp) => {
                const active = prefs.ledSpeed === sp;
                return (
                  <button
                    key={sp}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`segmented-btn${active ? ' is-active' : ''}`}
                    onClick={() => save({ ledSpeed: sp })}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-island-led-speed-pill"
                        className="segmented-pill"
                        transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label">{ledSpeedLabel(sp, en)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-label" id="island-led-glow-label">
                {en ? 'LED glow intensity' : 'Độ sáng tỏa LED'}
              </span>
            </div>
            <div className="segmented-track" role="radiogroup" aria-labelledby="island-led-glow-label">
              {LED_GLOWS.map((gl) => {
                const active = prefs.ledGlow === gl;
                return (
                  <button
                    key={gl}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`segmented-btn${active ? ' is-active' : ''}`}
                    onClick={() => save({ ledGlow: gl })}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-island-led-glow-pill"
                        className="segmented-pill"
                        transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                        aria-hidden="true"
                      />
                    )}
                    <span className="segmented-label">{ledGlowLabel(gl, en)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Island Transparency Slider */}
      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="island-transparency" className="settings-label">
            {en ? 'Island transparency' : 'Độ trong suốt Dynamic Island'}
          </label>
          <p className="settings-hint tabular-nums">{Math.round(prefs.transparency * 100)}%</p>
        </div>
        <input
          id="island-transparency"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={prefs.transparency}
          onChange={(e) => save({ transparency: Number(e.target.value) })}
        />
      </div>

      {/* Island Wallpaper & Custom Image */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-bg-label">
            {en ? 'Dynamic Island wallpaper' : 'Hình nền Dynamic Island'}
          </span>
          <p className="settings-hint">
            {prefs.bgImage
              ? en
                ? 'Custom image active'
                : 'Đang dùng ảnh nền riêng'
              : en
                ? 'Choose a gradient or upload your own image'
                : 'Chọn nền có sẵn hoặc tải ảnh riêng cho Dynamic Island'}
          </p>
        </div>
        <div className="backup-actions-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => bgFileInputRef.current?.click()}
          >
            <ImagePlus size={13} strokeWidth={2} aria-hidden="true" />
            <span>{en ? 'Upload image' : 'Chọn ảnh'}</span>
          </button>
          {prefs.bgImage && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => save({ bgImage: null })}
            >
              <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
              <span>{en ? 'Clear' : 'Xóa ảnh'}</span>
            </button>
          )}
          <input
            ref={bgFileInputRef}
            type="file"
            accept="image/*"
            aria-label={en ? 'Upload Dynamic Island wallpaper' : 'Tải ảnh nền Dynamic Island'}
            className="sr-only"
            onChange={handleUploadBg}
          />
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-bg-preset-label">
            {en ? 'Wallpaper presets' : 'Mẫu nền nhanh'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-bg-preset-label">
          {BG_PRESETS.map((bp) => {
            const active = !prefs.bgImage && prefs.bgPreset === bp;
            return (
              <button
                key={bp}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ bgPreset: bp, bgImage: null })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-bg-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{bgPresetLabel(bp, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mc-advanced-collapsible">
        <button
          type="button"
          className="mc-advanced-trigger"
          aria-expanded={advancedOpen}
          data-testid="mc-advanced-trigger"
          onClick={() => setAdvancedOpen((v) => !v)}
        >
          <span className="settings-label">
            {en ? 'Advanced & Behavior Options' : 'Tùy chỉnh nâng cao & Hành vi'}
          </span>
          <ChevronDown
            size={16}
            strokeWidth={2}
            className={`mc-advanced-chevron${advancedOpen ? ' is-open' : ''}`}
            aria-hidden="true"
          />
        </button>

        <AnimatePresence initial={false}>
          {advancedOpen && (
            <motion.div
              key="mc-advanced-body"
              className="mc-advanced-body"
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={reduced ? { duration: 0.05 } : { duration: 0.2, ease: MOTION_EASE }}
            >

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-bg-transparent" className="settings-label">
            {en ? 'Glass-transparent wallpaper' : 'Ảnh nền trong suốt như kính'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Blend your wallpaper as frosted glass scaled by transparency'
              : 'Làm mờ ảnh nền trong suốt như kính theo thanh độ trong suốt'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-island-bg-transparent"
          checked={prefs.bgTransparent}
          label={en ? 'Glass-transparent wallpaper' : 'Ảnh nền trong suốt như kính'}
          onChange={(next) => save({ bgTransparent: next })}
        />
      </div>

      {/* Island Size */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-size-label">
            {en ? 'Expanded size' : 'Kích thước mở rộng'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-size-label">
          {SIZES.map((sz) => {
            const active = prefs.size === sz;
            return (
              <button
                key={sz}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ size: sz })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-size-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{sizeLabel(sz, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Island Accent */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-accent-label">
            {en ? 'Glow accent' : 'Màu nhấn & Sóng nhạc'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-accent-label">
          {ACCENTS.map((ac) => {
            const active = prefs.accent === ac;
            return (
              <button
                key={ac}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ accent: ac })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-accent-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{accentLabel(ac, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles */}
      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-mini-avatar" className="settings-label">
            {en ? 'Show my avatar' : 'Hiện avatar của tôi'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-mini-avatar"
          checked={prefs.showAvatar}
          label={en ? 'Show my avatar' : 'Hiện avatar của tôi'}
          onChange={(next) => save({ showAvatar: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-verse" className="settings-label">
            {en ? 'Show verse snippet on compact pill' : 'Hiện đoạn lời nhạc khi thu gọn'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-verse"
          checked={prefs.showCompactLyrics}
          label={en ? 'Show verse snippet on compact pill' : 'Hiện đoạn lời nhạc khi thu gọn'}
          onChange={(next) => save({ showCompactLyrics: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-wave" className="settings-label">
            {en ? 'Show music waveform' : 'Hiện sóng nhạc 5 vạch'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-wave"
          checked={prefs.showWaveform}
          label={en ? 'Show music waveform' : 'Hiện sóng nhạc 5 vạch'}
          onChange={(next) => save({ showWaveform: next })}
        />
      </div>

      {/* Island Anchor (Avoid Browser Tabs) */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-anchor-label">
            {en ? 'Dock position (avoid browser tabs)' : 'Vị trí neo (né thanh tab)'}
          </span>
          <p className="settings-hint">
            {en
              ? 'Choose "Below tabs" to leave Chrome/Edge tabs unobstructed, or hold Alt while hovering to click straight through.'
              : 'Chọn "Dưới thanh tab" để không che tab Chrome/Edge, hoặc giữ phím Alt khi rê chuột để bấm xuyên qua đảo.'}
          </p>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-anchor-label">
          {ANCHORS.map((anc) => {
            const active = prefs.anchor === anc;
            return (
              <button
                key={anc}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ anchor: anc })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-anchor-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{anchorLabel(anc, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-hover" className="settings-label">
            {en ? 'Expand on mouse hover' : 'Tự mở rộng khi rê chuột'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-hover"
          checked={prefs.hoverExpand}
          label={en ? 'Expand on mouse hover' : 'Tự mở rộng khi rê chuột'}
          onChange={(next) => save({ hoverExpand: next })}
        />
      </div>

      {prefs.hoverExpand && (
        <div className="settings-row">
          <div className="settings-row-info">
            <label htmlFor="toggle-island-hover-delay" className="settings-label">
              {en ? 'Hover delay (avoid accidental open)' : 'Chờ nhẹ trước khi mở (tránh rê nhầm)'}
            </label>
          </div>
          <ToggleSwitch
            id="toggle-island-hover-delay"
            checked={prefs.hoverDelay}
            label={en ? 'Hover delay (avoid accidental open)' : 'Chờ nhẹ trước khi mở (tránh rê nhầm)'}
            onChange={(next) => save({ hoverDelay: next })}
          />
        </div>
      )}

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-always" className="settings-label">
            {en ? 'Always show when minimized' : 'Luôn hiện khi thu nhỏ cửa sổ'}
          </label>
        </div>
        <ToggleSwitch
          id="toggle-island-always"
          checked={prefs.alwaysOnMinimize}
          label={en ? 'Always show when minimized' : 'Luôn hiện khi thu nhỏ cửa sổ'}
          onChange={(next) => save({ alwaysOnMinimize: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-hide-capture" className="settings-label">
            {en ? 'Hide in screenshots & screen sharing' : 'Ẩn khi chụp / quay màn hình'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Uses Windows content protection so screenshots capture cleanly without the floating pill.'
              : 'Bật nếu bạn muốn ảnh chụp màn hình sạch, không dính Dynamic Island.'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-island-hide-capture"
          checked={prefs.hideInScreenshots}
          label={en ? 'Hide in screenshots & screen sharing' : 'Ẩn khi chụp / quay màn hình'}
          onChange={(next) => save({ hideInScreenshots: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="island-visibility-label">
            {en ? 'Anti-clutter visibility' : 'Chế độ chống vướng mắt'}
          </span>
          <p className="settings-hint">
            {en
              ? 'Auto-Slim collapses into a sleek 7px hairline progress bar after 8s; Event-Only stays hidden until hover or alerts.'
              : 'Vạch mảnh 8s thu gọn thành thanh tiến độ siêu mảnh; Chỉ hiện sự kiện ẩn hẳn cho tới khi di chuột hoặc có thông báo.'}
          </p>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="island-visibility-label">
          {VISIBILITY_MODES.map((vm) => {
            const active = prefs.visibilityMode === vm;
            return (
              <button
                key={vm}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ visibilityMode: vm })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-island-visibility-pill"
                    className="segmented-pill"
                    transition={MOTION_SPRING}
                  />
                )}
                <span className="segmented-label">{visibilityLabel(vm, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-hide-fullscreen" className="settings-label">
            {en ? 'Auto-hide in Fullscreen' : 'Tự ẩn khi xem Fullscreen'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Hides Dynamic Island automatically during fullscreen lectures, videos, slides, or games.'
              : 'Tự động ẩn hoàn toàn khi bạn mở video bài giảng, thuyết trình, F11 hoặc game toàn màn hình.'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-island-hide-fullscreen"
          checked={prefs.hideOnFullscreen}
          label={en ? 'Auto-hide in Fullscreen' : 'Tự ẩn khi xem Fullscreen'}
          onChange={(next) => save({ hideOnFullscreen: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-calm-mode" className="settings-label">
            {en ? 'Calm Mode during Deep Focus' : 'Tĩnh lặng mắt khi Deep Focus'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Dims to 55% opacity, pauses waveform bars, hides scrolling lyrics and silences Focus nudges and battery toasts until hovered.'
              : 'Khi không di chuột vào, đảo tự giảm độ sáng (~55%), tắt sóng nhạc nhảy, ẩn lời bài hát và tắt nhắc nhở/thông báo pin để khỏi hút mắt.'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-island-calm-mode"
          checked={prefs.calmMode}
          label={en ? 'Calm Mode during Deep Focus' : 'Tĩnh lặng mắt khi Deep Focus'}
          onChange={(next) => save({ calmMode: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <label htmlFor="toggle-island-smart-ghost" className="settings-label">
            {en ? 'Smart Ghost hover-intent' : 'Né chuột thông minh (Smart Ghost)'}
          </label>
          <p className="settings-hint">
            {en
              ? 'Quick cursor passes dim to 18% and click through to browser tabs; hover 250ms to open controls.'
              : 'Lướt chuột nhanh qua mép trên để chọn tab Chrome sẽ tự mờ 18% & bấm xuyên qua; dừng chuột 250ms mới mở bảng điều khiển.'}
          </p>
        </div>
        <ToggleSwitch
          id="toggle-island-smart-ghost"
          checked={prefs.smartGhost}
          label={en ? 'Smart Ghost hover-intent' : 'Né chuột thông minh (Smart Ghost)'}
          onChange={(next) => save({ smartGhost: next })}
        />
      </div>

      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label" id="mini-status-label">
            {en ? 'Status line' : 'Dòng trạng thái'}
          </span>
        </div>
        <div className="segmented-track" role="radiogroup" aria-labelledby="mini-status-label">
          {MODES.map((m) => {
            const active = prefs.statusMode === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => save({ statusMode: m })}
              >
                {active && (
                  <motion.span
                    layoutId="settings-mini-status-pill"
                    className="segmented-pill"
                    transition={reduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{modeLabel(m, en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {prefs.statusMode === 'custom' && (
        <div className="settings-row">
          <div className="settings-row-info">
            <label htmlFor="mini-custom-status" className="settings-label">
              {en ? 'Your line' : 'Câu của bạn'}
            </label>
          </div>
          <input
            id="mini-custom-status"
            className="field-input mcp-input"
            type="text"
            maxLength={MINI_CLOCK_CUSTOM_MAX}
            value={draft}
            placeholder={en ? 'Deep work, back at 3pm' : 'Đang chạy deadline, 3h quay lại'}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => save({ customStatus: draft.trim() })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        </div>
      )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
