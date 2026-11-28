/**
 * The Listening view (handoff 5): the one permanent screen. Everything shown comes from the
 * engine's snapshot through the host; everything done goes through the host's facade calls.
 */
import { useEffect, useRef, useState } from 'react';
import { PROBLEM_COPY } from '../copy.ts';
import { nowPlaying } from '../now-playing.ts';
import { useHostState, useServices } from '../services.ts';
import { PlayButton } from './PlayButton.tsx';
import styles from './ListeningView.module.css';

export function ListeningView() {
  const { audio, personalisation, settings } = useServices();
  const { engine, problem, starting } = useHostState();
  const [initial] = useState(() => settings.load());
  const playing = engine?.playing ?? false;
  /** The listener asked to stop: anything else ending playback was the sleep timer. */
  const stopRequested = useRef(false);

  // Open in the Mode the listener last chose; kept by the host until the engine exists.
  useEffect(() => {
    if (!audio.getState().engine) audio.setMode(initial.mode);
  }, [audio, initial.mode]);

  // A session follows actual playback: it opens once sound starts and closes when it stops.
  const mode = engine?.mode ?? initial.mode;
  useEffect(() => {
    if (playing && personalisation.sessionId() === null) {
      void personalisation.startSession(mode).then((bias) => audio.setPreferenceBias(bias));
    } else if (!playing && personalisation.sessionId() !== null) {
      void personalisation.endSession(stopRequested.current ? 'user-stop' : 'sleep-timer');
    }
    // The Mode changing mid-session doesn't open a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, audio, personalisation]);

  const sounding = (playing && problem !== 'interrupted') || starting;

  function toggle() {
    if (sounding) {
      stopRequested.current = true;
      audio.stop();
    } else {
      stopRequested.current = false;
      audio.start();
    }
  }

  const shown = nowPlaying(engine, initial.mode);
  const trouble = problem ? PROBLEM_COPY[problem] : null;

  return (
    <div className={styles.root} data-mode={shown.mode} data-sounding={sounding}>
      <div className={styles.backdrop} aria-hidden="true" />
      <header className={styles.top}>
        <h1 className={styles.wordmark}>AURA</h1>
      </header>
      <section className={styles.centre} aria-label="Now playing">
        <p className={styles.mode}>{shown.modeName}</p>
        <p className={styles.soundscape}>{shown.soundscape}</p>
      </section>
      <footer className={styles.dock}>
        <div className={styles.notice} role="status" aria-live="polite">
          {trouble && (
            <p className={styles.problem}>
              {trouble.message} <span className={styles.action}>{trouble.action}</span>
            </p>
          )}
        </div>
        <PlayButton sounding={sounding} starting={starting} onToggle={toggle} />
      </footer>
    </div>
  );
}
