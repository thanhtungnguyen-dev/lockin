import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import '../styles/onboarding-tour.css';
import type { AppLanguage, NavView, Settings, ThemeMode } from '../types';

interface TourRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface TourStepSpec {
  id: string;
  view: NavView;
  selectors: string[];
  flowVi: string;
  flowEn: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
}

const TOUR_STEPS: readonly TourStepSpec[] = [
  {
    id: 'board',
    view: 'board',
    selectors: ['.board-header-actions', '[data-nav="board"]'],
    flowVi: '1. Kế hoạch',
    flowEn: '1. Plan',
    titleVi: 'Lập kế hoạch & Lặp lại ngắt quãng',
    titleEn: 'Plan & Spaced Repetition',
    descVi:
      'Tạo việc cần làm, thẻ ghi nhớ theo ngày ôn tự động (1-3-7-15 ngày) và nhập nhanh nhiều thẻ cùng lúc.',
    descEn:
      'Organize tasks, build spaced-repetition study cards (1-3-7-15 days), or bulk-import study notes in seconds.',
  },
  {
    id: 'focus',
    view: 'focus',
    selectors: ['.focus-dial-card', '[data-nav="focus"]'],
    flowVi: '2. Phòng Focus',
    flowEn: '2. Focus',
    titleVi: 'Phòng Tập Trung & Dynamic Island',
    titleEn: 'Focus Room & Dynamic Island',
    descVi:
      'Bấm giờ Pomodoro, phối âm thanh mưa/quán cà phê hoặc nhạc YouTube kèm lời bài hát khớp nhịp trên đảo nổi.',
    descEn:
      'Run Pomodoro timers, layer ambient soundscapes, or play YouTube music with live lyrics on the floating Dynamic Island.',
  },
  {
    id: 'learning',
    view: 'learning',
    selectors: ['.learning-root', '[data-nav="learning"]'],
    flowVi: '3. Lộ trình',
    flowEn: '3. Learning',
    titleVi: 'Lộ trình học & Tự chia nhiệm vụ',
    titleEn: 'Learning Path & Daily Missions',
    descVi:
      'Đặt mục tiêu học theo tuần/kỳ thi, LockIn tự chia bước nhỏ mỗi ngày và đồng bộ thẳng vào Lịch ôn tập.',
    descEn:
      'Set weekly or exam goals—LockIn breaks them into bite-sized daily missions synced straight to your study calendar.',
  },
  {
    id: 'rank',
    view: 'rank',
    selectors: ['.wlb', '.collection-scroll', '[data-nav="rank"]'],
    flowVi: '4. Xếp hạng & 3D',
    flowEn: '4. Rank & 3D',
    titleVi: 'Đua Top bản thân & Cửa hàng 3D',
    titleEn: 'Dual Leaderboard & 3D Rewards',
    descVi:
      'Đua tập trung với 10 đối thủ vui nhộn hoặc đua với chính bạn 7 ngày qua, tích điểm mở khóa thú cưng & khung 3D.',
    descEn:
      'Race 10 playful bots or your own 7-day personal best, and spend earned points on 3D study pets and profile frames.',
  },
  {
    id: 'settings',
    view: 'settings',
    selectors: ['.settings-shell', '[data-nav="settings"]'],
    flowVi: '5. Cài đặt',
    flowEn: '5. Settings',
    titleVi: 'Riêng tư cục bộ & Đồng bộ tùy chọn',
    titleEn: 'Privacy-First & Optional Cloud Sync',
    descVi:
      'Dữ liệu lưu offline 100% trên máy. Focus Guard dùng camera cục bộ (không ghi hình/gửi mạng) khi bạn tự bật.',
    descEn:
      'All data stays offline on your device. Camera Focus Guard runs 100% locally on-device only when you enable it.',
  },
];

export interface OnboardingTourProps {
  open: boolean;
  language: AppLanguage;
  theme: ThemeMode;
  onUpdateSettings: (partial: Partial<Settings>) => void;
  onNavigate: (view: NavView) => void;
  onComplete: () => void;
}

function resolveTargetRect(selectors: readonly string[]): TourRect {
  for (const sel of selectors) {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 12 && r.height > 12) {
      const pad = 8;
      return {
        left: Math.max(4, Math.round(r.left - pad)),
        top: Math.max(4, Math.round(r.top - pad)),
        width: Math.min(window.innerWidth - 8, Math.round(r.width + pad * 2)),
        height: Math.min(window.innerHeight - 8, Math.round(r.height + pad * 2)),
      };
    }
  }
  return {
    left: Math.round(window.innerWidth / 2 - 140),
    top: Math.round(window.innerHeight / 2 - 80),
    width: 280,
    height: 160,
  };
}

function computeCardPosition(rect: TourRect): { left: number; top: number } {
  const cardW = Math.min(390, window.innerWidth - 32);
  const cardH = 268;
  const gap = 16;

  // Prefer right of target (great for left nav / dial / left panels)
  if (rect.left + rect.width + gap + cardW <= window.innerWidth - 16) {
    return {
      left: rect.left + rect.width + gap,
      top: Math.max(52, Math.min(window.innerHeight - cardH - 64, rect.top + 8)),
    };
  }
  // Try left of target (great for header actions on the top-right)
  if (rect.left - gap - cardW >= 16) {
    return {
      left: rect.left - gap - cardW,
      top: Math.max(52, Math.min(window.innerHeight - cardH - 64, rect.top + 8)),
    };
  }
  // Try below target
  if (rect.top + rect.height + gap + cardH <= window.innerHeight - 56) {
    return {
      left: Math.max(16, Math.min(window.innerWidth - cardW - 16, rect.left)),
      top: rect.top + rect.height + gap,
    };
  }
  // Fallback centered-bottom
  return {
    left: Math.max(16, Math.round((window.innerWidth - cardW) / 2)),
    top: Math.max(56, window.innerHeight - cardH - 72),
  };
}

export const OnboardingTour = memo(function OnboardingTour({
  open,
  language,
  theme,
  onUpdateSettings,
  onNavigate,
  onComplete,
}: OnboardingTourProps) {
  const prefersReduced = useReducedMotion();
  const maskId = useId().replace(/:/g, '');
  const [stepIdx, setStepIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [rect, setRect] = useState<TourRect>(() => resolveTargetRect(TOUR_STEPS[0].selectors));

  const en = language === 'en';
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
      setDirection(clamped >= stepIdx ? 1 : -1);
      setStepIdx(clamped);
      onNavigate(TOUR_STEPS[clamped].view);
    },
    [stepIdx, onNavigate]
  );

  // Sync view when opened
  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setDirection(1);
    onNavigate(TOUR_STEPS[0].view);
  }, [open, onNavigate]);

  // Measure target rect immediately + after lazy view mount settles + on resize
  useEffect(() => {
    if (!open) return;
    const measure = () => setRect(resolveTargetRect(step.selectors));
    measure();
    const t1 = window.setTimeout(measure, 90);
    const t2 = window.setTimeout(measure, 280);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
    };
  }, [open, step]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onComplete();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (stepIdx >= TOUR_STEPS.length - 1) onComplete();
        else goToStep(stepIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIdx > 0) goToStep(stepIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIdx, goToStep, onComplete]);

  const cardPos = useMemo(() => computeCardPosition(rect), [rect]);
  if (!open) return null;

  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const spotTransition = prefersReduced
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 260, damping: 30, mass: 0.9 };

  return (
    <motion.div
      className="tour-root"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-step-title"
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.22, ease: MOTION_EASE }}
    >
      <svg className="tour-backdrop-svg" aria-hidden="true" onClick={onComplete}>
        <defs>
          <mask id={`tour-mask-${maskId}`}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <motion.rect
              rx="16"
              ry="16"
              fill="black"
              initial={false}
              animate={{
                x: rect.left,
                y: rect.top,
                width: rect.width,
                height: rect.height,
              }}
              transition={spotTransition}
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(8, 10, 18, 0.72)"
          mask={`url(#tour-mask-${maskId})`}
        />
      </svg>

      <motion.div
        className="tour-spotlight-ring"
        aria-hidden="true"
        initial={false}
        animate={{
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        }}
        transition={spotTransition}
      />

      <motion.div
        className="tour-card"
        initial={prefersReduced ? { x: cardPos.left, y: cardPos.top } : { x: cardPos.left, y: cardPos.top + 12, opacity: 0 }}
        animate={{ x: cardPos.left, y: cardPos.top, opacity: 1 }}
        transition={spotTransition}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tour-card-top">
          <span className="tour-step-pill">
            <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>
              {en ? `Step ${stepIdx + 1} / ${TOUR_STEPS.length}` : `Bước ${stepIdx + 1} / ${TOUR_STEPS.length}`}
            </span>
          </span>
          <button
            type="button"
            className="tour-skip-btn"
            onClick={onComplete}
            aria-label={en ? 'Skip walkthrough' : 'Bỏ qua hướng dẫn'}
          >
            {en ? 'Skip' : 'Bỏ qua'}
          </button>
        </div>

        <div className="tour-body-wrap">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${step.id}-${language}`}
              initial={prefersReduced ? false : { opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: direction * -20 }}
              transition={{ duration: prefersReduced ? 0.01 : 0.2, ease: MOTION_EASE }}
            >
              <h2 id="tour-step-title" className="tour-title">
                {en ? step.titleEn : step.titleVi}
              </h2>
              <p className="tour-desc">{en ? step.descEn : step.descVi}</p>
            </motion.div>
          </AnimatePresence>
        </div>

        {stepIdx === 0 && (
          <div className="tour-prefs-row">
            <div className="tour-chip-group" role="group" aria-label={en ? 'Language' : 'Ngôn ngữ'}>
              <button
                type="button"
                className={`tour-chip${language === 'vi' ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ language: 'vi' })}
              >
                Tiếng Việt
              </button>
              <button
                type="button"
                className={`tour-chip${language === 'en' ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ language: 'en' })}
              >
                English
              </button>
            </div>
            <div className="tour-chip-group" role="group" aria-label={en ? 'Theme' : 'Giao diện'}>
              <button
                type="button"
                className={`tour-chip${theme === 'light' ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ theme: 'light' })}
              >
                {en ? 'Light' : 'Sáng'}
              </button>
              <button
                type="button"
                className={`tour-chip${theme === 'dark' ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ theme: 'dark' })}
              >
                {en ? 'Dark' : 'Tối'}
              </button>
            </div>
          </div>
        )}

        <div className="tour-footer">
          <div className="tour-dots" role="tablist" aria-label={en ? 'Tour steps' : 'Các bước hướng dẫn'}>
            {TOUR_STEPS.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={idx === stepIdx}
                aria-label={en ? st.titleEn : st.titleVi}
                className={`tour-dot-btn${idx === stepIdx ? ' is-active' : ''}`}
                onClick={() => goToStep(idx)}
              >
                {idx === stepIdx && (
                  <motion.span
                    layoutId="tour-active-dot"
                    className="tour-dot-pill"
                    transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRING}
                  />
                )}
              </button>
            ))}
          </div>

          <div className="tour-actions">
            {stepIdx > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => goToStep(stepIdx - 1)}
              >
                <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? 'Back' : 'Quay lại'}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (isLast) onComplete();
                else goToStep(stepIdx + 1);
              }}
            >
              <span>
                {isLast ? (en ? 'Get started' : 'Bắt đầu ngay') : en ? 'Next' : 'Tiếp theo'}
              </span>
              {isLast ? (
                <Check size={13} strokeWidth={2.4} aria-hidden="true" />
              ) : (
                <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </motion.div>

      <nav className="tour-flow-strip" aria-label={en ? 'Tour overview' : 'Lộ trình hướng dẫn'}>
        {TOUR_STEPS.map((st, idx) => (
          <button
            key={st.id}
            type="button"
            className={`tour-flow-item${idx === stepIdx ? ' is-active' : ''}`}
            onClick={() => goToStep(idx)}
          >
            {idx === stepIdx && (
              <motion.span
                layoutId="tour-flow-pill"
                className="tour-flow-pill"
                transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRING}
              />
            )}
            {en ? st.flowEn : st.flowVi}
          </button>
        ))}
      </nav>
    </motion.div>
  );
});
