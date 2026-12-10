/**
 * The Listening view (handoff 5): the one permanent screen. It renders what the listening
 * controller and the catalogue present; what plays, what is chosen and how a session is
 * recorded are the controller's, not this component's.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FocusEvent,
} from 'react';
import type { ModeId } from '../../engine/index.ts';
import { DEVICE_CHANGED_COPY, MODE_COPY, PROBLEM_COPY } from '../copy.ts';
import {
  useHostState,
  useCatalogue,
  useOfferedSoundscapes,
  useServices,
  useUiSettings,
} from '../services.ts';
import { HeartIcon, MenuIcon, SlidersIcon } from '../components/icons.tsx';
import { MenuSheet } from '../menu/MenuSheet.tsx';
import { PrivacySheet } from '../privacy/PrivacySheet.tsx';
import { OverlayContext, PlaybackContext, useOverlayStack } from '../overlays/overlays.ts';
import { SettingsSheet } from '../settings-screen/SettingsSheet.tsx';
import { useReducedMotion } from '../reduced-motion.ts';
import { Visualisation } from '../visualisation/Visualisation.tsx';
import { useWakeLock } from '../wake-lock.ts';
import { useIdle } from './idle.ts';
import { RatingPrompt } from './RatingPrompt.tsx';
import { createListeningController } from './controller.ts';
import { SessionTimer } from './SessionTimer.tsx';
import { SleepControls } from './SleepControls.tsx';
import { StorageNotice } from './StorageNotice.tsx';
import { UpdatePrompt } from './UpdatePrompt.tsx';
import { ModeSelector } from './ModeSelector.tsx';
import { SoundscapeRow } from './SoundscapeRow.tsx';
import { PlayButton } from './PlayButton.tsx';
import { useShortcuts } from './shortcuts.ts';
import { SoundControls } from './SoundControls.tsx';
import styles from './ListeningView.module.css';

export function ListeningView() {
  const services = useServices();
  const catalogue = useCatalogue();
  const { engine, problem } = useHostState();
  // One controller for the screen's lifetime; the hook below only subscribes and renders.
  const [controller] = useState(() => createListeningController(services));
  const listening = useSyncExternalStore(controller.subscribe, controller.getState);
  useEffect(() => {
    controller.start();
    return () => controller.dispose();
  }, [controller]);

  const {
    mode: chosen,
    preset: choice,
    sounding,
    starting,
    playback: heard,
    listened,
    ended,
  } = listening;
  const [controlsOpen, setControlsOpen] = useState(false);
  const live = useUiSettings();
  const offered = useOfferedSoundscapes();
  const overlays = useOverlayStack();
  /** Keyboard focus is on one of the controls: they must not hide under it. */
  const [keyboardInside, setKeyboardInside] = useState(false);

  /** The last favourite saved, briefly confirmed. */
  const [savedAs, setSavedAs] = useState<string | null>(null);
  useEffect(() => {
    if (savedAs === null) return;
    const timer = setTimeout(() => setSavedAs(null), 4000);
    return () => clearTimeout(timer);
  }, [savedAs]);

  /** Category changes close the controls: the panel belongs to the Soundscape it was opened
   * for, and the new category's Soundscapes show rather than hiding behind it (2026-12-08). */
  const selectCategory = useCallback(
    (next: ModeId) => {
      setControlsOpen(false);
      controller.selectCategory(next);
    },
    [controller],
  );

  const saveFavourite = useCallback(() => {
    void controller.saveFavourite().then((name) => {
      if (name) setSavedAs(name);
    });
  }, [controller]);

  useShortcuts({ onToggle: controller.toggle, onMode: selectCategory });

  const shown = catalogue.presented(engine, chosen, choice);
  const reducedMotion = useReducedMotion(live.reducedMotion);
  useWakeLock(live.keepAwake && sounding);
  useEffect(
    () => services.audio.setDevicePolicy(live.devicePolicy),
    [services.audio, live.devicePolicy],
  );
  // Battery saver: the engine's reduced tier, from the next chord, cue or start (never a jump).
  useEffect(
    () => services.audio.setQualityTier(live.batterySaver ? 'reduced' : 'full'),
    [services.audio, live.batterySaver],
  );
  const trouble = problem
    ? PROBLEM_COPY[problem]
    : heard === 'device-changed'
      ? DEVICE_CHANGED_COPY
      : null;
  const playback = useMemo(
    () => ({ sounding, starting, toggle: controller.toggle }),
    [sounding, starting, controller],
  );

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
              aria-label="Menu"
              onClick={() => overlays.open('menu')}
            >
              <MenuIcon />
            </button>
          </header>
          <section className={styles.centre} aria-label="Now playing">
            <p className={styles.mode}>{shown.modeName}</p>
            <p className={styles.soundscape}>{shown.soundscape}</p>
            {live.sessionTimerVisible && listened !== null && sounding && (
              <SessionTimer listened={listened} />
            )}
            {choice && (
              <p className={styles.description} data-shown={!sounding}>
                {MODE_COPY[shown.mode].description}
              </p>
            )}
          </section>
          <footer className={`${styles.dock} ${styles.chrome}`}>
            <div className={styles.notice} role="status" aria-live="polite">
              {trouble && (
                <p className={styles.problem}>
                  {trouble.message} <span className={styles.action}>{trouble.action}</span>
                </p>
              )}
            </div>
            {choice && controlsOpen && (
              <SoundControls id="sound-controls" mode={shown.mode} preset={choice} />
            )}
            {choice && shown.mode === 'sleep' && <SleepControls />}
            {/* Tuning one Soundscape, the others step aside: the dock must fit a phone. */}
            {!controlsOpen && (
              <SoundscapeRow
                mode={shown.mode}
                soundscapes={offered}
                current={choice}
                onPlay={(preset) => controller.playSoundscape(preset.mode, preset.id)}
              />
            )}
            <ModeSelector mode={shown.mode} onSelect={selectCategory} />
            {/* Nothing to play or tune until a Soundscape is chosen in this category. */}
            {choice && (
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
                <PlayButton sounding={sounding} starting={starting} onToggle={controller.toggle} />
                <button
                  type="button"
                  className={styles.side}
                  aria-label="Save as favourite"
                  disabled={!engine}
                  onClick={saveFavourite}
                >
                  <HeartIcon />
                </button>
              </div>
            )}
          </footer>
          {/* For screen readers: playback and Mode changes, announced as they happen. */}
          <p className="visually-hidden" aria-live="polite">
            {sounding
              ? `Playing ${shown.modeName}`
              : heard === 'idle'
                ? ''
                : `Paused, ${shown.modeName}`}
          </p>
          <StorageNotice />
          {savedAs && (
            <p className={styles.saved} aria-live="polite">
              Saved to Favourites as “{savedAs}”.
            </p>
          )}
          <UpdatePrompt sounding={sounding} />
          {ended && (
            <RatingPrompt
              session={ended}
              onRate={(liked) => controller.rateEnded(liked)}
              onDismiss={controller.dismissEnded}
            />
          )}
          {overlays.top === 'menu' && <MenuSheet />}
          {overlays.top === 'settings' && <SettingsSheet />}
          {overlays.top === 'privacy' && <PrivacySheet />}
        </div>
      </PlaybackContext.Provider>
    </OverlayContext.Provider>
  );
}
