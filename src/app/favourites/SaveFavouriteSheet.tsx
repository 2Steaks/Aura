/**
 * Save what's playing as a favourite (ticket 09): a name, suggested from the Mode and the time,
 * and Save. It keeps the Mode, Preset, the sound controls and any advanced settings changed.
 */
import { useId, useState, type FormEvent } from 'react';
import { FAVOURITE_NAME_LENGTH, type FavouriteOverrides } from '../../personalisation/index.ts';
import { Sheet } from '../overlays/Sheet.tsx';
import { useOverlays } from '../overlays/overlays.ts';
import { useHostState, useServices } from '../services.ts';
import { suggestedName } from './names.ts';
import styles from './Favourites.module.css';

interface SaveFavouriteSheetProps {
  /** The listener's advanced overrides for the Mode playing (ticket 10), if any. */
  readonly overrides?: () => FavouriteOverrides | undefined;
}

export function SaveFavouriteSheet({ overrides }: SaveFavouriteSheetProps) {
  const { personalisation, now, storage } = useServices();
  const { engine } = useHostState();
  const { close } = useOverlays();
  const fieldId = useId();
  const [name, setName] = useState(() => (engine ? suggestedName(engine.mode, now()) : ''));
  const [saving, setSaving] = useState(false);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!engine || saving) return;
    setSaving(true);
    const extra = overrides?.();
    void personalisation.addFavourite(engine, extra ? { name, overrides: extra } : { name }).then(
      () => {
        // Something worth keeping: ask the browser to keep AURA's data.
        void storage.requestPersistence();
        close();
      },
      (error: unknown) => {
        storage.report(error);
        setSaving(false);
      },
    );
  }

  return (
    <Sheet title="Save as favourite">
      {engine ? (
        <form className={styles.form} onSubmit={save}>
          <label htmlFor={fieldId} className={styles.label}>
            Name
          </label>
          <input
            id={fieldId}
            className={styles.input}
            value={name}
            maxLength={FAVOURITE_NAME_LENGTH}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
          <p className={styles.hint}>
            Keeps this Mode and Soundscape with your sound controls. Starting it later brings that
            back, then lets it evolve afresh.
          </p>
          <button type="submit" className={styles.primary} disabled={saving}>
            Save
          </button>
        </form>
      ) : (
        <p className={styles.hint}>Play something first: a favourite keeps what you're hearing.</p>
      )}
    </Sheet>
  );
}
