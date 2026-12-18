import { memo } from 'react';
import { Award, CalendarDays, GraduationCap, LayoutGrid, Settings, Timer } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getStrings, type AppLanguage } from '../lib/i18n';
import { playTabTick } from '../lib/micro-sfx';
import { BADGE_SPRING, MOTION_EASE, MOTION_SPRING } from '../motion';
import type { NavView } from '../types';

interface NavRailProps {
  activeView: NavView;
  onSelect: (view: NavView) => void;
  onPrefetch?: (view: NavView) => void;
  todayCount: number;
  isFocusRunning: boolean;
  language?: AppLanguage;
}

function NavRailImpl({
  activeView,
  onSelect,
  onPrefetch,
  todayCount,
  isFocusRunning,
  language = 'vi',
}: NavRailProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);

  const topItems: { id: NavView; label: string; Icon: typeof LayoutGrid }[] = [
    { id: 'board', label: s.nav.board, Icon: LayoutGrid },
    { id: 'learning', label: s.nav.learning, Icon: GraduationCap },
    { id: 'calendar', label: s.nav.calendar, Icon: CalendarDays },
    { id: 'focus', label: s.nav.focus, Icon: Timer },
    { id: 'rank', label: s.nav.rank, Icon: Award },
  ];

  const renderBtn = (item: { id: NavView; label: string; Icon: typeof LayoutGrid }) => {
    const isActive = activeView === item.id;
    const isFocusLive = item.id === 'focus' && isFocusRunning;
    const isFocusBackground = isFocusLive && !isActive;
    const Icon = item.Icon;
    return (
      <button
        key={item.id}
        type="button"
        className={`nav-rail-item${isActive ? ' is-active' : ''}${isFocusLive ? ' is-focus-live' : ''}`}
        data-nav={item.id}
        onClick={() => {
          if (!isActive) playTabTick();
          onSelect(item.id);
        }}
        onPointerEnter={() => onPrefetch?.(item.id)}
        onFocus={() => onPrefetch?.(item.id)}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        title={item.label}
      >
        {isActive && (
          <>
            <motion.span
              layoutId="nav-pill"
              className="nav-rail-pill"
              transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
              aria-hidden="true"
            />
            <motion.span
              layoutId="nav-indicator"
              className="nav-rail-indicator"
              transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
              aria-hidden="true"
            />
          </>
        )}
        <span className="nav-rail-icon-wrap">
          <Icon size={18} strokeWidth={isActive ? 2 : 1.65} aria-hidden="true" />
          <AnimatePresence initial={false}>
            {item.id === 'board' && todayCount > 0 && (
              <motion.span
                key="today-badge"
                className="nav-mini-badge tabular-nums"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                transition={prefersReduced ? { duration: 0.1 } : BADGE_SPRING}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={todayCount}
                    initial={prefersReduced ? false : { opacity: 0, x: 4 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -4 }}
                    transition={{ duration: 0.14, ease: MOTION_EASE }}
                  >
                    {todayCount}
                  </motion.span>
                </AnimatePresence>
              </motion.span>
            )}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {isFocusLive && (
              <motion.span
                key="focus-dot"
                className={`nav-active-dot${isFocusBackground ? ' is-pulsing' : ''}`}
                aria-hidden="true"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
                transition={prefersReduced ? { duration: 0.1 } : BADGE_SPRING}
              />
            )}
          </AnimatePresence>
        </span>
        <span className="nav-rail-label">{item.label}</span>
      </button>
    );
  };

  return (
    <nav className="win-nav-rail" aria-label={s.nav.ariaLabel}>
      <div className="nav-rail-group">{topItems.map(renderBtn)}</div>
      <div className="nav-rail-bottom">
        {renderBtn({ id: 'settings', label: s.nav.settings, Icon: Settings })}
      </div>
    </nav>
  );
}

export const NavRail = memo(NavRailImpl);
