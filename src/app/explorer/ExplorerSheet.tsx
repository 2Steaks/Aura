/**
 * The Soundscape explorer (ticket 08): the curated Presets, grouped by Mode, each with its
 * character, a swatch in the colours the visualisation gives it, and the Scenes it moves
 * through. Choosing one cross-fades into it through the facade.
 */
import { PRESETS, MODE_DEFINITIONS, MODE_IDS, type ModePreset } from '../../engine/index.ts';
import { SoundscapeIcon } from '../components/icons.tsx';
import { MODE_COPY, PRESET_COPY } from '../copy.ts';
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../overlays/Sheet.tsx';
import { useHostState, useServices } from '../services.ts';
import { MODE_PROFILES, type Rgb } from '../visualisation/visual-mapping.ts';
import styles from './ExplorerSheet.module.css';

const rgb = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;

/** A still of the visualisation's palette for a Mode: a soft glow over its deep field. */
function swatch(preset: ModePreset): string {
  const { palette } = MODE_PROFILES[preset.mode];
  return [
    `radial-gradient(70% 70% at 35% 75%, ${rgb(palette.glow)}, transparent 70%)`,
    `radial-gradient(60% 60% at 75% 35%, ${rgb(palette.body)}, transparent 75%)`,
    `radial-gradient(30% 30% at 40% 70%, ${rgb(palette.accent)}, transparent 80%)`,
    rgb(palette.deep),
  ].join(', ');
}

interface ExplorerSheetProps {
  readonly onSelect: (preset: ModePreset) => void;
  /** Save what's playing as a favourite, in one tap. */
  readonly onSave: () => void;
  /** The Preset being previewed, if any. */
  readonly previewing: string | null;
  readonly onPreview: (preset: ModePreset) => void;
  readonly onKeep: () => void;
  readonly onBack: () => void;
}

export function ExplorerSheet({
  onSelect,
  onSave,
  previewing,
  onPreview,
  onKeep,
  onBack,
}: ExplorerSheetProps) {
  const { engine } = useHostState();
  const { personalisation } = useServices();
  /** Presets with at least one favourite. */
  const [favoured, setFavoured] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    void personalisation.favourites().then((all) => {
      setFavoured(new Set(all.flatMap((each) => (each.preset ? [each.preset] : []))));
    });
  }, [personalisation]);
  // Leaving the explorer without keeping a preview goes back to what was playing.
  const leave = useRef(onBack);
  useEffect(() => {
    leave.current = onBack;
  });
  useEffect(() => () => leave.current(), []);

  return (
    <Sheet title="Soundscapes">
      {previewing && (
        <div className={styles.preview} role="group" aria-label="Previewing">
          <p className={styles.description}>
            Previewing. It fades in over a few seconds; keep it, or go back to what was playing.
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.choose} onClick={onKeep}>
              Keep
            </button>
            <button type="button" className={styles.choose} onClick={onBack}>
              Go back
            </button>
          </div>
        </div>
      )}
      {MODE_IDS.map((mode) => {
        const presets = PRESETS.filter((each) => each.mode === mode);
        if (presets.length === 0) return null;
        return (
          <section key={mode} className={styles.mode} aria-label={MODE_COPY[mode].name}>
            <h3 className={styles.heading} data-mode={mode}>
              {MODE_COPY[mode].name}
            </h3>
            <ul className={styles.list}>
              {presets.map((preset) => {
                const playing = engine?.preset === preset.id;
                // A Preset with its own Scenes moves through those (ADR 0018).
                const scenes = (preset.scenes ?? MODE_DEFINITIONS[mode].scenes).map(
                  (scene) => scene.name,
                );
                const name =
                  preset.name === MODE_COPY[mode].name ? MODE_COPY[mode].tagline : preset.name;
                return (
                  <li key={preset.id} className={styles.preset}>
                    <span
                      className={styles.swatch}
                      style={{ background: swatch(preset) }}
                      aria-hidden="true"
                    >
                      {/* A designed Soundscape's own icon (ADR 0024). */}
                      {preset.icon && <SoundscapeIcon icon={preset.icon} className={styles.icon} />}
                    </span>
                    <div className={styles.text}>
                      <p className={styles.name}>
                        {name}
                        {playing && (
                          <span className={styles.now}>
                            {previewing === preset.id ? ' · Previewing' : ' · Playing'}
                          </span>
                        )}
                        {favoured.has(preset.id) && (
                          <span className={styles.now}> · In favourites</span>
                        )}
                      </p>
                      <p className={styles.description}>
                        {PRESET_COPY[preset.id] ??
                          preset.description ??
                          MODE_COPY[mode].description}
                      </p>
                      {scenes.length > 0 && (
                        <p className={styles.scenes}>Moves through {scenes.join(', ')}.</p>
                      )}
                    </div>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.choose}
                        aria-label={`Play ${MODE_COPY[mode].name}: ${name}`}
                        aria-current={playing ? 'true' : undefined}
                        onClick={() => onSelect(preset)}
                      >
                        {playing ? 'Playing' : 'Play'}
                      </button>
                      {!playing && engine?.playing && previewing !== preset.id && (
                        <button
                          type="button"
                          className={styles.choose}
                          aria-label={`Preview ${MODE_COPY[mode].name}: ${name}`}
                          onClick={() => onPreview(preset)}
                        >
                          Preview
                        </button>
                      )}
                      {playing && (
                        <button
                          type="button"
                          className={styles.choose}
                          onClick={() => {
                            onSave();
                            setFavoured((each) => new Set([...each, preset.id]));
                          }}
                        >
                          Save as favourite
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Sheet>
  );
}
