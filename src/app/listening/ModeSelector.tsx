/**
 * The Mode selector (ticket 02): the four Modes as one radio group. Arrow keys move between
 * them (one tab stop for the group), and each Mode's description is its accessible description.
 */
import { useRef, type KeyboardEvent } from 'react';
import { MODE_IDS, type ModeId } from '../../engine/index.ts';
import { MODE_COPY } from '../copy.ts';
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
    const index = MODE_IDS.indexOf(mode);
    const next = MODE_IDS[(index + step + MODE_IDS.length) % MODE_IDS.length] ?? mode;
    onSelect(next);
    buttons.current.get(next)?.focus();
  }

  return (
    <div className={styles.group} role="radiogroup" aria-label="Mode" onKeyDown={onKeyDown}>
      {MODE_IDS.map((each) => {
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
            {MODE_COPY[each].name}
          </button>
        );
      })}
      <div className="visually-hidden">
        {MODE_IDS.map((each) => (
          <span key={each} id={`mode-description-${each}`}>
            {MODE_COPY[each].description}
          </span>
        ))}
      </div>
    </div>
  );
}
