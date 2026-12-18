import {
  ArrowLeft,
  ArrowRight,
  Award,
  Box,
  CalendarDays,
  Check,
  Database,
  GraduationCap,
  LayoutGrid,
  Palette,
  PictureInPicture2,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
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
  settingsTab?: SettingsCategory;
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
const CARD_ESTIMATE_H = 408;

const TOUR_STEPS: readonly TourStepSpec[] = [
  {
    id: 'focus-welcome',
    view: 'focus',
    accent: '#ff7a1a',
    icon: Timer,
    selectors: ['[data-testid="focus-start-btn"]', '.focus-dial-wrap', '[data-nav="focus"]'],
    flowVi: '1. Focus',
    flowEn: '1. Focus',
    titleVi: 'Chào mừng đến LockIn — Học ngay chỉ 1 chạm',
    titleEn: 'Welcome to LockIn — Focus in 1 Click',
    descVi:
      'Mỗi khi nghĩ đến việc học, mở LockIn là vào thẳng Focus Room. Chọn nhanh chip mục tiêu, bấm Bắt đầu và đồng hành cùng Mochi 3D.',
    descEn:
      'Whenever you want to study, LockIn opens straight into Focus Room. Pick a quick intention chip, press Start, and lock in with 3D Mochi.',
    highlightsVi: ['Pure Zen (phím Z)', 'Auto-Chain Pomodoro', 'Mochi 3D chạm tương tác'],
    highlightsEn: ['Pure Zen (Z key)', 'Auto-Chain Pomodoro', 'Interactive 3D Mochi'],
    tipsVi: [
      'Nhấn phím Z khi đang tập trung để bật Pure Zen: ẩn thanh phụ, chỉ còn đồng hồ, Mochi và nền chuyển động.',
      'Chạm vào Mochi để vuốt đầu tăng hứng khởi, hoặc bật Auto-Chain để tự nối vòng Tập trung → Nghỉ → Tập trung.',
    ],
    tipsEn: [
      'Press Z during a session for Pure Zen mode: hides sidebars so only the timer, Mochi, and live scene remain.',
      'Tap Mochi for a quick cheer, or toggle Auto-Chain to flow seamlessly between Focus and Break rounds.',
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
    titleVi: 'Bảng Kế hoạch & Thẻ ghi nhớ ngắt quãng',
    titleEn: 'Plan Board & Spaced Memory',
    descVi:
      'Quản lý đầu việc theo cột Kanban và ôn tập thẻ ghi nhớ theo thuật toán lặp lại ngắt quãng (1 → 3 → 7 → 14 → 30 ngày) kèm Quick Review.',
    descEn:
      'Organize tasks across Kanban columns and review memory cards with automated spaced repetition (1d → 3d → 7d → 14d → 30d) plus Quick Review.',
    highlightsVi: ['Kanban + Checklist', 'Spaced Repetition', 'Ctrl+K Lệnh nhanh'],
    highlightsEn: ['Kanban + Checklists', 'Spaced Repetition', 'Ctrl+K Natural Commands'],
    tipsVi: [
      'Nhấn Ctrl+K và gõ tự nhiên như "focus 45 ôn giải tích" hoặc "25 đọc sách" để mở phiên học tùy chỉnh tức thì.',
      'Trong giờ nghỉ (Break), LockIn còn gợi ý nút Quick Recall 3 thẻ giúp ôn siêu nhanh không gián đoạn.',
    ],
    tipsEn: [
      'Press Ctrl+K and type naturally like "focus 45 calculus" or "25 reading" to launch a custom timer instantly.',
      'During breaks, a calm Quick Recall button lets you review 3 due flashcards right on the spot.',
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
      'Đặt mục tiêu môn học, tự động chia thành nhiệm vụ hằng ngày có checklist từng bước và đồng bộ thẳng vào Focus Room.',
    descEn:
      'Set subject study goals, break them into daily missions with step-by-step checklists, and sync them straight into Focus Room.',
    highlightsVi: ['Lộ trình mục tiêu', 'Checklist từng bước', '100% Offline'],
    highlightsEn: ['Goal Roadmaps', 'Step Checklists', '100% Offline'],
    tipsVi: [
      'Tick hoàn thành từng bước nhỏ ngay trong Focus Room mà không cần chuyển tab.',
      'Mọi dữ liệu lưu cục bộ trên máy bạn — phản hồi tức thì, không cần đăng nhập.',
    ],
    tipsEn: [
      'Check off mission steps right inside Focus Room without switching tabs.',
      'All study data stays local on your device with instant zero-latency response.',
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
      'Theo dõi bản đồ nhiệt hằng ngày, bảo vệ chuỗi Streak, ghim ngày thi đếm ngược và xem báo cáo chất lượng tập trung mỗi tuần.',
    descEn:
      'Track your daily heatmap, protect focus streaks, pin upcoming exam countdowns, and review weekly study quality reports.',
    highlightsVi: ['Đếm ngược kỳ thi', 'Chuỗi Streak', 'Báo cáo tuần'],
    highlightsEn: ['Exam Countdowns', 'Streak Heatmap', 'Weekly Reports'],
    tipsVi: [
      'Mỗi phiên hoàn thành tự động cộng giờ học, giữ Streak và nạp Quỹ giải trí (Leisure Fund).',
      'Bật Exam Mode khi sát ngày thi để giữ giao diện tĩnh tuyệt đối, không hiệu ứng phân tâm.',
    ],
    tipsEn: [
      'Every completed session logs study hours, protects your streak, and earns Leisure Fund minutes.',
      'Enable Exam Mode before tests for a strictly distraction-free, zero-VFX workspace.',
    ],
  },
  {
    id: 'rank-quiet',
    view: 'rank',
    rankSection: 'profile',
    accent: '#f59e0b',
    icon: Award,
    selectors: ['.rank-section-switch', '[data-nav="rank"]'],
    flowVi: '5. Hạng & Quà',
    flowEn: '5. Rank & Ritual',
    titleVi: 'Thăng hạng 15 bậc, Daily Spark & Mochi Bond',
    titleEn: '15-Tier Rank, Daily Spark & Mochi Bond',
    descVi:
      'Leo 15 bậc hạng từ 0h → 10,000h, nhận quà điểm danh Daily Spark mỗi ngày (+Gems) và nuôi cấp thân thiết Mochi Bond.',
    descEn:
      'Climb 15 progression tiers from 0h → 10,000h, claim your Daily Spark check-in Gems, and level up your Mochi Bond.',
    highlightsVi: ['15 bậc hạng', 'Combo Fever ×2', 'Quà điểm danh ngày'],
    highlightsEn: ['15 Progression Tiers', 'Combo Fever ×2', 'Daily Check-In'],
    tipsVi: [
      'Học liên tiếp nhiều phiên để kích hoạt Combo & Fever ×2 XP, theo dõi trực tiếp trên thanh Momentum.',
      'Mỗi lần điểm danh và hoàn thành phiên đều tăng XP gắn kết cho Mochi.',
    ],
    tipsEn: [
      'Chain consecutive sessions to trigger Combo & Fever ×2 XP on the live Momentum Strip.',
      'Daily check-ins and completed sessions level up your Mochi Bond halo.',
    ],
  },
  {
    id: 'collection-3d',
    view: 'rank',
    rankSection: 'shop',
    accent: '#ec4899',
    icon: Box,
    selectors: ['.mochi-3d-stage-wrap', '.collect-studio-grid', '.rank-section-switch'],
    flowVi: '6. Mochi 3D',
    flowEn: '6. 3D Studio',
    titleVi: 'Phòng trưng bày Mochi 3D 360° & Rương quà',
    titleEn: '360° 3D Mochi Studio & Mystery Chest',
    descVi:
      'Xoay Mochi 3D bằng WebGL PBR theo thời gian thực, thử trực tiếp 9 phụ kiện 3D, mở Rương Mochi và xuất thẻ Study Passport 3D.',
    descEn:
      'Orbit real-time WebGL PBR 3D Mochi 360°, try on 9 3D accessories, open the 3D Mochi Chest, and export your Holographic Study Passport.',
    highlightsVi: ['Xoay 3D 360° PBR', 'Rương Mochi 3D', 'Study Passport'],
    highlightsEn: ['360° PBR Turntable', '3D Mystery Chest', 'Study Passport'],
    tipsVi: [
      'Kéo chuột để xoay Mochi 360° hoặc bấm vào Mochi để xem phản ứng nảy đàn hồi 3D.',
      'Dùng Gems tích lũy từ các phiên học để mở khóa khung avatar, hiệu ứng và đồ cho Mochi.',
    ],
    tipsEn: [
      'Drag to orbit 3D Mochi 360° or tap to trigger a tactile spring squish impulse.',
      'Spend study Gems to unlock 3D avatar frames, profile effects, and Mochi accessories.',
    ],
  },
  {
    id: 'settings-appearance',
    view: 'settings',
    settingsTab: 'background',
    accent: '#8b5cf6',
    icon: Palette,
    selectors: ['.settings-nav', '[data-nav="settings"]'],
    flowVi: '7. Cài đặt Giao diện',
    flowEn: '7. Appearance',
    titleVi: 'Cài đặt Giao diện, Kính mờ & WebGL Shaders',
    titleEn: 'Settings: Theme, Glass & WebGL Shaders',
    descVi:
      'Chọn chủ đề Sáng/Tối/Tự động, tùy biến độ mờ kính, cảnh học (Đêm mưa, Quán cà phê, Rừng...) với nền WebGL Shader 60fps phản ứng theo nhạc.',
    descEn:
      'Customize Light/Dark/Auto themes, glass depth, and Study Scenes powered by 60fps WebGL shaders (rainy glass, aurora, warm hearth).',
    highlightsVi: ['3 WebGL Shaders', 'Tùy chỉnh Glass', 'Music Reactive VFX'],
    highlightsEn: ['3 WebGL Shaders', 'Liquid Glass Controls', 'Music Reactive VFX'],
    tipsVi: [
      'Nền WebGL tự hạ hoặc tắt khi bạn bật Chế độ tiết kiệm pin (Battery Saver) hay Exam Mode.',
      'Có thể tải ảnh hoặc video cá nhân làm nền học ngay trong tab Giao diện này.',
    ],
    tipsEn: [
      'WebGL shaders automatically scale down or pause in Battery Saver and Exam Mode.',
      'Upload your own wallpaper image or loop video right inside this Appearance tab.',
    ],
  },
  {
    id: 'settings-island',
    view: 'settings',
    settingsTab: 'island',
    accent: '#06b6d4',
    icon: PictureInPicture2,
    selectors: ['.settings-nav', '[data-nav="settings"]'],
    flowVi: '8. Dynamic Island',
    flowEn: '8. Dynamic Island',
    titleVi: 'Cài đặt Dynamic Island & Ghi chú nhanh',
    titleEn: 'Settings: Dynamic Island & Quick Note',
    descVi:
      'Áp dụng ngay 4 Preset chuẩn đẹp (Tối giản, Tiêu chuẩn, Chill Nhạc, Siêu Yên Tĩnh), chọn 3 kiểu bố cục và bật/tắt biểu cảm Mochi 3D nổi.',
    descEn:
      'Apply 4 one-click presets (Minimal, Standard, Music Chill, Ultra Quiet), pick from 3 MacBook layouts, and tune floating 3D Mochi reactions.',
    highlightsVi: ['4 Preset 1-click', 'Ghi chú Ctrl+Alt+N', 'Chế độ Yên tĩnh'],
    highlightsEn: ['4 Instant Presets', 'Quick Note Ctrl+Alt+N', 'Quiet Mode'],
    tipsVi: [
      'Nhấp đúp vào viên thuốc Dynamic Island để thu gọn thành thanh siêu mảnh, hoặc nhấn Ctrl+Alt+N ghi chú thẳng vào Plan/Memory.',
      'Chuột phải nút Mặt trăng trên Dynamic Island để bật/tắt Chế độ Yên tĩnh bất kỳ lúc nào.',
    ],
    tipsEn: [
      'Double-click the compact pill to tuck it into a slim bar, or press Ctrl+Alt+N to jot a Quick Note.',
      'Right-click the Moon button on Dynamic Island to toggle Quiet Mode anytime.',
    ],
  },
  {
    id: 'settings-focus-audio',
    view: 'settings',
    settingsTab: 'audio',
    accent: '#14b8a6',
    icon: Volume2,
    selectors: ['.settings-nav', '[data-nav="settings"]'],
    flowVi: '9. Âm thanh & Chặn',
    flowEn: '9. Audio & Guard',
    titleVi: 'Cài đặt Âm thanh Studio & Chặn xao nhãng',
    titleEn: 'Settings: Studio Audio & Focus Guard',
    descVi:
      'Phối trộn 12 lớp âm thanh thiên nhiên đã mastering chống mỏi tai (-18.5 LUFS), cùng Camera AI Focus Guard (100% offline) và Chặn web/app xao nhãng.',
    descEn:
      'Mix 12 anti-fatigue mastered soundscapes (-18.5 LUFS), plus 100% on-device AI Focus Guard and website/app Distraction Shield.',
    highlightsVi: ['12 lớp Audio (-18.5 LUFS)', 'Camera AI Offline', 'Chặn App & Web'],
    highlightsEn: ['12 Studio Layers', 'On-Device AI Guard', 'App & Web Blocker'],
    tipsVi: [
      'Hai tab Âm thanh và Tập trung & Chặn nằm ngay cạnh nhau để bạn tinh chỉnh trọn bộ môi trường học.',
      'Camera AI xử lý hoàn toàn trên CPU nội bộ, không gửi bất kỳ hình ảnh nào ra ngoài.',
    ],
    tipsEn: [
      'Audio and Focus & Guard sit side-by-side here so you can dial in your ideal study environment.',
      'Camera AI runs 100% locally in a background worker — no video ever leaves your device.',
    ],
  },
  {
    id: 'settings-system',
    view: 'settings',
    settingsTab: 'data',
    accent: '#64748b',
    icon: Database,
    selectors: ['.settings-nav', '[data-nav="settings"]'],
    flowVi: '10. Hệ thống',
    flowEn: '10. System',
    titleVi: 'Cài đặt Hệ thống, Phím tắt & Sao lưu an toàn',
    titleEn: 'Settings: System, Shortcuts & Backup',
    descVi:
      'Tùy chỉnh phím tắt toàn cục, đồng bộ thư mục đám mây (OneDrive/Google Drive), tự động sao lưu hằng ngày và xem lại hướng dẫn này bất cứ lúc nào.',
    descEn:
      'Configure global shortcuts, folder sync (OneDrive/Google Drive), automatic daily backups, and replay this walkthrough anytime.',
    highlightsVi: ['Phím tắt toàn cục', 'Auto-Backup JSON', 'Taskbar & Sleep Guard'],
    highlightsEn: ['Global Shortcuts', 'Auto-Backup JSON', 'Taskbar & Sleep Guard'],
    tipsVi: [
      'Trên bản Windows Desktop, LockIn tự tạm dừng khi bạn khóa máy/gập laptop và hiển thị tiến độ ngay trên icon Taskbar.',
      'Đã xong toàn bộ hướng dẫn — bấm Bắt đầu tập trung để mở phiên học đầu tiên của bạn!',
    ],
    tipsEn: [
      'On Windows Desktop, LockIn auto-pauses when you lock/sleep your PC and shows live progress on the Taskbar icon.',
      'You are all set — click Start Focusing to jump into your first session!',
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
  onQuickStartFocus?: () => void;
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
  onSelectSettingsTab,
  onQuickStartFocus,
  onComplete,
}: OnboardingTourProps) {
  const prefersReduced = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [settingsSubTab, setSettingsSubTab] = useState<'audio' | 'focus'>('audio');
  const flowStripRef = useRef<HTMLDivElement | null>(null);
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
      if (nextStep.settingsTab) {
        onSelectSettingsTab?.(nextStep.settingsTab);
        if (nextStep.id === 'settings-focus-audio') setSettingsSubTab('audio');
      }
    },
    [onNavigate, onSelectBoardKind, onSelectRankSection, onSelectSettingsTab]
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

  useEffect(() => {
    if (!open || !flowStripRef.current) return;
    const activeBtn = flowStripRef.current.querySelector<HTMLElement>('.tour-flow-item.is-active');
    activeBtn?.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }, [open, stepIdx, prefersReduced]);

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
              {step.id === 'settings-focus-audio' && (
                <div className="tour-inline-actions">
                  <button
                    type="button"
                    className={`tour-inline-btn${settingsSubTab === 'audio' ? ' is-active' : ''}`}
                    onClick={() => {
                      setSettingsSubTab('audio');
                      onSelectSettingsTab?.('audio');
                    }}
                  >
                    <Volume2 size={12} strokeWidth={2.1} aria-hidden="true" />
                    <span>{en ? 'Audio & Ambience' : 'Âm thanh & Nhạc nền'}</span>
                  </button>
                  <button
                    type="button"
                    className={`tour-inline-btn${settingsSubTab === 'focus' ? ' is-active' : ''}`}
                    onClick={() => {
                      setSettingsSubTab('focus');
                      onSelectSettingsTab?.('focus');
                    }}
                  >
                    <SlidersHorizontal size={12} strokeWidth={2.1} aria-hidden="true" />
                    <span>{en ? 'Focus Room & AI Guard' : 'Phòng tập trung & Camera AI'}</span>
                  </button>
                </div>
              )}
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
            {stepIdx === 0 && onQuickStartFocus && (
              <button
                type="button"
                className="btn btn-ghost btn-sm tour-action-btn"
                onClick={onQuickStartFocus}
              >
                <span>{en ? 'Start 25m Now' : 'Học 25p ngay'}</span>
              </button>
            )}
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
        <div className="tour-flow-steps" ref={flowStripRef}>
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
