import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef, useState } from 'react';
import { BACKGROUND_GRADIENTS } from '../lib/appearance';
import { resolveMediaUrl } from '../lib/media-store';
import { MOTION_EASE } from '../motion';
import type { BackgroundSettings } from '../types';
import { interleavedGradientNoise } from '../lib/noise';
import { resolveSceneShader } from '../lib/scene-shaders';
import { ShaderSceneLayer } from './ShaderSceneLayer';

let grainUrl: string | null = null;

/** 64x64 blue-noise-like tile (data URL), generated once; overlaid to kill gradient banding. */
function getGrainUrl(): string | null {
  if (grainUrl !== null || typeof document === 'undefined') return grainUrl;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const v = Math.round(interleavedGradientNoise(x, y) * 255);
      const i = (y * 64 + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  grainUrl = c.toDataURL('image/png');
  return grainUrl;
}

export interface GlobalBackgroundProps {
  background: BackgroundSettings;
  glassDimming?: number;
  resolvedTheme: 'light' | 'dark';
  allowVideo?: boolean;
}

function GlobalBackgroundImpl({
  background,
  glassDimming = 0,
  resolvedTheme,
  allowVideo = true,
}: GlobalBackgroundProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [displayedImageUrl, setDisplayedImageUrl] = useState<string | null>(null);
  const [assetError, setAssetError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isMedia = background.kind === 'image' || background.kind === 'video';
  const assetKey = isMedia ? background.assetKey : null;

  // Resolve assetKey -> object URL cleanly and revoke on change/unmount
  useEffect(() => {
    if (!assetKey) {
      return;
    }

    let cancelled = false;
    let revokeFn: (() => void) | undefined;

    resolveMediaUrl(assetKey)
      .then((res) => {
        if (cancelled) {
          res?.revoke?.();
          return;
        }
        if (!res || !res.url) {
          setResolvedUrl(null);
          setAssetError(true);
          return;
        }
        revokeFn = res.revoke;
        setAssetError(false);
        setResolvedUrl(res.url);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedUrl(null);
          setAssetError(true);
        }
      });

    return () => {
      cancelled = true;
      revokeFn?.();
    };
  }, [assetKey]);

  const activeResolvedUrl = assetKey ? resolvedUrl : null;
  const activeError = assetKey ? assetError : false;

  // Preload incoming image before swapping to avoid black flashes
  useEffect(() => {
    if (background.kind !== 'image' || !activeResolvedUrl) {
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!cancelled) {
        setAssetError(false);
        setDisplayedImageUrl(activeResolvedUrl);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setAssetError(true);
      }
    };
    img.src = activeResolvedUrl;

    return () => {
      cancelled = true;
    };
  }, [background.kind, activeResolvedUrl]);

  const activeImageUrl = background.kind === 'image' && activeResolvedUrl ? displayedImageUrl : null;

  // Sync video playback with paused, allowVideo, reduced-motion, and visibilityState
  useEffect(() => {
    const video = videoRef.current;
    if (!video || background.kind !== 'video') return;

    const syncPlayback = () => {
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (!allowVideo || background.paused || prefersReduced || hidden) {
        video.pause();
      } else {
        video.play().catch(() => {});
      }
    };

    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => document.removeEventListener('visibilitychange', syncPlayback);
  }, [background.kind, background.paused, allowVideo, prefersReduced, activeResolvedUrl]);

  if (background.kind === 'original' || activeError) {
    return null;
  }

  const filterValue = `brightness(${background.brightness})${
    background.blurPx > 0 ? ` blur(${background.blurPx}px)` : ''
  }`;
  const objectFit = background.fit === 'stretch' ? 'fill' : 'cover';
  const totalDimming = Math.min(0.85, Math.max(0, background.dimming + glassDimming * 0.35));

  const gradientCss =
    background.kind === 'gradient'
      ? (
          BACKGROUND_GRADIENTS.find((g) => g.id === background.gradientId) ??
          BACKGROUND_GRADIENTS[0]
        ).css
      : undefined;

  const shaderId = resolveSceneShader(background, resolvedTheme);

  return (
    <div
      className="global-bg-layer"
      data-testid="global-background"
      data-bg-kind={background.kind}
      data-bg-fit={background.fit}
      aria-hidden="true"
    >
      <AnimatePresence mode="sync" initial={false}>
        {background.kind === 'solid' && (
          <motion.div
            key={`solid-${background.solidColor}`}
            className="global-bg-fill"
            style={{ backgroundColor: background.solidColor, filter: filterValue }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.05 : 0.28, ease: MOTION_EASE }}
          />
        )}

        {background.kind === 'gradient' && gradientCss && (
          <motion.div
            key={`grad-${background.gradientId}`}
            className="global-bg-fill"
            style={{ backgroundImage: gradientCss, filter: filterValue }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.05 : 0.28, ease: MOTION_EASE }}
          />
        )}

        {background.kind === 'image' && activeImageUrl && (
          <motion.img
            key={`img-${activeImageUrl}`}
            src={activeImageUrl}
            alt=""
            decoding="async"
            className="global-bg-media"
            style={{
              objectFit,
              filter: filterValue,
              transform: background.blurPx > 0 ? 'scale(1.04)' : undefined,
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.05 : 0.34, ease: MOTION_EASE }}
          />
        )}

        {background.kind === 'video' && activeResolvedUrl && (
          allowVideo ? (
            <motion.video
              key={`vid-${activeResolvedUrl}`}
              ref={videoRef}
              src={activeResolvedUrl}
              muted
              loop
              playsInline
              autoPlay={!background.paused && !prefersReduced}
              onError={() => setAssetError(true)}
              className="global-bg-media"
              style={{
                objectFit,
                filter: filterValue,
                transform: background.blurPx > 0 ? 'scale(1.04)' : undefined,
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0.05 : 0.34, ease: MOTION_EASE }}
            />
          ) : (
            <motion.div
              key={`vid-static-${activeResolvedUrl}`}
              className="global-bg-fill"
              style={{
                backgroundColor: resolvedTheme === 'dark' ? '#131722' : '#f4ede3',
                filter: filterValue,
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: MOTION_EASE }}
            />
          )
        )}
      </AnimatePresence>

      <ShaderSceneLayer
        shaderId={shaderId}
        resolvedTheme={resolvedTheme}
        paused={background.paused}
      />

      {totalDimming > 0 && (
        <div
          className="global-bg-scrim"
          style={{
            backgroundColor:
              resolvedTheme === 'dark'
                ? `rgba(10, 12, 18, ${totalDimming})`
                : `rgba(24, 20, 16, ${totalDimming * 0.72})`,
          }}
        />
      )}
      {background.kind !== 'video' && (
        <div className="global-bg-grain" style={{ backgroundImage: `url(${getGrainUrl() ?? ''})` }} />
      )}
    </div>
  );
}

export const GlobalBackground = memo(GlobalBackgroundImpl);
