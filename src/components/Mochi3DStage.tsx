import { memo, useEffect, useRef, useState } from 'react';
import {
  Mochi3DEngine,
  type Chest3DPhase,
  type Mochi3DMode,
  type Mochi3DMood,
  type RarityTier,
} from '../lib/mochi-3d-engine';
import { getMochiClayAssetUrl, getShop3dAssetUrl } from '../lib/shop-assets';

export interface Mochi3DStageProps {
  mode: Mochi3DMode;
  accessory?: string;
  mood?: Mochi3DMood;
  chestPhase?: Chest3DPhase;
  chestReady?: boolean;
  rarity?: RarityTier;
  still?: boolean;
  autoRotate?: boolean;
  className?: string;
  ariaLabel?: string;
  dragHint?: string;
  onSquish?: () => void;
}

function readDocTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function readBatterySaver(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.perf === 'battery_saver';
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveFallbackImage(mode: Mochi3DMode, mood: Mochi3DMood, accessory: string): string {
  if (mode === 'chest-3d') {
    return getShop3dAssetUrl('chest') ?? './shop-3d/mochi-chest.webp';
  }
  const stageMap: Record<Mochi3DMood, string> = {
    idle: 'neutral',
    happy: 'neutral',
    focused: 'watch',
    sleepy: 'saved',
    alert: 'red',
  };
  return getMochiClayAssetUrl(stageMap[mood], accessory);
}

export const Mochi3DStage = memo(function Mochi3DStage({
  mode,
  accessory = '',
  mood = 'idle',
  chestPhase = 'idle',
  chestReady = true,
  rarity = 'Legendary',
  still = false,
  autoRotate = true,
  className = '',
  ariaLabel,
  dragHint,
  onSquish,
}: Mochi3DStageProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Mochi3DEngine | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(readDocTheme);
  const [batterySaver, setBatterySaver] = useState<boolean>(readBatterySaver);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [webglFailed, setWebglFailed] = useState(false);

  const useFallback = still || batterySaver || reducedMotion || webglFailed;

  // Track theme & battery_saver attribute changes on <html> + reduced-motion media query
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const sync = () => {
      setTheme(readDocTheme());
      setBatterySaver(readBatterySaver());
    };
    const obs = new MutationObserver(sync);
    obs.observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-perf'] });

    let mql: MediaQueryList | null = null;
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mql.matches);
      mql.addEventListener?.('change', onMq);
    }
    return () => {
      obs.disconnect();
      mql?.removeEventListener?.('change', onMq);
    };
  }, []);

  // Mount / tear down WebGL engine cleanly
  useEffect(() => {
    if (useFallback) {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: Mochi3DEngine | null = null;
    try {
      engine = new Mochi3DEngine(canvas, {
        mode,
        accessory,
        mood,
        chestPhase,
        chestReady,
        rarity,
        theme,
        autoRotate,
        onContextLost: () => setWebglFailed(true),
        onContextRestored: () => setWebglFailed(false),
      });
      engineRef.current = engine;
    } catch {
      setWebglFailed(true);
      return;
    }

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && wrapRef.current) {
      ro = new ResizeObserver(() => {
        engine?.resize();
      });
      ro.observe(wrapRef.current);
    }

    return () => {
      ro?.disconnect();
      engine?.destroy();
      if (engineRef.current === engine) {
        engineRef.current = null;
      }
    };
    // Re-create only when mode or fallback status changes; incremental updates go via update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, useFallback]);

  // Push reactive prop updates without recreating WebGL context
  useEffect(() => {
    engineRef.current?.update({
      mode,
      accessory,
      mood,
      chestPhase,
      chestReady,
      rarity,
      theme,
      autoRotate,
    });
  }, [mode, accessory, mood, chestPhase, chestReady, rarity, theme, autoRotate]);

  const fallbackSrc = resolveFallbackImage(mode, mood, accessory);
  const label =
    ariaLabel ??
    (mode === 'chest-3d' ? 'Interactive 3D Mochi Treasure Chest' : 'Interactive 3D Clay Mochi');

  return (
    <div
      ref={wrapRef}
      className={`mochi-3d-stage mochi-3d-stage--${mode}${className ? ` ${className}` : ''}`}
      data-mode={mode}
      data-engine={useFallback ? 'fallback' : 'webgl'}
      data-phase={mode === 'chest-3d' ? chestPhase : undefined}
      data-mood={mode === 'mochi-turntable' ? mood : undefined}
      role="img"
      aria-label={label}
      onClick={() => {
        onSquish?.();
      }}
    >
      {useFallback ? (
        <img
          src={fallbackSrc}
          alt=""
          aria-hidden="true"
          decoding="async"
          draggable={false}
          className="mochi-3d-fallback-img"
        />
      ) : (
        <canvas
          ref={canvasRef}
          className="mochi-3d-canvas"
          aria-hidden="true"
        />
      )}
      {!useFallback && dragHint && (
        <span className="mochi-3d-drag-hint" aria-hidden="true">
          {dragHint}
        </span>
      )}
    </div>
  );
});
