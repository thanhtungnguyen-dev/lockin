import { ArrowLeft, ArrowRight, Check, Layers, SlidersHorizontal, Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import '../styles/onboarding-tour.css';
import type { AppLanguage, NavView, Settings, SettingsCategory, ThemeMode } from '../types';

interface TourRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type TourChapter = 'core' | 'settings';
type RankSection = 'profile' | 'shop' | 'board';
type BoardKind = 'plan' | 'memory';

interface TourSubTabSpec {
  id: string;
  labelVi: string;
  labelEn: string;
  kind: 'settings' | 'rank';
  value: SettingsCategory | RankSection;
  selectors?: readonly string[];
}

interface TourStepSpec {
  id: string;
  chapter: TourChapter;
  view: NavView;
  boardKind?: BoardKind;
  rankSection?: RankSection;
  settingsCategory?: SettingsCategory;
  selectors: readonly string[];
  flowVi: string;
  flowEn: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  tipsVi: readonly string[];
  tipsEn: readonly string[];
  subTabs?: readonly TourSubTabSpec[];
}

const TOUR_STEPS: readonly TourStepSpec[] = [
  // Chapter 1 — Tính năng chính / Core Features (Steps 1–6)
  {
    id: 'board-plan',
    chapter: 'core',
    view: 'board',
    boardKind: 'plan',
    selectors: ['.board-switcher-bar', '[data-nav="board"]'],
    flowVi: '1. Kế hoạch',
    flowEn: '1. Plan',
    titleVi: 'Bảng Kế hoạch & Đếm ngược kỳ thi',
    titleEn: 'Plan Board & Exam Countdown',
    descVi:
      'Quản lý công việc theo cột Kanban trực quan, kéo-thả trạng thái và theo dõi ngày thi quan trọng ngay trên bảng chính.',
    descEn:
      'Organize tasks in Kanban columns, drag cards across stages, and keep upcoming exam dates in sight.',
    tipsVi: [
      'Kéo-thả thẻ giữa Chờ làm / Đang làm / Đã xong hoặc gắn mức ưu tiên.',
      'Nhấn Ctrl+K để mở Command Palette tìm nhanh thẻ, việc và chuyển màn hình.',
      'Chọn nhanh Ngôn ngữ & Giao diện Sáng/Tối ngay bên dưới trước khi đi tiếp.',
    ],
    tipsEn: [
      'Drag task cards across columns or tag top priorities at a glance.',
      'Press Ctrl+K to open the Command Palette for instant search and navigation.',
      'Pick your preferred Language & Light/Dark theme below before continuing.',
    ],
  },
  {
    id: 'board-memory',
    chapter: 'core',
    view: 'board',
    boardKind: 'memory',
    selectors: ['[data-testid="board-tab-memory"]', '.board-switcher-bar', '[data-nav="board"]'],
    flowVi: '2. Ghi nhớ',
    flowEn: '2. Memory',
    titleVi: 'Thẻ Ghi nhớ & Lặp lại ngắt quãng',
    titleEn: 'Memory Cards & Spaced Repetition',
    descVi:
      'Mỗi thẻ tự động lên lịch ôn sau 1 → 3 → 7 → 15 ngày để giữ kiến thức lâu dài mà không học dồn.',
    descEn:
      'Cards automatically schedule reviews at 1 → 3 → 7 → 15 day intervals so knowledge sticks without cramming.',
    tipsVi: [
      'Nhấn "Nhập hàng loạt" để dán danh sách hoặc nhập file nhiều thẻ cùng lúc.',
      'Mở Ôn tập nhanh (Quick Review) để lật thẻ và chấm Nhớ / Dễ / Quên.',
    ],
    tipsEn: [
      'Use "Bulk import" to paste or load dozens of flashcards in one go.',
      'Launch Quick Review to flip due cards and grade Remember, Easy, or Forgot.',
    ],
  },
  {
    id: 'learning',
    chapter: 'core',
    view: 'learning',
    selectors: ['.learning-hero', '.learning-shell', '[data-nav="learning"]'],
    flowVi: '3. Lộ trình',
    flowEn: '3. Learning',
    titleVi: 'Lộ trình học & Nhiệm vụ mỗi ngày',
    titleEn: 'Learning Path & Daily Missions',
    descVi:
      'Đặt mục tiêu theo tuần hoặc kỳ thi — LockIn tự chia thành từng bước nhỏ mỗi ngày và đồng bộ thẳng sang Kế hoạch & Lịch.',
    descEn:
      'Create weekly or exam goals and let LockIn split them into daily missions synced to your Plan & Calendar.',
    tipsVi: [
      'Tự đánh giá mức độ hiểu sau mỗi buổi (Yếu / Cần hỗ trợ / Tốt / Rất vững).',
      'Tạo ngay Thẻ Ghi nhớ 1-3-7-15 ngày chỉ với 1 bấm từ chủ đề đang học.',
    ],
    tipsEn: [
      'Self-rate each topic outcome (Weak / Assisted / Solid / Mastery).',
      'Convert any learning topic into a 1-3-7-15 day Memory Card with one click.',
    ],
  },
  {
    id: 'calendar',
    chapter: 'core',
    view: 'calendar',
    selectors: ['.calendar-header', '.calendar-main', '[data-nav="calendar"]'],
    flowVi: '4. Lịch ôn',
    flowEn: '4. Calendar',
    titleVi: 'Lịch ôn tập, Kỳ thi & Báo cáo tuần',
    titleEn: 'Review Calendar, Exams & Weekly Report',
    descVi:
      'Xem mật độ thẻ đến hạn từng ngày trong tháng, dải đếm ngược kỳ thi và biểu đồ tổng kết hiệu suất học mỗi tuần.',
    descEn:
      'Inspect daily due-review density, track Exam Countdowns, and review your Weekly Focus & Retention report.',
    tipsVi: [
      'Bấm vào bất kỳ ngày nào để xem chi tiết thẻ ôn và nhiệm vụ lộ trình ngày đó.',
      'Theo dõi chuỗi ngày học liên tiếp (Streak) và tổng giờ tập trung.',
    ],
    tipsEn: [
      'Click any date cell to inspect due flashcards and scheduled study steps.',
      'Monitor your active study Streak and weekly focus time breakdown.',
    ],
  },
  {
    id: 'focus',
    chapter: 'core',
    view: 'focus',
    selectors: ['.focus-ring-stage', '.focus-room-right', '[data-nav="focus"]'],
    flowVi: '5. Phòng Focus',
    flowEn: '5. Focus Room',
    titleVi: 'Phòng Tập trung & Dynamic Island',
    titleEn: 'Focus Room & Floating Dynamic Island',
    descVi:
      'Đồng hồ Pomodoro toàn màn hình kèm trình phát nhạc YouTube, lời bài hát khớp nhịp hiển thị trên đảo nổi và chế độ nghỉ giải lao.',
    descEn:
      'Distraction-free Pomodoro timer with YouTube music, live synced lyrics on the floating Dynamic Island, and timed breaks.',
    tipsVi: [
      'Bật "Chế độ thi" (Exam Mode) khi cần tắt toàn bộ hiệu ứng động và chỉ giữ đồng hồ.',
      'Hết giờ Focus có thể nghỉ có hẹn giờ (Leisure) hoặc ghi nhanh cảm nhận buổi học.',
    ],
    tipsEn: [
      'Toggle Exam Mode for a zero-distraction monochrome timer experience.',
      'Take timed Leisure breaks or log a quick session reflection right after finishing.',
    ],
  },
  {
    id: 'rank',
    chapter: 'core',
    view: 'rank',
    rankSection: 'shop',
    selectors: ['.rank-section-switch', '.collection-scroll', '[data-nav="rank"]'],
    flowVi: '6. Hạng & 3D',
    flowEn: '6. Rank & 3D',
    titleVi: 'Hạng LockIn, Cửa hàng 3D & Đua Top',
    titleEn: 'Rank Progression, 3D Shop & Leaderboard',
    descVi:
      'Tích XP từ mỗi phiên tập trung và thẻ ôn để thăng hạng, mở khóa thú cưng 3D, khung viền hồ sơ và đua Top mỗi ngày.',
    descEn:
      'Earn XP from focus minutes and reviews to climb ranks, unlock 3D pets & frames, and compete daily.',
    tipsVi: [
      'Thử bấm 3 mục xem trước bên dưới: Hồ sơ hạng / Cửa hàng 3D / Bảng xếp hạng ngày.',
      'Đua cùng 10 bạn học ảo vui nhộn hoặc đua vượt kỷ lục 7 ngày của chính bạn.',
    ],
    tipsEn: [
      'Click the live tabs below to preview Rank Profile, 3D Shop, and Daily Leaderboard.',
      'Race 10 playful study bots or challenge your own 7-day personal best.',
    ],
    subTabs: [
      { id: 'rank-profile', labelVi: 'Hồ sơ hạng', labelEn: 'Rank profile', kind: 'rank', value: 'profile' },
      { id: 'rank-shop', labelVi: 'Cửa hàng 3D', labelEn: '3D Shop', kind: 'rank', value: 'shop' },
      { id: 'rank-board', labelVi: 'Bảng xếp hạng', labelEn: 'Leaderboard', kind: 'rank', value: 'board' },
    ],
  },

  // Chapter 2 — Cài đặt chi tiết / Settings Deep-Dive (Steps 7–12, all 9 Settings tabs)
  {
    id: 'settings-account-bg',
    chapter: 'settings',
    view: 'settings',
    settingsCategory: 'background',
    selectors: ['[data-testid="settings-appearance-card"]', '.settings-panel-stage .settings-card', '[data-testid="settings-tab-background"]'],
    flowVi: '7. Hồ sơ & Nền',
    flowEn: '7. Account & Theme',
    titleVi: 'Cài đặt: Tài khoản, Nền & Study Scenes',
    titleEn: 'Settings: Account, Background & Study Scenes',
    descVi:
      'Tùy biến tên, ảnh đại diện ở mục Tài khoản; chỉnh Sáng/Tối, độ mờ kính (Glassmorphism), ảnh/video nền và bộ Study Scenes 1 chạm.',
    descEn:
      'Customize your profile avatar & language in Account, then tune Light/Dark glass, custom wallpapers, and 1-click Study Scenes.',
    tipsVi: [
      'Bấm "Tài khoản" hoặc "Nền & Kính" bên dưới để xem ngay từng tab thực tế.',
      'Study Scenes lưu trọn bộ nền + ánh sáng + âm thanh môi trường để đổi khung cảnh tức thì.',
    ],
    tipsEn: [
      'Switch between "Account" and "Background" below to inspect both live tabs.',
      'Study Scenes bundle theme, glass blur, wallpaper, and ambient audio into 1-click presets.',
    ],
    subTabs: [
      {
        id: 'tab-account',
        labelVi: 'Tab Tài khoản',
        labelEn: 'Account tab',
        kind: 'settings',
        value: 'account',
        selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-account"]'],
      },
      {
        id: 'tab-background',
        labelVi: 'Tab Nền & Kính',
        labelEn: 'Background tab',
        kind: 'settings',
        value: 'background',
        selectors: ['[data-testid="settings-appearance-card"]', '[data-testid="settings-tab-background"]'],
      },
    ],
  },
  {
    id: 'settings-island-effects',
    chapter: 'settings',
    view: 'settings',
    settingsCategory: 'island',
    selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-island"]'],
    flowVi: '8. Đảo & Hiệu ứng',
    flowEn: '8. Island & VFX',
    titleVi: 'Cài đặt: Dynamic Island & Hiệu ứng đồ họa',
    titleEn: 'Settings: Dynamic Island & Visual Effects',
    descVi:
      'Chỉnh vị trí, kích thước, ẩn khi chụp màn hình, lời nhạc & ghi chú nhanh trên Đảo nổi; kiểm soát hiệu năng GPU & Thú cưng Focus.',
    descEn:
      'Configure Dynamic Island placement, lyrics, quick notes & screenshot privacy, plus GPU Performance Profiles & Focus Pet.',
    tipsVi: [
      'Dynamic Island tự động theo dõi phiên Focus và thu gọn thông minh khi không phát nhạc.',
      'Chọn "Tiết kiệm pin / Cân bằng / Tối đa" ở tab Hiệu ứng tùy cấu hình máy.',
    ],
    tipsEn: [
      'Dynamic Island displays your active timer, live lyrics, and 1-click quick notes.',
      'Pick Battery Saver, Balanced, or Max effects in the Effects tab to match your PC.',
    ],
    subTabs: [
      {
        id: 'tab-island',
        labelVi: 'Dynamic Island',
        labelEn: 'Dynamic Island',
        kind: 'settings',
        value: 'island',
        selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-island"]'],
      },
      {
        id: 'tab-effects',
        labelVi: 'Tab Hiệu ứng',
        labelEn: 'Effects tab',
        kind: 'settings',
        value: 'effects',
        selectors: ['[data-testid="settings-performance-card"]', '.settings-panel-stage .settings-card', '[data-testid="settings-tab-effects"]'],
      },
    ],
  },
  {
    id: 'settings-focus-ai',
    chapter: 'settings',
    view: 'settings',
    settingsCategory: 'focus',
    selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-focus"]'],
    flowVi: '9. Tập trung & AI',
    flowEn: '9. Focus & AI',
    titleVi: 'Cài đặt: Tập trung, Chặn xao nhãng & Camera AI',
    titleEn: 'Settings: Focus Guard AI, Window Blocker & Gestures',
    descVi:
      'Đặt mục tiêu phút học/ngày, chặn cửa sổ gây xao nhãng, bật Camera AI nhắc cầm điện thoại / sai tư thế (chạy 100% cục bộ trên máy).',
    descEn:
      'Set daily focus goals, block distracting windows, and enable on-device Camera Focus Guard AI (zero recording or network upload).',
    tipsVi: [
      'Chọn hồ sơ học phù hợp: Học giấy (tắt báo cúi đầu), Màn hình, hoặc Kỷ luật cao.',
      'Hỗ trợ điều khiển bằng cử chỉ tay (giơ tay tạm dừng / qua bài) khi đang bật camera.',
    ],
    tipsEn: [
      'Pick a Study Profile: Paper Study (allows looking down), Screen, or Strict.',
      'Optional Hand Gestures let you pause or control sessions touch-free.',
    ],
  },
  {
    id: 'settings-audio',
    chapter: 'settings',
    view: 'settings',
    settingsCategory: 'audio',
    selectors: ['[data-testid="settings-ambient-card"]', '.settings-panel-stage .settings-card', '[data-testid="settings-tab-audio"]'],
    flowVi: '10. Âm thanh',
    flowEn: '10. Audio',
    titleVi: 'Cài đặt: Ambient Studio đa lớp & Giọng nhắc',
    titleEn: 'Settings: Multi-Layer Ambient Studio & Voice',
    descVi:
      'Tự phối âm thanh mưa rơi, quán cà phê, lò sưởi, sóng biển hoàn toàn offline; bật chuông báo hoàn thành và giọng nói khích lệ.',
    descEn:
      'Mix offline rain, cafe murmur, fireplace, waves, and brown noise; toggle completion chimes and session voice prompts.',
    tipsVi: [
      'Âm thanh Ambient dùng Web Audio tổng hợp tại chỗ nên không tốn mạng hay quảng cáo.',
      'Bạn có thể chỉnh riêng âm lượng tổng và thử trực tiếp ngay trong bảng Ambient Studio.',
    ],
    tipsEn: [
      'Ambient soundscapes are synthesized 100% offline—no ads or buffering.',
      'Dial in individual layer sliders and master volume right inside Ambient Studio.',
    ],
  },
  {
    id: 'settings-shortcuts-notify',
    chapter: 'settings',
    view: 'settings',
    settingsCategory: 'shortcuts',
    selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-shortcuts"]'],
    flowVi: '11. Phím tắt & Giờ',
    flowEn: '11. Shortcuts & Time',
    titleVi: 'Cài đặt: Phím tắt toàn cục, Múi giờ & Nhắc học',
    titleEn: 'Settings: Global Hotkeys, Timezone & Reminders',
    descVi:
      'Gán phím tắt Windows hoạt động kể cả khi ẩn app (Ctrl+Alt+P/I/N); cấu hình múi giờ tự động, giờ nhắc sáng/tối và giới hạn thẻ ôn/ngày.',
    descEn:
      'Customize system-wide Windows hotkeys (Ctrl+Alt+P/I/N), timezone, morning/evening reminders, and daily card review caps.',
    tipsVi: [
      'Bấm từng thẻ bên dưới để chuyển nhanh giữa Phím tắt và Thông báo & Giờ.',
      'Đặt "Giới hạn thẻ ôn mỗi ngày" để tránh quá tải khi có quá nhiều thẻ đến hạn.',
    ],
    tipsEn: [
      'Switch below between live Shortcuts and Notifications & Timezone tabs.',
      'Set a Daily Review Cap to keep daily flashcard queues manageable.',
    ],
    subTabs: [
      {
        id: 'tab-shortcuts',
        labelVi: 'Tab Phím tắt',
        labelEn: 'Shortcuts tab',
        kind: 'settings',
        value: 'shortcuts',
        selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-shortcuts"]'],
      },
      {
        id: 'tab-notifications',
        labelVi: 'Tab Thông báo & Giờ',
        labelEn: 'Notifications tab',
        kind: 'settings',
        value: 'notifications',
        selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-notifications"]'],
      },
    ],
  },
  {
    id: 'settings-data',
    chapter: 'settings',
    view: 'settings',
    settingsCategory: 'data',
    selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-data"]'],
    flowVi: '12. Dữ liệu',
    flowEn: '12. Data & Sync',
    titleVi: 'Cài đặt: Sao lưu tự động, Đồng bộ thư mục & Khởi động',
    titleEn: 'Settings: Auto-Backups, Folder Sync & Startup',
    descVi:
      'Toàn bộ dữ liệu lưu offline 100% trên máy. Bật khởi động cùng Windows, thu nhỏ xuống khay, khôi phục Auto-Backup hoặc đồng bộ qua OneDrive/Google Drive.',
    descEn:
      'Your study data stays 100% offline. Configure Windows Startup, Close to Tray, Auto-Backups, and optional OneDrive/Drive folder sync.',
    tipsVi: [
      'Xuất/Nhập file JSON bất cứ lúc nào hoặc khôi phục bản sao lưu tự động mới nhất.',
      'Muốn xem lại hướng dẫn này bất kỳ lúc nào: vào Cài đặt → Dữ liệu → Xem lại hướng dẫn.',
    ],
    tipsEn: [
      'Export/Import JSON backups anytime or restore recent local Auto-Backups.',
      'Need a refresher later? Open Settings → Data → Replay walkthrough anytime.',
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

function resolveTargetRect(selectors: readonly string[], clampHeight: boolean): TourRect {
  const maxH = clampHeight ? Math.min(360, Math.max(200, window.innerHeight - 180)) : window.innerHeight - 16;
  for (const sel of selectors) {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 12 && r.height > 12) {
      const pad = 8;
      const rawW = Math.round(r.width + pad * 2);
      const rawH = Math.round(r.height + pad * 2);
      return {
        left: Math.max(6, Math.round(r.left - pad)),
        top: Math.max(6, Math.round(r.top - pad)),
        width: Math.min(window.innerWidth - 12, rawW),
        height: Math.min(maxH, rawH),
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

function computeCardPosition(
  rect: TourRect,
  cardHeight: number,
  preferCorner: 'auto' | 'bottom-left'
): { left: number; top: number } {
  const cardW = Math.min(436, window.innerWidth - 32);
  const cardH = Math.max(240, Math.min(cardHeight, window.innerHeight - 96));
  const gap = 16;
  const bottomMargin = 68;

  if (preferCorner === 'bottom-left') {
    const belowTop = rect.top + rect.height + gap;
    if (belowTop + cardH <= window.innerHeight - bottomMargin && rect.left + cardW <= window.innerWidth - 16) {
      return {
        left: Math.max(16, Math.min(window.innerWidth - cardW - 16, rect.left)),
        top: belowTop,
      };
    }
    if (rect.left - gap - cardW >= 16) {
      return {
        left: rect.left - gap - cardW,
        top: Math.max(54, Math.min(window.innerHeight - cardH - bottomMargin, rect.top)),
      };
    }
    return {
      left: 16,
      top: Math.max(54, window.innerHeight - cardH - bottomMargin),
    };
  }

  // Prefer right of target
  if (rect.left + rect.width + gap + cardW <= window.innerWidth - 16) {
    return {
      left: rect.left + rect.width + gap,
      top: Math.max(52, Math.min(window.innerHeight - cardH - bottomMargin, rect.top + 4)),
    };
  }
  // Try left of target
  if (rect.left - gap - cardW >= 16) {
    return {
      left: rect.left - gap - cardW,
      top: Math.max(52, Math.min(window.innerHeight - cardH - bottomMargin, rect.top + 4)),
    };
  }
  // Try below target
  if (rect.top + rect.height + gap + cardH <= window.innerHeight - bottomMargin) {
    return {
      left: Math.max(16, Math.min(window.innerWidth - cardW - 16, rect.left)),
      top: rect.top + rect.height + gap,
    };
  }
  // Fallback anchored bottom-left so top/right stays visible
  return {
    left: Math.max(16, Math.round((window.innerWidth - cardW) / 2)),
    top: Math.max(54, window.innerHeight - cardH - bottomMargin),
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
  onComplete,
}: OnboardingTourProps) {
  const prefersReduced = useReducedMotion();
  const maskId = useId().replace(/:/g, '');
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [activeSubTabId, setActiveSubTabId] = useState<string | null>(null);
  const [cardHeight, setCardHeight] = useState(340);
  const [rect, setRect] = useState<TourRect>(() =>
    resolveTargetRect(TOUR_STEPS[0].selectors, false)
  );

  const en = language === 'en';
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];

  const applyStepTarget = useCallback(
    (nextStep: TourStepSpec, subTab?: TourSubTabSpec) => {
      onNavigate(nextStep.view);
      if (nextStep.boardKind) onSelectBoardKind?.(nextStep.boardKind);
      if (subTab?.kind === 'rank') {
        onSelectRankSection?.(subTab.value as RankSection);
      } else if (nextStep.rankSection) {
        onSelectRankSection?.(nextStep.rankSection);
      }
      if (subTab?.kind === 'settings') {
        onSelectSettingsTab?.(subTab.value as SettingsCategory);
      } else if (nextStep.settingsCategory) {
        onSelectSettingsTab?.(nextStep.settingsCategory);
      }
    },
    [onNavigate, onSelectBoardKind, onSelectRankSection, onSelectSettingsTab]
  );

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
      const nextStep = TOUR_STEPS[clamped];
      const defaultSub =
        nextStep.subTabs?.find(
          (st) =>
            (st.kind === 'settings' && st.value === nextStep.settingsCategory) ||
            (st.kind === 'rank' && st.value === nextStep.rankSection)
        ) ?? nextStep.subTabs?.[0] ?? null;

      setDirection(clamped >= stepIdx ? 1 : -1);
      setStepIdx(clamped);
      setActiveSubTabId(defaultSub?.id ?? null);
      applyStepTarget(nextStep, defaultSub ?? undefined);
    },
    [stepIdx, applyStepTarget]
  );

  const handleSelectSubTab = useCallback(
    (sub: TourSubTabSpec) => {
      setActiveSubTabId(sub.id);
      applyStepTarget(step, sub);
    },
    [step, applyStepTarget]
  );

  const handleAdvance = useCallback(() => {
    if (stepIdx >= TOUR_STEPS.length - 1) onComplete();
    else goToStep(stepIdx + 1);
  }, [stepIdx, goToStep, onComplete]);

  // Sync view on open
  useEffect(() => {
    if (!open) return;
    const first = TOUR_STEPS[0];
    setStepIdx(0);
    setDirection(1);
    setActiveSubTabId(null);
    applyStepTarget(first);
  }, [open, applyStepTarget]);

  const activeSelectors = useMemo(() => {
    const matched = step.subTabs?.find((s) => s.id === activeSubTabId);
    return matched?.selectors ?? step.selectors;
  }, [step, activeSubTabId]);

  // Measure spotlight target after lazy view/tab mount settles & on resize
  useEffect(() => {
    if (!open) return;
    const clampHeight = step.chapter === 'settings';
    const measure = () => setRect(resolveTargetRect(activeSelectors, clampHeight));
    measure();
    const t1 = window.setTimeout(measure, 90);
    const t2 = window.setTimeout(measure, 240);
    const t3 = window.setTimeout(measure, 450);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('resize', measure);
    };
  }, [open, activeSelectors, step.chapter]);

  // Measure actual card height so viewport clamping never clips buttons
  useEffect(() => {
    if (!open || !cardRef.current) return;
    const el = cardRef.current;
    const updateHeight = () => setCardHeight(el.offsetHeight);
    updateHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, stepIdx, activeSubTabId, language]);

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

  const cardPos = useMemo(
    () =>
      computeCardPosition(
        rect,
        cardHeight,
        step.chapter === 'settings' ? 'bottom-left' : 'auto'
      ),
    [rect, cardHeight, step.chapter]
  );

  if (!open) return null;

  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const spotTransition = prefersReduced
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 260, damping: 30, mass: 0.9 };
  const chapterSteps = TOUR_STEPS.map((st, idx) => ({ st, idx })).filter(
    ({ st }) => st.chapter === step.chapter
  );
  const firstSettingsIdx = TOUR_STEPS.findIndex((s) => s.chapter === 'settings');
  const backdropFill =
    theme === 'light' ? 'rgba(15, 23, 42, 0.44)' : 'rgba(8, 10, 18, 0.58)';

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
      <svg className="tour-backdrop-svg" aria-hidden="true" onClick={handleAdvance}>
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
          fill={backdropFill}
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
        ref={cardRef}
        className="tour-card"
        initial={
          prefersReduced
            ? { x: cardPos.left, y: cardPos.top }
            : { x: cardPos.left, y: cardPos.top + 12, opacity: 0 }
        }
        animate={{ x: cardPos.left, y: cardPos.top, opacity: 1 }}
        transition={spotTransition}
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
            transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRING}
          />
        </div>

        <div className="tour-card-top">
          <div className="tour-badges">
            <span className="tour-step-pill">
              <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>
                {en
                  ? `Step ${stepIdx + 1} / ${TOUR_STEPS.length}`
                  : `Bước ${stepIdx + 1} / ${TOUR_STEPS.length}`}
              </span>
            </span>
            <span className={`tour-chapter-pill is-${step.chapter}`}>
              {step.chapter === 'core' ? (
                <Layers size={11} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <SlidersHorizontal size={11} strokeWidth={2.2} aria-hidden="true" />
              )}
              <span>
                {step.chapter === 'core'
                  ? en
                    ? 'Core Features'
                    : 'Tính năng chính'
                  : en
                    ? 'Settings Deep-Dive'
                    : 'Cài đặt chi tiết'}
              </span>
            </span>
          </div>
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
              <ul className="tour-tips-list">
                {(en ? step.tipsEn : step.tipsVi).map((tip, i) => (
                  <motion.li
                    key={tip}
                    className="tour-tip-item"
                    initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReduced ? 0.01 : 0.18,
                      delay: prefersReduced ? 0 : 0.04 + i * 0.04,
                      ease: MOTION_EASE,
                    }}
                  >
                    <span className="tour-tip-bullet" aria-hidden="true" />
                    <span>{tip}</span>
                  </motion.li>
                ))}
              </ul>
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
                onClick={() => onUpdateSettings({ theme: 'light', themeMode: 'light' })}
              >
                {en ? 'Light' : 'Sáng'}
              </button>
              <button
                type="button"
                className={`tour-chip${theme === 'dark' ? ' is-active' : ''}`}
                onClick={() => onUpdateSettings({ theme: 'dark', themeMode: 'dark' })}
              >
                {en ? 'Dark' : 'Tối'}
              </button>
            </div>
          </div>
        )}

        {step.subTabs && step.subTabs.length > 0 && (
          <div
            className="tour-subtabs-row"
            role="group"
            aria-label={en ? 'Switch live preview tab' : 'Chuyển tab xem trực tiếp'}
          >
            <span className="tour-subtabs-label">
              {en ? 'Preview tab:' : 'Xem trực tiếp:'}
            </span>
            <div className="tour-subtabs-pills">
              {step.subTabs.map((sub) => {
                const active = activeSubTabId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={`tour-subtab-btn${active ? ' is-active' : ''}`}
                    onClick={() => handleSelectSubTab(sub)}
                  >
                    {en ? sub.labelEn : sub.labelVi}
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
                      layoutId="tour-active-dot"
                      className="tour-dot-pill"
                      transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRING}
                    />
                  )}
                </button>
              ))}
            </div>
            <span className="tour-kbd-hint">
              {en ? 'Click anywhere to continue · ← / →' : 'Bấm bất kỳ đâu để tiếp tục · ← / →'}
            </span>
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
              onClick={handleAdvance}
            >
              <span>
                {isLast ? (en ? 'Get started' : 'Hoàn tất') : en ? 'Next' : 'Tiếp theo'}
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
        <div className="tour-flow-chapters">
          <button
            type="button"
            className={`tour-flow-chapter-btn${step.chapter === 'core' ? ' is-active' : ''}`}
            onClick={() => goToStep(0)}
          >
            {en ? '1–6 Features' : '1–6 Tính năng'}
          </button>
          <button
            type="button"
            className={`tour-flow-chapter-btn${step.chapter === 'settings' ? ' is-active' : ''}`}
            onClick={() => goToStep(firstSettingsIdx)}
          >
            {en ? '7–12 Settings' : '7–12 Cài đặt'}
          </button>
        </div>
        <span className="tour-flow-divider" aria-hidden="true" />
        <div className="tour-flow-steps">
          {chapterSteps.map(({ st, idx }) => (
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
        </div>
      </nav>
    </motion.div>
  );
});
