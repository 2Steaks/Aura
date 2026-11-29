/**
 * Installing AURA (local-first ticket 11), in Settings rather than a banner: Chromium's own
 * install prompt where it's offered, the Home Screen steps on iPhone and iPad, and a plain word
 * when it's already installed. Offline is mentioned only here, where it matters: updates.
 */
import { useId, useSyncExternalStore } from 'react';
import { install, usePwa } from '../pwa.ts';
import { detectPlatform } from './background.ts';
import styles from './SettingsSheet.module.css';

const subscribeOnline = (listener: () => void) => {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
};

export function InstallSection() {
  const { installable, standalone } = usePwa();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
  const headingId = useId();
  const ios = detectPlatform() === 'ios';
  if (!installable && !standalone && !ios && online) return null;
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.heading}>
        App
      </h3>
      {standalone ? (
        <p className={styles.hint}>AURA is installed on this device.</p>
      ) : installable ? (
        <>
          <button type="button" className={styles.button} onClick={() => void install()}>
            Install AURA
          </button>
          <p className={styles.hint}>
            It opens in its own window, works offline, and keeps your data on this device.
          </p>
        </>
      ) : ios ? (
        <p className={styles.hint}>
          To install, tap Share in Safari, then Add to Home Screen. AURA then opens like an app and
          works offline.
        </p>
      ) : null}
      {!online && (
        <p className={styles.hint}>
          You’re offline. AURA works fully without a connection; new versions are looked for when
          you’re back online.
        </p>
      )}
    </section>
  );
}
