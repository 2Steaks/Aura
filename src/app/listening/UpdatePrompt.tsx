/**
 * A new version, offered calmly (ADR 0017): only while nothing is playing, so an update never
 * cuts a soundscape. Later keeps it waiting; it also applies by itself the next time AURA opens.
 */
import { useState } from 'react';
import { applyUpdate, usePwa } from '../pwa.ts';
import styles from './UpdatePrompt.module.css';

export function UpdatePrompt({ sounding }: { readonly sounding: boolean }) {
  const { updateReady } = usePwa();
  const [later, setLater] = useState(false);
  if (!updateReady || sounding || later) return null;
  return (
    <aside className={styles.prompt} aria-label="Update available">
      <p className={styles.text}>A new version of AURA is ready.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.update} onClick={applyUpdate}>
          Update now
        </button>
        <button type="button" className={styles.later} onClick={() => setLater(true)}>
          Later
        </button>
      </div>
    </aside>
  );
}
