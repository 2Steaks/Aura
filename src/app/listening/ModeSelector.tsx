/**
 * The categories (ADR 0023, soundscape-library ticket 02): the Modes as the listener meets them,
 * ADHD, Sleep, Focus, Relax, each with its icon, as one radio group. Arrow keys move between
 * them (one tab stop for the group), and each one's description is its accessible description.
 */
import { useRef, type KeyboardEvent } from 'react';
import type { ModeId } from '../../engine/index.ts';
import { SoundscapeIcon } from '../components/icons.tsx';
import { CATEGORY_ICONS, CATEGORY_ORDER, MODE_COPY } from '../copy.ts';
import styles from './ModeSelector.module.css';

interface ModeSelectorProps {
  readonly mode: ModeId;
  readonly onSelect: (mode: ModeId) => void;
}

export function ModeSelector({ mode, onSelect }: ModeSelectorProps) {
  const buttons = useRef(new Map<ModeId, HTMLButtonElement>());

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const index = CATEGORY_ORDER.indexOf(mode);
    const count = CATEGORY_ORDER.length;
    const next = CATEGORY_ORDER[(index + step + count) % count] ?? mode;
    onSelect(next);
    buttons.current.get(next)?.focus();
  }

  return (
    <div className={styles.group} role="radiogroup" aria-label="Mode" onKeyDown={onKeyDown}>
      {CATEGORY_ORDER.map((each) => {
        const selected = each === mode;
        return (
          <button
            key={each}
            ref={(element) => {
              if (element) buttons.current.set(each, element);
              else buttons.current.delete(each);
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-describedby={`mode-description-${each}`}
            tabIndex={selected ? 0 : -1}
            className={styles.mode}
            data-mode={each}
            onClick={() => onSelect(each)}
          >
            <SoundscapeIcon icon={CATEGORY_ICONS[each]} className={styles.icon} />
            <span>{MODE_COPY[each].name}</span>
          </button>
        );
      })}
      <div className="visually-hidden">
        {CATEGORY_ORDER.map((each) => (
          <span key={each} id={`mode-description-${each}`}>
            {MODE_COPY[each].description}
          </span>
        ))}
      </div>
    </div>
  );
}
