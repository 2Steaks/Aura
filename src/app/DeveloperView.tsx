import { useEffect, useMemo, useState } from 'react';
import {
  LAYER_IDS,
  LAYER_LEVEL,
  MACRO,
  MACRO_IDS,
  PARAMETERS,
  PREFERENCE_DIMENSIONS,
  QUALITY_TIERS,
  type ModeId,
  type PreferenceDimension,
  type TextureSource,
  type OutputLevel,
} from '../engine/index.ts';
import { bindLive } from './developer-bindings.ts';
import { useServices } from './services.ts';
import {
  applyFavourite,
  fingerprintOf,
  type Favourite,
  type ModePreference,
  type ModeTexturePreference,
  type PersonalisationSettings,
  type ProfileView,
  type SessionSummary,
} from '../personalisation/index.ts';

/** How often the readout re-reads the snapshot and meter. A developer view, not the visualisation. */
const READOUT_INTERVAL_MS = 250;

const formatDb = (db: number) => (Number.isFinite(db) ? `${db.toFixed(1)} dBFS` : 'silent');

/**
 * Developer demo view (audio-engine ticket 01): hear and inspect the engine before the real
 * UI (handoff 5). Every control goes through the engine adapter; the readout is the engine's
 * own snapshot.
 */
export function DeveloperView() {
  const services = useServices();
  const {
    addLiveFavourite,
    checkLiveImport,
    deleteLiveSession,
    endLiveSession,
    excludeLiveSession,
    exportLiveData,
    importLiveData,
    liveFavourites,
    liveHistory,
    liveOutputLevel,
    livePreference,
    liveProfile,
    liveSettings,
    liveState,
    liveTextures,
    markLiveTextureDistracting,
    noteLiveMacro,
    rateLive,
    recordLiveFeedback,
    removeLiveFavourite,
    resetLiveAll,
    resetLiveMode,
    setLiveApplied,
    setLiveLayerLevel,
    setLiveLearning,
    setLiveLocked,
    setLiveMacro,
    setLiveParameter,
    setLivePreferenceBias,
    setLiveQualityTier,
    setLiveSeed,
    setLiveTextureBanned,
    startLive,
    startLiveSession,
    stopLive,
    undoLive,
  } = useMemo(() => bindLive(services), [services]);
  const [engineState, setEngineState] = useState(liveState);
  const [level, setLevel] = useState<OutputLevel | null>(liveOutputLevel);
  const [seedText, setSeedText] = useState('');
  const [preference, setPreference] = useState<ModePreference | null>(null);
  const [history, setHistory] = useState<readonly SessionSummary[]>([]);
  const [textures, setTextures] = useState<ModeTexturePreference | null>(null);
  const [favourites, setFavourites] = useState<readonly Favourite[]>([]);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [settings, setSettings] = useState<PersonalisationSettings | null>(null);
  const refreshProfile = (mode: ModeId) => void liveProfile(mode).then(setProfile);

  useEffect(() => {
    void liveHistory().then(setHistory);
    void liveFavourites().then(setFavourites);
    void liveSettings().then(setSettings);
  }, [liveHistory, liveFavourites, liveSettings]);
  const playing = engineState?.playing ?? false;
  const started = engineState !== null;

  useEffect(() => {
    if (!started) return;
    const timer = setInterval(() => {
      setEngineState(liveState());
      setLevel(liveOutputLevel());
    }, READOUT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [started, liveState, liveOutputLevel]);

  function toggle() {
    if (playing) {
      setEngineState(stopLive());
      void endLiveSession().then(() => liveHistory().then(setHistory));
    } else {
      // Start inside the tap (autoplay rules), then open a session and apply the profile.
      void startLive().then(async (state) => {
        setEngineState(setLivePreferenceBias(await startLiveSession(state.mode)));
        setPreference(await livePreference(state.mode));
        setTextures(await liveTextures(state.mode));
        refreshProfile(state.mode);
        setHistory(await liveHistory());
      });
    }
  }

  function feedback(dimension: PreferenceDimension, direction: -1 | 1) {
    if (!engineState) return;
    const { mode } = engineState;
    void recordLiveFeedback(mode, dimension, direction, (bias) =>
      setEngineState(setLivePreferenceBias(bias)),
    ).then(async () => {
      setPreference(await livePreference(mode));
      refreshProfile(mode);
    });
  }

  function applySeed() {
    const seed = Number.parseInt(seedText, 10);
    if (Number.isFinite(seed)) setEngineState(setLiveSeed(seed));
  }

  return (
    <main>
      <h1>AURA engine demo</h1>
      <p>Developer view: not the final interface.</p>

      <button type="button" onClick={toggle} aria-pressed={playing}>
        {playing ? 'Stop' : 'Start'}
      </button>

      <section aria-labelledby="seed-heading">
        <h2 id="seed-heading">Seed</h2>
        <label>
          Seed{' '}
          <input
            inputMode="numeric"
            value={seedText}
            placeholder={engineState ? String(engineState.seed) : 'random'}
            onChange={(event) => setSeedText(event.target.value)}
          />
        </label>{' '}
        <button type="button" onClick={applySeed}>
          Apply seed
        </button>
      </section>

      <section aria-labelledby="feedback-heading">
        <h2 id="feedback-heading">Personalisation</h2>
        <p>
          For {engineState?.mode ?? 'this Mode'}; stored on this device only. Lean −1 (less) to +1
          (more).
        </p>
        <p>
          <button
            type="button"
            disabled={!playing}
            onClick={() => engineState && void rateLive(engineState, true)}
          >
            Like this
          </button>{' '}
          <button
            type="button"
            disabled={!playing}
            onClick={() => engineState && void rateLive(engineState, false)}
          >
            Dislike this
          </button>{' '}
          (learned now, heard from the next session or re-application)
        </p>
        <h3>Textures sounding now</h3>
        {engineState && Object.keys(fingerprintOf(engineState).textures).length > 0 ? (
          <ul>
            {(Object.keys(fingerprintOf(engineState).textures) as TextureSource[]).map(
              (texture) => {
                const { mode } = engineState;
                const state = textures?.[texture];
                const refresh = async () => setTextures(await liveTextures(mode));
                return (
                  <li key={texture}>
                    {texture}: weight {(state?.weight ?? 1).toFixed(2)}{' '}
                    <button
                      type="button"
                      onClick={() =>
                        void markLiveTextureDistracting(mode, texture, (bias) =>
                          setEngineState(setLivePreferenceBias(bias)),
                        ).then(refresh)
                      }
                    >
                      Distracting
                    </button>{' '}
                    <button
                      type="button"
                      onClick={() =>
                        void setLiveTextureBanned(mode, texture, !state?.banned)
                          .then((bias) => setEngineState(setLivePreferenceBias(bias)))
                          .then(refresh)
                      }
                    >
                      {state?.banned ? 'Unban' : 'Ban'}
                    </button>
                  </li>
                );
              },
            )}
          </ul>
        ) : (
          <p>None (start playback).</p>
        )}
        {PREFERENCE_DIMENSIONS.map((dimension) => (
          <div key={dimension}>
            <button type="button" disabled={!started} onClick={() => feedback(dimension, -1)}>
              Less {dimension}
            </button>{' '}
            <button type="button" disabled={!started} onClick={() => feedback(dimension, 1)}>
              More {dimension}
            </button>{' '}
            <output>{(engineState?.preferenceBias.lean[dimension] ?? 0).toFixed(2)}</output>
            {', confidence '}
            <output>{Math.round((preference?.[dimension].confidence ?? 0) * 100)}%</output>
          </div>
        ))}
      </section>

      <section aria-labelledby="controls-heading">
        <h2 id="controls-heading">Learning controls</h2>
        <p>Everything AURA learns stays on this device.</p>
        <label>
          <input
            type="checkbox"
            checked={settings?.learning ?? true}
            onChange={(event) => {
              const learning = event.target.checked;
              void setLiveLearning(learning).then(() => liveSettings().then(setSettings));
            }}
          />{' '}
          Learn from my feedback
        </label>
        <br />
        <label>
          <input
            type="checkbox"
            checked={settings?.applied ?? true}
            onChange={(event) => {
              const applied = event.target.checked;
              const mode = engineState?.mode ?? 'deep-focus';
              void setLiveApplied(mode, applied).then(async (bias) => {
                setEngineState(setLivePreferenceBias(bias));
                setSettings(await liveSettings());
              });
            }}
          />{' '}
          Apply my profile (off: hear each Mode exactly as designed)
        </label>
        <p>
          <button type="button" disabled={!playing} onClick={() => void excludeLiveSession()}>
            Don’t learn from this session
          </button>{' '}
          <button
            type="button"
            disabled={!engineState}
            onClick={() => {
              const mode = engineState?.mode;
              if (!mode || !window.confirm(`Delete everything AURA has learned for ${mode}?`)) {
                return;
              }
              void resetLiveMode(mode).then(async (bias) => {
                setEngineState(setLivePreferenceBias(bias));
                refreshProfile(mode);
                setHistory(await liveHistory());
                setFavourites(await liveFavourites());
              });
            }}
          >
            Reset this Mode
          </button>{' '}
          <button
            type="button"
            onClick={() => {
              if (
                !window.confirm(
                  'Delete all personal data: feedback, sessions, favourites and settings?',
                )
              ) {
                return;
              }
              const mode = engineState?.mode ?? 'deep-focus';
              void resetLiveAll(mode).then(async (bias) => {
                setEngineState(setLivePreferenceBias(bias));
                refreshProfile(mode);
                setHistory(await liveHistory());
                setFavourites(await liveFavourites());
                setSettings(await liveSettings());
              });
            }}
          >
            Reset everything
          </button>
        </p>
      </section>

      <section aria-labelledby="data-heading">
        <h2 id="data-heading">Your data</h2>
        <p>
          Your personal data stays on this device. Nothing syncs between devices: to move it, export
          a file here and import it on the other device yourself.
        </p>
        <button
          type="button"
          onClick={() =>
            void exportLiveData().then(({ name, text }) => {
              const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = name;
              link.click();
              URL.revokeObjectURL(url);
            })
          }
        >
          Export my data
        </button>{' '}
        <label>
          Import data from a file{' '}
          <input
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              void file.text().then(async (text) => {
                const check = await checkLiveImport(text);
                if (!check.ok) {
                  window.alert(check.error);
                  return;
                }
                const { summary } = check;
                const confirmed = window.confirm(
                  `Replace all your personal data on this device with this file's (exported ${new Date(summary.exportedAt).toLocaleString()}: ${summary.events} signals, ${summary.sessions} sessions, ${summary.favourites} favourites)? Your current data will be replaced, not merged.`,
                );
                if (!confirmed) return;
                const result = await importLiveData(text);
                if (!result.ok) window.alert(result.error);
                setHistory(await liveHistory());
                setFavourites(await liveFavourites());
                setSettings(await liveSettings());
                if (engineState) refreshProfile(engineState.mode);
              });
            }}
          />
        </label>
      </section>

      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading">Your sound profile</h2>
        {profile && engineState ? (
          <ul>
            {PREFERENCE_DIMENSIONS.map((dimension) => {
              const entry = profile[dimension];
              const { mode } = engineState;
              return (
                <li key={dimension}>
                  {entry.explanation}{' '}
                  <button
                    type="button"
                    disabled={entry.direction === 'none'}
                    onClick={() =>
                      void undoLive(mode, dimension).then((bias) => {
                        setEngineState(setLivePreferenceBias(bias));
                        refreshProfile(mode);
                      })
                    }
                  >
                    Undo
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() =>
                      void setLiveLocked(mode, dimension, !entry.locked).then(() =>
                        refreshProfile(mode),
                      )
                    }
                  >
                    {entry.locked ? 'Unlock' : 'Lock'}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Start playback to see the profile for the Mode playing.</p>
        )}
      </section>

      <section aria-labelledby="favourites-heading">
        <h2 id="favourites-heading">Favourites</h2>
        <button
          type="button"
          disabled={!playing}
          onClick={() =>
            engineState &&
            void addLiveFavourite(engineState).then(() => liveFavourites().then(setFavourites))
          }
        >
          Save as favourite
        </button>
        {favourites.length === 0 ? (
          <p>No favourites yet.</p>
        ) : (
          <ul>
            {favourites.map((favourite) => (
              <li key={favourite.id}>
                {new Date(favourite.savedAt).toLocaleString()}, {favourite.mode} (Seed{' '}
                {favourite.fingerprint.seed}){' '}
                <button
                  type="button"
                  disabled={!started}
                  onClick={() =>
                    setEngineState(
                      setLiveSeed(favourite.fingerprint.seed, (engine) =>
                        applyFavourite(engine, favourite),
                      ),
                    )
                  }
                >
                  Replay
                </button>{' '}
                <button
                  type="button"
                  onClick={() =>
                    void removeLiveFavourite(favourite.id).then(() =>
                      liveFavourites().then(setFavourites),
                    )
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading">Session history</h2>
        <p>Deleting a session also removes what AURA learned from it.</p>
        {history.length === 0 ? (
          <p>No sessions yet.</p>
        ) : (
          <ul>
            {history.map((session) => (
              <li key={session.id}>
                {new Date(session.startedAt).toLocaleString()}, {session.mode},{' '}
                {session.durationMs === null
                  ? 'playing'
                  : `${Math.round(session.durationMs / 60_000)} min, ${session.endReason ?? ''}`}
                , feedback {session.feedbackCount}{' '}
                <button
                  type="button"
                  onClick={() =>
                    void deleteLiveSession(session.id).then(() => liveHistory().then(setHistory))
                  }
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="quality-heading">
        <h2 id="quality-heading">Quality tier</h2>
        {QUALITY_TIERS.map((tier) => (
          <label key={tier}>
            <input
              type="radio"
              name="quality-tier"
              value={tier}
              checked={(engineState?.qualityTier ?? 'full') === tier}
              disabled={!started}
              onChange={() => setEngineState(setLiveQualityTier(tier))}
            />{' '}
            {tier}{' '}
          </label>
        ))}
      </section>

      <section aria-labelledby="macros-heading">
        <h2 id="macros-heading">Macros</h2>
        <p>0.5 is the Soundscape as designed; changes glide over about four seconds.</p>
        {MACRO_IDS.map((id) => (
          <Slider
            key={id}
            label={id}
            min={MACRO.min}
            max={MACRO.max}
            value={engineState?.macros[id] ?? MACRO.default}
            disabled={!started}
            onChange={(value) => {
              const before = engineState?.macros[id] ?? MACRO.default;
              const after = setLiveMacro(id, value);
              setEngineState(after);
              if (after?.playing) noteLiveMacro(after.mode, id, before, value);
            }}
          />
        ))}
      </section>

      <section aria-labelledby="layers-heading">
        <h2 id="layers-heading">Layers</h2>
        {LAYER_IDS.map((id) => (
          <Slider
            key={id}
            label={`${id} level`}
            min={LAYER_LEVEL.min}
            max={LAYER_LEVEL.max}
            value={engineState?.layerLevels[id] ?? LAYER_LEVEL.default}
            disabled={!started}
            onChange={(value) => setEngineState(setLiveLayerLevel(id, value))}
          />
        ))}
      </section>

      <section aria-labelledby="parameters-heading">
        <h2 id="parameters-heading">Parameters</h2>
        {PARAMETERS.map(({ id, definition }) => (
          <Slider
            key={id}
            label={id}
            min={definition.min}
            max={definition.max}
            value={engineState?.parameters[id] ?? definition.default}
            disabled={!started}
            onChange={(value) => setEngineState(setLiveParameter(id, value))}
          />
        ))}
      </section>

      <section aria-labelledby="state-heading">
        <h2 id="state-heading">Engine state</h2>
        {level && (
          <p>
            Output: peak {formatDb(level.peakDbfs)}, RMS {formatDb(level.rmsDbfs)}
          </p>
        )}
        <pre>{engineState ? JSON.stringify(engineState, null, 2) : 'Not started.'}</pre>
      </section>
    </main>
  );
}

interface SliderProps {
  label: string;
  min: number;
  max: number;
  value: number;
  disabled: boolean;
  onChange(value: number): void;
}

function Slider({ label, min, max, value, disabled, onChange }: SliderProps) {
  return (
    <div>
      <label>
        {label}{' '}
        <input
          type="range"
          min={min}
          max={max}
          step={(max - min) / 200}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
        />{' '}
        <output>{value.toFixed(2)}</output>
      </label>
    </div>
  );
}
