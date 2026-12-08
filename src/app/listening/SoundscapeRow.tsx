/**
 * The chosen category's Soundscapes (ADR 0023, soundscape-library ticket 02): one tile each,
 * its icon and name, the one chosen marked. A tap plays it (cross-fading if something plays).
 * Nothing plays until one is chosen, and a category with none shows nothing (2026-12-07).
 */
import type { ModeId, ModePreset } from '../../engine/index.ts';
import { SoundscapeIcon } from '../components/icons.tsx';
import { CATEGORY_ICONS, MODE_COPY } from '../copy.ts';
import { useCatalogue } from '../services.ts';
import styles from './SoundscapeRow.module.css';

interface SoundscapeRowProps {
  readonly mode: ModeId;
  /** The Soundscapes offered, every category's. */
  readonly soundscapes: readonly ModePreset[];
  /** The Soundscape chosen in this category, by Preset id, if any. */
  readonly current: string | null;
  readonly onPlay: (preset: ModePreset) => void;
}

export function SoundscapeRow({ mode, soundscapes: offered, current, onPlay }: SoundscapeRowProps) {
  const catalogue = useCatalogue();
  const soundscapes = offered.filter((each) => each.mode === mode);
  if (soundscapes.length === 0) return null;
  return (
    <ul className={styles.row} aria-label={`${MODE_COPY[mode].name} Soundscapes`}>
      {soundscapes.map((preset) => {
        const name = catalogue.nameOf(preset);
        return (
          <li key={preset.id}>
            <button
              type="button"
              className={styles.tile}
              aria-current={preset.id === current ? 'true' : undefined}
              onClick={() => onPlay(preset)}
            >
              <SoundscapeIcon icon={preset.icon ?? CATEGORY_ICONS[mode]} className={styles.icon} />
              <span className={styles.name}>{name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
