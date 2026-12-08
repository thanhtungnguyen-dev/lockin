import { RotateCcw } from 'lucide-react';
import { memo, useState, type KeyboardEvent } from 'react';
import {
  formatAcceleratorKeycaps,
  keyboardEventToAccelerator,
} from '../lib/shortcuts';
import type { AppLanguage } from '../types';

interface ShortcutRecorderProps {
  id: string;
  value: string;
  defaultValue: string;
  disabled?: boolean;
  language: AppLanguage;
  label: string;
  conflict?: boolean;
  testId?: string;
  onChange: (nextAccelerator: string) => void;
}

export const ShortcutRecorder = memo(function ShortcutRecorder({
  id,
  value,
  defaultValue,
  disabled = false,
  language,
  label,
  conflict = false,
  testId,
  onChange,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [invalidFlash, setInvalidFlash] = useState(false);
  const en = language === 'en';
  const keycaps = formatAcceleratorKeycaps(value);
  const isDefault = value.trim().toLowerCase() === defaultValue.trim().toLowerCase();

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording || disabled) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setRecording(false);
      setInvalidFlash(false);
      return;
    }

    const accel = keyboardEventToAccelerator({
      key: e.key,
      code: e.code,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
    });

    if (!accel) {
      // Only modifier pressed or missing Ctrl/Alt modifier
      if (!['Control', 'Shift', 'Alt', 'Meta', 'OS'].includes(e.key)) {
        setInvalidFlash(true);
        setTimeout(() => setInvalidFlash(false), 900);
      }
      return;
    }

    setInvalidFlash(false);
    setRecording(false);
    onChange(accel);
  };

  return (
    <div className="shortcut-recorder-wrap">
      <button
        id={id}
        type="button"
        disabled={disabled}
        data-testid={testId}
        className={`shortcut-recorder-btn${recording ? ' is-recording' : ''}${conflict ? ' is-conflict' : ''}${invalidFlash ? ' is-invalid' : ''}`}
        aria-label={`${label} — ${recording ? (en ? 'Press key combo' : 'Nhấn tổ hợp phím') : keycaps.join(' + ')}`}
        aria-pressed={recording}
        onClick={() => {
          if (disabled) return;
          setInvalidFlash(false);
          setRecording((prev) => !prev);
        }}
        onBlur={() => {
          setRecording(false);
          setInvalidFlash(false);
        }}
        onKeyDown={handleKeyDown}
      >
        {recording ? (
          <span className="shortcut-recorder-prompt">
            {invalidFlash
              ? en
                ? 'Include Ctrl or Alt + key'
                : 'Cần Ctrl hoặc Alt + phím'
              : en
                ? 'Press shortcut… (Esc cancels)'
                : 'Nhấn tổ hợp phím… (Esc hủy)'}
          </span>
        ) : keycaps.length > 0 ? (
          <span className="shortcut-keycaps" aria-hidden="true">
            {keycaps.map((cap, idx) => (
              <span key={`${cap}-${idx}`} className="shortcut-keycap-pair">
                {idx > 0 && <span className="shortcut-plus">+</span>}
                <kbd className="focus-kbd shortcut-kbd">{cap}</kbd>
              </span>
            ))}
          </span>
        ) : (
          <span className="shortcut-recorder-prompt">
            {en ? 'Click to record…' : 'Bấm để ghi phím…'}
          </span>
        )}
      </button>

      {!isDefault && !disabled && (
        <button
          type="button"
          className="icon-btn-bordered shortcut-reset-btn"
          title={en ? 'Reset to default' : 'Đặt lại mặc định'}
          aria-label={en ? `Reset ${label} to default` : `Đặt lại mặc định ${label}`}
          data-testid={testId ? `${testId}-reset` : undefined}
          onClick={() => {
            setRecording(false);
            onChange(defaultValue);
          }}
        >
          <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
