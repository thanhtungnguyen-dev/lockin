import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { getVfxEngine, type VfxSnapshot } from '../lib/vfx-engine';
import { useVfxQuality } from '../lib/vfx-react';
import type { AppLanguage } from '../types';

function useEngineSnapshot(intervalMs: number): VfxSnapshot {
  const [snap, setSnap] = useState<VfxSnapshot>(() => getVfxEngine().snapshot());
  useEffect(() => {
    const id = window.setInterval(() => setSnap(getVfxEngine().snapshot()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return snap;
}

const fmt = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : '–');

/** Small fixed overlay with fps, frame time, particle count and quality level. */
export function VfxDebugHud({ language }: { language: AppLanguage }) {
  const snap = useEngineSnapshot(500);
  const en = language === 'en';
  const measuring = snap.samples < 30;
  return (
    <output className="vfx-hud" data-testid="vfx-debug-hud" aria-live="off">
      <span className="vfx-hud-row">
        <b>{measuring ? '–' : Math.round(snap.fps)}</b> fps
      </span>
      <span className="vfx-hud-row">
        p50 {measuring ? '–' : fmt(snap.frameP50)} · p95 {measuring ? '–' : fmt(snap.frameP95)} ms
      </span>
      <span className="vfx-hud-row">
        JS p95 {measuring ? '–' : fmt(snap.workP95)} ms
      </span>
      <span className="vfx-hud-row">
        {en ? 'particles' : 'hạt'} {snap.particles} · L{snap.level}
        {snap.locked ? (en ? ' · locked' : ' · khóa') : ''}
      </span>
      <span className="vfx-hud-row">
        {snap.running ? (en ? 'running' : 'đang chạy') : en ? 'paused' : 'tạm dừng'} · {snap.subscribers}
      </span>
    </output>
  );
}

function usePureZenActive(): boolean {
  const [zen, setZen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.querySelector('[data-zen="true"]')),
  );
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    const sync = () => setZen(Boolean(document.querySelector('[data-zen="true"]')));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      attributes: true,
      subtree: true,
      childList: true,
      attributeFilter: ['data-zen'],
    });
    return () => observer.disconnect();
  }, []);
  return zen;
}

/** Shown while the governor runs below full quality (level >= 2), hidden in Pure Zen. */
export function VfxQualityNotice({
  language,
  onKeepHigh,
}: {
  language: AppLanguage;
  onKeepHigh: () => void;
}) {
  const quality = useVfxQuality();
  const isZen = usePureZenActive();
  const [dismissedAt, setDismissedAt] = useState(-1);
  if (quality.level < 2 || isZen || dismissedAt === quality.level) return null;
  const en = language === 'en';
  return (
    <div className="vfx-quality-notice" role="status" data-testid="vfx-quality-notice">
      <Gauge size={15} strokeWidth={2} aria-hidden="true" />
      <span>
        {en
          ? `Effects lowered to keep things smooth (level ${quality.level})`
          : `Đã giảm hiệu ứng để giữ mượt (mức ${quality.level})`}
      </span>
      <button type="button" className="btn btn-sm" onClick={onKeepHigh}>
        {en ? 'Keep high quality' : 'Giữ chất lượng cao'}
      </button>
      <button
        type="button"
        className="vfx-quality-close"
        aria-label={en ? 'Dismiss' : 'Ẩn'}
        onClick={() => setDismissedAt(quality.level)}
      >
        ×
      </button>
    </div>
  );
}
