/**
 * Settings (ticket 05 onwards): how the interface behaves, kept on this device. Ticket 05 brings
 * the session timer's visibility and the auto-hide delay; ticket 13 completes the screen.
 */
import { useId } from 'react';
import { Switch } from '../components/Switch.tsx';
import { Sheet } from '../overlays/Sheet.tsx';
import { useServices, useUiSettings } from '../services.ts';
import type { UiSettings } from '../settings.ts';
import styles from './SettingsSheet.module.css';

/** Auto-hide delays offered, seconds. */
const AUTO_HIDE_CHOICES = [3, 6, 10, 20, 30] as const;

export function SettingsSheet() {
  const { settings } = useServices();
  const current = useUiSettings();
  const delayId = useId();
  const update = (change: Partial<UiSettings>) => settings.save({ ...settings.load(), ...change });

  return (
    <Sheet title="Settings">
      <section className={styles.group} aria-labelledby={`${delayId}-listening`}>
        <h3 id={`${delayId}-listening`} className={styles.heading}>
          Listening view
        </h3>
        <Switch
          label="Show session timer"
          checked={current.sessionTimerVisible}
          onChange={(sessionTimerVisible) => update({ sessionTimerVisible })}
          hint="How long you've been listening, shown quietly under the Soundscape."
        />
        <div className={styles.field}>
          <label htmlFor={delayId} className={styles.label}>
            Hide controls after
          </label>
          <select
            id={delayId}
            className={styles.select}
            value={current.autoHideSeconds}
            onChange={(event) => update({ autoHideSeconds: Number(event.target.value) })}
          >
            {AUTO_HIDE_CHOICES.map((seconds) => (
              <option key={seconds} value={seconds}>
                {seconds} seconds
              </option>
            ))}
          </select>
          <p className={styles.hint}>
            While sound plays, the controls fade back so the screen stays calm. Any touch, mouse
            movement or key brings them back. Sleep hides them sooner.
          </p>
        </div>
      </section>
    </Sheet>
  );
}
