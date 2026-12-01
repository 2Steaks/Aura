/**
 * Settings (ticket 05 onwards): how the interface behaves, kept on this device. Ticket 05 brings
 * the session timer's visibility and the auto-hide delay; ticket 13 completes the screen.
 */
import { useId } from 'react';
import { Switch } from '../components/Switch.tsx';
import { Sheet } from '../overlays/Sheet.tsx';
import { useServices, useUiSettings } from '../services.ts';
import type { UiSettings } from '../settings.ts';
import { BACKGROUND_NOTES, detectPlatform } from './background.ts';
import { creditLines } from './credits.ts';
import { InstallSection } from './InstallSection.tsx';
import styles from './SettingsSheet.module.css';

/** Auto-hide delays offered, seconds. */
const AUTO_HIDE_CHOICES = [3, 6, 10, 20, 30] as const;
/** Sleep timer lengths offered, minutes. */
const SLEEP_TIMER_CHOICES = [15, 30, 45, 60, 90, 120] as const;
/** Wind-down lengths offered, minutes (the engine's range). */
const SLEEP_FADE_CHOICES = [2, 3, 4, 5] as const;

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
      <section className={styles.group} aria-labelledby={`${delayId}-visual`}>
        <h3 id={`${delayId}-visual`} className={styles.heading}>
          Visuals
        </h3>
        <div className={styles.field}>
          <label htmlFor={`${delayId}-visualisation`} className={styles.label}>
            Visualisation
          </label>
          <select
            id={`${delayId}-visualisation`}
            className={styles.select}
            value={current.visualisation}
            onChange={(event) =>
              update({ visualisation: event.target.value as UiSettings['visualisation'] })
            }
          >
            <option value="full">On</option>
            <option value="dim">Dimmed</option>
            <option value="off">Off</option>
          </select>
          <p className={styles.hint}>Off leaves a still, dark background: AURA as pure sound.</p>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${delayId}-motion`} className={styles.label}>
            Reduce motion
          </label>
          <select
            id={`${delayId}-motion`}
            className={styles.select}
            value={current.reducedMotion}
            onChange={(event) =>
              update({ reducedMotion: event.target.value as UiSettings['reducedMotion'] })
            }
          >
            <option value="system">As my device is set</option>
            <option value="on">Always</option>
            <option value="off">Never</option>
          </select>
        </div>
        <Switch
          label="Battery saver"
          checked={current.batterySaver}
          onChange={(batterySaver) => update({ batterySaver })}
          hint="AURA does less work: fewer pad voices, sparser texture and a lighter reverb. It sounds a little thinner, and stays smooth. On by default on phones and tablets."
        />
        <Switch
          label="Keep screen awake while playing"
          checked={current.keepAwake}
          onChange={(keepAwake) => update({ keepAwake })}
          hint={
            'wakeLock' in navigator
              ? 'The screen stays on while sound plays, so the visualisation keeps going.'
              : 'This browser can’t keep the screen awake; it will sleep as usual.'
          }
        />
      </section>
      <section className={styles.group} aria-labelledby={`${delayId}-sleep`}>
        <h3 id={`${delayId}-sleep`} className={styles.heading}>
          Sleep
        </h3>
        <div className={styles.field}>
          <label htmlFor={`${delayId}-timer`} className={styles.label}>
            Sleep timer
          </label>
          <select
            id={`${delayId}-timer`}
            className={styles.select}
            value={current.sleepTimerMinutes}
            onChange={(event) => update({ sleepTimerMinutes: Number(event.target.value) })}
          >
            {SLEEP_TIMER_CHOICES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${delayId}-fade`} className={styles.label}>
            Wind-down
          </label>
          <select
            id={`${delayId}-fade`}
            className={styles.select}
            value={current.sleepFadeMinutes}
            onChange={(event) => update({ sleepFadeMinutes: Number(event.target.value) })}
          >
            {SLEEP_FADE_CHOICES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
          <p className={styles.hint}>
            Over the timer's last minutes the sound grows quieter, darker and slower together, then
            stops. It never ends abruptly.
          </p>
        </div>
      </section>
      <InstallSection />
      <section className={styles.group} aria-labelledby={`${delayId}-background`}>
        <h3 id={`${delayId}-background`} className={styles.heading}>
          Playing in the background
        </h3>
        <div className={styles.field}>
          <label htmlFor={`${delayId}-device`} className={styles.label}>
            When headphones or speakers change
          </label>
          <select
            id={`${delayId}-device`}
            className={styles.select}
            value={current.devicePolicy}
            onChange={(event) =>
              update({ devicePolicy: event.target.value as UiSettings['devicePolicy'] })
            }
          >
            <option value="pause">Pause</option>
            <option value="continue">Keep playing</option>
          </select>
          <p className={styles.hint}>
            Pausing means unplugging headphones never turns the phone’s speaker on in public.
          </p>
        </div>
        <p className={styles.hint}>{BACKGROUND_NOTES[detectPlatform()]}</p>
      </section>
      <section className={styles.group} aria-labelledby={`${delayId}-credits`}>
        <h3 id={`${delayId}-credits`} className={styles.heading}>
          Credits
        </h3>
        <ul className={styles.credits}>
          {creditLines().map((line) => (
            <li key={line} className={styles.hint}>
              {line}
            </li>
          ))}
        </ul>
      </section>
    </Sheet>
  );
}
