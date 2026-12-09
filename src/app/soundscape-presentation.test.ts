/**
 * The catalogue presents a category (architecture review): the Soundscape chosen there, the
 * Scene it is playing, and the controls it shows, decided once instead of re-derived by the
 * view and the lock screen.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS, type EngineSnapshot } from '../engine/index.ts';
import { createSoundscapeCatalogue } from './soundscape-catalogue.ts';

const catalogue = createSoundscapeCatalogue(PRESETS);
const COLOURED_NOISE = PRESETS.find((each) => each.id === 'deep-focus.soft-noise');
const FLAGSHIP = PRESETS.find((each) => each.id === 'deep-focus.flagship');
if (!COLOURED_NOISE || !FLAGSHIP) throw new Error('The catalogue lost its Focus Soundscapes.');

/** The snapshot fields the presentation reads, without building an engine. */
function snapshot(fields: Partial<EngineSnapshot>): EngineSnapshot {
  return { mode: 'deep-focus', preset: null, playing: false, ...fields } as EngineSnapshot;
}

describe('the chosen Soundscape', () => {
  it('is offered in its own category and nowhere else', () => {
    expect(catalogue.chosen('deep-focus', COLOURED_NOISE.id)?.id).toBe(COLOURED_NOISE.id);
    expect(catalogue.chosen('relax', COLOURED_NOISE.id)).toBeNull();
    // A flagship is loadable but not offered, so it is never a choice.
    expect(catalogue.chosen('deep-focus', FLAGSHIP.id)).toBeNull();
    expect(catalogue.chosen('deep-focus', 'deep-focus.unknown')).toBeNull();
  });
});

describe('what a category presents', () => {
  it('shows only the chosen Soundscape, and nothing where none is chosen', () => {
    const none = catalogue.presented(null, 'deep-focus', null);
    expect(none).toMatchObject({ modeName: 'Focus', soundscape: '', preset: null });

    const chosen = catalogue.presented(null, 'deep-focus', COLOURED_NOISE.id);
    expect(chosen.preset?.id).toBe(COLOURED_NOISE.id);
    expect(chosen.soundscape).toBe(COLOURED_NOISE.name);
    expect(chosen.controls).toContain('colour');
    expect(chosen.colour?.parameter).toBe(COLOURED_NOISE.colour?.parameter);
  });

  it('names the Scene while the chosen Soundscape plays it', () => {
    const playing = snapshot({
      preset: COLOURED_NOISE.id,
      playing: true,
      scene: { name: 'A rain-washed room' } as EngineSnapshot['scene'],
    });
    expect(catalogue.presented(playing, 'deep-focus', COLOURED_NOISE.id).soundscape).toBe(
      'A rain-washed room',
    );
  });

  it('keeps the chosen name when another Soundscape is playing', () => {
    const elsewhere = snapshot({ mode: 'relax', preset: 'relax.flagship', playing: true });
    expect(catalogue.presented(elsewhere, 'deep-focus', COLOURED_NOISE.id).soundscape).toBe(
      COLOURED_NOISE.name,
    );
  });

  it('names a flagship by its Mode’s tagline for the lock screen', () => {
    const flagship = snapshot({ preset: FLAGSHIP.id, playing: false });
    expect(catalogue.nowPlaying(flagship, 'deep-focus')).toMatchObject({
      modeName: 'Focus',
      soundscape: 'Steady and deep',
    });
  });
});
