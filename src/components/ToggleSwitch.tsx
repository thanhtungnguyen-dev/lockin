import { motion, useReducedMotion } from 'motion/react';
import { MOTION_SPRING } from '../motion';

export function ToggleSwitch({
  id,
  checked,
  label,
  disabled,
  onChange,
}: {
  id: string;
  checked: boolean;
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`win-switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <motion.span
        className="win-switch-knob"
        layout
        transition={prefersReduced ? { duration: 0.08 } : MOTION_SPRING}
      />
    </button>
  );
}
