import { memo, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Grab, Hand, LogOut } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { ExitPhase, GestureAction } from '../lib/gestures';
import { getStrings, type AppLanguage } from '../lib/i18n';
import { MOTION_EASE } from '../motion';

export interface GestureFlash {
  id: string;
  action: GestureAction;
  label: string;
}

interface GestureHudProps {
  phase: ExitPhase;
  progress: number;
  flash: GestureFlash | null;
  language?: AppLanguage;
}

/** Bottom-center feedback for hand gestures: exit-hold progress, then a short flash per action. */
function GestureHudImpl({ phase, progress, flash, language = 'vi' }: GestureHudProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);

  let content: { key: string; icon: ReactNode; title: string; sub?: string; isAction?: boolean } | null = null;
  if (flash) {
    const icon =
      flash.action === 'back' ? (
        <ArrowLeft size={15} strokeWidth={2.2} />
      ) : flash.action === 'forward' ? (
        <ArrowRight size={15} strokeWidth={2.2} />
      ) : (
        <LogOut size={14} strokeWidth={2.2} />
      );
    content = { key: flash.id, icon, title: flash.label, isAction: true };
  } else if (phase === 'palm') {
    content = { key: 'palm', icon: <Hand size={15} strokeWidth={2} />, title: s.gesture.holdPalm };
  } else if (phase === 'armed') {
    content = {
      key: 'armed',
      icon: <Hand size={15} strokeWidth={2} />,
      title: s.gesture.armedTitle,
      sub: s.gesture.armedSub,
    };
  } else if (phase === 'fist') {
    content = { key: 'fist', icon: <Grab size={15} strokeWidth={2} />, title: s.gesture.holdFist };
  }

  return (
    <div className="gesture-hud-region">
      <AnimatePresence>
        {content && (
          <motion.div
            key={content.isAction ? content.key : 'hold'}
            className={`gesture-hud${content.isAction ? ' is-action' : ''}`}
            role="status"
            aria-live="polite"
            data-testid="gesture-hud"
            data-gesture-phase={flash ? `action-${flash.action}` : phase}
            style={{ '--gesture-progress': content.isAction ? 1 : progress } as CSSProperties}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.2, ease: MOTION_EASE }}
          >
            <span className="gesture-hud-ring" aria-hidden="true">
              <span>{content.icon}</span>
            </span>
            <span>
              {content.title}
              {content.sub && <span className="gesture-hud-sub"> · {content.sub}</span>}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const GestureHud = memo(GestureHudImpl);
