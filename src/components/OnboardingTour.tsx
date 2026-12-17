import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  GraduationCap,
  LayoutGrid,
  Sparkles,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { MOTION_EASE } from '../motion';
import '../styles/onboarding-tour.css';
import type { AppLanguage, NavView, Settings, SettingsCategory, ThemeMode } from '../types';

interface TourRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type RankSection = 'profile' | 'shop' | 'board';
type BoardKind = 'plan' | 'memory';

interface TourStepSpec {
  id: string;
  view: NavView;
  accent: string;
  icon: LucideIcon;
  boardKind?: BoardKind;
  rankSection?: RankSection;
  selectors: readonly string[];
  flowVi: string;
  flowEn: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  highlightsVi: readonly string[];
  highlightsEn: readonly string[];
  tipsVi: readonly string[];
  tipsEn: readonly string[];
}

const TOUR_EASE = MOTION_EASE;
const TOUR_CARD_TRANSITION = { duration: 0.26, ease: TOUR_EASE } as const;
const TOUR_PILL_SPRING = { type: 'spring' as const, stiffness: 320, damping: 32, mass: 0.85 };
const CARD_ESTIMATE_H = 368;

const TOUR_STEPS: readonly TourStepSpec[] = [
  {
    id: 'focus-welcome',
    view: 'focus',
    accent: '#ff7a1a',
    icon: Timer,
    selectors: ['[data-testid="focus-start-btn"]', '.focus-dial-wrap', '[data-nav="focus"]'],
    flowVi: '1. Focus',
    flowEn: '1. Focus',
    titleVi: 'Chào mừng đến LockIn — Bắt đầu chỉ 1 chạm',
    titleEn: 'Welcome to LockIn — Focus in 1 Click',
    descVi:
      'Mỗi khi nghĩ đến việc học, chỉ cần mở LockIn và bấm Bắt đầu ngay. Mọi công cụ phụ đều gọn gàng để bạn giữ trọn sự tập trung.',
    descEn:
      'Whenever you want to lock in, open LockIn and press Start right away. Everything else stays out of your way until you need it.',
    highlightsVi: ['Mở là học ngay', 'Preset 25/5 · 50/10 · 90/15', 'Mini Clock nổi'],
    highlightsEn: ['Focus-First Launch', '25/5 · 50/10 · 90/15 Presets', 'Floating Mini Clock'],
    tipsVi: [
      'Chọn mốc thời gian, nhập nhanh 1 mục tiêu (nếu muốn) rồi bấm Bắt đầu.',
      'Nhấn Ctrl+Shift+F bất kỳ lúc nào để bật Focus Room hoặc Mini Clock.',
    ],
    tipsEn: [
      'Pick a preset, optionally jot a 1-line intention, and press Start.',
      'Press Ctrl+Shift+F anytime to bring Focus Room or the Mini Clock forward.',
    ],
  },
  {
    id: 'plan-memory',
    view: 'board',
    boardKind: 'plan',
    accent: '#6366f1',
    icon: LayoutGrid,
    selectors: ['.board-switcher-bar', '[data-nav="board"]'],
    flowVi: '2. Kế hoạch',
    flowEn: '2. Plan',
    titleVi: 'Kế hoạch & Thẻ ghi nhớ ngắt quãng',
    titleEn: 'Plan Board & Spaced Memory',
    descVi:
      'Ghi lại đầu việc theo cột Kanban hoặc ôn tập thẻ ghi nhớ theo lịch lặp lại ngắt quãng (1 → 3 → 7 → 14 → 30 ngày).',
    descEn:
      'Organize tasks across Kanban stages or review memory cards on an automated spaced-repetition schedule (1d → 3d → 7d → 14d → 30d).',
    highlightsVi: ['Kanban 3 cột', 'Spaced Repetition', 'Ctrl+K tìm nhanh'],
    highlightsEn: ['3-Column Kanban', 'Spaced Repetition', 'Ctrl+K Palette'],
    tipsVi: [
      'Chuyển nhanh giữa Kế hoạch và Ghi nhớ ngay trên thanh trên cùng.',
      'Nhấn Ctrl+K để mở Command Palette tìm thẻ, việc hoặc nhảy màn hình tức thì.',
    ],
    tipsEn: [
      'Flip between Plan and Memory cards anytime from the top switcher.',
      'Press Ctrl+K to open the Command Palette for instant search and navigation.',
    ],
  },
  {
    id: 'learning-flow',
    view: 'learning',
    accent: '#0ea5e9',
    icon: GraduationCap,
    selectors: ['.learning-view', '[data-nav="learning"]'],
    flowVi: '3. Học tập',
    flowEn: '3. Learning',
    titleVi: 'Học thích ứng & Nhiệm vụ mỗi ngày',
    titleEn: 'Adaptive Learning & Daily Missions',
    descVi:
      'Đặt mục tiêu môn học, tự động chia thành nhiệm vụ hằng ngày có checklist rõ ràng và đẩy thẳng sang Kế hoạch chỉ bằng 1 chạm.',
    descEn:
      'Set study goals, break them into clear daily missions with checklists, and send tasks straight to your Plan board in one click.',
    highlightsVi: ['Mục tiêu rõ ràng', 'Checklist từng bước', 'Liên kết Kế hoạch'],
    highlightsEn: ['Clear Study Goals', 'Step Checklists', 'Syncs to Plan'],
    tipsVi: [
      'Hoàn thành từng bước nhỏ ngay trong Focus Room mà không cần chuyển tab.',
      'Mọi dữ liệu học tập chạy offline 100%, phản hồi tức thì.',
    ],
    tipsEn: [
      'Check off mission steps right inside Focus Room without switching tabs.',
      'Everything runs 100% offline with instant response.',
    ],
  },
  {
    id: 'calendar-rhythm',
    view: 'calendar',
    accent: '#10b981',
    icon: CalendarDays,
    selectors: ['.calendar-view', '[data-nav="calendar"]'],
    flowVi: '4. Lịch học',
    flowEn: '4. Calendar',
    titleVi: 'Nhịp học, Đếm ngược thi & Báo cáo tuần',
    titleEn: 'Study Rhythm, Exam Countdown & Reports',
    descVi:
      'Theo dõi chuỗi ngày tập trung, đếm ngược các kỳ thi quan trọng và xem lại báo cáo tuần để giữ nhịp học đều đặn.',
    descEn:
      'Track your focus streaks, pin upcoming exam countdowns, and review weekly study summaries to stay consistent.',
    highlightsVi: ['Đếm ngược kỳ thi', 'Chuỗi ngày học', 'Báo cáo tuần'],
    highlightsEn: ['Exam Countdowns', 'Streak Heatmap', 'Weekly Reports'],
    tipsVi: [
      'Mỗi phiên Focus hoàn thành tự động ghi nhận giờ học và giữ chuỗi.',
      'Thêm ngày thi để thanh đếm ngược nhắc nhẹ nhàng trên bảng Kế hoạch.',
    ],
    tipsEn: [
      'Completed focus sessions automatically log study hours and protect streaks.',
      'Pin exam dates to keep a calm countdown strip at the top of your board.',
    ],
  },
  {
    id: 'rank-quiet',
    view: 'rank',
    rankSection: 'profile',
    accent: '#f59e0b',
    icon: Award,
    selectors: ['.rank-section-switch', '[data-nav="rank"]'],
    flowVi: '5. Hạng & Mochi',
    flowEn: '5. Rank & Mochi',
    titleVi: 'Thăng hạng 15 bậc, Mochi & Công cụ tùy chọn',
    titleEn: '15-Tier Rank, Mochi & Opt-In Tools',
    descVi:
      'Tích lũy giờ tập trung từ 0h → 10,000h, đồng hành cùng Mochi 9 cảm xúc. Nhạc nền, Audio VFX và Camera AI Guard luôn sẵn sàng bật khi bạn muốn.',
    descEn:
      'Grow from 0h → 10,000h across 15 ranks with your 9-mood Mochi companion. Ambient audio, Music VFX, and local AI Focus Guard are ready whenever you turn them on.',
    highlightsVi: ['15 bậc hạng', 'Mochi 9 cảm xúc', '100% Offline & Riêng tư'],
    highlightsEn: ['15 Progression Tiers', '9-Mood Mochi', '100% Offline & Private'],
    tipsVi: [
      'Mở Cài đặt bất kỳ lúc nào để tùy chỉnh Âm thanh, Giao diện Kính hoặc xem lại hướng dẫn.',
      'Sẵn sàng rồi — bấm Bắt đầu tập trung để vào ngay Focus Room!',
    ],
    tipsEn: [
      'Open Settings anytime to customize Ambient Sound, Glass themes, or replay this guide.',
      'Ready when you are — click Start Focusing to jump right into Focus Room!',
    ],
  },
];

export interface OnboardingTourProps {
  open: boolean;
  language: AppLanguage;
  theme: ThemeMode;
  onUpdateSettings: (partial: Partial<Settings>) => void;
  onNavigate: (view: NavView) => void;
  onSelectBoardKind?: (kind: BoardKind) => void;
  onSelectRankSection?: (section: RankSection) => void;
  onSelectSettingsTab?: (category: SettingsCategory) => void;
  onComplete: () => void;
}

function findMatchingTarget(selectors: readonly string[]): HTMLElement | null {
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 12 && r.height > 12) return el;
    }
  }
  return null;
}

function measureElementRect(el: HTMLElement | null): TourRect {
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 12 && r.height > 12) {
      const pad = 8;
      return {
        left: Math.max(6, Math.round(r.left - pad)),
        top: Math.max(6, Math.round(r.top - pad)),
        width: Math.min(window.innerWidth - 12, Math.round(r.width + pad * 2)),
        height: Math.min(window.innerHeight - 16, Math.round(r.height + pad * 2)),
      };
    }
  }
  return {
    left: Math.round(window.innerWidth / 2 - 160),
    top: Math.round(window.innerHeight / 2 - 90),
    width: 320,
    height: 180,
  };
}

function rectsClose(a: TourRect, b: TourRect, tolerance = 2): boolean {
  return (
    Math.abs(a.left - b.left) <= tolerance &&
    Math.abs(a.top - b.top) <= tolerance &&
    Math.abs(a.width - b.width) <= tolerance &&
    Math.abs(a.height - b.height) <= tolerance
  );
}

function computeCardPosition(rect: TourRect): { left: number; top: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardW = Math.min(448, vw - 32);
  const cardH = Math.min(CARD_ESTIMATE_H, vh - 112);
  const gap = 16;
  const bottomMargin = 72;

  if (rect.left + rect.width + gap + cardW <= vw - 16) {
    return {
      left: rect.left + rect.width + gap,
      top: Math.max(52, Math.min(vh - cardH - bottomMargin, rect.top + 4)),
    };
  }
  if (rect.left - gap - cardW >= 16) {
    return {
      left: rect.left - gap - cardW,
      top: Math.max(52, Math.min(vh - cardH - bottomMargin, rect.top + 4)),
    };
  }
  if (rect.top + rect.height + gap + cardH <= vh - bottomMargin) {
    return {
      left: Math.max(16, Math.min(vw - cardW - 16, rect.left)),
      top: rect.top + rect.height + gap,
    };
  }
  return {
    left: Math.max(16, Math.round((vw - cardW) / 2)),
    top: Math.max(52, vh - cardH - bottomMargin),
  };
}

export const OnboardingTour = memo(function OnboardingTour({
  open,
  language,
  theme,
  onUpdateSettings,
  onNavigate,
  onSelectBoardKind,
  onSelectRankSection,
  onComplete,
}: OnboardingTourProps) {
  const prefersReduced = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [rect, setRect] = useState<TourRect>(() =>
    measureElementRect(findMatchingTarget(TOUR_STEPS[0].selectors))
  );

  const en = language === 'en';
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const StepIcon = step.icon;

  const applyStepTarget = useCallback(
    (nextStep: TourStepSpec) => {
      onNavigate(nextStep.view);
      if (nextStep.boardKind) onSelectBoardKind?.(nextStep.boardKind);
      if (nextStep.rankSection) onSelectRankSection?.(nextStep.rankSection);
    },
    [onNavigate, onSelectBoardKind, onSelectRankSection]
  );

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
      const nextStep = TOUR_STEPS[clamped];
      setDirection(clamped >= stepIdx ? 1 : -1);
      setStepIdx(clamped);
      applyStepTarget(nextStep);
    },
    [stepIdx, applyStepTarget]
  );

  const handleAdvance = useCallback(() => {
    if (stepIdx >= TOUR_STEPS.length - 1) onComplete();
    else goToStep(stepIdx + 1);
  }, [stepIdx, goToStep, onComplete]);

  useEffect(() => {
    if (!open) return;
    const first = TOUR_STEPS[0];
    setStepIdx(0);
    setDirection(1);
    applyStepTarget(first);
  }, [open, applyStepTarget]);

  // Target layout settle guard: wait until target settles for 2 consecutive frames before committing rect
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let frames = 0;
    let stableCount = 0;
    let lastCandidate: TourRect | null = null;

    const commitRect = (next: TourRect) => {
      setRect((prev) => (rectsClose(prev, next, 2) ? prev : next));
    };

    const pollTarget = () => {
      const target = findMatchingTarget(step.selectors);
      if (target) {
        const candidate = measureElementRect(target);
        if (lastCandidate && rectsClose(lastCandidate, candidate, 2)) {
          stableCount += 1;
        } else {
          stableCount = 0;
          lastCandidate = candidate;
        }
        if (stableCount >= 1 || frames >= 14) {
          commitRect(candidate);
          return;
        }
      } else if (frames >= 14) {
        commitRect(measureElementRect(null));
        return;
      }
      frames += 1;
      rafId = window.requestAnimationFrame(pollTarget);
    };

    rafId = window.requestAnimationFrame(pollTarget);

    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      commitRect(measureElementRect(findMatchingTarget(step.selectors)));
    };
    window.addEventListener('resize', onResize);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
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
        handleAdvance();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIdx > 0) goToStep(stepIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIdx, goToStep, handleAdvance, onComplete]);

  const cardPos = useMemo(() => computeCardPosition(rect), [rect]);

  if (!open) return null;

  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const pillTransition = prefersReduced ? { duration: 0.01 } : TOUR_PILL_SPRING;
  const cardTransition = prefersReduced ? { duration: 0.01 } : TOUR_CARD_TRANSITION;
  const rootStyle = { '--tour-accent': step.accent } as CSSProperties;

  // 4 GPU-composited scrim panes around the spotlight rect (0 SVG mask repaints)
  const vw = Math.max(1, viewport.w);
  const vh = Math.max(1, viewport.h);
  const topScaleY = Math.max(0, rect.top / vh);
  const bottomY = rect.top + rect.height;
  const bottomScaleY = Math.max(0, (vh - bottomY) / vh);
  const sideScaleY = Math.max(0, rect.height / vh);
  const leftScaleX = Math.max(0, rect.left / vw);
  const rightX = rect.left + rect.width;
  const rightScaleX = Math.max(0, (vw - rightX) / vw);

  const ringStyle: CSSProperties = {
    transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  };

  return (
    <motion.div
      className={`tour-root${theme === 'light' ? ' is-light' : ''}`}
      style={rootStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-step-title"
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.2, ease: TOUR_EASE }}
    >
      {/* Pure GPU 4-pane scrim */}
      <div className="tour-scrim-layer" aria-hidden="true" onClick={handleAdvance}>
        <div
          className="tour-scrim-pane"
          style={{ transform: `translate3d(0, 0, 0) scaleY(${topScaleY})` }}
        />
        <div
          className="tour-scrim-pane"
          style={{ transform: `translate3d(0, ${bottomY}px, 0) scaleY(${bottomScaleY})` }}
        />
        <div
          className="tour-scrim-pane"
          style={{
            transform: `translate3d(0, ${rect.top}px, 0) scaleX(${leftScaleX}) scaleY(${sideScaleY})`,
          }}
        />
        <div
          className="tour-scrim-pane"
          style={{
            transform: `translate3d(${rightX}px, ${rect.top}px, 0) scaleX(${rightScaleX}) scaleY(${sideScaleY})`,
          }}
        />
      </div>

      <div className="tour-spotlight-ring" style={ringStyle} aria-hidden="true" />

      <motion.div
        className="tour-card"
        initial={
          prefersReduced
            ? { x: cardPos.left, y: cardPos.top }
            : { x: cardPos.left, y: cardPos.top + 10, opacity: 0 }
        }
        animate={{ x: cardPos.left, y: cardPos.top, opacity: 1 }}
        transition={cardTransition}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, a, input, select, textarea, [role="tab"], [role="button"]')) {
            e.stopPropagation();
            return;
          }
          handleAdvance();
        }}
      >
        <div className="tour-progress-track" aria-hidden="true">
          <motion.div
            className="tour-progress-fill"
            initial={false}
            animate={{ scaleX: (stepIdx + 1) / TOUR_STEPS.length }}
            transition={cardTransition}
          />
        </div>

        <div className="tour-card-top">
          <span className="tour-step-pill">
            <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>
              {en
                ? `Step ${stepIdx + 1} of ${TOUR_STEPS.length}`
                : `Bước ${stepIdx + 1} / ${TOUR_STEPS.length}`}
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
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={`${step.id}-${language}`}
              initial={prefersReduced ? false : { opacity: 0, x: direction * 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: direction * -14 }}
              transition={{ duration: prefersReduced ? 0.01 : 0.18, ease: TOUR_EASE }}
            >
              <div className="tour-header-row">
                <span className="tour-icon-badge" aria-hidden="true">
                  <StepIcon size={18} strokeWidth={2.1} />
                </span>
                <h2 id="tour-step-title" className="tour-title">
                  {en ? step.titleEn : step.titleVi}
                </h2>
              </div>
              <p className="tour-desc">{en ? step.descEn : step.descVi}</p>
              <div className="tour-highlights-row">
                {(en ? step.highlightsEn : step.highlightsVi).map((chip) => (
                  <span key={chip} className="tour-highlight-chip">
                    {chip}
                  </span>
                ))}
              </div>
              <ul className="tour-tips-list">
                {(en ? step.tipsEn : step.tipsVi).map((tip) => (
                  <li key={tip} className="tour-tip-item">
                    <span className="tour-tip-bullet" aria-hidden="true" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
        </div>

        {stepIdx === 0 && (
          <div className="tour-prefs-row">
            <div className="tour-chip-group" role="group" aria-label={en ? 'Language' : 'Ngôn ngữ'}>
              {(
                [
                  { id: 'vi', label: 'Tiếng Việt' },
                  { id: 'en', label: 'English' },
                ] as const
              ).map((item) => {
                const active = language === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`tour-chip${active ? ' is-active' : ''}`}
                    onClick={() => onUpdateSettings({ language: item.id })}
                  >
                    {active && (
                      <motion.span
                        layoutId={prefersReduced ? undefined : 'tour-lang-pill'}
                        className="tour-chip-bg"
                        transition={pillTransition}
                        aria-hidden="true"
                      />
                    )}
                    <span className="tour-chip-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="tour-chip-group" role="group" aria-label={en ? 'Theme' : 'Giao diện'}>
              {(
                [
                  { id: 'light', label: en ? 'Light' : 'Sáng' },
                  { id: 'dark', label: en ? 'Dark' : 'Tối' },
                ] as const
              ).map((item) => {
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`tour-chip${active ? ' is-active' : ''}`}
                    onClick={() => onUpdateSettings({ theme: item.id, themeMode: item.id })}
                  >
                    {active && (
                      <motion.span
                        layoutId={prefersReduced ? undefined : 'tour-theme-pill'}
                        className="tour-chip-bg"
                        transition={pillTransition}
                        aria-hidden="true"
                      />
                    )}
                    <span className="tour-chip-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="tour-footer">
          <div className="tour-footer-left">
            <div
              className="tour-dots"
              role="tablist"
              aria-label={en ? 'Tour steps' : 'Các bước hướng dẫn'}
            >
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
                      layoutId={prefersReduced ? undefined : 'tour-active-dot'}
                      className="tour-dot-pill"
                      transition={pillTransition}
                    />
                  )}
                </button>
              ))}
            </div>
            <span className="tour-kbd-hint">
              {en ? 'Click anywhere or press →' : 'Bấm bất kỳ đâu hoặc nhấn →'}
            </span>
          </div>

          <div className="tour-actions">
            {stepIdx > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm tour-action-btn"
                onClick={() => goToStep(stepIdx - 1)}
              >
                <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? 'Back' : 'Quay lại'}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm tour-action-btn"
              data-testid="tour-next-btn"
              onClick={handleAdvance}
            >
              <span>
                {isLast
                  ? en
                    ? 'Start Focusing'
                    : 'Bắt đầu tập trung'
                  : en
                    ? 'Next'
                    : 'Tiếp theo'}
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
        <div className="tour-flow-steps">
          {TOUR_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              className={`tour-flow-item${idx === stepIdx ? ' is-active' : ''}`}
              onClick={() => goToStep(idx)}
            >
              {idx === stepIdx && (
                <motion.span
                  layoutId={prefersReduced ? undefined : 'tour-flow-pill'}
                  className="tour-flow-pill"
                  transition={pillTransition}
                />
              )}
              {en ? st.flowEn : st.flowVi}
            </button>
          ))}
        </div>
      </nav>
    </motion.div>
  );
});
