import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CalendarDays,
  Check,
  Database,
  Keyboard,
  Layers,
  LayoutGrid,
  Palette,
  PictureInPicture2,
  Route,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { MOTION_EASE } from '../motion';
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
  accent: string;
  icon: LucideIcon;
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
  highlightsVi: readonly string[];
  highlightsEn: readonly string[];
  tipsVi: readonly string[];
  tipsEn: readonly string[];
  subTabs?: readonly TourSubTabSpec[];
}

const TOUR_SPRING = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 32,
  mass: 0.88,
};

const TOUR_STEPS: readonly TourStepSpec[] = [
  // Chapter 1 — Tính năng chính / Core Features (Steps 1–6)
  {
    id: 'board-plan',
    chapter: 'core',
    view: 'board',
    accent: '#6366f1',
    icon: LayoutGrid,
    boardKind: 'plan',
    selectors: ['.board-switcher-bar', '[data-nav="board"]'],
    flowVi: '1. Kế hoạch',
    flowEn: '1. Plan',
    titleVi: 'Bảng Kế hoạch & Đếm ngược kỳ thi',
    titleEn: 'Plan Board & Exam Countdown',
    descVi:
      'Tổ chức công việc theo cột Kanban trực quan, gắn mức ưu tiên, kéo-thả trạng thái và ghim ngày thi quan trọng ngay trên đầu bảng.',
    descEn:
      'Organize tasks in visual Kanban columns, tag priorities, drag cards across stages, and pin upcoming exam dates at the top.',
    highlightsVi: ['Kanban 3 cột', 'Đếm ngược kỳ thi', 'Ctrl+K tìm nhanh'],
    highlightsEn: ['3-Column Kanban', 'Exam Countdown', 'Ctrl+K Palette'],
    tipsVi: [
      'Kéo-thả thẻ giữa Chờ làm / Đang làm / Đã xong hoặc gắn nhãn ưu tiên.',
      'Nhấn Ctrl+K để mở Command Palette tìm nhanh thẻ, việc và chuyển màn hình.',
      'Chọn nhanh Ngôn ngữ & Giao diện Sáng/Tối ngay bên dưới trước khi đi tiếp.',
    ],
    tipsEn: [
      'Drag task cards across To Do / Doing / Done or tag top priorities.',
      'Press Ctrl+K to open the Command Palette for instant search and navigation.',
      'Pick your preferred Language & Light/Dark theme below before continuing.',
    ],
  },
  {
    id: 'board-memory',
    chapter: 'core',
    view: 'board',
    accent: '#8b5cf6',
    icon: Brain,
    boardKind: 'memory',
    selectors: ['[data-testid="board-tab-memory"]', '.board-switcher-bar', '[data-nav="board"]'],
    flowVi: '2. Ghi nhớ',
    flowEn: '2. Memory',
    titleVi: 'Thẻ Ghi nhớ & Đường cong quên',
    titleEn: 'Memory Cards & Forgetting Curve',
    descVi:
      'Mỗi thẻ tự động tính lịch ôn tối ưu sau 1 → 3 → 7 → 15 ngày kèm biểu đồ độ bền trí nhớ để học ít mà nhớ lâu.',
    descEn:
      'Each flashcard schedules reviews at 1 → 3 → 7 → 15 days with a live Forgetting Curve retention meter so knowledge sticks.',
    highlightsVi: ['Lịch 1-3-7-15 ngày', 'Nhập hàng loạt', 'Ôn tập nhanh'],
    highlightsEn: ['1-3-7-15 Spaced', 'Bulk Import', 'Quick Review'],
    tipsVi: [
      'Dùng "Nhập hàng loạt" để dán danh sách hoặc nạp nhiều thẻ cùng lúc từ file.',
      'Mở Ôn tập nhanh (Quick Review) để lật thẻ và chấm Nhớ / Dễ / Quên.',
      'Theo dõi tỷ lệ ghi nhớ từng bộ thẻ để kịp ôn trước khi quên.',
    ],
    tipsEn: [
      'Use "Bulk import" to paste or load dozens of flashcards in one go.',
      'Launch Quick Review to flip due cards and grade Remember, Easy, or Forgot.',
      'Watch each deck retention bar to catch fading topics before they drop.',
    ],
  },
  {
    id: 'learning',
    chapter: 'core',
    view: 'learning',
    accent: '#0ea5e9',
    icon: Route,
    selectors: ['.learning-hero', '.learning-shell', '[data-nav="learning"]'],
    flowVi: '3. Lộ trình',
    flowEn: '3. Learning',
    titleVi: 'Lộ trình học & Nhiệm vụ mỗi ngày',
    titleEn: 'Learning Path & Daily Missions',
    descVi:
      'Đặt mục tiêu theo tuần hoặc kỳ thi — LockIn tự chia thành từng chặng nhỏ mỗi ngày và đồng bộ thẳng sang Kế hoạch & Lịch.',
    descEn:
      'Create weekly or exam goals and let LockIn split them into daily missions synced directly to your Plan Board & Calendar.',
    highlightsVi: ['Chia nhỏ mục tiêu', 'Tự chấm 4 mức', 'Tạo thẻ 1 chạm'],
    highlightsEn: ['Goal Breakdown', '4-Level Rating', '1-Click Flashcard'],
    tipsVi: [
      'Tự đánh giá mức độ hiểu sau mỗi buổi (Yếu / Cần hỗ trợ / Tốt / Rất vững).',
      'Chuyển ngay chủ đề đang học thành Thẻ Ghi nhớ 1-3-7-15 ngày chỉ với 1 bấm.',
    ],
    tipsEn: [
      'Self-rate each topic outcome (Weak / Assisted / Solid / Mastery).',
      'Convert any study topic into a 1-3-7-15 day Memory Card with one click.',
    ],
  },
  {
    id: 'calendar',
    chapter: 'core',
    view: 'calendar',
    accent: '#10b981',
    icon: CalendarDays,
    selectors: ['.calendar-header', '.calendar-main', '[data-nav="calendar"]'],
    flowVi: '4. Lịch ôn',
    flowEn: '4. Calendar',
    titleVi: 'Lịch ôn tập, Kỳ thi & Báo cáo tuần',
    titleEn: 'Review Calendar, Exams & Weekly Report',
    descVi:
      'Theo dõi mật độ thẻ đến hạn từng ngày trong tháng, dải đếm ngược kỳ thi, chuỗi Streak và biểu đồ giờ học vàng trong tuần.',
    descEn:
      'Inspect daily due-review heatmaps, Exam Countdowns, active study Streaks, and your Golden Focus Hours report.',
    highlightsVi: ['Heatmap 26 tuần', 'Chuỗi Streak', 'Báo cáo tuần'],
    highlightsEn: ['26-Week Heatmap', 'Study Streak', 'Weekly Report'],
    tipsVi: [
      'Bấm vào bất kỳ ngày nào trên lịch để xem chi tiết thẻ ôn và nhiệm vụ ngày đó.',
      'Xem Báo cáo tuần để biết khung giờ bạn tập trung hiệu quả nhất.',
    ],
    tipsEn: [
      'Click any date cell to inspect due flashcards and scheduled study tasks.',
      'Open the Weekly Report to discover your highest-focus study hours.',
    ],
  },
  {
    id: 'focus',
    chapter: 'core',
    view: 'focus',
    accent: '#f59e0b',
    icon: Timer,
    selectors: ['.focus-ring-stage', '.focus-room-right', '[data-nav="focus"]'],
    flowVi: '5. Phòng Focus',
    flowEn: '5. Focus Room',
    titleVi: 'Phòng Tập trung, Nhạc & Dynamic Island',
    titleEn: 'Focus Room, Music & Dynamic Island',
    descVi:
      'Đồng hồ Pomodoro toàn màn hình kèm trình phát nhạc YouTube, lời bài hát khớp nhịp lên đảo nổi, ghi chú nhanh và Quỹ giờ nghỉ.',
    descEn:
      'Distraction-free Pomodoro timer with YouTube music, live synced lyrics on the floating Dynamic Island, quick notes, and Leisure Bank.',
    highlightsVi: ['Nhạc & Lời khớp nhịp', 'Ghi chú Focus', 'Chế độ thi & Nghỉ'],
    highlightsEn: ['Synced Lyrics', 'Focus Note', 'Exam & Leisure'],
    tipsVi: [
      'Bật "Chế độ thi" (Exam Mode) khi cần tắt toàn bộ hiệu ứng động và chỉ giữ đồng hồ.',
      'Ghi chú Focus luôn hiển thị trên Đảo nổi khi không bật nhạc.',
      'Hoàn thành phiên Focus để tích phút vào Quỹ nghỉ (Leisure Bank) có hẹn giờ.',
    ],
    tipsEn: [
      'Toggle Exam Mode for a zero-distraction monochrome timer experience.',
      'Your Focus Note stays visible on the Dynamic Island whenever music is off.',
      'Earn timed Leisure minutes on every completed Focus block.',
    ],
  },
  {
    id: 'rank',
    chapter: 'core',
    view: 'rank',
    accent: '#ec4899',
    icon: Trophy,
    rankSection: 'shop',
    selectors: ['.rank-section-switch', '.collection-scroll', '[data-nav="rank"]'],
    flowVi: '6. Hạng & 3D',
    flowEn: '6. Rank & 3D',
    titleVi: 'Hạng LockIn, Cửa hàng 3D & Đua Top',
    titleEn: 'Rank Progression, 3D Shop & Leaderboard',
    descVi:
      'Tích XP từ mỗi phút tập trung và thẻ ôn để thăng hạng, mở khóa thú cưng 3D, khung viền hồ sơ và đua Top mỗi ngày.',
    descEn:
      'Earn XP from focus minutes and reviews to climb ranks, unlock 3D companions & frames, and race the Daily Leaderboard.',
    highlightsVi: ['Thăng hạng XP', 'Thú cưng 3D', 'Đua Top mỗi ngày'],
    highlightsEn: ['XP Ranks', '3D Pets & Frames', 'Daily Race'],
    tipsVi: [
      'Bấm 3 tab bên dưới để xem trực tiếp: Hồ sơ hạng / Cửa hàng 3D / Bảng xếp hạng.',
      'Đua cùng 10 bạn học ảo hoặc tự vượt kỷ lục 7 ngày của chính bạn.',
    ],
    tipsEn: [
      'Use the tabs below to preview Rank Profile, 3D Shop, and Daily Leaderboard.',
      'Race 10 playful study bots or challenge your own 7-day personal best.',
    ],
    subTabs: [
      { id: 'rank-profile', labelVi: 'Hồ sơ hạng', labelEn: 'Rank profile', kind: 'rank', value: 'profile' },
      { id: 'rank-shop', labelVi: 'Cửa hàng 3D', labelEn: '3D Shop', kind: 'rank', value: 'shop' },
      { id: 'rank-board', labelVi: 'Bảng xếp hạng', labelEn: 'Leaderboard', kind: 'rank', value: 'board' },
    ],
  },

  // Chapter 2 — Cài đặt chi tiết / Settings Deep-Dive (Steps 7–12, tinh gọn 5 nhóm Cài đặt)
  {
    id: 'settings-account-bg',
    chapter: 'settings',
    view: 'settings',
    accent: '#a855f7',
    icon: Palette,
    settingsCategory: 'background',
    selectors: ['[data-testid="settings-appearance-card"]', '.settings-panel-stage .settings-card', '.settings-nav'],
    flowVi: '7. Hồ sơ & Nền',
    flowEn: '7. Theme & VFX',
    titleVi: 'Cài đặt: Tài khoản, Nền kính & Hiệu năng',
    titleEn: 'Settings: Profile, Glass Theme & VFX',
    descVi:
      'Đổi tên, ảnh đại diện; chọn Sáng/Tối, độ mờ kính (Glassmorphism), ảnh/video nền, Study Scenes 1 chạm và mức đồ họa GPU.',
    descEn:
      'Customize your avatar & language, tune Light/Dark Glassmorphism, photo/video wallpapers, 1-click Study Scenes, and GPU tier.',
    highlightsVi: ['Study Scenes 1 chạm', 'Độ mờ kính', '3 mức GPU'],
    highlightsEn: ['1-Click Scenes', 'Glass Blur', '3 GPU Profiles'],
    tipsVi: [
      'Study Scenes lưu trọn bộ nền + ánh sáng + âm thanh môi trường để đổi khung cảnh tức thì.',
      'Chọn "Tiết kiệm pin / Cân bằng / Tối đa" phù hợp cấu hình máy của bạn.',
    ],
    tipsEn: [
      'Study Scenes bundle wallpaper, glass tint, and ambient audio into 1-click presets.',
      'Choose Battery Saver, Balanced, or Max VFX to match your hardware.',
    ],
    subTabs: [
      {
        id: 'tab-background',
        labelVi: 'Giao diện & Nền',
        labelEn: 'Theme & BG',
        kind: 'settings',
        value: 'background',
        selectors: ['[data-testid="settings-appearance-card"]', '.settings-panel-stage .settings-card'],
      },
      {
        id: 'tab-account',
        labelVi: 'Hồ sơ & Ngôn ngữ',
        labelEn: 'Profile & Lang',
        kind: 'settings',
        value: 'account',
        selectors: ['.settings-panel-stage .settings-card'],
      },
      {
        id: 'tab-effects',
        labelVi: 'Hiệu ứng GPU',
        labelEn: 'GPU Effects',
        kind: 'settings',
        value: 'effects',
        selectors: ['[data-testid="settings-performance-card"]', '.settings-panel-stage .settings-card'],
      },
    ],
  },
  {
    id: 'settings-island-effects',
    chapter: 'settings',
    view: 'settings',
    accent: '#38bdf8',
    icon: PictureInPicture2,
    settingsCategory: 'island',
    selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-island"]'],
    flowVi: '8. Dynamic Island',
    flowEn: '8. Island',
    titleVi: 'Cài đặt: Dynamic Island & Biểu cảm 3D',
    titleEn: 'Settings: Dynamic Island & 3D Expressions',
    descVi:
      'Tùy chỉnh vị trí Đảo nổi, bật giữ phím Alt xuyên chuột để không vướng tab trình duyệt, và bật 6 biểu cảm Mochi Pixar-3D sinh động.',
    descEn:
      'Configure Island anchor presets, Alt-key click-through so browser tabs stay clickable, and 6 animated Pixar-3D Mochi expressions.',
    highlightsVi: ['6 biểu cảm Pixar-3D', 'Giữ Alt xuyên chuột', 'Xem trước trực tiếp'],
    highlightsEn: ['6 Pixar-3D Moods', 'Alt Click-Through', 'Live Preview'],
    tipsVi: [
      'Khi mở nhiều tab trình duyệt, giữ phím Alt để bấm xuyên qua Đảo nổi hoặc đổi vị trí góc dưới.',
      'Bấm các nút xem trước trong tab này để thử ngay 6 biểu cảm Mochi 3D (Like, Ống nhòm, Quẩy nhạc, STOP, Hỏi thăm, Trà sữa).',
    ],
    tipsEn: [
      'Hold Alt to click straight through the Island when switching browser tabs, or move its anchor.',
      'Test any of the 6 Pixar-3D Mochi Showtime reactions directly with the preview chips.',
    ],
  },
  {
    id: 'settings-focus-ai',
    chapter: 'settings',
    view: 'settings',
    accent: '#f43f5e',
    icon: ShieldCheck,
    settingsCategory: 'focus',
    selectors: ['.settings-panel-stage .settings-card', '[data-testid="settings-tab-focus"]'],
    flowVi: '9. Chặn & AI',
    flowEn: '9. Shield & AI',
    titleVi: 'Cài đặt: Lá chắn sao nhãng & Camera AI',
    titleEn: 'Settings: Distraction Shield & Camera AI',
    descVi:
      'Khóa sao nhãng thông minh với 3 cấp độ (Nhắc nhở / Chặn web-app / Khóa cứng Allowlist), tự bắt YouTube Shorts · TikTok · Reels, kèm Camera AI cục bộ.',
    descEn:
      'Smart Distraction Shield with 3 modes (Nudge / Blocklist / Strict Allowlist) catching YouTube Shorts, TikTok & Reels, plus local Camera AI.',
    highlightsVi: ['Chặn Shorts & TikTok', 'Allowlist Web/App', 'Camera AI 100% offline'],
    highlightsEn: ['Shorts & TikTok Catch', 'Web/App Allowlist', 'Offline Camera AI'],
    tipsVi: [
      'Tùy chỉnh danh sách Website và Ứng dụng desktop được phép mở trong lúc Focus.',
      'Ở chế độ Khóa cứng, cửa sổ sao nhãng tự thu nhỏ sau vài giây đếm ngược và bật cảnh báo trên Đảo nổi.',
      'Camera AI nhắc cầm điện thoại / sai tư thế chạy 100% trên máy, không ghi hình.',
    ],
    tipsEn: [
      'Whitelist specific study websites and desktop apps allowed during active Focus.',
      'Strict modes automatically minimize distracting windows after a brief countdown.',
      'Camera AI for phone/posture runs 100% on-device with zero recording or upload.',
    ],
  },
  {
    id: 'settings-audio',
    chapter: 'settings',
    view: 'settings',
    accent: '#14b8a6',
    icon: Volume2,
    settingsCategory: 'audio',
    selectors: ['[data-testid="settings-ambient-card"]', '.settings-panel-stage .settings-card', '[data-testid="settings-tab-audio"]'],
    flowVi: '10. Âm thanh',
    flowEn: '10. Audio',
    titleVi: 'Cài đặt: Ambient Studio đa lớp & Giọng nhắc',
    titleEn: 'Settings: Multi-Layer Ambient Studio & Voice',
    descVi:
      'Tự phối tiếng mưa, quán cà phê, lò sưởi, sóng biển, white/brown noise rõ nét hoàn toàn offline kèm hình ảnh sinh động và giọng nhắc.',
    descEn:
      'Mix distinct offline rain, cafe murmur, fireplace, ocean waves, and brown noise with lively visuals, chimes, and voice prompts.',
    highlightsVi: ['Phối âm đa lớp', '100% Offline', 'Chuông & Giọng nhắc'],
    highlightsEn: ['Multi-Layer Mix', '100% Offline', 'Chimes & Voice'],
    tipsVi: [
      'Kéo thanh âm lượng từng lớp để tạo không gian học riêng, không tốn mạng hay quảng cáo.',
      'Chỉnh âm lượng tổng và thử trực tiếp ngay trong bảng Ambient Studio.',
    ],
    tipsEn: [
      'Blend multiple ambient layers together with zero buffering or ads.',
      'Adjust master volume and preview completion chimes right inside Ambient Studio.',
    ],
  },
  {
    id: 'settings-shortcuts-notify',
    chapter: 'settings',
    view: 'settings',
    accent: '#6366f1',
    icon: Keyboard,
    settingsCategory: 'data',
    selectors: ['.settings-panel-stage .settings-card', '.settings-nav'],
    flowVi: '11. Phím tắt & Giờ',
    flowEn: '11. Hotkeys & Time',
    titleVi: 'Cài đặt: Phím tắt toàn cục, Múi giờ & Nhắc học',
    titleEn: 'Settings: Global Hotkeys, Timezone & Reminders',
    descVi:
      'Gán phím tắt Windows hoạt động kể cả khi ẩn app (Ctrl+Alt+P/I/N); cấu hình múi giờ tự động, giờ nhắc sáng/tối và giới hạn thẻ ôn/ngày.',
    descEn:
      'Customize system-wide Windows hotkeys (Ctrl+Alt+P/I/N), timezone, morning/evening reminders, and daily flashcard review caps.',
    highlightsVi: ['Ctrl+Alt+P/I/N', 'Giới hạn thẻ/ngày', 'Nhắc sáng & tối'],
    highlightsEn: ['Ctrl+Alt+P/I/N', 'Daily Review Cap', 'Daily Reminders'],
    tipsVi: [
      'Dùng Ctrl+Alt+P để tạm dừng/tiếp tục Focus hoặc Ctrl+Alt+N để ghi chú nhanh mọi lúc.',
      'Đặt "Giới hạn thẻ ôn mỗi ngày" để tránh quá tải khi có nhiều thẻ đến hạn.',
    ],
    tipsEn: [
      'Use Ctrl+Alt+P to pause/resume Focus or Ctrl+Alt+N for instant quick notes anywhere.',
      'Set a Daily Review Cap to keep daily flashcard queues comfortable.',
    ],
    subTabs: [
      {
        id: 'tab-shortcuts',
        labelVi: 'Phím tắt toàn cục',
        labelEn: 'Global Hotkeys',
        kind: 'settings',
        value: 'shortcuts',
        selectors: ['.settings-panel-stage .settings-card'],
      },
      {
        id: 'tab-notifications',
        labelVi: 'Thông báo & Múi giờ',
        labelEn: 'Alerts & Timezone',
        kind: 'settings',
        value: 'notifications',
        selectors: ['.settings-panel-stage .settings-card'],
      },
    ],
  },
  {
    id: 'settings-data',
    chapter: 'settings',
    view: 'settings',
    accent: '#22c55e',
    icon: Database,
    settingsCategory: 'data',
    selectors: ['.settings-panel-stage .settings-card', '.settings-nav'],
    flowVi: '12. Hệ thống',
    flowEn: '12. System & Backup',
    titleVi: 'Cài đặt: Sao lưu, Đồng bộ & Xem lại hướng dẫn',
    titleEn: 'Settings: Auto-Backup, Folder Sync & Replay',
    descVi:
      'Toàn bộ dữ liệu lưu offline 100% trên máy. Bật khởi động cùng Windows, thu nhỏ xuống khay, khôi phục Auto-Backup hoặc đồng bộ qua OneDrive/Drive.',
    descEn:
      'Your study data stays 100% offline. Configure Windows Startup, Close to Tray, Auto-Backups, and optional OneDrive/Drive folder sync.',
    highlightsVi: ['Auto-Backup cục bộ', 'Đồng bộ OneDrive/Drive', 'Xem lại hướng dẫn'],
    highlightsEn: ['Local Auto-Backup', 'OneDrive/Drive Sync', 'Replay Tour'],
    tipsVi: [
      'Xuất/Nhập file JSON bất cứ lúc nào hoặc khôi phục bản sao lưu tự động mới nhất.',
      'Muốn xem lại hướng dẫn này bất kỳ lúc nào: vào Cài đặt → Hệ thống → Xem lại hướng dẫn.',
    ],
    tipsEn: [
      'Export/Import JSON backups anytime or restore recent local Auto-Backups.',
      'Need a refresher later? Open Settings → System → Replay walkthrough anytime.',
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
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 12 && r.height > 12) return el;
  }
  return null;
}

function measureElementRect(el: HTMLElement | null, clampHeight: boolean): TourRect {
  const maxH = clampHeight ? Math.min(360, Math.max(200, window.innerHeight - 180)) : window.innerHeight - 16;
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 12 && r.height > 12) {
      const pad = 8;
      return {
        left: Math.max(6, Math.round(r.left - pad)),
        top: Math.max(6, Math.round(r.top - pad)),
        width: Math.min(window.innerWidth - 12, Math.round(r.width + pad * 2)),
        height: Math.min(maxH, Math.round(r.height + pad * 2)),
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

function rectsEqual(a: TourRect, b: TourRect): boolean {
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

function computeCardPosition(
  rect: TourRect,
  cardHeight: number,
  preferCorner: 'auto' | 'bottom-left'
): { left: number; top: number } {
  const cardW = Math.min(460, window.innerWidth - 32);
  const cardH = Math.max(250, Math.min(cardHeight, window.innerHeight - 96));
  const gap = 16;
  const bottomMargin = 70;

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

  if (rect.left + rect.width + gap + cardW <= window.innerWidth - 16) {
    return {
      left: rect.left + rect.width + gap,
      top: Math.max(52, Math.min(window.innerHeight - cardH - bottomMargin, rect.top + 4)),
    };
  }
  if (rect.left - gap - cardW >= 16) {
    return {
      left: rect.left - gap - cardW,
      top: Math.max(52, Math.min(window.innerHeight - cardH - bottomMargin, rect.top + 4)),
    };
  }
  if (rect.top + rect.height + gap + cardH <= window.innerHeight - bottomMargin) {
    return {
      left: Math.max(16, Math.min(window.innerWidth - cardW - 16, rect.left)),
      top: rect.top + rect.height + gap,
    };
  }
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
  const [cardHeight, setCardHeight] = useState(360);
  const [rect, setRect] = useState<TourRect>(() =>
    measureElementRect(findMatchingTarget(TOUR_STEPS[0].selectors), false)
  );

  const en = language === 'en';
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const StepIcon = step.icon;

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

  // Unified rAF target-settle watcher + ResizeObserver (prevents multi-timeout spotlight double-jumping)
  useEffect(() => {
    if (!open) return;
    const clampHeight = step.chapter === 'settings';
    let rafId = 0;
    let frames = 0;
    let ro: ResizeObserver | null = null;
    let observedEl: HTMLElement | null = null;

    const commitRect = (el: HTMLElement | null) => {
      const next = measureElementRect(el, clampHeight);
      setRect((prev) => (rectsEqual(prev, next) ? prev : next));
    };

    const attachObserver = (el: HTMLElement | null) => {
      if (!el || el === observedEl || typeof ResizeObserver === 'undefined') return;
      ro?.disconnect();
      observedEl = el;
      ro = new ResizeObserver(() => commitRect(observedEl));
      ro.observe(el);
    };

    const pollTarget = () => {
      const target = findMatchingTarget(activeSelectors);
      if (target) {
        commitRect(target);
        attachObserver(target);
        return;
      }
      frames += 1;
      if (frames < 18) {
        rafId = window.requestAnimationFrame(pollTarget);
      } else {
        commitRect(null);
      }
    };

    rafId = window.requestAnimationFrame(pollTarget);
    const onResize = () => commitRect(findMatchingTarget(activeSelectors));
    window.addEventListener('resize', onResize);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [open, activeSelectors, step.chapter]);

  // Measure actual card height so viewport clamping never clips action buttons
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
  const spotTransition = prefersReduced ? { duration: 0.01 } : TOUR_SPRING;
  const chapterSteps = TOUR_STEPS.map((st, idx) => ({ st, idx })).filter(
    ({ st }) => st.chapter === step.chapter
  );
  const firstSettingsIdx = TOUR_STEPS.findIndex((s) => s.chapter === 'settings');
  const backdropFill =
    theme === 'light' ? 'rgba(15, 23, 42, 0.44)' : 'rgba(8, 10, 18, 0.58)';
  const rootStyle = { '--tour-accent': step.accent } as CSSProperties;

  return (
    <motion.div
      className="tour-root"
      style={rootStyle}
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
            transition={spotTransition}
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
              initial={prefersReduced ? false : { opacity: 0, x: direction * 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: direction * -18 }}
              transition={{ duration: prefersReduced ? 0.01 : 0.2, ease: MOTION_EASE }}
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
                {(en ? step.tipsEn : step.tipsVi).map((tip, i) => (
                  <motion.li
                    key={tip}
                    className="tour-tip-item"
                    initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReduced ? 0.01 : 0.18,
                      delay: prefersReduced ? 0 : 0.04 + i * 0.035,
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
                      transition={spotTransition}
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
                  transition={spotTransition}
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
