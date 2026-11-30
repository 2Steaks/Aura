/**
 * Sound design (ticket 10): the deeper controls, kept off the Listening view. On a wide screen
 * a panel beside it (its open state remembered), on a phone a sheet in sections.
 *
 * Everything shown comes from the engine's snapshot. The six macros sit at the top (the three
 * from the Listening view move here too, from the same snapshot); below them each Layer's
 * level, mute and Parameters within the ranges the engine reports, precise and with units.
 * Anything the listener set is an override the engine keeps against its Scenes; it is marked,
 * and "Return to Mode defaults" hands all of it back to the design.
 */
import { useState } from 'react';
import {
  LAYER_IDS,
  LAYER_LEVEL,
  MACRO_IDS,
  PARAMETERS,
  type LayerId,
  type MacroId,
} from '../../engine/index.ts';
import { Slider } from '../components/Slider.tsx';
import { Switch } from '../components/Switch.tsx';
import {
  DESIGNED_MACRO,
  forgetBeat,
  soundscapeOf,
  rememberedMacros,
  rememberMacro,
} from '../listening/sound-memory.ts';
import { Sheet } from '../overlays/Sheet.tsx';
import { useHostState, useServices, useUiSettings } from '../services.ts';
import { formatValue, levelDb } from './format.ts';
import styles from './AdvancedSheet.module.css';

const LAYER_NAMES: Readonly<Record<LayerId, string>> = {
  'atmospheric-foundation': 'Atmosphere',
  'harmonic-pad': 'Harmonic pads',
  'deep-drone': 'Deep drone and sub-bass',
  'organic-noise': 'Organic noise',
  'environmental-texture': 'Environmental texture',
  pulse: 'Beat',
};

const PARAMETER_NAMES: Readonly<Record<string, string>> = {
  brightness: 'Brightness',
  movement: 'Movement',
  width: 'Stereo width',
  sub: 'Sub-bass',
  fifth: 'Fifth',
  style: 'Style',
  tempo: 'Tempo',
  'reverb-send': 'Reverb',
  'delay-send': 'Echo',
};

const MACRO_NAMES: Readonly<Record<MacroId, string>> = {
  intensity: 'Intensity',
  texture: 'Texture',
  movement: 'Movement',
  brightness: 'Brightness',
  density: 'Density',
  space: 'Space',
};

const percent = (value: number) => `${Math.round(value * 100)}%`;

export function AdvancedSheet() {
  const { audio, settings } = useServices();
  const live = useUiSettings();
  const { engine } = useHostState();
  /** Each muted Layer's level before muting, to come back to. */
  const [beforeMute, setBeforeMute] = useState<Partial<Record<LayerId, number>>>({});
  const mode = engine?.mode ?? live.mode;
  const macros = engine?.macros ?? rememberedMacros(live, mode);
  const overrides = engine?.overrides ?? { layerLevels: {}, parameters: {} };
  const changedMacros = MACRO_IDS.filter((id) => macros[id] !== DESIGNED_MACRO);
  const changed =
    changedMacros.length +
      Object.keys(overrides.layerLevels).length +
      Object.keys(overrides.parameters).length >
    0;

  function setMacro(id: MacroId, value: number) {
    audio.setMacro(id, value);
    rememberMacro(settings, mode, id, value);
  }

  function returnToDefaults() {
    audio.resetOverrides();
    for (const id of MACRO_IDS) setMacro(id, DESIGNED_MACRO);
    // The beat controls set the Pulse as overrides: back to the design's beat too.
    forgetBeat(settings, soundscapeOf(engine, mode));
    setBeforeMute({});
  }

  return (
    <Sheet title="Sound design">
      {!engine && (
        <p className={styles.note}>
          Play something to hear these as you change them. The Mode you're in keeps them.
        </p>
      )}
      <section className={styles.group} aria-labelledby="advanced-character">
        <h3 id="advanced-character" className={styles.heading}>
          Character
        </h3>
        {MACRO_IDS.map((id) => (
          <Slider
            key={id}
            stacked
            label={MACRO_NAMES[id]}
            value={macros[id]}
            format={percent}
            changed={macros[id] !== DESIGNED_MACRO}
            onChange={(value) => setMacro(id, value)}
          />
        ))}
      </section>

      {LAYER_IDS.map((layer) => {
        const level = engine?.layerLevels[layer] ?? LAYER_LEVEL.default;
        const muted = level === 0 && layer in overrides.layerLevels;
        const headingId = `advanced-${layer}`;
        return (
          <section key={layer} className={styles.group} aria-labelledby={headingId}>
            <h3 id={headingId} className={styles.heading}>
              {LAYER_NAMES[layer]}
            </h3>
            <Switch
              label={`Mute ${LAYER_NAMES[layer]}`}
              checked={muted}
              onChange={(mute) => {
                if (mute) {
                  setBeforeMute((each) => ({ ...each, [layer]: level }));
                  audio.setLayerLevel(layer, 0);
                } else {
                  audio.setLayerLevel(layer, beforeMute[layer] ?? LAYER_LEVEL.default);
                }
              }}
            />
            <Slider
              stacked
              label="Level"
              name={`${LAYER_NAMES[layer]} level`}
              value={level}
              format={levelDb}
              changed={layer in overrides.layerLevels}
              onChange={(value) => audio.setLayerLevel(layer, value)}
            />
            {PARAMETERS.filter((target) => target.layer === layer).map((target) => {
              const value = engine?.parameters[target.id] ?? target.definition.default;
              const { min, max, unit } = target.definition;
              const name = PARAMETER_NAMES[target.name] ?? target.name;
              return (
                <Slider
                  key={target.id}
                  stacked
                  label={name}
                  name={`${LAYER_NAMES[layer]} ${name.toLowerCase()}`}
                  value={(value - min) / (max - min)}
                  format={(position) => formatValue(min + position * (max - min), unit)}
                  changed={target.id in overrides.parameters}
                  onChange={(position) =>
                    audio.setParameter(target.id, min + position * (max - min))
                  }
                />
              );
            })}
          </section>
        );
      })}

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.reset}
          disabled={!changed}
          onClick={returnToDefaults}
        >
          Return to Mode defaults
        </button>
        <p className={styles.note}>
          {changed
            ? 'Marked controls differ from how this Mode is designed. The Mode keeps evolving around them.'
            : 'Everything is as this Mode is designed.'}
        </p>
      </div>
    </Sheet>
  );
}
