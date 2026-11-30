/**
 * The Listening view (handoff 5): the one permanent screen. Everything shown comes from the
 * engine's snapshot through the host; everything done goes through the host's facade calls.
 */
import { useCallback, useEffect, useMemo, useState, type FocusEvent } from 'react';
import type { EngineSnapshot, ModeId, ModePreset } from '../../engine/index.ts';
import { DEVICE_CHANGED_COPY, MODE_COPY, PROBLEM_COPY } from '../copy.ts';
import { nowPlaying } from '../now-playing.ts';
import { useHostState, useServices, useUiSettings } from '../services.ts';
import { HeartIcon, MenuIcon, SlidersIcon } from '../components/icons.tsx';
import { FavouritesSheet } from '../favourites/FavouritesSheet.tsx';
import { suggestedName } from '../favourites/names.ts';
import { applyRememberedColour } from './colour.ts';
import { natureBlend } from './nature.ts';
import { AdvancedSheet } from '../advanced/AdvancedSheet.tsx';
import { ExplorerSheet } from '../explorer/ExplorerSheet.tsx';
import { HistorySheet } from '../history/HistorySheet.tsx';
import { MenuSheet } from '../menu/MenuSheet.tsx';
import { PrivacySheet } from '../privacy/PrivacySheet.tsx';
import { ProfileSheet } from '../profile/ProfileSheet.tsx';
import {
  applyFavourite,
  type Favourite,
  type SessionSummary,
} from '../../personalisation/index.ts';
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

/** Where the layout turns from a phone's sheets to a wide screen's panels (as in the CSS). */
const WIDE = '(min-width: 768px)';

/** A new Seed for a fresh start of a favourite. */
function freshSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? Date.now();
}

export function ListeningView() {
  const { audio, personalisation, settings, storage, now } = useServices();
  const { engine, problem, starting, playback: heard } = useHostState();
  const [initial] = useState(() => settings.load());
  const [controlsOpen, setControlsOpen] = useState(false);
  const live = useUiSettings();
  /** The Mode chosen (the stored one): what the engine plays once it exists. */
  const chosen = live.mode;
  const overlays = useOverlayStack();
  /** Keyboard focus is on one of the controls: they must not hide under it. */
  const [keyboardInside, setKeyboardInside] = useState(false);
  const playing = engine?.playing ?? false;
  const session = useListeningSession(playing);

  // Open in the Mode the listener last chose, with its remembered controls and the volume;
  // kept by the host until the engine exists.
  useEffect(() => {
    if (audio.getState().engine) return;
    audio.setMode(initial.mode);
    applyRemembered(audio, initial, initial.mode);
    audio.setVolume(initial.volume);
  }, [audio, initial]);

  // Nature plays only under a Soundscape that shows the blender (ADR 0023), as the listener
  // left it; a Soundscape without one (Soft Noise) silences it until another brings it back.
  const soundscape = soundscapeOf(engine, chosen);
  useEffect(() => {
    // Only a Nature Soundscape plays the blend (ticket 05): there, it is always on.
    audio.setNature(
      shows(soundscape, 'nature') ? natureBlend({ ...settings.load().nature, on: true }) : null,
    );
  }, [soundscape, audio, settings]);

  // What the listener hears, from the lifecycle's one playback state.
  const sounding = heard === 'playing' || heard === 'starting';

  const toggle = useCallback(() => {
    if (sounding) {
      session.stopping();
      audio.stop();
    } else {
      audio.start();
    }
  }, [sounding, audio, session]);

  const selectMode = useCallback(
    (next: ModeId, preset?: string) => {
      const current = audio.getState().engine;
      if (next === (current?.mode ?? chosen) && (!preset || preset === current?.preset)) return;
      // Playing: the engine cross-fades into the new Mode over its transition time.
      if (preset) audio.setMode(next, preset);
      else audio.setMode(next);
      // The controls as the listener left them in that Mode, gliding with the transition.
      const saved = settings.load();
      applyRemembered(audio, saved, next, preset);
      settings.save({ ...saved, mode: next });
      void personalisation.open().then((facade) => facade.recordModeSelected(next));
      // The new Mode's own learned preference, gliding in with the transition.
      if (personalisation.sessionId() !== null) {
        void personalisation.bias(next).then((bias) => audio.setPreferenceBias(bias));
      }
    },
    [audio, chosen, personalisation, settings],
  );

  // Wide screens keep the sound design panel as the listener left it, across visits.
  const wide = () => window.matchMedia(WIDE).matches;
  useEffect(() => {
    if (initial.advancedOpen && wide()) overlays.open('advanced');
    // Once, on opening the app.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const advancedOpen = overlays.stack.includes('advanced');
  useEffect(() => {
    if (!wide() || settings.load().advancedOpen === advancedOpen) return;
    settings.save({ ...settings.load(), advancedOpen });
  }, [advancedOpen, settings]);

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

  // The stored Mode changed from elsewhere (an import): a running engine follows it, with
  // that Mode's remembered controls. (Before the engine exists the view already shows it.)
  useEffect(() => {
    const engine = audio.getState().engine;
    if (!engine || engine.mode === chosen) return;
    audio.setMode(chosen);
    applyRemembered(audio, settings.load(), chosen);
  }, [chosen, audio, settings]);

  /**
   * Previewing a Soundscape from the explorer (refinement ticket 13): while playing, it
   * cross-fades in without becoming the choice; Keep makes it the choice, and going back, or
   * leaving the explorer without keeping it, cross-fades back to what was playing.
   */
  const [preview, setPreview] = useState<{
    readonly presetId: string;
    readonly back: { readonly mode: ModeId; readonly preset: string | null };
  } | null>(null);
  const startPreview = useCallback(
    (target: ModePreset) => {
      const engine = audio.getState().engine;
      if (!engine?.playing) return;
      setPreview((current) => ({
        presetId: target.id,
        back: current?.back ?? { mode: engine.mode, preset: engine.preset },
      }));
      audio.setMode(target.mode, target.id);
    },
    [audio],
  );
  const keepPreview = useCallback(() => {
    const engine = audio.getState().engine;
    setPreview(null);
    if (!engine) return;
    settings.save({ ...settings.load(), mode: engine.mode });
    void personalisation.open().then((facade) => facade.recordModeSelected(engine.mode));
  }, [audio, settings, personalisation]);
  const endPreview = useCallback(() => {
    setPreview((current) => {
      if (current) audio.setMode(current.back.mode, current.back.preset ?? undefined);
      return null;
    });
  }, [audio]);
  // A Soundscape with a Colour control starts with the listener's remembered colour, whichever
  // way it started (chosen, previewed, a favourite without one, a new engine).
  const startedAs = engine ? `${engine.preset ?? ''}|${engine.seed}` : null;
  useEffect(() => {
    if (startedAs !== null) applyRememberedColour(audio, settings);
  }, [startedAs, audio, settings]);

  const onMode = useCallback((next: ModeId) => selectMode(next), [selectMode]);
  useShortcuts({ onToggle: toggle, onMode });

  /** Play a Soundscape: its Mode and Preset (cross-fading if playing), starting the sound. */
  const playSoundscape = useCallback(
    (mode: ModeId, preset?: string) => {
      selectMode(mode, preset);
      if (!audio.getState().engine?.playing) audio.start();
    },
    [selectMode, audio],
  );
  /**
   * Start a favourite: a new engine (a fresh Seed, so it never opens the same way twice) set up
   * with its Mode, Soundscape, controls and overrides, cross-fading in if something plays; then
   * the Mode's current learned preference.
   */
  const startFavourite = useCallback(
    (favourite: Favourite) => {
      const saved = settings.load();
      const { intensity, texture, movement } = favourite.macros;
      settings.save({
        ...saved,
        mode: favourite.mode,
        macros: {
          ...saved.macros,
          [favourite.mode]: { ...saved.macros[favourite.mode], intensity, texture, movement },
        },
      });
      audio.reseed(freshSeed(), (engine) => applyFavourite(engine, favourite));
      if (!audio.getState().engine?.playing) audio.start();
      void personalisation.bias(favourite.mode).then((bias) => audio.setPreferenceBias(bias));
    },
    [audio, personalisation, settings],
  );

  /** A past session's Soundscape again, evolving afresh. */
  const resume = useCallback(
    (past: SessionSummary) => playSoundscape(past.mode, past.preset ?? undefined),
    [playSoundscape],
  );

  const shown = nowPlaying(engine, chosen);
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
            {shown.mode === 'sleep' && <SleepControls />}
            {/* Tuning one Soundscape, the others step aside: the dock must fit a phone. */}
            {!controlsOpen && (
              <SoundscapeRow
                mode={shown.mode}
                current={engine?.mode === shown.mode ? engine.preset : null}
                onPlay={(preset) => {
                  setPreview(null);
                  playSoundscape(preset.mode, preset.id);
                }}
              />
            )}
            <ModeSelector mode={shown.mode} onSelect={onMode} />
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
          {overlays.top === 'history' && <HistorySheet onResume={resume} />}
          {overlays.top === 'favourites' && <FavouritesSheet onStart={startFavourite} />}
          {overlays.top === 'advanced' && <AdvancedSheet />}
          {overlays.top === 'profile' && <ProfileSheet />}
          {overlays.top === 'privacy' && <PrivacySheet />}
          {overlays.top === 'explorer' && (
            <ExplorerSheet
              onSelect={(preset) => {
                setPreview(null);
                playSoundscape(preset.mode, preset.id);
              }}
              onSave={saveFavourite}
              previewing={preview?.presetId ?? null}
              onPreview={startPreview}
              onKeep={keepPreview}
              onBack={endPreview}
            />
          )}
        </div>
      </PlaybackContext.Provider>
    </OverlayContext.Provider>
  );
}
