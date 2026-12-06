import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  GraduationCap,
  Kanban,
  LayoutGrid,
  Play,
  Search,
  Settings,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import type { AppLanguage, Card, NavView, PlanItem } from '../types';

export interface CommandPaletteProps {
  open: boolean;
  cards: Card[];
  planItems: PlanItem[];
  language: AppLanguage;
  onClose: () => void;
  onNavigate: (view: NavView) => void;
  onSwitchBoard: (kind: 'plan' | 'memory') => void;
  onOpenQuickReview: () => void;
  onStartFocus25: () => void;
  onOpenWeeklyReport?: () => void;
  onSelectCardSearch: (query: string) => void;
}

interface PaletteEntry {
  id: string;
  group: 'action' | 'card' | 'plan';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  cards,
  planItems,
  language,
  onClose,
  onNavigate,
  onSwitchBoard,
  onOpenQuickReview,
  onStartFocus25,
  onOpenWeeklyReport,
  onSelectCardSearch,
}: CommandPaletteProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const en = language === 'en';
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Reset the query each time the palette opens (adjusting state during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();

    const quickActions: PaletteEntry[] = [
      {
        id: 'act-quick-review',
        group: 'action',
        title: en ? 'Start Quick Review (Active Recall)' : 'Mở Ôn nhanh (Active Recall)',
        subtitle: en ? 'Flashcard review for Today cards' : 'Ôn thẻ Hôm nay dạng flashcard',
        icon: <Sparkles size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onOpenQuickReview();
        },
      },
      {
        id: 'act-focus-25',
        group: 'action',
        title: en ? 'Start 25m Focus Session' : 'Bắt đầu phiên Focus 25 phút',
        subtitle: en ? 'Open Focus Room and start timer' : 'Mở phòng Focus và đếm ngược ngay',
        icon: <Play size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onStartFocus25();
        },
      },
      ...(onOpenWeeklyReport
        ? [
            {
              id: 'act-weekly-report',
              group: 'action' as const,
              title: en ? 'Open weekly report' : 'Mở Báo cáo tuần',
              subtitle: en ? 'Focus, quality, Plan and memory for Mon–Sun' : 'Focus, chất lượng, Plan và ghi nhớ từ T2 đến CN',
              icon: <BarChart3 size={15} strokeWidth={2} aria-hidden="true" />,
              run: () => {
                onClose();
                onOpenWeeklyReport();
              },
            },
          ]
        : []),
      {
        id: 'act-board-memory',
        group: 'action',
        title: en ? 'Switch to Memory Board' : 'Chuyển sang bảng Ghi nhớ',
        subtitle: en ? 'Spaced repetition columns' : 'Các cột lặp lại ngắt quãng',
        icon: <LayoutGrid size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('board');
          onSwitchBoard('memory');
        },
      },
      {
        id: 'act-board-plan',
        group: 'action',
        title: en ? 'Switch to Plan Board' : 'Chuyển sang bảng Plan',
        subtitle: en ? 'Kanban tasks & checklists' : 'Quản lý công việc và checklist',
        icon: <Kanban size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('board');
          onSwitchBoard('plan');
        },
      },
      {
        id: 'act-nav-learning',
        group: 'action',
        title: en ? 'Open Learning' : 'Mở Học tập',
        subtitle: en ? 'Adaptive study goals & missions' : 'Lộ trình & nhiệm vụ học thích ứng',
        icon: <GraduationCap size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('learning');
        },
      },
      {
        id: 'act-nav-calendar',
        group: 'action',
        title: en ? 'Open Calendar' : 'Mở Lịch ôn tập',
        icon: <CalendarDays size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('calendar');
        },
      },
      {
        id: 'act-nav-focus',
        group: 'action',
        title: en ? 'Open Focus Room' : 'Mở phòng Focus',
        icon: <Timer size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('focus');
        },
      },
      {
        id: 'act-nav-settings',
        group: 'action',
        title: en ? 'Open Settings' : 'Mở Cài đặt',
        icon: <Settings size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('settings');
        },
      },
    ];

    const filteredActions = q
      ? quickActions.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            (a.subtitle && a.subtitle.toLowerCase().includes(q))
        )
      : quickActions;

    const matchingCards: PaletteEntry[] = cards
      .filter((c) => {
        if (!q) return false;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.tag && c.tag.toLowerCase().includes(q)) ||
          (c.note && c.note.toLowerCase().includes(q))
        );
      })
      .slice(0, 6)
      .map((c) => ({
        id: `card-${c.id}`,
        group: 'card',
        title: c.title,
        subtitle: c.tag ? `${en ? 'Card' : 'Thẻ ôn'} · ${c.tag}` : en ? 'Review card' : 'Thẻ ôn tập',
        icon: <BookOpen size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('board');
          onSwitchBoard('memory');
          onSelectCardSearch(c.title);
        },
      }));

    const matchingPlan: PaletteEntry[] = planItems
      .filter((p) => {
        if (!q) return false;
        return (
          p.title.toLowerCase().includes(q) ||
          (p.tag && p.tag.toLowerCase().includes(q)) ||
          (p.note && p.note.toLowerCase().includes(q))
        );
      })
      .slice(0, 5)
      .map((p) => ({
        id: `plan-${p.id}`,
        group: 'plan',
        title: p.title,
        subtitle: p.tag ? `Plan #${p.number} · ${p.tag}` : `Plan #${p.number}`,
        icon: <Kanban size={15} strokeWidth={2} aria-hidden="true" />,
        run: () => {
          onClose();
          onNavigate('board');
          onSwitchBoard('plan');
          onSelectCardSearch(p.title);
        },
      }));

    return [...filteredActions, ...matchingCards, ...matchingPlan];
  }, [
    query,
    cards,
    planItems,
    en,
    onClose,
    onNavigate,
    onSwitchBoard,
    onOpenQuickReview,
    onStartFocus25,
    onOpenWeeklyReport,
    onSelectCardSearch,
  ]);

  // Keep the highlighted row inside the (filtered) list.
  const clampedIndex = entries.length === 0 ? 0 : Math.min(selectedIndex, entries.length - 1);
  if (clampedIndex !== selectedIndex) setSelectedIndex(clampedIndex);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (entries.length > 0 ? (i + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) =>
          entries.length > 0 ? (i - 1 + entries.length) % entries.length : 0
        );
      } else if (e.key === 'Enter') {
        const picked = entries[selectedIndex];
        if (picked) {
          e.preventDefault();
          picked.run();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, entries, selectedIndex, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="command-palette-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: MOTION_EASE }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={en ? 'Command palette' : 'Bảng lệnh nhanh'}
            data-testid="command-palette"
            className="command-palette-card"
            onClick={(e) => e.stopPropagation()}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: -8, transition: { duration: 0.15, ease: MOTION_EASE } }
            }
            transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
          >
            <div className="command-palette-search">
              <Search size={16} strokeWidth={2} className="command-palette-search-icon" aria-hidden="true" />
              <label htmlFor="command-palette-search-input" className="sr-only">
                {en ? 'Search commands' : 'Tìm lệnh nhanh'}
              </label>
              <input
                id="command-palette-search-input"
                type="text"
                className="command-palette-input"
                data-testid="command-palette-input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder={
                  en
                    ? 'Search actions, review cards, or plan items…'
                    : 'Tìm thao tác nhanh, thẻ ôn tập hoặc việc trong Plan…'
                }
                aria-label={en ? 'Search commands' : 'Tìm lệnh nhanh'}
                autoFocus
              />
              <button
                type="button"
                className="icon-btn"
                onClick={onClose}
                aria-label={en ? 'Close' : 'Đóng'}
              >
                <X size={15} strokeWidth={2} aria-hidden="true" />
                <span className="sr-only">{en ? 'Close' : 'Đóng'}</span>
              </button>
            </div>

            <div className="command-palette-list" role="listbox">
              {entries.length === 0 ? (
                <p className="command-palette-empty">
                  {en ? 'No matching actions or cards.' : 'Không tìm thấy lệnh hoặc thẻ phù hợp.'}
                </p>
              ) : (
                entries.map((entry, idx) => {
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`command-palette-item${active ? ' is-selected' : ''}`}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={entry.run}
                    >
                      <span className="command-palette-item-icon">{entry.icon}</span>
                      <span className="command-palette-item-body">
                        <span className="command-palette-item-title">{entry.title}</span>
                        {entry.subtitle && (
                          <span className="command-palette-item-sub">{entry.subtitle}</span>
                        )}
                      </span>
                      {entry.shortcut && (
                        <kbd className="command-palette-kbd">{entry.shortcut}</kbd>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="command-palette-footer">
              <span>{en ? '↑↓ Navigate · Enter Run · Esc Close' : '↑↓ Di chuyển · Enter Chọn · Esc Đóng'}</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
