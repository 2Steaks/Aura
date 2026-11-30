/**
 * One of a few options, as a radio group of soft chips (the Mode selector's pattern, smaller):
 * arrow keys move between them, with one tab stop for the group.
 */
import { useRef, type KeyboardEvent } from 'react';
import styles from './Choice.module.css';

interface ChoiceProps<T extends string | number> {
  /** The group's accessible name, shown as its label. */
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T>) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    buttons.current.get(next.value)?.focus();
  }

  return (
    <div className={styles.field}>
      <span className={styles.label} aria-hidden="true">
        {label}
      </span>
      <div className={styles.group} role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              ref={(element) => {
                if (element) buttons.current.set(option.value, element);
                else buttons.current.delete(option.value);
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              className={styles.option}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
