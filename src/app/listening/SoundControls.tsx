/**
 * Intensity, texture, movement and master volume (ticket 03). The three sound controls are the
 * engine's macros: the UI only sets their value, and sound design decides what each moves in
 * every Mode. Volume is loudness alone. Values are remembered per Mode (volume across Modes).
 * A Soundscape that declares a Colour control (Soft Noise) also gets a Colour slider, remembered
 * per Soundscape. Below them, the Nature blender (ADR 0021), the same in every Mode.
 */
import type { ModeId } from '../../engine/index.ts';
import { Slider } from '../components/Slider.tsx';
import { colourControlFor, colourOf, toParameter } from './colour.ts';
import { NatureBlender } from './NatureBlender.tsx';
import { SleepControls } from './SleepControls.tsx';
import { useHostState, useServices } from '../services.ts';
import styles from './SoundControls.module.css';
import {
  LISTENING_MACROS,
  rememberedMacros,
  rememberMacro,
  type ListeningMacro,
} from './sound-memory.ts';

const CONTROL_COPY: Readonly<Record<ListeningMacro, { label: string; ends: [string, string] }>> = {
  intensity: { label: 'Intensity', ends: ['Recessive', 'Present'] },
  texture: { label: 'Texture', ends: ['Smooth', 'Grainy'] },
  movement: { label: 'Movement', ends: ['Still', 'Evolving'] },
};

interface SoundControlsProps {
  readonly mode: ModeId;
  readonly id?: string;
}

export function SoundControls({ mode, id }: SoundControlsProps) {
  const { audio, personalisation, settings } = useServices();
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

  const presetId = engine?.preset ?? null;
  const colour = colourControlFor(presetId);

  function setColour(value: number) {
    if (!colour || !presetId) return;
    audio.setParameter(colour.parameter, toParameter(colour, value));
    const saved = settings.load();
    settings.save({ ...saved, colours: { ...saved.colours, [presetId]: value } });
  }

  function setVolume(value: number) {
    audio.setVolume(value);
    settings.save({ ...settings.load(), volume: value });
  }

  return (
    <section id={id} className={styles.panel} aria-label="Sound">
      {LISTENING_MACROS.map((macro) => (
        <Slider
          key={macro}
          label={CONTROL_COPY[macro].label}
          ends={CONTROL_COPY[macro].ends}
          value={engine?.macros[macro] ?? remembered[macro]}
          onChange={(value) => setMacro(macro, value)}
        />
      ))}
      {colour && presetId && (
        <Slider
          label="Colour"
          ends={['Dark', 'Bright']}
          value={colourOf(engine, colour, presetId, settings)}
          onChange={setColour}
        />
      )}
      <Slider label="Volume" value={volume} onChange={setVolume} />
      <NatureBlender />
      {/* In every Mode, a timer two taps from the main view (Sleep has its own on the view). */}
      {mode !== 'sleep' && <SleepControls label="Timer" />}
    </section>
  );
}
