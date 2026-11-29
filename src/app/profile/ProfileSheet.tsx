/**
 * Your sound (ticket 11): what AURA has learned about how you like each Mode, in plain words,
 * with the signals behind each preference, Undo and Lock; the learning controls; how strongly
 * the profile shapes the sound; and resets that ask first. Everything goes through the
 * personalisation interface; anything that changes the sound now is handed to the engine.
 */
import { useCallback, useEffect, useId, useState } from 'react';
import { MODE_IDS, PREFERENCE_DIMENSIONS, type ModeId } from '../../engine/index.ts';
import type { PersonalisationSettings, ProfileView } from '../../personalisation/index.ts';
import { Switch } from '../components/Switch.tsx';
import { MODE_COPY } from '../copy.ts';
import { Sheet } from '../overlays/Sheet.tsx';
import { useHostState, useServices } from '../services.ts';
import styles from './ProfileSheet.module.css';

/** The influence choices offered: a few clear steps rather than a fine control. */
const STRENGTHS = [
  { label: 'Gentle', value: 0.35 },
  { label: 'Balanced', value: 0.65 },
  { label: 'Full', value: 1 },
] as const;

const SIGNALS: Readonly<Record<string, [string, string]>> = {
  directional: ['tap', 'taps'],
  adjustment: ['control adjustment', 'control adjustments'],
  rating: ['rating', 'ratings'],
  favourite: ['favourite', 'favourites'],
  session: ['session length', 'session lengths'],
};

type Confirming = 'mode' | 'all' | null;

export function ProfileSheet() {
  const { audio, personalisation } = useServices();
  const { engine } = useHostState();
  const [mode, setMode] = useState<ModeId>(engine?.mode ?? 'deep-focus');
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [settings, setSettings] = useState<PersonalisationSettings | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const tabsId = useId();

  const refresh = useCallback(() => {
    void personalisation.profile(mode).then(setProfile);
    void personalisation.settings().then(setSettings);
  }, [personalisation, mode]);
  useEffect(refresh, [refresh]);

  /** A change heard now: the Mode playing gets its new bias, gliding. */
  const hear = (bias: Parameters<typeof audio.setPreferenceBias>[0], forMode: ModeId) => {
    if (audio.getState().engine?.mode === forMode) audio.setPreferenceBias(bias);
  };
  const playingMode = engine?.mode ?? mode;

  const strength = settings?.strength ?? 1;
  const nearest = STRENGTHS.reduce((best, each) =>
    Math.abs(each.value - strength) < Math.abs(best.value - strength) ? each : best,
  );

  return (
    <Sheet title="Your sound">
      <p className={styles.intro}>
        What AURA has learned from how you listen, kept on this device. It only ever shapes the
        sound within each Mode's design.
      </p>

      <div className={styles.tabs} role="tablist" aria-label="Mode">
        {MODE_IDS.map((each) => (
          <button
            key={each}
            type="button"
            role="tab"
            id={`${tabsId}-${each}`}
            aria-selected={each === mode}
            aria-controls={`${tabsId}-panel`}
            className={styles.tab}
            onClick={() => {
              setMode(each);
              setConfirming(null);
            }}
          >
            {MODE_COPY[each].name}
          </button>
        ))}
      </div>

      <section
        id={`${tabsId}-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-${mode}`}
        className={styles.dimensions}
      >
        {profile &&
          PREFERENCE_DIMENSIONS.map((dimension) => {
            const entry = profile[dimension];
            const signals = Object.entries(entry.evidence)
              .filter(([, count]) => count > 0)
              .map(([source, count]) => {
                const [one, many] = SIGNALS[source] ?? [source, source];
                return `${count} ${count === 1 ? one : many}`;
              });
            return (
              <article key={dimension} className={styles.dimension} aria-label={dimension}>
                <p className={styles.explanation}>{entry.explanation}</p>
                {signals.length > 0 && <p className={styles.signals}>From {signals.join(', ')}.</p>}
                {entry.direction !== 'none' && (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.action}
                      onClick={() =>
                        void personalisation.undo(mode, dimension).then((bias) => {
                          hear(bias, mode);
                          refresh();
                        })
                      }
                    >
                      Undo
                    </button>
                    <button
                      type="button"
                      className={styles.action}
                      aria-pressed={entry.locked}
                      onClick={() =>
                        void personalisation.setLocked(mode, dimension, !entry.locked).then(refresh)
                      }
                    >
                      {entry.locked ? 'Locked' : 'Lock'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
      </section>

      {settings && (
        <section className={styles.controls} aria-label="Learning">
          <Switch
            label="Learn from my listening"
            checked={settings.learning}
            hint="Off: nothing new is learned. What's already learned keeps playing."
            onChange={(learning) => void personalisation.setLearning(learning).then(refresh)}
          />
          <Switch
            label="Apply my profile"
            checked={settings.applied}
            hint="Off: every Mode plays exactly as designed. Your profile is kept."
            onChange={(applied) =>
              void personalisation.setApplied(playingMode, applied).then((bias) => {
                hear(bias, playingMode);
                refresh();
              })
            }
          />
          <fieldset className={styles.strength} disabled={!settings.applied}>
            <legend className={styles.label}>How much it shapes the sound</legend>
            <div className={styles.choices}>
              {STRENGTHS.map((each) => (
                <label key={each.label} className={styles.choice}>
                  <input
                    type="radio"
                    name={`${tabsId}-strength`}
                    checked={nearest.label === each.label}
                    onChange={() =>
                      void personalisation.setStrength(playingMode, each.value).then((bias) => {
                        hear(bias, playingMode);
                        refresh();
                      })
                    }
                  />
                  <span>{each.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>
      )}

      <section className={styles.reset} aria-label="Reset">
        {confirming === null ? (
          <div className={styles.actions}>
            <button type="button" className={styles.action} onClick={() => setConfirming('mode')}>
              Reset {MODE_COPY[mode].name}
            </button>
            <button type="button" className={styles.action} onClick={() => setConfirming('all')}>
              Reset everything
            </button>
          </div>
        ) : (
          <div className={styles.confirm} role="alertdialog" aria-label="Confirm reset">
            <p className={styles.explanation}>
              {confirming === 'mode'
                ? `Forget everything learned for ${MODE_COPY[mode].name}, with its sessions and favourites? This can't be undone.`
                : "Forget everything AURA has learned, with all sessions, favourites and these settings? This can't be undone."}
            </p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.danger}
                onClick={() => {
                  const done = (bias: Parameters<typeof audio.setPreferenceBias>[0]) => {
                    hear(bias, confirming === 'mode' ? mode : playingMode);
                    setConfirming(null);
                    refresh();
                  };
                  if (confirming === 'mode') void personalisation.resetMode(mode).then(done);
                  else void personalisation.resetAll(playingMode).then(done);
                }}
              >
                Yes, reset
              </button>
              <button type="button" className={styles.action} onClick={() => setConfirming(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </Sheet>
  );
}
