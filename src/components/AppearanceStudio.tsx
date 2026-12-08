import {
  AlertTriangle,
  Film,
  Image as ImageIcon,
  Layers,
  Monitor,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  BACKGROUND_GRADIENTS,
  computeRecommendedResolution,
  evaluateMediaQuality,
  GLASS_PRESETS,
  sampleImageLuminance,
} from '../lib/appearance';
import { deleteCustomMedia, resolveMediaUrl, saveCustomMedia, validateMediaFile } from '../lib/media-store';
import { MOTION_SPRING } from '../motion';
import type {
  AppLanguage,
  BackgroundFit,
  BackgroundSettings,
  GlassPresetId,
  GlassSettings,
  RecentBackground,
  Settings,
  ThemeMode,
} from '../types';

export interface AppearanceStudioProps {
  themeMode: ThemeMode;
  background: BackgroundSettings;
  glass: GlassSettings;
  resolvedTheme: 'light' | 'dark';
  language: AppLanguage;
  onUpdateSettings: (partial: Partial<Settings>) => void;
}

const SOLID_SWATCHES = ['#f6efe4', '#eef3f8', '#eef6f0', '#f7eceb', '#1b2029', '#141922'];

const GLASS_PRESET_IDS: GlassPresetId[] = [
  'original',
  'soft',
  'frosted',
  'crystal',
  'midnight',
  'dark_glass',
  'custom',
];

function presetLabel(id: GlassPresetId, en: boolean): string {
  switch (id) {
    case 'original':
      return en ? 'Original' : 'Nguyên bản';
    case 'soft':
      return en ? 'Soft' : 'Mềm dịu';
    case 'frosted':
      return en ? 'Frosted' : 'Mờ sương';
    case 'crystal':
      return en ? 'Crystal' : 'Trong suốt';
    case 'midnight':
      return en ? 'Midnight' : 'Đêm sâu';
    case 'dark_glass':
      return en ? 'Dark Glass' : 'Kính tối';
    case 'custom':
    default:
      return en ? 'Custom' : 'Tùy chỉnh';
  }
}

function suggestGlassForLuminance(avgLum: number | undefined, en: boolean): string | null {
  if (avgLum === undefined) return null;
  if (avgLum < 0.35) {
    return en
      ? 'Dark wallpaper detected — "Dark Glass" or "Midnight" keeps cards crisp and translucent.'
      : 'Ảnh nền tối — "Kính tối (Dark Glass)" hoặc "Đêm sâu" cho độ trong sâu rất đẹp.';
  }
  if (avgLum > 0.72) {
    return en
      ? 'Bright wallpaper detected — "Frosted" or enabling Readability Protection is recommended.'
      : 'Ảnh nền sáng — gợi ý chọn kính "Mờ sương" hoặc bật Bảo vệ độ rõ.';
  }
  return en
    ? 'Balanced wallpaper — "Dark Glass" or "Crystal" pairs well.'
    : 'Ảnh nền cân bằng — "Kính tối (Dark Glass)" hoặc "Trong suốt" rất hợp.';
}

async function measureMedia(
  url: string,
  kind: 'image' | 'video'
): Promise<{ width: number; height: number; avgLuminance?: number }> {
  if (kind === 'image') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let avgLuminance: number | undefined;
        try {
          avgLuminance = sampleImageLuminance(img);
        } catch {
          avgLuminance = undefined;
        }
        resolve({ width: img.naturalWidth || 0, height: img.naturalHeight || 0, avgLuminance });
      };
      img.onerror = () => resolve({ width: 0, height: 0 });
      img.src = url;
    });
  }

  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.onloadedmetadata = () => {
      resolve({ width: vid.videoWidth || 0, height: vid.videoHeight || 0 });
    };
    vid.onerror = () => resolve({ width: 0, height: 0 });
    vid.src = url;
  });
}

export function AppearanceStudio({
  themeMode,
  background,
  glass,
  resolvedTheme,
  language,
  onUpdateSettings,
}: AppearanceStudioProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const rec = useMemo(() => {
    if (typeof window === 'undefined') {
      return computeRecommendedResolution(1440, 900, 1920, 1080, 1);
    }
    return computeRecommendedResolution(
      window.innerWidth,
      window.innerHeight,
      window.screen.width,
      window.screen.height,
      window.devicePixelRatio || 1
    );
  }, []);

  useEffect(() => {
    if (!background.assetKey) {
      return;
    }
    let cancelled = false;
    let revoke: (() => void) | undefined;
    resolveMediaUrl(background.assetKey)
      .then((res) => {
        if (cancelled) {
          res?.revoke?.();
          return;
        }
        revoke = res?.revoke;
        setPreviewUrl(res?.url ?? null);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(null);
      });
    return () => {
      cancelled = true;
      revoke?.();
    };
  }, [background.assetKey]);

  const activePreviewUrl = background.assetKey ? previewUrl : null;

  const updateBg = (patch: Partial<BackgroundSettings>) => {
    const nextBg = { ...background, ...patch };
    const shouldAutoDarkGlass =
      nextBg.kind !== 'original' && glass.preset === 'original';
    onUpdateSettings(
      shouldAutoDarkGlass
        ? { background: nextBg, glass: GLASS_PRESETS.dark_glass }
        : { background: nextBg }
    );
  };

  const updateGlass = (patch: Partial<GlassSettings>) => {
    onUpdateSettings({ glass: { ...glass, ...patch, preset: patch.preset ?? 'custom' } });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateMediaFile(file);
    if (!validation.ok) {
      setUploadError(
        validation.error === 'too_large'
          ? en
            ? `File exceeds ${validation.maxMb} MB limit.`
            : `Tệp vượt quá giới hạn ${validation.maxMb} MB.`
          : validation.error === 'empty'
            ? en
              ? 'Selected file is empty.'
              : 'Tệp đã chọn bị rỗng.'
            : en
              ? 'Unsupported file format. Please choose an image or MP4/WebM video.'
              : 'Định dạng không hỗ trợ. Vui lòng chọn ảnh hoặc video MP4/WebM.'
      );
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      const saved = await saveCustomMedia(file);
      const resolved = await resolveMediaUrl(saved.assetKey);
      const dims = resolved?.url
        ? await measureMedia(resolved.url, saved.kind)
        : { width: 0, height: 0, avgLuminance: undefined };
      resolved?.revoke?.();

      const entry: RecentBackground = {
        assetKey: saved.assetKey,
        kind: saved.kind,
        name: file.name,
        mime: saved.mime,
        width: dims.width || undefined,
        height: dims.height || undefined,
        avgLuminance: dims.avgLuminance,
        addedAt: new Date().toISOString(),
      };

      const deduped = [entry, ...background.recent.filter((r) => r.assetKey !== saved.assetKey)].slice(0, 6);
      updateBg({
        kind: saved.kind,
        assetKey: saved.assetKey,
        assetName: file.name,
        assetMime: saved.mime,
        assetWidth: dims.width || undefined,
        assetHeight: dims.height || undefined,
        avgLuminance: dims.avgLuminance,
        paused: false,
        recent: deduped,
      });
    } catch {
      setUploadError(
        en ? 'Could not save media file locally.' : 'Không thể lưu tệp nền cục bộ.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveRecent = async (entry: RecentBackground) => {
    const nextRecent = background.recent.filter((r) => r.assetKey !== entry.assetKey);
    const isActive = background.assetKey && entry.assetKey === background.assetKey;
    if (isActive) {
      updateBg({
        kind: 'original',
        assetKey: null,
        assetName: undefined,
        assetMime: undefined,
        assetWidth: undefined,
        assetHeight: undefined,
        avgLuminance: undefined,
        recent: nextRecent,
      });
    } else {
      updateBg({ recent: nextRecent });
    }
    if (entry.assetKey) {
      const stillReferenced = nextRecent.some((r) => r.assetKey === entry.assetKey);
      if (!stillReferenced) {
        await deleteCustomMedia(entry.assetKey).catch(() => {});
      }
    }
  };

  const qualityReport = useMemo(() => {
    if (
      (background.kind !== 'image' && background.kind !== 'video') ||
      !background.assetWidth ||
      !background.assetHeight
    ) {
      return null;
    }
    return evaluateMediaQuality(
      background.assetWidth,
      background.assetHeight,
      rec.windowTarget.width,
      rec.windowTarget.height,
      background.fit
    );
  }, [background.kind, background.assetWidth, background.assetHeight, background.fit, rec]);

  const lumHint = suggestGlassForLuminance(background.avgLuminance, en);

  return (
    <div className="appearance-studio" data-testid="appearance-studio">
      {/* Theme Mode */}
      <div className="settings-row">
        <div className="settings-row-info">
          <span className="settings-label">
            <Sun size={14} strokeWidth={2} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
            {en ? 'Theme mode' : 'Chế độ giao diện'}
          </span>
          <p className="settings-hint">
            {en
              ? 'Switch between Light, Dark, or follow Windows system theme'
              : 'Chuyển đổi giữa Sáng, Tối hoặc tự động theo Windows'}
          </p>
        </div>
        <div className="segmented-track" role="radiogroup" aria-label={en ? 'Theme mode' : 'Chế độ giao diện'}>
          {(['light', 'dark', 'auto'] as ThemeMode[]).map((mode) => {
            const active = themeMode === mode;
            const label =
              mode === 'light'
                ? en
                  ? 'Light'
                  : 'Sáng'
                : mode === 'dark'
                  ? en
                    ? 'Dark'
                    : 'Tối'
                  : en
                    ? 'Auto'
                    : 'Tự động';
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`theme-mode-${mode}`}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ themeMode: mode })}
              >
                {active && (
                  <motion.span
                    layoutId="appearance-theme-pill"
                    className="segmented-pill"
                    transition={prefersReduced ? { duration: 0.08 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Background Studio */}
      <div className="appearance-subsection">
        <div className="appearance-subhead">
          <div className="appearance-subhead-title">
            <ImageIcon size={15} strokeWidth={2} aria-hidden="true" />
            <h4>{en ? 'Background Studio' : 'Không gian Hình nền'}</h4>
          </div>
          {background.kind !== 'original' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              data-testid="bg-restore-original"
              onClick={() => updateBg({ kind: 'original', assetKey: null })}
            >
              <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
              <span>{en ? 'Restore Original' : 'Khôi phục gốc'}</span>
            </button>
          )}
        </div>

        <div className="appearance-rec-box">
          <Monitor size={14} strokeWidth={2} aria-hidden="true" />
          <span className="tabular-nums">
            {en
              ? `Recommended physical px: ${rec.windowTarget.width}×${rec.windowTarget.height} (${rec.windowTarget.aspect}) · Fullscreen ${rec.fullscreenTarget.width}×${rec.fullscreenTarget.height}`
              : `Khuyến nghị độ phân giải thực: ${rec.windowTarget.width}×${rec.windowTarget.height} (${rec.windowTarget.aspect}) · Toàn màn hình ${rec.fullscreenTarget.width}×${rec.fullscreenTarget.height}`}
          </span>
        </div>

        <div className="appearance-bg-actions">
          <input
            ref={fileInputRef}
            id="bg-upload-input"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm"
            className="sr-only"
            data-testid="bg-upload-input"
            aria-label={en ? 'Upload background image or video' : 'Tải ảnh hoặc video nền'}
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="btn btn-sm"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} strokeWidth={2} aria-hidden="true" />
            <span>
              {uploading
                ? en
                  ? 'Saving…'
                  : 'Đang lưu…'
                : en
                  ? 'Upload Image / Video'
                  : 'Chọn Ảnh / Video nền'}
            </span>
          </button>

          <div className="segmented-track" role="radiogroup" aria-label={en ? 'Background fit' : 'Kiểu hiển thị nền'}>
            {(['cover', 'stretch'] as BackgroundFit[]).map((fitMode) => {
              const active = background.fit === fitMode;
              return (
                <button
                  key={fitMode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`bg-fit-${fitMode}`}
                  className={`segmented-btn${active ? ' is-active' : ''}`}
                  onClick={() => updateBg({ fit: fitMode })}
                >
                  {active && (
                    <motion.span
                      layoutId="appearance-fit-pill"
                      className="segmented-pill"
                      transition={prefersReduced ? { duration: 0.08 } : MOTION_SPRING}
                      aria-hidden="true"
                    />
                  )}
                  <span className="segmented-label">
                    {fitMode === 'cover' ? 'Cover' : 'Stretch'}
                  </span>
                </button>
              );
            })}
          </div>

          {background.kind === 'video' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              data-testid="bg-video-pause"
              onClick={() => updateBg({ paused: !background.paused })}
            >
              {background.paused ? (
                <Play size={13} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Pause size={13} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {background.paused
                  ? en
                    ? 'Resume video'
                    : 'Phát video'
                  : en
                    ? 'Pause video'
                    : 'Tạm dừng video'}
              </span>
            </button>
          )}
        </div>

        {uploadError && (
          <p className="form-error-msg" role="alert">
            {uploadError}
          </p>
        )}

        {(background.kind === 'image' || background.kind === 'video') && activePreviewUrl && (
          <div className="appearance-media-preview-row">
            <div className="appearance-media-thumb">
              {background.kind === 'video' ? (
                <Film size={18} strokeWidth={2} aria-hidden="true" />
              ) : (
                <img
                  src={activePreviewUrl}
                  alt={background.assetName ?? ''}
                  width={64}
                  height={40}
                  style={{ objectFit: background.fit === 'stretch' ? 'fill' : 'cover' }}
                />
              )}
            </div>
            <div className="appearance-media-meta">
              <span className="appearance-media-name">
                {background.assetName ?? (en ? 'Custom media' : 'Tệp nền tùy chỉnh')}
              </span>
              {background.assetWidth && background.assetHeight ? (
                <span className="appearance-media-dims tabular-nums">
                  {background.assetWidth}×{background.assetHeight} px
                </span>
              ) : null}
            </div>
          </div>
        )}

        {qualityReport && (qualityReport.lowResolution || qualityReport.distorted) && (
          <div className="appearance-warn-banner" role="status">
            <AlertTriangle size={14} strokeWidth={2} aria-hidden="true" />
            <span>{en ? qualityReport.messageEn : qualityReport.messageVi}</span>
          </div>
        )}

        {lumHint && (
          <div className="appearance-hint-banner">
            <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
            <span>{lumHint}</span>
          </div>
        )}

        {/* Curated Gradients & Solid Swatches */}
        <div className="appearance-swatches-group">
          <span className="appearance-mini-label">
            <Palette size={13} strokeWidth={2} aria-hidden="true" />
            <span>{en ? 'Gradients & Solid Colors' : 'Màu đơn & Dải màu'}</span>
          </span>
          <div className="appearance-swatch-row">
            {BACKGROUND_GRADIENTS.map((grad) => {
              const active = background.kind === 'gradient' && background.gradientId === grad.id;
              return (
                <button
                  key={grad.id}
                  type="button"
                  className={`appearance-swatch${active ? ' is-active' : ''}`}
                  style={{ backgroundImage: grad.css }}
                  aria-label={en ? grad.nameEn : grad.nameVi}
                  title={en ? grad.nameEn : grad.nameVi}
                  data-testid={`bg-gradient-${grad.id}`}
                  onClick={() => updateBg({ kind: 'gradient', gradientId: grad.id })}
                />
              );
            })}
            {SOLID_SWATCHES.map((hex) => {
              const active = background.kind === 'solid' && background.solidColor === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  className={`appearance-swatch${active ? ' is-active' : ''}`}
                  style={{ backgroundColor: hex }}
                  aria-label={`${en ? 'Solid color' : 'Màu đơn'} ${hex}`}
                  title={hex}
                  onClick={() => updateBg({ kind: 'solid', solidColor: hex })}
                />
              );
            })}
            <label htmlFor="bg-solid-picker" className="sr-only">
              {en ? 'Pick custom solid color' : 'Chọn màu đơn tùy chỉnh'}
            </label>
            <input
              id="bg-solid-picker"
              type="color"
              className="appearance-color-picker"
              value={background.solidColor}
              aria-label={en ? 'Pick custom solid color' : 'Chọn màu đơn tùy chỉnh'}
              onChange={(e) => updateBg({ kind: 'solid', solidColor: e.target.value })}
            />
          </div>
        </div>

        {/* Recently Used */}
        {background.recent.length > 0 && (
          <div className="appearance-recent-group">
            <span className="appearance-mini-label">
              {en ? 'Recently used' : 'Đã dùng gần đây'}
            </span>
            <div className="appearance-recent-list">
              {background.recent.map((item) => {
                const isActive = background.assetKey === item.assetKey;
                return (
                  <div key={item.assetKey} className={`appearance-recent-chip${isActive ? ' is-active' : ''}`}>
                    <button
                      type="button"
                      className="appearance-recent-apply"
                      onClick={() =>
                        updateBg({
                          kind: item.kind,
                          assetKey: item.assetKey ?? null,
                          assetName: item.name,
                          assetMime: item.mime,
                          assetWidth: item.width,
                          assetHeight: item.height,
                          avgLuminance: item.avgLuminance,
                        })
                      }
                    >
                      {item.name}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`${en ? 'Remove' : 'Xóa'} ${item.name}`}
                      onClick={() => handleRemoveRecent(item)}
                    >
                      <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Background Sliders */}
        {background.kind !== 'original' && (
          <div className="appearance-sliders-grid">
            <div className="appearance-slider-field">
              <div className="appearance-slider-head">
                <label htmlFor="bg-brightness">{en ? 'Brightness' : 'Độ sáng'}</label>
                <span className="tabular-nums">{Math.round(background.brightness * 100)}%</span>
              </div>
              <input
                id="bg-brightness"
                type="range"
                min={0.5}
                max={1.35}
                step={0.05}
                value={background.brightness}
                onChange={(e) => updateBg({ brightness: Number(e.target.value) })}
              />
            </div>

            <div className="appearance-slider-field">
              <div className="appearance-slider-head">
                <label htmlFor="bg-dimming">{en ? 'Dimming scrim' : 'Lớp làm dịu'}</label>
                <span className="tabular-nums">{Math.round(background.dimming * 100)}%</span>
              </div>
              <input
                id="bg-dimming"
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={background.dimming}
                onChange={(e) => updateBg({ dimming: Number(e.target.value) })}
              />
            </div>

            <div className="appearance-slider-field">
              <div className="appearance-slider-head">
                <label htmlFor="bg-blur">{en ? 'Background blur' : 'Làm mờ nền'}</label>
                <span className="tabular-nums">{background.blurPx}px</span>
              </div>
              <input
                id="bg-blur"
                type="range"
                min={0}
                max={24}
                step={1}
                value={background.blurPx}
                onChange={(e) => updateBg({ blurPx: Number(e.target.value) })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Glass Studio */}
      <div className="appearance-subsection">
        <div className="appearance-subhead">
          <div className="appearance-subhead-title">
            <Layers size={15} strokeWidth={2} aria-hidden="true" />
            <h4>{en ? 'Glass & Surface Studio' : 'Hiệu ứng Kính (Glass Studio)'}</h4>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            data-testid="glass-reset-btn"
            onClick={() => onUpdateSettings({ glass: GLASS_PRESETS.original })}
          >
            <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
            <span>{en ? 'Reset Glass' : 'Mặc định kính'}</span>
          </button>
        </div>

        {/* Live Glass Preview */}
        <div
          className="glass-live-preview"
          data-theme-preview={resolvedTheme}
          style={{
            backdropFilter: `blur(${glass.blurPx}px)`,
            WebkitBackdropFilter: `blur(${glass.blurPx}px)`,
          }}
        >
          <div className="glass-live-preview-card">
            <span className="glass-live-preview-title">
              {en ? 'Live Surface Preview' : 'Xem trước bề mặt kính'}
            </span>
            <span className="glass-live-preview-sub tabular-nums">
              {presetLabel(glass.preset, en)} · {glass.blurPx}px blur · {Math.round(glass.transparency * 100)}%
            </span>
          </div>
        </div>

        {/* Glass Presets */}
        <div className="segmented-track appearance-glass-presets" role="radiogroup" aria-label={en ? 'Glass presets' : 'Mẫu kính'}>
          {GLASS_PRESET_IDS.map((pid) => {
            const active = glass.preset === pid;
            return (
              <button
                key={pid}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`glass-preset-${pid}`}
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => {
                  if (pid === 'custom') {
                    updateGlass({ preset: 'custom' });
                  } else {
                    onUpdateSettings({ glass: GLASS_PRESETS[pid] });
                  }
                }}
              >
                {active && (
                  <motion.span
                    layoutId="appearance-glass-pill"
                    className="segmented-pill"
                    transition={prefersReduced ? { duration: 0.08 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label">{presetLabel(pid, en)}</span>
              </button>
            );
          })}
        </div>

        {/* Glass Sliders */}
        <div className="appearance-sliders-grid">
          <div className="appearance-slider-field">
            <div className="appearance-slider-head">
              <label htmlFor="glass-transparency">{en ? 'Transparency' : 'Độ trong suốt'}</label>
              <span className="tabular-nums">{Math.round(glass.transparency * 100)}%</span>
            </div>
            <input
              id="glass-transparency"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={glass.transparency}
              onChange={(e) => updateGlass({ transparency: Number(e.target.value) })}
            />
          </div>

          <div className="appearance-slider-field">
            <div className="appearance-slider-head">
              <label htmlFor="glass-blur">{en ? 'Backdrop blur' : 'Độ mờ kính'}</label>
              <span className="tabular-nums">{glass.blurPx}px</span>
            </div>
            <input
              id="glass-blur"
              type="range"
              min={0}
              max={36}
              step={1}
              value={glass.blurPx}
              onChange={(e) => updateGlass({ blurPx: Number(e.target.value) })}
            />
          </div>

          <div className="appearance-slider-field">
            <div className="appearance-slider-head">
              <label htmlFor="glass-dimming">{en ? 'Surface tint / dim' : 'Độ tối bề mặt'}</label>
              <span className="tabular-nums">{Math.round(glass.dimming * 100)}%</span>
            </div>
            <input
              id="glass-dimming"
              type="range"
              min={0}
              max={0.6}
              step={0.02}
              value={glass.dimming}
              onChange={(e) => updateGlass({ dimming: Number(e.target.value) })}
            />
          </div>

          <div className="appearance-slider-field">
            <div className="appearance-slider-head">
              <label htmlFor="glass-tint">{en ? 'Color tint' : 'Ánh sắc nền'}</label>
              <span className="tabular-nums">{Math.round(glass.tintStrength * 100)}%</span>
            </div>
            <input
              id="glass-tint"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={glass.tintStrength}
              onChange={(e) => updateGlass({ tintStrength: Number(e.target.value) })}
            />
          </div>

          <div className="appearance-slider-field">
            <div className="appearance-slider-head">
              <label htmlFor="glass-border">{en ? 'Border visibility' : 'Độ rõ viền'}</label>
              <span className="tabular-nums">{Math.round(glass.borderVisibility * 100)}%</span>
            </div>
            <input
              id="glass-border"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={glass.borderVisibility}
              onChange={(e) => updateGlass({ borderVisibility: Number(e.target.value) })}
            />
          </div>

          <div className="appearance-slider-field">
            <div className="appearance-slider-head">
              <label htmlFor="glass-intensity">{en ? 'Effect intensity' : 'Cường độ hiệu ứng'}</label>
              <span className="tabular-nums">{Math.round(glass.intensity * 100)}%</span>
            </div>
            <input
              id="glass-intensity"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={glass.intensity}
              onChange={(e) => updateGlass({ intensity: Number(e.target.value) })}
            />
          </div>
        </div>

        {/* Glass Toggles */}
        <div className="appearance-toggles-row">
          <label className="appearance-check-label" htmlFor="glass-highlights">
            <input
              id="glass-highlights"
              type="checkbox"
              checked={glass.highlights}
              onChange={(e) => updateGlass({ highlights: e.target.checked })}
            />
            <span>{en ? 'Specular edge highlights' : 'Ánh sáng viền kính (Highlights)'}</span>
          </label>

          <label className="appearance-check-label" htmlFor="glass-readability">
            <input
              id="glass-readability"
              type="checkbox"
              checked={glass.readabilityProtection}
              onChange={(e) => updateGlass({ readabilityProtection: e.target.checked })}
            />
            <span>{en ? 'Readability protection' : 'Bảo vệ độ rõ chữ'}</span>
          </label>
        </div>
      </div>
    </div>
  );
}
