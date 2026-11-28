/**
 * Favourites (ticket 09): the Soundscapes you saved, newest first. Play starts one at once (its
 * Mode, Soundscape, controls and settings, evolving afresh); rename and delete keep the list
 * tidy.
 */
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { FAVOURITE_NAME_LENGTH, type Favourite } from '../../personalisation/index.ts';
import { MODE_COPY } from '../copy.ts';
import { when } from '../format.ts';
import { Sheet } from '../overlays/Sheet.tsx';
import { useServices } from '../services.ts';
import { favouriteName } from './names.ts';
import styles from './Favourites.module.css';

interface FavouritesSheetProps {
  readonly onStart: (favourite: Favourite) => void;
}

export function FavouritesSheet({ onStart }: FavouritesSheetProps) {
  const { personalisation } = useServices();
  const [favourites, setFavourites] = useState<readonly Favourite[] | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const refresh = useCallback(
    () => void personalisation.favourites().then(setFavourites),
    [personalisation],
  );
  useEffect(refresh, [refresh]);

  return (
    <Sheet title="Favourites">
      {favourites === null ? null : favourites.length === 0 ? (
        <p className={styles.hint}>
          No favourites yet. While something you love is playing, tap the heart beside play to keep
          it here.
        </p>
      ) : (
        <ul className={styles.list}>
          {favourites.map((favourite) => (
            <li key={favourite.id} className={styles.item} aria-label={favouriteName(favourite)}>
              {renaming === favourite.id ? (
                <RenameForm
                  favourite={favourite}
                  onDone={(name) => {
                    setRenaming(null);
                    if (name !== null) {
                      void personalisation.renameFavourite(favourite.id, name).then(refresh);
                    }
                  }}
                />
              ) : (
                <>
                  <div className={styles.summary}>
                    <p className={styles.name}>{favouriteName(favourite)}</p>
                    <p className={styles.meta}>
                      <span data-mode={favourite.mode} className={styles.mode}>
                        {MODE_COPY[favourite.mode].name}
                      </span>{' '}
                      · saved {when(favourite.savedAt)}
                    </p>
                  </div>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => onStart(favourite)}
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      className={styles.secondary}
                      onClick={() => setRenaming(favourite.id)}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className={styles.delete}
                      onClick={() =>
                        void personalisation.removeFavourite(favourite.id).then(refresh)
                      }
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function RenameForm({
  favourite,
  onDone,
}: {
  readonly favourite: Favourite;
  readonly onDone: (name: string | null) => void;
}) {
  const fieldId = useId();
  const [name, setName] = useState(favouriteName(favourite));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onDone(name);
  };
  return (
    <form className={styles.form} onSubmit={submit}>
      <label htmlFor={fieldId} className={styles.label}>
        New name
      </label>
      <input
        id={fieldId}
        className={styles.input}
        value={name}
        maxLength={FAVOURITE_NAME_LENGTH}
        autoComplete="off"
        autoFocus
        onChange={(event) => setName(event.target.value)}
      />
      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>
          Save name
        </button>
        <button type="button" className={styles.secondary} onClick={() => onDone(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
