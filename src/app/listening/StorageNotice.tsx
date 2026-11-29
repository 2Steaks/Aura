/**
 * Storage, said calmly (handoff 6): where nothing can be saved (a private window that refuses
 * IndexedDB), and when a save fails (no room left, another tab updated AURA). Never in the way
 * of listening: playback doesn't depend on storage, and the notice can be dismissed.
 */
import { useEffect, useState } from 'react';
import { CloseIcon } from '../components/icons.tsx';
import { remember, remembered } from '../conveniences.ts';
import { useServices, useStorageProblem } from '../services.ts';
import styles from './StorageNotice.module.css';

const PROBLEMS = {
  quota:
    'This device is out of space for AURA, so the latest change wasn’t saved. Freeing some space fixes it.',
  closed: 'AURA was updated in another tab. Reload this one to keep saving.',
  failed: 'AURA couldn’t save the latest change. Your sound isn’t affected.',
} as const;

export function StorageNotice() {
  const { storage } = useServices();
  const problem = useStorageProblem();
  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => {
    let current = true;
    void storage.status().then((status) => {
      if (
        current &&
        status.implementation === 'memory' &&
        !remembered('no-saving-notice-dismissed')
      ) {
        setUnsaved(true);
      }
    });
    return () => {
      current = false;
    };
  }, [storage]);

  const text = problem
    ? PROBLEMS[problem.kind]
    : unsaved
      ? 'This browser isn’t letting AURA save anything here, so your settings, favourites and history last only until you close it. Listening works as usual.'
      : null;
  if (text === null) return null;

  return (
    <div className={styles.notice} role="status">
      <p className={styles.text}>{text}</p>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Dismiss"
        onClick={() => {
          if (problem) storage.dismissProblem();
          else {
            setUnsaved(false);
            remember('no-saving-notice-dismissed');
          }
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
