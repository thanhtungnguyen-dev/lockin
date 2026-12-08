import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MOTION_EASE } from '../motion';

export interface GlassSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface GlassSelectGroup {
  label: string;
  options: GlassSelectOption[];
}

export type GlassSelectItem = GlassSelectOption | GlassSelectGroup;

function isGroup(item: GlassSelectItem): item is GlassSelectGroup {
  return 'options' in item;
}

export interface GlassSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  items: GlassSelectItem[];
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  className?: string;
  disabled?: boolean;
  dataTestId?: string;
  maxListHeight?: number;
}

interface PanelGeometry {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

function GlassSelectImpl({
  id,
  value,
  onChange,
  items,
  placeholder = '',
  ariaLabel,
  ariaLabelledBy,
  className = '',
  disabled = false,
  dataTestId,
  maxListHeight = 280,
}: GlassSelectProps) {
  const prefersReduced = useReducedMotion();
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [geometry, setGeometry] = useState<PanelGeometry | null>(null);

  const { flatOptions, indexedItems } = useMemo(() => {
    const flat: GlassSelectOption[] = [];
    const indexed: Array<
      | { kind: 'option'; opt: GlassSelectOption; idx: number }
      | { kind: 'group'; label: string; options: Array<{ opt: GlassSelectOption; idx: number }> }
    > = [];
    for (const item of items) {
      if (isGroup(item)) {
        const mapped: Array<{ opt: GlassSelectOption; idx: number }> = [];
        for (const opt of item.options) {
          const idx = flat.length;
          flat.push(opt);
          mapped.push({ opt, idx });
        }
        if (mapped.length > 0) {
          indexed.push({ kind: 'group', label: item.label, options: mapped });
        }
      } else {
        const idx = flat.length;
        flat.push(item);
        indexed.push({ kind: 'option', opt: item, idx });
      }
    }
    return { flatOptions: flat, indexedItems: indexed };
  }, [items]);

  const selectedIndex = useMemo(
    () => flatOptions.findIndex((o) => o.value === value),
    [flatOptions, value]
  );

  const selectedOption = selectedIndex >= 0 ? flatOptions[selectedIndex] : undefined;

  const computeGeometry = useCallback((): PanelGeometry | null => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const margin = 12;

    const spaceBelow = Math.max(0, vh - rect.bottom - gap - margin);
    const spaceAbove = Math.max(0, rect.top - gap - margin);
    const estimatedContent = Math.min(maxListHeight, Math.max(120, flatOptions.length * 38 + 20));

    const openUp = spaceBelow < Math.min(estimatedContent, 220) && spaceAbove > spaceBelow;
    const width = Math.min(Math.max(rect.width, 180), vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, vw - width - margin));

    if (openUp) {
      return {
        left,
        width,
        bottom: vh - rect.top + gap,
        maxHeight: Math.max(120, Math.min(maxListHeight, spaceAbove)),
        placement: 'top',
      };
    }

    return {
      left,
      width,
      top: rect.bottom + gap,
      maxHeight: Math.max(120, Math.min(maxListHeight, spaceBelow)),
      placement: 'bottom',
    };
  }, [flatOptions.length, maxListHeight]);

  const findNextEnabled = useCallback(
    (start: number, delta: 1 | -1): number => {
      if (flatOptions.length === 0) return -1;
      let idx = start;
      for (let step = 0; step < flatOptions.length; step++) {
        idx = (idx + delta + flatOptions.length) % flatOptions.length;
        if (!flatOptions[idx]?.disabled) return idx;
      }
      return -1;
    },
    [flatOptions]
  );

  const findEdgeEnabled = useCallback(
    (fromEnd: boolean): number => {
      if (flatOptions.length === 0) return -1;
      if (fromEnd) {
        for (let i = flatOptions.length - 1; i >= 0; i--) {
          if (!flatOptions[i]?.disabled) return i;
        }
      } else {
        for (let i = 0; i < flatOptions.length; i++) {
          if (!flatOptions[i]?.disabled) return i;
        }
      }
      return -1;
    },
    [flatOptions]
  );

  const openMenu = useCallback(
    (initialIdx?: number) => {
      if (disabled) return;
      const geo = computeGeometry();
      if (geo) setGeometry(geo);
      const targetIdx =
        initialIdx !== undefined
          ? initialIdx
          : selectedIndex >= 0 && !flatOptions[selectedIndex]?.disabled
            ? selectedIndex
            : findEdgeEnabled(false);
      setHighlightedIndex(targetIdx);
      setOpen(true);
    },
    [computeGeometry, disabled, findEdgeEnabled, flatOptions, selectedIndex]
  );

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const selectOption = useCallback(
    (opt: GlassSelectOption) => {
      if (opt.disabled) return;
      onChange(opt.value);
      closeMenu(true);
    },
    [closeMenu, onChange]
  );

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const geo = computeGeometry();
      if (geo) setGeometry(geo);
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, computeGeometry]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, closeMenu]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const node = optionRefs.current[highlightedIndex];
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [open, highlightedIndex]);

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (disabled) return;
    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        if (!open) {
          openMenu(selectedIndex >= 0 ? selectedIndex : findEdgeEnabled(false));
        } else {
          setHighlightedIndex((prev) => findNextEnabled(prev < 0 ? -1 : prev, 1));
        }
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        if (!open) {
          openMenu(selectedIndex >= 0 ? selectedIndex : findEdgeEnabled(true));
        } else {
          setHighlightedIndex((prev) => findNextEnabled(prev < 0 ? 0 : prev, -1));
        }
        break;
      }
      case 'Home': {
        if (open) {
          e.preventDefault();
          setHighlightedIndex(findEdgeEnabled(false));
        }
        break;
      }
      case 'End': {
        if (open) {
          e.preventDefault();
          setHighlightedIndex(findEdgeEnabled(true));
        }
        break;
      }
      case 'Enter':
      case ' ': {
        e.preventDefault();
        if (!open) {
          openMenu();
        } else if (highlightedIndex >= 0 && flatOptions[highlightedIndex]) {
          selectOption(flatOptions[highlightedIndex]);
        }
        break;
      }
      case 'Escape': {
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          closeMenu(true);
        }
        break;
      }
      case 'Tab': {
        if (open) {
          closeMenu(false);
        }
        break;
      }
      default:
        break;
    }
  };

  const panelStyle: CSSProperties | undefined = geometry
    ? {
        position: 'fixed',
        left: `${geometry.left}px`,
        width: `${geometry.width}px`,
        top: geometry.top !== undefined ? `${geometry.top}px` : undefined,
        bottom: geometry.bottom !== undefined ? `${geometry.bottom}px` : undefined,
        transformOrigin: geometry.placement === 'top' ? 'bottom center' : 'top center',
      }
    : undefined;

  const listStyle: CSSProperties | undefined = geometry
    ? { maxHeight: `${geometry.maxHeight}px` }
    : undefined;

  const isTop = geometry?.placement === 'top';
  const yOffset = isTop ? 8 : -8;

  const renderOption = (opt: GlassSelectOption, idx: number) => {
    const isSelected = opt.value === value;
    const isHighlighted = idx === highlightedIndex;
    return (
      <button
        key={`${opt.value}-${idx}`}
        ref={(node) => {
          optionRefs.current[idx] = node;
        }}
        id={`${listboxId}-opt-${idx}`}
        type="button"
        role="option"
        tabIndex={-1}
        aria-selected={isSelected}
        aria-disabled={opt.disabled || undefined}
        disabled={opt.disabled}
        className={`glass-select-option${isSelected ? ' is-selected' : ''}${
          isHighlighted ? ' is-highlighted' : ''
        }`}
        onMouseEnter={() => {
          if (!opt.disabled) setHighlightedIndex(idx);
        }}
        onMouseDown={(e) => {
          e.preventDefault();
        }}
        onClick={() => selectOption(opt)}
      >
        <span className="glass-select-option-label">{opt.label}</span>
        {isSelected && (
          <Check size={14} strokeWidth={2.4} className="glass-select-check" aria-hidden="true" />
        )}
      </button>
    );
  };

  const portal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && geometry && (
              <motion.div
                ref={panelRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                className={`glass-select-panel${isTop ? ' is-placement-top' : ''}`}
                style={panelStyle}
                initial={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, y: yOffset, scale: 0.97 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, y: isTop ? 6 : -6, scale: 0.97 }
                }
                transition={
                  prefersReduced
                    ? { duration: 0.08 }
                    : { duration: 0.28, ease: MOTION_EASE }
                }
                onKeyDown={handleKeyDown}
              >
                <div className="glass-select-scroll" style={listStyle}>
                  {indexedItems.map((entry, groupIdx) => {
                    if (entry.kind === 'group') {
                      return (
                        <div
                          key={`grp-${entry.label}-${groupIdx}`}
                          role="group"
                          aria-label={entry.label}
                          className="glass-select-group"
                        >
                          <div className="glass-select-group-label" aria-hidden="true">
                            {entry.label}
                          </div>
                          {entry.options.map(({ opt, idx }) => renderOption(opt, idx))}
                        </div>
                      );
                    }
                    return renderOption(entry.opt, entry.idx);
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined
        }
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        data-testid={dataTestId}
        className={`glass-select-trigger${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
        onClick={() => {
          if (open) closeMenu(false);
          else openMenu();
        }}
        onKeyDown={handleKeyDown}
      >
        <span className={`glass-select-value${!selectedOption ? ' is-placeholder' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={2}
          className={`glass-select-chevron${open ? ' is-open' : ''}`}
          aria-hidden="true"
        />
      </button>
      {portal}
    </>
  );
}

export const GlassSelect = memo(GlassSelectImpl);
