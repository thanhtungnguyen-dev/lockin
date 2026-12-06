import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Camera, ChevronDown, ChevronUp, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { FocusGuardState } from '../hooks/useFocusGuard';
import {
  getPreviewDetections,
  getPreviewVersion,
  getPreviewStream,
  HAND_CONNECTIONS,
  subscribePreviewStream,
} from '../lib/tracking-preview';
import { MOTION_EASE } from '../motion';
import type { AppLanguage } from '../types';

/** Detections older than this are treated as gone (tracker paused or face lost). */
const STALE_MS = 1500;

const COLORS = {
  ok: 'oklch(72% 0.17 150)',
  warn: 'oklch(78% 0.16 70)',
  bad: 'oklch(66% 0.2 25)',
  hand: 'oklch(74% 0.14 230)',
  handFist: 'oklch(70% 0.18 300)',
  ignored: 'oklch(78% 0.01 265 / 0.85)',
};

interface CameraPreviewProps {
  guard: FocusGuardState;
  guardRunning: boolean;
  language: AppLanguage;
  /** 'room' = top-right of the Focus room (its empty corner); 'board' = bottom-left. */
  placement?: 'room' | 'board';
  onHide: () => void;
}

function statusChip(guard: FocusGuardState, guardRunning: boolean, lang: AppLanguage) {
  const en = lang === 'en';
  if (!guardRunning) {
    return { tone: 'idle', text: en ? 'Gestures only' : 'Chỉ nhận cử chỉ tay' };
  }
  if (guard.status === 'starting') return { tone: 'idle', text: en ? 'Starting…' : 'Đang khởi động…' };
  if (guard.drowsy) return { tone: 'warn', text: en ? 'Drowsy' : 'Đang lim dim' };
  if (guard.status === 'distracted') {
    const map = {
      phone: en ? 'Phone in hand' : 'Đang cầm điện thoại',
      away: en ? 'Away from desk' : 'Rời khỏi chỗ ngồi',
      looking_away: en ? 'Looking away' : 'Đang nhìn ra ngoài',
    } as const;
    return { tone: 'bad', text: guard.reason ? map[guard.reason] : en ? 'Distracted' : 'Mất tập trung' };
  }
  if (guard.postureIssue === 'slouch') return { tone: 'warn', text: en ? 'Slouching' : 'Đang gù lưng' };
  if (guard.postureIssue === 'tilt') return { tone: 'warn', text: en ? 'Head tilted' : 'Đang nghiêng đầu' };
  return { tone: 'ok', text: en ? 'Focused' : 'Đang tập trung' };
}

/**
 * Small corner window showing the live webcam with what the trackers detect drawn on top
 * (face box + eyes, hands, phone box). Mirrored like a selfie so moving right moves right.
 * Everything stays on-device; nothing is recorded.
 */
export function CameraPreview({ guard, guardRunning, language, placement = 'board', onHide }: CameraPreviewProps) {
  const prefersReduced = useReducedMotion();
  const stream = useSyncExternalStore(subscribePreviewStream, getPreviewStream, () => null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const toneRef = useRef<'ok' | 'warn' | 'bad' | 'idle'>('idle');

  const chip = statusChip(guard, guardRunning, language);
  useEffect(() => {
    toneRef.current = chip.tone as 'ok' | 'warn' | 'bad' | 'idle';
  }, [chip.tone]);
  const en = language === 'en';
  const ignoredLabelRef = useRef('bỏ qua');
  useEffect(() => {
    ignoredLabelRef.current = en ? 'ignored' : 'bỏ qua';
  }, [en]);

  // Attach the shared stream to the visible <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) video.play().catch(() => {});
    return () => {
      video.srcObject = null;
    };
  }, [stream, collapsed]);

  // Draw overlays at display rate from the external store
  useEffect(() => {
    if (!stream || collapsed) return;
    let raf = 0;
    let drawnVersion = -1;
    let drawnTone = '';
    let lastDraw = 0;
    const draw = (frameTime: number) => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      if (!canvas) return;
      // Only repaint when detections/tone changed, plus a 4 Hz refresh so stale boxes clear.
      const v = getPreviewVersion();
      if (v === drawnVersion && toneRef.current === drawnTone && frameTime - lastDraw < 250) return;
      drawnVersion = v;
      drawnTone = toneRef.current;
      lastDraw = frameTime;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const now = Date.now();
      const { face, hands, phone } = getPreviewDetections();
      const tone = toneRef.current;
      const faceColor = tone === 'bad' ? COLORS.bad : tone === 'warn' ? COLORS.warn : COLORS.ok;

      if (face && now - face.at < STALE_MS) {
        ctx.strokeStyle = faceColor;
        ctx.lineWidth = 2;
        const r = 6;
        const { x, y, w: bw, h: bh } = face.box;
        ctx.beginPath();
        ctx.roundRect(x * w, y * h, bw * w, bh * h, r);
        ctx.stroke();
        ctx.fillStyle = faceColor;
        for (const p of face.points) {
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (phone && now - phone.at < STALE_MS) {
        const bx = phone.box.x * w;
        const by = phone.box.y * h;
        const bw = phone.box.w * w;
        const bh = phone.box.h * h;
        if (phone.counted) {
          ctx.strokeStyle = COLORS.bad;
          ctx.setLineDash([5, 3]);
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, bw, bh);
        } else {
          // Detector saw a "cell phone" (zipper pull, tablet, pen…) that the guard ignores.
          ctx.strokeStyle = COLORS.ignored;
          ctx.setLineDash([3, 4]);
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, bw, bh);
          // The frame is mirrored with CSS: un-mirror locally so the label reads correctly.
          ctx.save();
          ctx.translate(bx + bw, by);
          ctx.scale(-1, 1);
          ctx.font = '600 10px system-ui, sans-serif';
          ctx.fillStyle = COLORS.ignored;
          ctx.fillText(ignoredLabelRef.current, 2, -3);
          ctx.restore();
        }
        ctx.setLineDash([]);
      }

      for (const hand of hands) {
        if (now - hand.at > 600) continue;
        const color = hand.gesture === 'Closed_Fist' ? COLORS.handFist : COLORS.hand;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        for (const [a, b] of HAND_CONNECTIONS) {
          const pa = hand.points[a];
          const pb = hand.points[b];
          if (!pa || !pb) continue;
          ctx.beginPath();
          ctx.moveTo(pa.x * w, pa.y * h);
          ctx.lineTo(pb.x * w, pb.y * h);
          ctx.stroke();
        }
        ctx.fillStyle = color;
        for (const p of hand.points) {
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [stream, collapsed]);

  // Most recent hand gesture, for the label row
  const [handLabelRaw, setHandLabel] = useState<string | null>(null);
  const handsShown = Boolean(stream) && !collapsed && guard.gesturesActive;
  const handLabel = handsShown ? handLabelRaw : null;
  useEffect(() => {
    if (!handsShown) return;
    const id = window.setInterval(() => {
      const { hands } = getPreviewDetections();
      const fresh = hands.filter((hd) => Date.now() - hd.at < 600);
      if (fresh.length === 0) {
        setHandLabel(null);
        return;
      }
      const names: Record<string, string> = en
        ? { Open_Palm: 'open palm', Closed_Fist: 'fist', None: 'hand' }
        : { Open_Palm: 'bàn tay mở', Closed_Fist: 'nắm tay', None: 'bàn tay' };
      const parts = fresh.map(
        (hd) =>
          `${hd.side === 'left' ? (en ? 'Left' : 'Tay trái') : en ? 'Right' : 'Tay phải'}: ${
            names[hd.gesture] ?? names.None
          }`
      );
      setHandLabel(parts.join(' · '));
    }, 250);
    return () => window.clearInterval(id);
  }, [handsShown, en]);

  return (
    <AnimatePresence>
      {stream && (
        <motion.aside
          className={`camera-preview is-${placement}${collapsed ? ' is-collapsed' : ''}`}
          aria-label={en ? 'Camera tracking preview' : 'Xem trước camera theo dõi'}
          data-testid="camera-preview"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
          transition={{ duration: prefersReduced ? 0.01 : 0.22, ease: MOTION_EASE }}
        >
          <div className="camera-preview-head">
            <span className={`camera-preview-dot is-${chip.tone}`} aria-hidden="true" />
            <span className="camera-preview-status" role="status" data-testid="camera-preview-status">
              {chip.text}
            </span>
            <button
              type="button"
              className="camera-preview-btn"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? (en ? 'Expand preview' : 'Mở rộng') : en ? 'Collapse preview' : 'Thu gọn'}
              title={collapsed ? (en ? 'Expand' : 'Mở rộng') : en ? 'Collapse' : 'Thu gọn'}
            >
              {collapsed ? <ChevronUp size={13} strokeWidth={2} /> : <ChevronDown size={13} strokeWidth={2} />}
            </button>
            <button
              type="button"
              className="camera-preview-btn"
              onClick={onHide}
              aria-label={en ? 'Hide camera preview for this session' : 'Ẩn ô xem camera trong phiên này'}
              title={en ? 'Hide for this session (shows again next Focus)' : 'Ẩn trong phiên này (phiên Focus sau sẽ tự hiện lại)'}
            >
              <X size={13} strokeWidth={2} />
            </button>
          </div>
          {!collapsed && (
            <>
              <div className="camera-preview-frame">
                <video ref={videoRef} muted playsInline autoPlay aria-hidden="true" />
                <canvas ref={canvasRef} aria-hidden="true" />
                <span className="camera-preview-local">
                  <Camera size={10} strokeWidth={2} aria-hidden="true" />
                  {en ? 'On-device only' : 'Chỉ xử lý trên máy'}
                </span>
              </div>
              {handLabel && <p className="camera-preview-hands">{handLabel}</p>}
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
