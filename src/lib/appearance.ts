import type { BackgroundFit, GlassPresetId, GlassSettings } from '../types';
import type { PerformanceCapabilities } from './performance';

export interface BackgroundGradientPreset {
  id: string;
  nameVi: string;
  nameEn: string;
  css: string;
  avgLuminance: number;
}

export interface ResolutionTarget {
  width: number;
  height: number;
  aspect: string;
}

export interface ResolutionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  aspect: string;
}

export interface RecommendedResolution {
  windowTarget: ResolutionTarget;
  fullscreenTarget: ResolutionTarget;
  presets: ResolutionPreset[];
}

export interface MediaQualityReport {
  lowResolution: boolean;
  distorted: boolean;
  widthRatio: number;
  heightRatio: number;
  aspectDiffRatio: number;
  messageVi: string | null;
  messageEn: string | null;
}

export const GLASS_PRESETS: Record<Exclude<GlassPresetId, 'custom'>, GlassSettings> = {
  original: {
    preset: 'original',
    transparency: 0.28,
    blurPx: 14,
    dimming: 0.14,
    tintStrength: 0.35,
    borderVisibility: 0.65,
    intensity: 0.7,
    highlights: true,
    readabilityProtection: true,
  },
  soft: {
    preset: 'soft',
    transparency: 0.22,
    blurPx: 12,
    dimming: 0.08,
    tintStrength: 0.24,
    borderVisibility: 0.48,
    intensity: 0.52,
    highlights: false,
    readabilityProtection: true,
  },
  frosted: {
    preset: 'frosted',
    transparency: 0.44,
    blurPx: 24,
    dimming: 0.16,
    tintStrength: 0.42,
    borderVisibility: 0.82,
    intensity: 0.88,
    highlights: true,
    readabilityProtection: true,
  },
  crystal: {
    preset: 'crystal',
    transparency: 0.58,
    blurPx: 18,
    dimming: 0.08,
    tintStrength: 0.16,
    borderVisibility: 0.96,
    intensity: 0.95,
    highlights: true,
    readabilityProtection: true,
  },
  midnight: {
    preset: 'midnight',
    transparency: 0.46,
    blurPx: 22,
    dimming: 0.28,
    tintStrength: 0.56,
    borderVisibility: 0.64,
    intensity: 0.84,
    highlights: true,
    readabilityProtection: true,
  },
  dark_glass: {
    preset: 'dark_glass',
    transparency: 0.78,
    blurPx: 26,
    dimming: 0.18,
    tintStrength: 0.28,
    borderVisibility: 0.94,
    intensity: 0.94,
    highlights: true,
    readabilityProtection: true,
  },
};

export const BACKGROUND_GRADIENTS: ReadonlyArray<BackgroundGradientPreset> = [
  {
    id: 'warm-cream',
    nameVi: 'Kem ấm giấy',
    nameEn: 'Warm Paper Cream',
    css: 'linear-gradient(135deg, #fbf7f0 0%, #f3e7d6 52%, #e9d9c4 100%)',
    avgLuminance: 0.88,
  },
  {
    id: 'mist-sage',
    nameVi: 'Sương lá xô thơm',
    nameEn: 'Mist Sage',
    css: 'linear-gradient(135deg, #eef5ef 0%, #d8e8dc 55%, #c2dac9 100%)',
    avgLuminance: 0.8,
  },
  {
    id: 'dawn-peach',
    nameVi: 'Bình minh đào nhẹ',
    nameEn: 'Soft Dawn Peach',
    css: 'linear-gradient(135deg, #fff3e6 0%, #f9dec8 50%, #efd0d8 100%)',
    avgLuminance: 0.82,
  },
  {
    id: 'nordic-slate',
    nameVi: 'Xám xanh Bắc Âu',
    nameEn: 'Nordic Slate',
    css: 'linear-gradient(135deg, #dfe7f2 0%, #c5d4e8 50%, #aebfd6 100%)',
    avgLuminance: 0.69,
  },
  {
    id: 'midnight-indigo',
    nameVi: 'Chàm nửa đêm',
    nameEn: 'Midnight Indigo',
    css: 'linear-gradient(135deg, #0f172a 0%, #1e2948 52%, #2b2654 100%)',
    avgLuminance: 0.14,
  },
  {
    id: 'obsidian-ember',
    nameVi: 'Than đá hổ phách',
    nameEn: 'Obsidian Ember',
    css: 'linear-gradient(135deg, #121216 0%, #231a18 55%, #3a241a 100%)',
    avgLuminance: 0.13,
  },
];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function roundAlpha(value: number): string {
  return clamp(value, 0, 1).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

export function resolveGlassCssVars(
  glass: GlassSettings,
  resolvedTheme: 'light' | 'dark',
  hasCustomBg: boolean,
  perfCaps?: Pick<PerformanceCapabilities, 'maxBlurPx' | 'allowGlassSheen'>
): Record<string, string> {
  const transparency = clamp(glass.transparency, 0, 1);
  const intensity = clamp(glass.intensity, 0, 1);
  const tintStrength = clamp(glass.tintStrength, 0, 1);
  const borderVisibility = clamp(glass.borderVisibility, 0, 1);
  const dimming = clamp(glass.dimming, 0, 0.75);
  const maxBlur = perfCaps ? clamp(perfCaps.maxBlurPx, 0, 40) : 40;
  const blurPx = Math.round(clamp(glass.blurPx * (0.4 + 0.6 * intensity), 0, maxBlur));

  // Base surface opacity inversely follows transparency; >85% tapers smoothly to Apple-clear glass
  const baseRawOpacity =
    1 - Math.min(transparency, 0.85) * (0.85 + 0.35 * intensity) + tintStrength * 0.06;
  const ultraRatio = transparency > 0.85 ? clamp((transparency - 0.85) / 0.15, 0, 1) : 0;
  const rawOpacity =
    baseRawOpacity * (1 - ultraRatio) + (0.06 + tintStrength * 0.04) * ultraRatio;
  const preset = glass.preset;
  const isCrystal = preset === 'crystal';
  const isFrosted = preset === 'frosted';
  const isMidnight = preset === 'midnight';
  const isDarkGlass = preset === 'dark_glass';

  // Enforce luminous readability floor when readabilityProtection is active,
  // while letting >85% transparency taper smoothly into Apple-grade ultra-clear glass.
  let minSurfaceOpacity = 0.06;
  let minStrongOpacity = 0.12;
  if (glass.readabilityProtection) {
    if (isDarkGlass) {
      minSurfaceOpacity = hasCustomBg ? 0.22 : 0.34;
      minStrongOpacity = hasCustomBg ? 0.36 : 0.48;
    } else if (hasCustomBg) {
      if (isCrystal) {
        minSurfaceOpacity = resolvedTheme === 'dark' ? 0.44 : 0.42;
        minStrongOpacity = resolvedTheme === 'dark' ? 0.64 : 0.68;
      } else if (isFrosted) {
        minSurfaceOpacity = resolvedTheme === 'dark' ? 0.58 : 0.56;
        minStrongOpacity = resolvedTheme === 'dark' ? 0.74 : 0.78;
      } else if (isMidnight) {
        minSurfaceOpacity = 0.54;
        minStrongOpacity = 0.72;
      } else {
        minSurfaceOpacity = resolvedTheme === 'dark' ? 0.66 : 0.68;
        minStrongOpacity = resolvedTheme === 'dark' ? 0.78 : 0.84;
      }
    } else {
      minSurfaceOpacity = resolvedTheme === 'dark' ? 0.62 : 0.66;
      minStrongOpacity = resolvedTheme === 'dark' ? 0.76 : 0.84;
    }

    if (transparency > 0.85) {
      const ultraRatio = clamp((transparency - 0.85) / 0.15, 0, 1);
      minSurfaceOpacity = minSurfaceOpacity * (1 - ultraRatio) + 0.06 * ultraRatio;
      minStrongOpacity = minStrongOpacity * (1 - ultraRatio) + 0.12 * ultraRatio;
    }
  }

  const surfaceAlpha = clamp(Math.max(rawOpacity, minSurfaceOpacity), 0.06, 0.96);
  const strongAlpha = clamp(Math.max(surfaceAlpha + 0.1, minStrongOpacity), 0.12, 0.98);
  const hoverAlpha = clamp(surfaceAlpha + 0.06, 0.1, 0.97);

  const borderAlpha = isDarkGlass
    ? clamp(borderVisibility * 0.28, 0.12, 0.42)
    : isCrystal
      ? clamp(
          borderVisibility * (resolvedTheme === 'dark' ? 0.38 : 0.72),
          0.06,
          resolvedTheme === 'dark' ? 0.36 : 0.68
        )
      : clamp(
          borderVisibility * (resolvedTheme === 'dark' ? 0.28 : 0.44),
          0.04,
          0.65
        );

  const highlightAlpha = glass.highlights
    ? isDarkGlass
      ? clamp(0.22 + 0.2 * intensity, 0.16, 0.46)
      : clamp(0.16 + 0.36 * intensity * (resolvedTheme === 'dark' ? 0.55 : 1), 0.08, 0.58)
    : 0;
  const highlightSoftAlpha = glass.highlights
    ? clamp(highlightAlpha * 0.55, 0.04, 0.34)
    : 0;

  const saturateNum =
    preset === 'dark_glass'
      ? 1.75
      : preset === 'crystal'
        ? 1.72
        : preset === 'frosted'
          ? 1.48
          : preset === 'midnight'
            ? 1.5
            : preset === 'soft' || preset === 'original'
              ? 1.22
              : 1.12 + 0.6 * intensity;
  const saturateStr = saturateNum.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

  const sheenTop = isDarkGlass
    ? 0.16 + 0.1 * intensity
    : resolvedTheme === 'dark'
      ? 0.12 + 0.1 * intensity
      : 0.24 + 0.18 * intensity;
  const sheenMid = sheenTop * 0.32;
  const allowSheen = perfCaps ? perfCaps.allowGlassSheen : true;
  const glassSheen =
    glass.highlights && allowSheen
      ? `linear-gradient(135deg, rgba(255, 255, 255, ${roundAlpha(sheenTop)}) 0%, rgba(255, 255, 255, ${roundAlpha(sheenMid)}) 38%, rgba(255, 255, 255, 0) 72%)`
      : 'none';

  const minScrim = glass.readabilityProtection && hasCustomBg && transparency <= 0.85 ? 0.14 : 0;
  const scrimAlpha = clamp(Math.max(dimming, minScrim), 0, 0.75);

  const rgb = isDarkGlass
    ? '10, 12, 18'
    : resolvedTheme === 'dark'
      ? isMidnight
        ? '14, 18, 32'
        : '20, 22, 29'
      : '255, 252, 247';

  const borderRgb = '255, 255, 255';
  const scrimRgb = resolvedTheme === 'dark' ? '6, 8, 14' : '15, 18, 24';

  return {
    '--glass-surface': `rgba(${rgb}, ${roundAlpha(surfaceAlpha)})`,
    '--glass-surface-strong': `rgba(${rgb}, ${roundAlpha(strongAlpha)})`,
    '--glass-surface-hover': `rgba(${rgb}, ${roundAlpha(hoverAlpha)})`,
    '--glass-blur': `${blurPx}px`,
    '--glass-saturate': saturateStr,
    '--glass-border': `rgba(${borderRgb}, ${roundAlpha(borderAlpha)})`,
    '--glass-highlight': `rgba(255, 255, 255, ${roundAlpha(highlightAlpha)})`,
    '--glass-highlight-soft': `rgba(255, 255, 255, ${roundAlpha(highlightSoftAlpha)})`,
    '--glass-sheen': glassSheen,
    '--glass-scrim': `rgba(${scrimRgb}, ${roundAlpha(scrimAlpha)})`,
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function formatAspect(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '16:9';
  const ratio = width / height;
  const known: Array<[number, string]> = [
    [16 / 9, '16:9'],
    [16 / 10, '16:10'],
    [21 / 9, '21:9'],
    [32 / 9, '32:9'],
    [3 / 2, '3:2'],
    [4 / 3, '4:3'],
    [1, '1:1'],
  ];
  for (const [target, label] of known) {
    if (Math.abs(ratio - target) / target <= 0.025) {
      return label;
    }
  }
  const d = gcd(width, height);
  const w = Math.round(width / d);
  const h = Math.round(height / d);
  if (w <= 32 && h <= 32) {
    return `${w}:${h}`;
  }
  return `${ratio.toFixed(2)}:1`;
}

/**
 * Computes physical pixel targets from CSS viewport/screen dimensions and devicePixelRatio.
 * Each dimension is scaled by `dpr` at most once (no DPI double-counting).
 */
export function computeRecommendedResolution(
  viewportW: number,
  viewportH: number,
  screenW: number,
  screenH: number,
  dpr: number
): RecommendedResolution {
  const safeDpr = clamp(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, 1, 4);
  const safeVpW = Math.max(320, Number.isFinite(viewportW) ? viewportW : 1280);
  const safeVpH = Math.max(240, Number.isFinite(viewportH) ? viewportH : 800);
  const safeScW = Math.max(safeVpW, Number.isFinite(screenW) ? screenW : 1920);
  const safeScH = Math.max(safeVpH, Number.isFinite(screenH) ? screenH : 1080);

  const winW = Math.round(safeVpW * safeDpr);
  const winH = Math.round(safeVpH * safeDpr);
  const fullW = Math.round(safeScW * safeDpr);
  const fullH = Math.round(safeScH * safeDpr);

  return {
    windowTarget: {
      width: winW,
      height: winH,
      aspect: formatAspect(winW, winH),
    },
    fullscreenTarget: {
      width: fullW,
      height: fullH,
      aspect: formatAspect(fullW, fullH),
    },
    presets: [
      { id: 'fhd', label: 'Full HD (1080p)', width: 1920, height: 1080, aspect: '16:9' },
      { id: 'qhd', label: 'QHD (1440p)', width: 2560, height: 1440, aspect: '16:9' },
      { id: 'uhd', label: '4K UHD (2160p)', width: 3840, height: 2160, aspect: '16:9' },
      { id: 'uwqhd', label: 'Ultrawide (21:9)', width: 3440, height: 1440, aspect: '21:9' },
    ],
  };
}

export function evaluateMediaQuality(
  mediaW: number,
  mediaH: number,
  targetW: number,
  targetH: number,
  fit: BackgroundFit
): MediaQualityReport {
  const safeMediaW = Math.max(1, Number.isFinite(mediaW) ? mediaW : 1);
  const safeMediaH = Math.max(1, Number.isFinite(mediaH) ? mediaH : 1);
  const safeTargetW = Math.max(1, Number.isFinite(targetW) ? targetW : 1);
  const safeTargetH = Math.max(1, Number.isFinite(targetH) ? targetH : 1);

  const widthRatio = safeMediaW / safeTargetW;
  const heightRatio = safeMediaH / safeTargetH;
  const lowResolution = widthRatio < 0.75 || heightRatio < 0.75;

  const mediaAspect = safeMediaW / safeMediaH;
  const targetAspect = safeTargetW / safeTargetH;
  const aspectDiffRatio = Math.abs(mediaAspect - targetAspect) / Math.max(mediaAspect, targetAspect);
  const distorted = fit === 'stretch' && aspectDiffRatio > 0.12;

  let messageVi: string | null = null;
  let messageEn: string | null = null;

  if (lowResolution && distorted) {
    messageVi = `Ảnh/video thấp hơn độ phân giải khuyến nghị (${safeTargetW}×${safeTargetH}) và sẽ bị kéo méo ở chế độ Kéo giãn.`;
    messageEn = `Media is below the recommended resolution (${safeTargetW}×${safeTargetH}) and will look stretched in Stretch mode.`;
  } else if (lowResolution) {
    messageVi = `Độ phân giải (${safeMediaW}×${safeMediaH}) thấp hơn khuyến nghị (${safeTargetW}×${safeTargetH}); hình nền có thể hơi mờ.`;
    messageEn = `Resolution (${safeMediaW}×${safeMediaH}) is below the recommended ${safeTargetW}×${safeTargetH}; background may look soft.`;
  } else if (distorted) {
    messageVi = 'Tỷ lệ khung hình khác với cửa sổ — chế độ Kéo giãn có thể làm méo hình. Nên dùng Phủ kín (Cover).';
    messageEn = 'Aspect ratio differs from the window — Stretch mode may distort the image. Cover mode is recommended.';
  }

  return {
    lowResolution,
    distorted,
    widthRatio,
    heightRatio,
    aspectDiffRatio,
    messageVi,
    messageEn,
  };
}

/**
 * Samples average perceptual luminance (0..1) from an image, video frame, or canvas.
 * Returns 0.5 safely if canvas is unavailable or tainted by CORS.
 */
export function sampleImageLuminance(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): number {
  if (typeof document === 'undefined') return 0.5;
  try {
    const canvas = document.createElement('canvas');
    const size = 24;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0.5;

    ctx.drawImage(source, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    let total = 0;
    const pixelCount = size * size;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      total += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return clamp(total / pixelCount, 0, 1);
  } catch {
    return 0.5;
  }
}
