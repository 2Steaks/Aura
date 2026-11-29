/**
 * Sleep timer on the Listening view (ticket 07), in Sleep Mode only. One tap starts the default
 * timer from Settings (and the sound, if it isn't playing); while it runs, the time left comes
 * from the engine's snapshot, with +15 minutes and Cancel. The engine does the timing and the
 * wind-down; this only calls its sleep-timer entry points.
 */
import { clockTime, duration } from '../format.ts';
import { useHostState, useServices, useUiSettings } from '../services.ts';
import styles from './SleepControls.module.css';

/** What +15 adds, seconds. */
const EXTEND_SECONDS = 15 * 60;

export function SleepControls({ label = 'Sleep timer' }: { readonly label?: string }) {
  const { audio } = useServices();
  const { engine } = useHostState();
  const settings = useUiSettings();
  const timer = engine?.sleepTimer ?? null;

  function start() {
    audio.setSleepTimer(settings.sleepTimerMinutes * 60, settings.sleepFadeMinutes * 60);
    if (!audio.getState().engine?.playing) audio.start();
  }

  if (!timer) {
    return (
      <div className={styles.sleep}>
        <button type="button" className={styles.start} onClick={start}>
          {label} · {duration(settings.sleepTimerMinutes * 60_000)}
        </button>
      </div>
    );
  }

  const remaining = timer.remaining * 1000;
  return (
    <div className={styles.sleep} role="group" aria-label={label}>
      <p className={styles.remaining}>
        <span className={styles.label}>{timer.progress > 0 ? 'Winding down' : 'Ends in'}</span>{' '}
        <span aria-label={duration(remaining)} className={styles.time}>
          {clockTime(remaining)}
        </span>
      </p>
      <button
        type="button"
        className={styles.action}
        onClick={() => audio.extendSleepTimer(EXTEND_SECONDS)}
      >
        +15 min
      </button>
      <button type="button" className={styles.action} onClick={() => audio.cancelSleepTimer()}>
        Cancel timer
      </button>
    </div>
  );
}
