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
  Monitor,
  Moon,
  Palette,
  PictureInPicture2,
  Sun,
  VolumeX,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Volume2,
  Command,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { MOTION_EASE } from '../motion';
import '../styles/onboarding-tour.css';
import type {
  AmbientLayerId,
  AmbientPresetId,
  AppLanguage,
  NavView,
  Settings,
  SettingsCategory,
  ThemeMode,
} from '../types';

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
/** Ring is sized RING_BASE×RING_BASE in CSS; geometry is purely scaleX/scaleY (GPU). */
const RING_BASE = 100;

const ALL_TOUR_STEPS: readonly TourStepSpec[] = [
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

const stepById = (id: string): TourStepSpec =>
  ALL_TOUR_STEPS.find((s) => s.id === id) ?? ALL_TOUR_STEPS[0];

/** Mode 2 — condensed 6-step Guided Feature Tour. */
const TOUR_STEPS: readonly TourStepSpec[] = [
  {
    ...stepById('focus-welcome'),
    flowVi: '1. Focus',
    flowEn: '1. Focus',
  },
  {
    ...stepById('plan-memory'),
    flowVi: '2. Kế hoạch & Ghi nhớ',
    flowEn: '2. Plan & Memory',
  },
  {
    ...stepById('learning-flow'),
    selectors: ['.learning-view', '.calendar-view', '[data-nav="learning"]'],
    flowVi: '3. Học tập & Lịch',
    flowEn: '3. Learning & Calendar',
    titleVi: 'Học thích ứng, Nhiệm vụ & Lịch học',
    titleEn: 'Adaptive Learning, Missions & Calendar',
    highlightsVi: ['Nhiệm vụ mỗi ngày', 'Đếm ngược kỳ thi', 'Chuỗi Streak'],
    highlightsEn: ['Daily Missions', 'Exam Countdowns', 'Streak Heatmap'],
  },
  {
    ...stepById('rank-quiet'),
    flowVi: '4. Hạng & Mochi 3D',
    flowEn: '4. Rank & 3D Studio',
    titleVi: 'Thăng hạng, Mochi 3D 360° & Rương quà',
    titleEn: 'Rank, 360° 3D Mochi Studio & Chest',
    highlightsVi: ['15 bậc hạng', 'Xoay 3D 360°', 'Study Passport'],
    highlightsEn: ['15 Progression Tiers', '360° 3D Turntable', 'Study Passport'],
  },
  {
    ...stepById('settings-island'),
    flowVi: '5. Dynamic Island',
    flowEn: '5. Dynamic Island',
  },
  {
    ...stepById('settings-appearance'),
    flowVi: '6. Cài đặt',
    flowEn: '6. Settings',
    titleVi: 'Cài đặt: Giao diện, Âm thanh & Sao lưu',
    titleEn: 'Settings: Appearance, Audio & Backup',
    highlightsVi: ['3 WebGL Shaders', '12 lớp Audio', 'Auto-Backup JSON'],
    highlightsEn: ['3 WebGL Shaders', '12 Audio Layers', 'Auto-Backup JSON'],
  },
];

export interface OnboardingTourProps {
  open: boolean;
  /** Optional: persist the daily goal (minutes) chosen in setup (wire to SET_GOAL). */
  onSetDailyGoal?: (minutes: number) => void;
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

/* ───────────── Mode 1 — Cinematic 3-Step Interactive Setup ───────────── */

interface SetupScene {
  id: string;
  activeSceneId: string | null;
  nameVi: string;
  nameEn: string;
  hintVi: string;
  hintEn: string;
  gradientId: string;
  preview: string;
  layers: Partial<Record<AmbientLayerId, number>>;
  presetId: AmbientPresetId | null;
  volume: number;
}

const SETUP_SCENES: readonly SetupScene[] = [
  {
    id: 'rainy_night',
    activeSceneId: 'rainy_night',
    nameVi: 'Đêm mưa',
    nameEn: 'Rainy Night',
    hintVi: 'Mưa nhẹ + sấm xa',
    hintEn: 'Soft rain, distant thunder',
    gradientId: 'midnight-indigo',
    preview: 'linear-gradient(160deg, #1e1b4b 0%, #0f172a 60%, #1e3a5f 100%)',
    layers: { rain: 0.72, thunder: 0.3, hearth: 0.35 },
    presetId: 'rainy_night',
    volume: 0.5,
  },
  {
    id: 'warm_hearth',
    activeSceneId: null,
    nameVi: 'Lò sưởi ấm',
    nameEn: 'Warm Hearth',
    hintVi: 'Lửa tí tách ấm áp',
    hintEn: 'Crackling cozy fire',
    gradientId: 'obsidian-ember',
    preview: 'linear-gradient(160deg, #3b1d12 0%, #7c2d12 55%, #f59e0b 130%)',
    layers: { hearth: 0.75, brown: 0.25, rain: 0.15 },
    presetId: null,
    volume: 0.5,
  },
  {
    id: 'aurora',
    activeSceneId: null,
    nameVi: 'Cực quang',
    nameEn: 'Aurora',
    hintVi: 'Gió & sóng êm',
    hintEn: 'Calm wind & waves',
    gradientId: 'nordic-slate',
    preview: 'linear-gradient(160deg, #0b1b2b 0%, #0f766e 60%, #34d399 130%)',
    layers: { wind: 0.35, ocean: 0.4, pink: 0.15 },
    presetId: 'ocean_retreat',
    volume: 0.5,
  },
];

const GOAL_CHOICES = [30, 60, 120] as const;

const MOCHI_LINES_VI = ['Mochi đây! Cùng học nhé ♥', 'Hihi, nhột quá!', 'Mình sẽ ở bên bạn!', 'Sẵn sàng tập trung chưa?'];
const MOCHI_LINES_EN = ["Hi, I'm Mochi! ♥", 'Hehe, that tickles!', "I'll study with you!", 'Ready to lock in?'];

interface Spark {
  id: number;
  dx: number;
  dy: number;
  glyph: string;
}

interface SetupFlowProps {
  language: AppLanguage;
  theme: ThemeMode;
  reduced: boolean;
  onUpdateSettings: (partial: Partial<Settings>) => void;
  onSetDailyGoal?: (minutes: number) => void;
  onQuickStartFocus?: () => void;
  onComplete: () => void;
  onGuidedTour: () => void;
}

function MochiSvg() {
  return (
    <svg viewBox="0 0 120 110" width="132" height="121" aria-hidden="true" focusable="false">
      <ellipse cx="60" cy="100" rx="34" ry="6" fill="rgba(0,0,0,0.22)" />
      <path
        d="M60 12c26 0 46 18 46 44 0 24-18 42-46 42S14 80 14 56c0-26 20-44 46-44z"
        fill="#fff4ea"
        stroke="#f4c9a8"
        strokeWidth="2.5"
      />
      <ellipse cx="42" cy="62" rx="7" ry="4.5" fill="#ffb4a2" opacity="0.8" />
      <ellipse cx="78" cy="62" rx="7" ry="4.5" fill="#ffb4a2" opacity="0.8" />
      <ellipse cx="46" cy="52" rx="4" ry="5.5" fill="#3b2a24" />
      <ellipse cx="74" cy="52" rx="4" ry="5.5" fill="#3b2a24" />
      <circle cx="47.5" cy="50" r="1.4" fill="#fff" />
      <circle cx="75.5" cy="50" r="1.4" fill="#fff" />
      <path d="M54 63q6 6 12 0" fill="none" stroke="#3b2a24" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M60 12c-2-7 4-10 8-8" fill="none" stroke="#86b97a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function SetupFlow({
  language,
  theme,
  reduced,
  onUpdateSettings,
  onSetDailyGoal,
  onQuickStartFocus,
  onComplete,
  onGuidedTour,
}: SetupFlowProps) {
  const en = language === 'en';
  const [stepIdx, setStepIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [themePref, setThemePref] = useState<ThemeMode | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [goal, setGoal] = useState<number>(60);
  const [name, setName] = useState('');
  const [sparks, setSparks] = useState<Spark[]>([]);
  const [lineIdx, setLineIdx] = useState(-1);
  const [squishKey, setSquishKey] = useState(0);
  const sparkId = useRef(0);
  const sparkTimer = useRef<number | null>(null);
  const TOTAL = 3;

  useEffect(
    () => () => {
      if (sparkTimer.current) window.clearTimeout(sparkTimer.current);
    },
    []
  );

  const scene = SETUP_SCENES.find((s) => s.id === sceneId) ?? null;
  const activeTheme: ThemeMode = themePref ?? theme;

  const pickScene = useCallback(
    (s: SetupScene) => {
      setSceneId(s.id);
      setSoundOn(true);
      setThemePref('dark');
      onUpdateSettings({
        activeSceneId: s.activeSceneId,
        theme: 'dark',
        themeMode: 'dark',
        background: { kind: 'gradient', gradientId: s.gradientId } as Settings['background'],
        ambient: {
          layers: s.layers,
          activePresetId: s.presetId,
          masterVolume: s.volume,
          playing: true,
        } as Settings['ambient'],
      });
    },
    [onUpdateSettings]
  );

  const toggleSound = useCallback(() => {
    const next = !soundOn;
    setSoundOn(next);
    const base = scene ?? SETUP_SCENES[0];
    onUpdateSettings({
      ambient: {
        layers: base.layers,
        activePresetId: base.presetId,
        masterVolume: base.volume,
        playing: next,
      } as Settings['ambient'],
    });
  }, [soundOn, scene, onUpdateSettings]);

  const pickTheme = useCallback(
    (mode: ThemeMode) => {
      setThemePref(mode);
      onUpdateSettings({ theme: mode, themeMode: mode });
    },
    [onUpdateSettings]
  );

  const pickGoal = useCallback(
    (m: number) => {
      setGoal(m);
      onSetDailyGoal?.(m);
    },
    [onSetDailyGoal]
  );

  const commitName = useCallback(() => {
    const trimmed = name.trim();
    if (trimmed) onUpdateSettings({ profileName: trimmed });
  }, [name, onUpdateSettings]);

  const petMochi = useCallback(() => {
    setSquishKey((k) => k + 1);
    setLineIdx((i) => (i + 1) % MOCHI_LINES_VI.length);
    if (reduced) return;
    const glyphs = ['♥', '✦', '♥', '✧', '♥', '✦'];
    const burst: Spark[] = glyphs.map((glyph, i) => {
      const angle = (-Math.PI * (0.15 + (0.7 * i) / (glyphs.length - 1))) + (Math.random() - 0.5) * 0.3;
      const dist = 52 + Math.random() * 28;
      sparkId.current += 1;
      return { id: sparkId.current, glyph, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist };
    });
    setSparks(burst);
    if (sparkTimer.current) window.clearTimeout(sparkTimer.current);
    sparkTimer.current = window.setTimeout(() => setSparks([]), 900);
  }, [reduced]);

  const go = useCallback(
    (next: number) => {
      if (stepIdx === 1) commitName();
      const clamped = Math.max(0, Math.min(TOTAL - 1, next));
      setDirection(clamped >= stepIdx ? 1 : -1);
      setStepIdx(clamped);
    },
    [stepIdx, commitName]
  );

  const launch = useCallback(() => {
    commitName();
    onSetDailyGoal?.(goal);
    onQuickStartFocus?.();
    onComplete();
  }, [commitName, goal, onSetDailyGoal, onQuickStartFocus, onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
      if (e.key === 'Escape') {
        e.preventDefault();
        onComplete();
      } else if (e.key === 'ArrowLeft' && !typing && stepIdx > 0) {
        e.preventDefault();
        go(stepIdx - 1);
      } else if ((e.key === 'ArrowRight' || (e.key === 'Enter' && !typing)) && stepIdx < TOTAL - 1) {
        const tgt = e.target as HTMLElement | null;
        if (e.key === 'Enter' && tgt?.closest('button')) return;
        e.preventDefault();
        go(stepIdx + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepIdx, go, onComplete]);

  const dur = reduced ? 0.01 : 0.22;
  const lines = en ? MOCHI_LINES_EN : MOCHI_LINES_VI;
  const sceneName = scene ? (en ? scene.nameEn : scene.nameVi) : en ? 'Default' : 'Mặc định';
  const themeLabel =
    activeTheme === 'auto' ? (en ? 'Auto' : 'Tự động') : activeTheme === 'dark' ? (en ? 'Dark' : 'Tối') : en ? 'Light' : 'Sáng';
  const displayName = name.trim();

  const titles = [
    en ? 'Pick your study vibe' : 'Chọn không khí học của bạn',
    en ? 'Meet Mochi & set a goal' : 'Gặp Mochi & đặt mục tiêu',
    en ? "You're all set" : 'Sẵn sàng rồi!',
  ];

  return (
    <motion.div
      className={`tour-root tour-setup-root${theme === 'light' ? ' is-light' : ''}`}
      style={{ '--tour-accent': '#ff7a1a' } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-setup-title"
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0.01 : 0.25, ease: TOUR_EASE }}
    >
      <div className="tour-setup-scrim" aria-hidden="true" />
      <motion.div
        className="tour-setup-card"
        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduced ? 0.01 : 0.32, ease: TOUR_EASE }}
      >
        <div className="tour-progress-track" aria-hidden="true">
          <motion.div
            className="tour-progress-fill"
            initial={false}
            animate={{ scaleX: (stepIdx + 1) / TOTAL }}
            transition={{ duration: dur, ease: TOUR_EASE }}
          />
        </div>

        <div className="tour-card-top">
          <span className="tour-step-pill">
            <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
            <span>{en ? `Step ${stepIdx + 1} of ${TOTAL}` : `Bước ${stepIdx + 1} / ${TOTAL}`}</span>
          </span>
          <div className="tour-setup-top-right">
            <div className="tour-chip-group" role="group" aria-label={en ? 'Language' : 'Ngôn ngữ'}>
              {(['vi', 'en'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`tour-chip${language === id ? ' is-active' : ''}`}
                  aria-pressed={language === id}
                  onClick={() => onUpdateSettings({ language: id })}
                >
                  <span className="tour-chip-label">{id.toUpperCase()}</span>
                </button>
              ))}
            </div>
            <button type="button" className="tour-skip-btn" onClick={onComplete}>
              {en ? 'Skip' : 'Bỏ qua'}
            </button>
          </div>
        </div>

        <h2 id="tour-setup-title" className="tour-title tour-setup-title">
          {titles[stepIdx]}
        </h2>

        <div className="tour-setup-body">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={stepIdx}
              initial={reduced ? false : { opacity: 0, x: direction * 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction * -18 }}
              transition={{ duration: dur, ease: TOUR_EASE }}
            >
              {stepIdx === 0 && (
                <div className="tour-setup-step">
                  <div className="tour-scene-grid" role="radiogroup" aria-label={en ? 'Study scene' : 'Cảnh học'}>
                    {SETUP_SCENES.map((s) => {
                      const active = sceneId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`tour-scene-card${active ? ' is-active' : ''}`}
                          onClick={() => pickScene(s)}
                        >
                          <span className="tour-scene-art" style={{ background: s.preview }} aria-hidden="true">
                            {active && soundOn && (
                              <span className="tour-eq" aria-hidden="true">
                                <i />
                                <i />
                                <i />
                                <i />
                              </span>
                            )}
                            {active && <Check className="tour-scene-check" size={14} strokeWidth={3} />}
                          </span>
                          <span className="tour-scene-name">{en ? s.nameEn : s.nameVi}</span>
                          <span className="tour-scene-hint">{en ? s.hintEn : s.hintVi}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="tour-setup-row">
                    <div className="tour-chip-group" role="group" aria-label={en ? 'Theme' : 'Giao diện'}>
                      {(
                        [
                          { id: 'light', Icon: Sun, label: en ? 'Light' : 'Sáng' },
                          { id: 'dark', Icon: Moon, label: en ? 'Dark' : 'Tối' },
                          { id: 'auto', Icon: Monitor, label: en ? 'Auto' : 'Tự động' },
                        ] as const
                      ).map(({ id, Icon, label }) => (
                        <button
                          key={id}
                          type="button"
                          className={`tour-chip${activeTheme === id ? ' is-active' : ''}`}
                          aria-pressed={activeTheme === id}
                          onClick={() => pickTheme(id)}
                        >
                          <Icon size={12} strokeWidth={2.2} aria-hidden="true" />
                          <span className="tour-chip-label">{label}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={`tour-sound-btn${soundOn ? ' is-on' : ''}`}
                      onClick={toggleSound}
                      aria-pressed={soundOn}
                    >
                      {soundOn ? (
                        <Volume2 size={13} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <VolumeX size={13} strokeWidth={2.2} aria-hidden="true" />
                      )}
                      <span>{en ? 'Lofi Velvet' : 'Lofi Velvet'}</span>
                    </button>
                  </div>
                  <p className="tour-setup-note">
                    {en
                      ? 'Tap a scene — your workspace changes live behind this card.'
                      : 'Chạm một cảnh — không gian học đổi ngay phía sau thẻ này.'}
                  </p>
                </div>
              )}

              {stepIdx === 1 && (
                <div className="tour-setup-step">
                  <div className="tour-mochi-stage">
                    <button
                      type="button"
                      className="tour-mochi-btn"
                      onClick={petMochi}
                      aria-label={en ? 'Pet Mochi' : 'Vuốt ve Mochi'}
                    >
                      <motion.span
                        key={squishKey}
                        className="tour-mochi-body"
                        animate={
                          squishKey === 0 || reduced
                            ? undefined
                            : { scaleX: [1, 1.18, 0.92, 1.04, 1], scaleY: [1, 0.78, 1.1, 0.97, 1] }
                        }
                        transition={{ duration: 0.5, ease: TOUR_EASE }}
                      >
                        <MochiSvg />
                      </motion.span>
                      {sparks.map((sp) => (
                        <motion.span
                          key={sp.id}
                          className="tour-spark"
                          aria-hidden="true"
                          initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
                          animate={{ opacity: 0, x: sp.dx, y: sp.dy, scale: 1.15 }}
                          transition={{ duration: 0.8, ease: 'easeOut' }}
                        >
                          {sp.glyph}
                        </motion.span>
                      ))}
                    </button>
                    <div className="tour-mochi-bubble" aria-live="polite">
                      {lineIdx < 0 ? (en ? 'Tap me!' : 'Chạm vào mình đi!') : lines[lineIdx]}
                    </div>
                  </div>

                  <div className="tour-goal-block">
                    <span className="tour-setup-label">{en ? 'Daily goal' : 'Mục tiêu mỗi ngày'}</span>
                    <div className="tour-chip-group" role="radiogroup" aria-label={en ? 'Daily goal' : 'Mục tiêu mỗi ngày'}>
                      {GOAL_CHOICES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={goal === m}
                          className={`tour-chip${goal === m ? ' is-active' : ''}`}
                          onClick={() => pickGoal(m)}
                        >
                          <span className="tour-chip-label">{m} {en ? 'min' : 'phút'}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="tour-name-field">
                    <span className="tour-setup-label">
                      {en ? 'Your name (optional)' : 'Tên của bạn (không bắt buộc)'}
                    </span>
                    <input
                      type="text"
                      className="tour-name-input"
                      value={name}
                      maxLength={24}
                      placeholder={en ? 'e.g. Alex' : 'VD: Minh'}
                      onChange={(e) => setName(e.target.value)}
                      onBlur={commitName}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          go(2);
                        }
                      }}
                    />
                  </label>
                </div>
              )}

              {stepIdx === 2 && (
                <div className="tour-setup-step">
                  <div className="tour-summary-card">
                    <div className="tour-summary-hello">
                      {displayName
                        ? en
                          ? `Ready, ${displayName}!`
                          : `Sẵn sàng, ${displayName}!`
                        : en
                          ? 'Your space is ready'
                          : 'Không gian học đã sẵn sàng'}
                    </div>
                    <div className="tour-summary-grid">
                      <span>{en ? 'Scene' : 'Cảnh'}</span>
                      <strong>{sceneName}</strong>
                      <span>{en ? 'Theme' : 'Giao diện'}</span>
                      <strong>{themeLabel}</strong>
                      <span>{en ? 'Daily goal' : 'Mục tiêu'}</span>
                      <strong>{goal} {en ? 'min' : 'phút'}</strong>
                      <span>{en ? 'Sound' : 'Âm thanh'}</span>
                      <strong>{soundOn ? 'Lofi Velvet' : en ? 'Off' : 'Tắt'}</strong>
                    </div>
                  </div>
                  <div className="tour-highlights-row">
                    <span className="tour-highlight-chip">
                      <Timer size={11} strokeWidth={2.3} aria-hidden="true" />
                      &nbsp;Pure Zen (Z)
                    </span>
                    <span className="tour-highlight-chip">
                      <Command size={11} strokeWidth={2.3} aria-hidden="true" />
                      &nbsp;Ctrl+K
                    </span>
                    <span className="tour-highlight-chip">
                      <PictureInPicture2 size={11} strokeWidth={2.3} aria-hidden="true" />
                      &nbsp;Dynamic Island
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="tour-footer">
          <div className="tour-footer-left">
            <div className="tour-dots" role="group" aria-label={en ? 'Setup steps' : 'Các bước thiết lập'}>
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i + 1}`}
                  aria-current={i === stepIdx}
                  className={`tour-dot-btn${i === stepIdx ? ' is-active' : ''}`}
                  onClick={() => go(i)}
                >
                  {i === stepIdx && <span className="tour-dot-pill" />}
                </button>
              ))}
            </div>
          </div>
          <div className="tour-actions">
            {stepIdx > 0 && (
              <button type="button" className="btn btn-ghost btn-sm tour-action-btn" onClick={() => go(stepIdx - 1)}>
                <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>{en ? 'Back' : 'Quay lại'}</span>
              </button>
            )}
            {stepIdx === 2 && (
              <button type="button" className="btn btn-ghost btn-sm tour-action-btn" onClick={onGuidedTour}>
                <span>{en ? 'Guided Tour' : 'Xem tour từng khu vực'}</span>
              </button>
            )}
            {stepIdx < 2 ? (
              <button
                type="button"
                className="btn btn-primary btn-sm tour-action-btn"
                data-testid="tour-next-btn"
                onClick={() => go(stepIdx + 1)}
              >
                <span>{en ? 'Next' : 'Tiếp theo'}</span>
                <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm tour-action-btn"
                data-testid="tour-next-btn"
                onClick={launch}
              >
                <span>{en ? 'Start Focusing' : 'Bắt đầu tập trung'}</span>
                <Check size={13} strokeWidth={2.4} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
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
  onSetDailyGoal,
}: OnboardingTourProps) {
  const prefersReduced = useReducedMotion();
  const [mode, setMode] = useState<'setup' | 'guided'>('setup');
  const guided = mode === 'guided';
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setMode('setup');
  }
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
    if (!open || !guided) return;
    const first = TOUR_STEPS[0];
    setStepIdx(0);
    setDirection(1);
    applyStepTarget(first);
  }, [open, guided, applyStepTarget]);

  // Target layout settle guard: wait until target settles for 2 consecutive frames before committing rect
  useEffect(() => {
    if (!open || !guided) return;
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
  }, [open, guided, step]);

  // Keyboard navigation
  useEffect(() => {
    if (!open || !guided) return;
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
  }, [open, guided, stepIdx, goToStep, handleAdvance, onComplete]);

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

  if (!guided) {
    return (
      <SetupFlow
        language={language}
        theme={theme}
        reduced={!!prefersReduced}
        onUpdateSettings={onUpdateSettings}
        onSetDailyGoal={onSetDailyGoal}
        onQuickStartFocus={onQuickStartFocus}
        onComplete={onComplete}
        onGuidedTour={() => setMode('guided')}
      />
    );
  }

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
    transform: `translate3d(${rect.left}px, ${rect.top}px, 0) scaleX(${rect.width / RING_BASE}) scaleY(${rect.height / RING_BASE})`,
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
