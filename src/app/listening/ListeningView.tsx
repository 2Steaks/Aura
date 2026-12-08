/**
 * The Listening view (handoff 5): the one permanent screen. Everything shown comes from the
 * engine's snapshot through the host; everything done goes through the host's facade calls.
 */
import { useCallback, useEffect, useMemo, useState, type FocusEvent } from 'react';
import type { EngineSnapshot, ModeId } from '../../engine/index.ts';
import type { UiSettings } from '../settings.ts';
import { DEVICE_CHANGED_COPY, MODE_COPY, PROBLEM_COPY } from '../copy.ts';
import { nowPlaying } from '../now-playing.ts';
import {
  useHostState,
  useCatalogue,
  useOfferedSoundscapes,
  useServices,
  useUiSettings,
} from '../services.ts';
import type { SoundscapeCatalogue } from '../soundscape-catalogue.ts';
import { HeartIcon, MenuIcon, SlidersIcon } from '../components/icons.tsx';
import { suggestedName } from '../favourites/names.ts';
import { applyRememberedColour } from './colour.ts';
import { applyRememberedPieceLayers } from './piece-layers.ts';
import { natureBlend } from './nature.ts';
import { MenuSheet } from '../menu/MenuSheet.tsx';
import { PrivacySheet } from '../privacy/PrivacySheet.tsx';
import { OverlayContext, PlaybackContext, useOverlayStack } from '../overlays/overlays.ts';
import { SettingsSheet } from '../settings-screen/SettingsSheet.tsx';
import { useReducedMotion } from '../reduced-motion.ts';
import { Visualisation } from '../visualisation/Visualisation.tsx';
import { useWakeLock } from '../wake-lock.ts';
import { useIdle } from './idle.ts';
import { RatingPrompt } from './RatingPrompt.tsx';
import { useListeningSession } from './session.ts';
import { SessionTimer } from './SessionTimer.tsx';
import { SleepControls } from './SleepControls.tsx';
import { StorageNotice } from './StorageNotice.tsx';
import { UpdatePrompt } from './UpdatePrompt.tsx';
import { ModeSelector } from './ModeSelector.tsx';
import { SoundscapeRow } from './SoundscapeRow.tsx';
import { PlayButton } from './PlayButton.tsx';
import { useShortcuts } from './shortcuts.ts';
import { shows } from './controls.ts';
import { applyRemembered, soundscapeOf } from './sound-memory.ts';
import { SoundControls } from './SoundControls.tsx';
import styles from './ListeningView.module.css';

/** The listener's advanced overrides playing now, for a favourite to keep (none: undefined). */
function overridesOf(engine: EngineSnapshot | null) {
  if (!engine) return undefined;
  const { layerLevels, parameters } = engine.overrides;
  return Object.keys(layerLevels).length + Object.keys(parameters).length > 0
    ? engine.overrides
    : undefined;
}

/** The Soundscape chosen in a category, if it is still offered there. */
function chosenIn(
  settings: UiSettings,
  mode: ModeId,
  catalogue: SoundscapeCatalogue,
): string | null {
  const id = settings.soundscapes[mode];
  const preset = catalogue.byId(id);
  return preset && preset.mode === mode && catalogue.isOffered(preset.id) ? preset.id : null;
}

/**
 * What the view names: always the category on screen, and the Soundscape chosen there (its
 * Scene while it plays, as `nowPlaying` names it), or nothing where none is chosen.
 */
function shownFor(
  engine: EngineSnapshot | null,
  category: ModeId,
  choice: string | null,
  catalogue: SoundscapeCatalogue,
) {
  const named = nowPlaying(engine?.mode === category ? engine : null, category, catalogue);
  const preset = catalogue.byId(choice);
  return {
    ...named,
    soundscape: !preset
      ? ''
      : engine?.preset === choice
        ? named.soundscape
        : catalogue.nameOf(preset),
  };
}

export function ListeningView() {
  const { audio, personalisation, settings, storage, now } = useServices();
  const catalogue = useCatalogue();
  const { engine, problem, starting, playback: heard } = useHostState();
  const [initial] = useState(() => settings.load());
  const [controlsOpen, setControlsOpen] = useState(false);
  const live = useUiSettings();
  /** The category on screen (the stored Mode). */
  const chosen = live.mode;
  /**
   * The Soundscape chosen in that category. Nothing plays until there is one, and a category
   * offering none shows nothing to play (2026-12-07).
   */
  const offered = useOfferedSoundscapes();
  const choice = chosenIn(live, chosen, catalogue);
  const overlays = useOverlayStack();
  /** Keyboard focus is on one of the controls: they must not hide under it. */
  const [keyboardInside, setKeyboardInside] = useState(false);
  const playing = engine?.playing ?? false;
  const session = useListeningSession(playing);

  // Open in the Mode the listener last chose, with its remembered controls and the volume;
  // kept by the host until the engine exists.
  useEffect(() => {
    if (audio.getState().engine) return;
    const opening = chosenIn(initial, initial.mode, catalogue);
    if (opening) audio.setMode(initial.mode, opening);
    else audio.setMode(initial.mode);
    applyRemembered(
      audio,
      initial,
      initial.mode,
      opening ? catalogue.byId(opening) : catalogue.flagship(initial.mode),
    );
    audio.setVolume(initial.volume);
  }, [audio, catalogue, initial]);

  // Nature plays only under a Soundscape that shows the blender (ADR 0023), as the listener
  // left it; a Soundscape without one (Coloured noise) silences it until another brings it back.
  const soundscape = soundscapeOf(engine, chosen, catalogue, choice);
  useEffect(() => {
    // Only a Nature Soundscape plays the blend (ticket 05): there, it is always on.
    audio.setNature(
      shows(soundscape, 'nature') ? natureBlend({ ...settings.load().nature, on: true }) : null,
    );
  }, [soundscape, audio, settings]);

  // What the listener hears, from the lifecycle's one playback state.
  const sounding = heard === 'playing' || heard === 'starting';

  /**
   * Set the engine on a category's chosen Soundscape (cross-fading if playing), with the
   * controls as the listener left them, and remember the choice.
   */
  const selectSoundscape = useCallback(
    (next: ModeId, preset: string) => {
      const saved = settings.load();
      settings.save({
        ...saved,
        mode: next,
        soundscapes: { ...saved.soundscapes, [next]: preset },
      });
      const current = audio.getState().engine;
      if (next === current?.mode && preset === current.preset) return;
      // Playing: the engine cross-fades into the new Soundscape over its transition time.
      audio.setMode(next, preset);
      applyRemembered(audio, saved, next, catalogue.byId(preset));
      void personalisation.open().then((facade) => facade.recordModeSelected(next));
      // The new Mode's own learned preference, gliding in with the transition.
      if (personalisation.sessionId() !== null) {
        void personalisation.bias(next).then((bias) => audio.setPreferenceBias(bias));
      }
    },
    [audio, catalogue, personalisation, settings],
  );

  const toggle = useCallback(() => {
    if (sounding) {
      session.stopping();
      audio.stop();
    } else if (choice) {
      selectSoundscape(chosen, choice);
      audio.start();
    }
  }, [sounding, audio, session, choice, chosen, selectSoundscape]);

  /**
   * Show another category. Its chosen Soundscape, if it has one, takes over what plays; without
   * one, the sound fades out, since nothing plays that wasn't chosen there.
   */
  const selectCategory = useCallback(
    (next: ModeId) => {
      if (next === chosen) return;
      // The controls belong to the category they were opened in: changing category closes them,
      // so the new category's Soundscapes show rather than staying hidden behind the panel
      // (2026-12-08).
      setControlsOpen(false);
      const saved = settings.load();
      const pick = chosenIn(saved, next, catalogue);
      if (pick) {
        selectSoundscape(next, pick);
        return;
      }
      settings.save({ ...saved, mode: next });
      if (sounding) {
        session.stopping();
        audio.stop();
      }
    },
    [audio, catalogue, chosen, session, settings, sounding, selectSoundscape],
  );

  /** The last favourite saved, briefly confirmed. */
  const [savedAs, setSavedAs] = useState<string | null>(null);
  useEffect(() => {
    if (savedAs === null) return;
    const timer = setTimeout(() => setSavedAs(null), 4000);
    return () => clearTimeout(timer);
  }, [savedAs]);

  /**
   * Save what's playing as a favourite in one tap (refinement ticket 13): named from the Mode
   * and the time, renamed later if wanted, with the listener's advanced overrides.
   */
  const saveFavourite = useCallback(() => {
    const engine = audio.getState().engine;
    if (!engine) return;
    const name = suggestedName(engine.mode, now());
    const overrides = overridesOf(engine);
    personalisation.addFavourite(engine, overrides ? { name, overrides } : { name }).then(
      () => {
        // Something worth keeping: ask the browser to keep AURA's data.
        void storage.requestPersistence();
        setSavedAs(name);
      },
      (error: unknown) => storage.report(error),
    );
  }, [audio, personalisation, storage, now]);

  // The stored Mode changed from elsewhere (an import): a running engine follows it onto its
  // chosen Soundscape, with its remembered controls; with none chosen there, it is left alone.
  useEffect(() => {
    const engine = audio.getState().engine;
    if (!engine || engine.mode === chosen || !choice) return;
    audio.setMode(chosen, choice);
    applyRemembered(audio, settings.load(), chosen, catalogue.byId(choice));
  }, [catalogue, chosen, choice, audio, settings]);

  // A Soundscape with a Colour control starts with the listener's remembered colour, whichever
  // way it started (chosen, a favourite without one, a new engine).
  const startedAs = engine ? `${engine.preset ?? ''}|${engine.seed}` : null;
  useEffect(() => {
    if (startedAs === null) return;
    applyRememberedColour(audio, settings, catalogue);
    applyRememberedPieceLayers(audio, settings);
  }, [catalogue, startedAs, audio, settings]);

  useShortcuts({ onToggle: toggle, onMode: selectCategory });

  /** Play a Soundscape: its Mode and Preset (cross-fading if playing), starting the sound. */
  const playSoundscape = useCallback(
    (mode: ModeId, preset: string) => {
      selectSoundscape(mode, preset);
      if (!audio.getState().engine?.playing) audio.start();
    },
    [selectSoundscape, audio],
  );
  const shown = shownFor(engine, chosen, choice, catalogue);
  const reducedMotion = useReducedMotion(live.reducedMotion);
  useWakeLock(live.keepAwake && sounding);
  useEffect(() => audio.setDevicePolicy(live.devicePolicy), [audio, live.devicePolicy]);
  // Battery saver: the engine's reduced tier, from the next chord, cue or start (never a jump).
  useEffect(
    () => audio.setQualityTier(live.batterySaver ? 'reduced' : 'full'),
    [audio, live.batterySaver],
  );
  const trouble = problem
    ? PROBLEM_COPY[problem]
    : heard === 'device-changed'
      ? DEVICE_CHANGED_COPY
      : null;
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
              aria-label="Menu"
              onClick={() => overlays.open('menu')}
            >
              <MenuIcon />
            </button>
          </header>
          <section className={styles.centre} aria-label="Now playing">
            <p className={styles.mode}>{shown.modeName}</p>
            <p className={styles.soundscape}>{shown.soundscape}</p>
            {live.sessionTimerVisible && session.listened !== null && sounding && (
              <SessionTimer listened={session.listened} />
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
                onPlay={(preset) => playSoundscape(preset.mode, preset.id)}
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
                <PlayButton sounding={sounding} starting={starting} onToggle={toggle} />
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
          {session.ended && (
            <RatingPrompt
              session={session.ended}
              onRate={(liked) => {
                const { id } = session.ended ?? {};
                if (id) void personalisation.rateSession(id, liked);
                session.dismissEnded();
              }}
              onDismiss={session.dismissEnded}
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
