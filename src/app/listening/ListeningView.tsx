/**
 * The Listening view (handoff 5): the one permanent screen. Everything shown comes from the
 * engine's snapshot through the host; everything done goes through the host's facade calls.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import type { ModeId } from '../../engine/index.ts';
import { MODE_COPY, PROBLEM_COPY } from '../copy.ts';
import { nowPlaying } from '../now-playing.ts';
import { useHostState, useServices, useUiSettings } from '../services.ts';
import { SettingsIcon, SlidersIcon } from '../components/icons.tsx';
import { OverlayContext, PlaybackContext, useOverlayStack } from '../overlays/overlays.ts';
import { SettingsSheet } from '../settings-screen/SettingsSheet.tsx';
import { useReducedMotion } from '../reduced-motion.ts';
import { Visualisation } from '../visualisation/Visualisation.tsx';
import { useIdle } from './idle.ts';
import { ModeSelector } from './ModeSelector.tsx';
import { PlayButton } from './PlayButton.tsx';
import { useShortcuts } from './shortcuts.ts';
import { rememberedMacros, type ListeningMacro } from './sound-memory.ts';
import { SoundControls } from './SoundControls.tsx';
import styles from './ListeningView.module.css';

export function ListeningView() {
  const { audio, personalisation, settings } = useServices();
  const { engine, problem, starting } = useHostState();
  const [initial] = useState(() => settings.load());
  /** The Mode chosen before the engine exists; afterwards the snapshot says. */
  const [chosen, setChosen] = useState(initial.mode);
  const [controlsOpen, setControlsOpen] = useState(false);
  const live = useUiSettings();
  const overlays = useOverlayStack();
  /** Keyboard focus is on one of the controls: they must not hide under it. */
  const [keyboardInside, setKeyboardInside] = useState(false);
  const playing = engine?.playing ?? false;
  /** The listener asked to stop: anything else ending playback was the sleep timer. */
  const stopRequested = useRef(false);

  // Open in the Mode the listener last chose, with its remembered controls and the volume;
  // kept by the host until the engine exists.
  useEffect(() => {
    if (audio.getState().engine) return;
    audio.setMode(initial.mode);
    for (const [id, value] of Object.entries(rememberedMacros(initial, initial.mode))) {
      audio.setMacro(id as ListeningMacro, value);
    }
    audio.setVolume(initial.volume);
  }, [audio, initial]);

  // A session follows actual playback: it opens once sound starts and closes when it stops.
  const mode = engine?.mode ?? chosen;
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

  const toggle = useCallback(() => {
    if (sounding) {
      stopRequested.current = true;
      audio.stop();
    } else {
      stopRequested.current = false;
      audio.start();
    }
  }, [sounding, audio]);

  const selectMode = useCallback(
    (next: ModeId) => {
      if (next === (audio.getState().engine?.mode ?? chosen)) return;
      setChosen(next);
      // Playing: the engine cross-fades into the new Mode over its transition time.
      audio.setMode(next);
      // The controls as the listener left them in that Mode, gliding with the transition.
      const saved = settings.load();
      for (const [id, value] of Object.entries(rememberedMacros(saved, next))) {
        audio.setMacro(id as ListeningMacro, value);
      }
      settings.save({ ...saved, mode: next });
      void personalisation.open().then((facade) => facade.recordModeSelected(next));
      // The new Mode's own learned preference, gliding in with the transition.
      if (personalisation.sessionId() !== null) {
        void personalisation.bias(next).then((bias) => audio.setPreferenceBias(bias));
      }
    },
    [audio, chosen, personalisation, settings],
  );

  useShortcuts({ onToggle: toggle, onMode: selectMode });

  const shown = nowPlaying(engine, chosen);
  const reducedMotion = useReducedMotion(live.reducedMotion);
  const trouble = problem ? PROBLEM_COPY[problem] : null;
  const playback = useMemo(() => ({ sounding, starting, toggle }), [sounding, starting, toggle]);

  // Sleep hides the controls sooner, so the screen goes dark quickly at night.
  const delay =
    shown.mode === 'sleep' ? Math.max(3, live.autoHideSeconds / 2) : live.autoHideSeconds;
  const idle = useIdle(
    delay,
    sounding && overlays.top === null && !keyboardInside && trouble === null,
  );

  function onFocus(event: FocusEvent) {
    setKeyboardInside(event.target instanceof Element && event.target.matches(':focus-visible'));
  }
  function onBlur(event: FocusEvent) {
    if (!event.relatedTarget) setKeyboardInside(false);
  }

  return (
    <OverlayContext.Provider value={overlays}>
      <PlaybackContext.Provider value={playback}>
        <div
          className={styles.root}
          data-mode={shown.mode}
          data-sounding={sounding}
          data-idle={idle}
          onFocus={onFocus}
          onBlur={onBlur}
        >
          <div className={styles.backdrop} aria-hidden="true" />
          <Visualisation
            mode={shown.mode}
            setting={live.visualisation}
            reducedMotion={reducedMotion}
          />
          <header className={`${styles.top} ${styles.chrome}`}>
            <h1 className={styles.wordmark}>AURA</h1>
            <button
              type="button"
              className={styles.side}
              aria-label="Settings"
              onClick={() => overlays.open('settings')}
            >
              <SettingsIcon />
            </button>
          </header>
          <section className={styles.centre} aria-label="Now playing">
            <p className={styles.mode}>{shown.modeName}</p>
            <p className={styles.soundscape}>{shown.soundscape}</p>
            <p className={styles.description} data-shown={!sounding}>
              {MODE_COPY[shown.mode].description}
            </p>
          </section>
          <footer className={`${styles.dock} ${styles.chrome}`}>
            <div className={styles.notice} role="status" aria-live="polite">
              {trouble && (
                <p className={styles.problem}>
                  {trouble.message} <span className={styles.action}>{trouble.action}</span>
                </p>
              )}
            </div>
            {controlsOpen && <SoundControls id="sound-controls" mode={shown.mode} />}
            <ModeSelector mode={shown.mode} onSelect={selectMode} />
            <div className={styles.transport}>
              <button
                type="button"
                className={styles.side}
                aria-label="Sound controls"
                aria-expanded={controlsOpen}
                aria-controls="sound-controls"
                onClick={() => setControlsOpen((open) => !open)}
              >
                <SlidersIcon />
              </button>
              <PlayButton sounding={sounding} starting={starting} onToggle={toggle} />
              <span className={styles.side} aria-hidden="true" data-placeholder />
            </div>
          </footer>
          {overlays.top === 'settings' && <SettingsSheet />}
        </div>
      </PlaybackContext.Provider>
    </OverlayContext.Provider>
  );
}
