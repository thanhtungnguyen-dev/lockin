/**
 * Global Windows / macOS Electron accelerator helpers (no DOM/React).
 */

export interface GlobalShortcutConfig {
  enabled: boolean;
  toggleFocus: string;
  toggleIsland: string;
  quickNote: string;
}

export const DEFAULT_GLOBAL_SHORTCUTS: GlobalShortcutConfig = {
  enabled: true,
  toggleFocus: 'CommandOrControl+Alt+P',
  toggleIsland: 'CommandOrControl+Alt+I',
  quickNote: 'CommandOrControl+Alt+N',
};

export interface ShortcutKeyLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

const MODIFIER_KEYS = new Set([
  'Control',
  'Ctrl',
  'Shift',
  'Alt',
  'AltGraph',
  'Meta',
  'OS',
  'Super',
  'Hyper',
  'CapsLock',
  'NumLock',
  'ScrollLock',
]);

const CODE_TO_KEY: Record<string, string> = {
  Space: 'Space',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Enter: 'Return',
  NumpadEnter: 'Return',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
};

const KEY_TO_ACCEL: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Enter: 'Return',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
};

function resolvePrimaryKey(e: ShortcutKeyLike): string | null {
  if (!e.key || MODIFIER_KEYS.has(e.key)) return null;
  if (e.key === 'Escape' || e.key === 'Esc') return null;

  if (e.code) {
    if (/^Key([A-Z])$/.test(e.code)) return e.code.slice(3);
    if (/^Digit([0-9])$/.test(e.code)) return e.code.slice(5);
    if (/^Numpad([0-9])$/.test(e.code)) return `num${e.code.slice(6)}`;
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.code)) return e.code;
    if (e.code in CODE_TO_KEY) return CODE_TO_KEY[e.code];
  }

  if (e.key in KEY_TO_ACCEL) return KEY_TO_ACCEL[e.key];
  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(e.key)) return e.key.toUpperCase();
  if (/^[a-zA-Z0-9]$/.test(e.key)) return e.key.toUpperCase();
  if (/^[-=[\]\\;',./`]$/.test(e.key)) return e.key;

  return null;
}

/**
 * Converts a keyboard event to an Electron globalShortcut accelerator string.
 * Requires at least one primary modifier (`Ctrl`, `Alt`, or `Meta`) and a non-modifier key.
 */
export function keyboardEventToAccelerator(e: ShortcutKeyLike): string | null {
  if (!e.ctrlKey && !e.altKey && !e.metaKey) return null;
  const primary = resolvePrimaryKey(e);
  if (!primary) return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(primary);
  return parts.join('+');
}

/**
 * Splits an accelerator string into human-readable keycap labels.
 */
export function formatAcceleratorKeycaps(accelerator: string): string[] {
  if (!accelerator || typeof accelerator !== 'string') return [];
  return accelerator
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((token) => {
      const low = token.toLowerCase();
      if (low === 'commandorcontrol' || low === 'cmdorctrl' || low === 'control' || low === 'ctrl') {
        return 'Ctrl';
      }
      if (low === 'alt' || low === 'option') return 'Alt';
      if (low === 'shift') return 'Shift';
      if (low === 'super' || low === 'meta' || low === 'command' || low === 'cmd') return 'Win';
      if (low === 'return') return 'Enter';
      if (low === 'space') return 'Space';
      if (/^num\d$/.test(low)) return `Num${low.slice(3)}`;
      return token.length === 1 ? token.toUpperCase() : token;
    });
}

export type GlobalShortcutField = 'toggleFocus' | 'toggleIsland' | 'quickNote';

/**
 * Returns the colliding field name if `candidate` matches another global shortcut field.
 */
export function findDuplicateShortcut(
  cfg: Pick<GlobalShortcutConfig, GlobalShortcutField>,
  field: GlobalShortcutField,
  candidate: string
): GlobalShortcutField | null {
  const norm = candidate.trim().toLowerCase();
  if (!norm) return null;
  const fields: GlobalShortcutField[] = ['toggleFocus', 'toggleIsland', 'quickNote'];
  for (const other of fields) {
    if (other === field) continue;
    if ((cfg[other] ?? '').trim().toLowerCase() === norm) {
      return other;
    }
  }
  return null;
}
