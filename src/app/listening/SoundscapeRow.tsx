/**
 * The chosen category's Soundscapes (ADR 0023, soundscape-library ticket 02): one tile each,
 * its icon and name, the one playing marked. A tap plays it (cross-fading if something plays).
 * A category with one Soundscape shows none: the category is the choice.
 */
import { PRESETS, type ModeId, type ModePreset } from '../../engine/index.ts';
import { SoundscapeIcon } from '../components/icons.tsx';
import { CATEGORY_ICONS, MODE_COPY, soundscapeName } from '../copy.ts';
import styles from './SoundscapeRow.module.css';

interface SoundscapeRowProps {
  readonly mode: ModeId;
  /** The Soundscape playing (or chosen) now, by Preset id. */
  readonly current: string | null;
  readonly onPlay: (preset: ModePreset) => void;
}

export function SoundscapeRow({ mode, current, onPlay }: SoundscapeRowProps) {
  const soundscapes = PRESETS.filter((each) => each.mode === mode);
  if (soundscapes.length < 2) return null;
  const playing = current ?? `${mode}.flagship`;
  return (
    <ul className={styles.row} aria-label={`${MODE_COPY[mode].name} Soundscapes`}>
      {soundscapes.map((preset) => {
        const name = soundscapeName(preset);
        return (
          <li key={preset.id}>
            <button
              type="button"
              className={styles.tile}
              aria-current={preset.id === playing ? 'true' : undefined}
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
