/**
 * After a session (ticket 06): a light, optional question, never in the way. It sits apart from
 * the controls, can be ignored or dismissed, and goes away on its own.
 */
import { useEffect } from 'react';
import { CloseIcon } from '../components/icons.tsx';
import { duration } from '../format.ts';
import type { EndedSession } from './controller.ts';
import styles from './RatingPrompt.module.css';

/** The prompt leaves on its own after this long. */
export const PROMPT_MS = 20_000;

interface RatingPromptProps {
  readonly session: EndedSession;
  readonly onRate: (liked: boolean) => void;
  readonly onDismiss: () => void;
}

export function RatingPrompt({ session, onRate, onDismiss }: RatingPromptProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, PROMPT_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);
  return (
    <aside className={styles.prompt} aria-label="Rate this session">
      <p className={styles.question}>
        How was that? <span className={styles.length}>{duration(session.durationMs)}</span>
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.choice} onClick={() => onRate(true)}>
          I liked it
        </button>
        <button type="button" className={styles.choice} onClick={() => onRate(false)}>
          Not for me
        </button>
        <button type="button" className={styles.dismiss} aria-label="No thanks" onClick={onDismiss}>
          <CloseIcon />
        </button>
      </div>
    </aside>
  );
}
