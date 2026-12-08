/**
 * The playing Soundscape's own controls (ADR 0023), and only those, then volume and the timer,
 * which belong to the app. Intensity, texture and movement are the engine's macros: the UI only
 * sets their value, and sound design decides what each moves in every Mode; remembered per Mode.
 * Colour (Coloured noise) is remembered per Soundscape. The beat (ADR 0019): on or off, its Style,
 * tempo and level, which set the Pulse Layer, remembered per Soundscape. Then the Nature
 * blender, then a aura-studio piece's layers (ADR 0027), one level each, remembered per
 * piece. Volume is loudness alone, the same across Modes.
 */
import { PULSE_STYLES, type ModeId, type PulseStyle } from '../../engine/index.ts';
import { Choice } from '../components/Choice.tsx';
import { Slider } from '../components/Slider.tsx';
import { Switch } from '../components/Switch.tsx';
import type { BeatSetting } from '../settings.ts';
import { colourControlFor, colourOf, depthOf, toParameter } from './colour.ts';
import { ColourField } from './ColourField.tsx';
import type { PadPosition } from '../components/pad-drag.ts';
import { shows } from './controls.ts';
import { NatureBlender } from './NatureBlender.tsx';
import { setPieceLayerLevel } from './piece-layers.ts';
import { SleepControls } from './SleepControls.tsx';
import { useHostState, useCatalogue, useServices, useUiSettings } from '../services.ts';
import styles from './SoundControls.module.css';
import {
  applyBeat,
  LISTENING_MACROS,
  rememberBeat,
  rememberedMacros,
  rememberMacro,
  shownBeat,
  soundscapeOf,
  type ListeningMacro,
} from './sound-memory.ts';

const CONTROL_COPY: Readonly<Record<ListeningMacro, { label: string; ends: [string, string] }>> = {
  intensity: { label: 'Intensity', ends: ['Recessive', 'Present'] },
  texture: { label: 'Texture', ends: ['Smooth', 'Grainy'] },
  movement: { label: 'Movement', ends: ['Still', 'Evolving'] },
};

/** Each Style by how it sounds (no claims: `CLAIM_WORDS`). */
const STYLE_COPY: Readonly<Record<PulseStyle, string>> = {
  heartbeat: 'Heartbeat',
  soft: 'Soft pulse',
  minimal: 'Minimal',
};
const STYLE_OPTIONS = PULSE_STYLES.map((style, index) => ({
  value: index,
  label: STYLE_COPY[style],
}));

interface SoundControlsProps {
  readonly mode: ModeId;
  readonly id?: string;
  /** The Soundscape chosen in the category, for the panel before anything has started. */
  readonly preset?: string | null;
}

export function SoundControls({ mode, id, preset }: SoundControlsProps) {
  const { audio, personalisation, settings } = useServices();
  const catalogue = useCatalogue();
  const { engine } = useHostState();
  const remembered = rememberedMacros(settings.load(), mode);
  const volume = engine?.volume ?? settings.load().volume;

  function setMacro(macro: ListeningMacro, value: number) {
    const from = audio.getState().engine?.macros[macro] ?? remembered[macro];
    audio.setMacro(macro, value);
    rememberMacro(settings, mode, macro, value);
    // A drag during playback is an adjustment personalisation may learn from, once it settles.
    if (audio.getState().engine?.playing) personalisation.noteMacro(mode, macro, from, value);
  }

  // The beat as stored for this Soundscape; the engine has it as overrides, set from these.
  const soundscape = soundscapeOf(engine, mode, catalogue, preset ?? null);
  const soundscapeId = soundscape?.id ?? null;
  const beat = shownBeat(useUiSettings(), soundscapeId, engine);
  function setBeat(change: Partial<BeatSetting>) {
    if (!soundscapeId) return;
    const next = {
      ...shownBeat(settings.load(), soundscapeId, audio.getState().engine),
      ...change,
    };
    applyBeat(audio, next);
    rememberBeat(settings, soundscapeId, next);
  }

  // The chosen Preset answers before the engine exists; the engine's own id once it does.
  const presetId = engine?.preset ?? preset ?? null;
  const piece = engine?.piece;
  const colour = shows(soundscape, 'colour') ? colourControlFor(soundscape) : null;

  function setColour(value: number) {
    if (!colour || !presetId) return;
    audio.setParameter(colour.parameter, toParameter(colour, value));
    const saved = settings.load();
    settings.save({ ...saved, colours: { ...saved.colours, [presetId]: value } });
  }

  /** Coloured noise's Colour field: both axes to the engine; remembered when it settles. */
  function moveField({ x, y }: PadPosition) {
    if (!colour?.depth) return;
    audio.setParameter(colour.parameter, toParameter(colour, x));
    audio.setParameter(colour.depth.parameter, toParameter(colour.depth, y));
  }
  function setField(position: PadPosition) {
    if (!colour?.depth || !presetId) return;
    moveField(position);
    const saved = settings.load();
    settings.save({
      ...saved,
      colours: { ...saved.colours, [presetId]: position.x },
      depths: { ...saved.depths, [presetId]: position.y },
    });
  }

  function setVolume(value: number) {
    audio.setVolume(value);
    settings.save({ ...settings.load(), volume: value });
  }

  return (
    <section id={id} className={styles.panel} aria-label="Sound">
      {LISTENING_MACROS.filter((macro) => shows(soundscape, macro)).map((macro) => (
        <Slider
          key={macro}
          label={CONTROL_COPY[macro].label}
          ends={CONTROL_COPY[macro].ends}
          value={engine?.macros[macro] ?? remembered[macro]}
          onChange={(value) => setMacro(macro, value)}
        />
      ))}
      {colour?.depth && presetId && (
        <ColourField
          x={colourOf(engine, colour, presetId, settings)}
          y={depthOf(engine, colour.depth, presetId, settings)}
          onMove={moveField}
          onChange={setField}
        />
      )}
      {colour && !colour.depth && presetId && (
        <Slider
          label="Colour"
          ends={['Dark', 'Bright']}
          value={colourOf(engine, colour, presetId, settings)}
          onChange={setColour}
        />
      )}
      <Slider label="Volume" value={volume} onChange={setVolume} />
      {shows(soundscape, 'beat') && (
        <Switch label="Beat" checked={beat.on} onChange={(on) => setBeat({ on })} />
      )}
      {shows(soundscape, 'beat') && beat.on && (
        <>
          <Choice
            label="Beat style"
            options={STYLE_OPTIONS}
            value={beat.style}
            onChange={(style) => setBeat({ style })}
          />
          <Slider
            label="Tempo"
            ends={['Slower', 'Faster']}
            value={beat.tempo}
            onChange={(tempo) => setBeat({ tempo })}
          />
          <Slider
            label="Beat level"
            ends={['Faint', 'Clear']}
            value={beat.level}
            onChange={(level) => setBeat({ level })}
          />
        </>
      )}
      {shows(soundscape, 'nature') && <NatureBlender />}
      {piece?.id && (
        <div className={styles.layers} role="group" aria-label="Layers">
          {piece.layers
            .filter((layer) => layer.unsupported === null)
            .map((layer) => (
              <Slider
                key={layer.id}
                label={layer.label}
                ends={['Off', 'Full']}
                value={layer.muted ? 0 : layer.level}
                onChange={(level) =>
                  setPieceLayerLevel(audio, settings, piece.id as string, layer.id, level)
                }
              />
            ))}
        </div>
      )}
      {/* In every Mode, a timer two taps from the main view (Sleep has its own on the view). */}
      {mode !== 'sleep' && <SleepControls label="Timer" />}
    </section>
  );
}
