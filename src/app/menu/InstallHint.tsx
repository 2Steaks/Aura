/**
 * Add to Home Screen, explained (local-first ticket 11): iOS has no install prompt, so in iOS
 * Safari, when AURA isn't already installed, a short note says how, until dismissed.
 */
import { useState } from 'react';
import { remember, remembered } from '../conveniences.ts';
import { usePwa } from '../pwa.ts';
import { detectPlatform } from '../settings-screen/background.ts';
import styles from './MenuSheet.module.css';

export function InstallHint() {
  const { standalone } = usePwa();
  const [dismissed, setDismissed] = useState(() => remembered('ios-install-hint-dismissed'));
  if (detectPlatform() !== 'ios' || standalone || dismissed) return null;
  return (
    <aside className={styles.hint} aria-label="Add AURA to your Home Screen">
      <p className={styles.hintText}>
        Add AURA to your Home Screen: tap Share, then Add to Home Screen. It opens like an app,
        works offline, and Safari is less likely to clear what it keeps.
      </p>
      <button
        type="button"
        className={styles.hintDismiss}
        onClick={() => {
          remember('ios-install-hint-dismissed');
          setDismissed(true);
        }}
      >
        Got it
      </button>
    </aside>
  );
}
