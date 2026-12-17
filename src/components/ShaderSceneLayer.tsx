import { useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef, useState } from 'react';
import {
  createShaderSceneEngine,
  type SceneShaderId,
  type ShaderSceneEngine,
} from '../lib/scene-shaders';

export interface ShaderSceneLayerProps {
  shaderId: SceneShaderId | null;
  resolvedTheme: 'light' | 'dark';
  paused?: boolean;
  disabled?: boolean;
}

function readRootFlags() {
  if (typeof document === 'undefined') {
    return { batterySaver: false, exam: false, maxDpr: 1.25 };
  }
  const ds = document.documentElement.dataset;
  return {
    batterySaver: ds.perf === 'battery_saver',
    exam: ds.exam === 'true',
    maxDpr: ds.perf === 'balanced' ? 1.0 : 1.25,
  };
}

function ShaderSceneLayerImpl({
  shaderId,
  resolvedTheme,
  paused = false,
  disabled = false,
}: ShaderSceneLayerProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ShaderSceneEngine | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [flags, setFlags] = useState(readRootFlags);
  const [docHidden, setDocHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFlags = () => setFlags(readRootFlags());
    const observer = new MutationObserver(syncFlags);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-perf', 'data-exam'],
    });
    const onVisibility = () => {
      setDocHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const isDisabled = disabled || prefersReduced || flags.batterySaver || flags.exam || !shaderId;
  const isPaused = paused || docHidden;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (isDisabled || contextLost || !canvas || !shaderId) {
      engineRef.current?.destroy();
      engineRef.current = null;
      return;
    }

    const engine = createShaderSceneEngine(canvas, shaderId, resolvedTheme === 'dark', {
      maxDpr: flags.maxDpr,
      onContextLost: () => setContextLost(true),
    });

    if (!engine) {
      setContextLost(true);
      return;
    }
    engineRef.current = engine;
    engine.setPaused(isPaused);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => engine.resize())
        : null;
    ro?.observe(canvas);

    return () => {
      ro?.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, [isDisabled, contextLost, resolvedTheme]);

  useEffect(() => {
    if (!engineRef.current || !shaderId) return;
    engineRef.current.setShader(shaderId);
  }, [shaderId]);

  useEffect(() => {
    engineRef.current?.setPaused(isPaused);
  }, [isPaused]);

  useEffect(() => {
    engineRef.current?.setMaxDpr(flags.maxDpr);
  }, [flags.maxDpr]);

  if (isDisabled) return null;

  if (contextLost) {
    return (
      <div
        className="shader-scene-fallback"
        data-testid="shader-scene-fallback"
        data-shader={shaderId}
        aria-hidden="true"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="shader-scene-layer"
      data-testid="shader-scene-layer"
      data-shader={shaderId}
      aria-hidden="true"
    />
  );
}

export const ShaderSceneLayer = memo(ShaderSceneLayerImpl);
