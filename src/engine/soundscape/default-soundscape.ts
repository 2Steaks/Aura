/**
 * The neutral default Soundscape: the reference the four Modes (handoff 3) are designed
 * against, and what the engine plays when no Mode has its own soundscape.
 *
 * Neutral means no strong character in any direction: a warm, open, unresolved harmony
 * (no third, so neither bright major nor sad minor), mid-dark spectrum, slow movement and a
 * medium-sized space. Its harmonic and modulation values are the foundation harmonic pad's
 * own (ticket 06), so loading it changes nothing that was already listened to.
 */
import type { SoundscapeInput } from './soundscape.ts';

export const NEUTRAL_SOUNDSCAPE = {
  id: 'neutral',
  harmony: {
    // G2, A2, B♭2, C3: grounded without reaching into sub-bass. Equal-tempered, so every
    // Layer can share the key.
    rootsHz: [98, 110, 116.54, 130.81],
    // Root, major second, fourth, fifth and major sixth (just): pentatonic-like roots for
    // progressions that never land on a tense interval.
    pitchSet: [1, 9 / 8, 4 / 3, 3 / 2, 5 / 3],
    chordShapes: [
      {
        // An open voicing with no third: root, fifth, octave, ninth, twelfth, double octave.
        // The root is held back against the octave and fifth so the low end stays round,
        // and the upper tones taper so the chord stays soft.
        weight: 1,
        tones: [
          { ratio: 1, weight: 0.65 },
          { ratio: 3 / 2, weight: 0.6 },
          { ratio: 2, weight: 0.7 },
          { ratio: 9 / 4, weight: 0.22 },
          { ratio: 3, weight: 0.42 },
          { ratio: 4, weight: 0.24 },
        ],
      },
    ],
    voicingHz: { min: 80, max: 640 },
    chordChangeSeconds: { min: 45, max: 120 },
  },
  frequency: { lowCutHz: 30, highCutHz: 6000, tiltDbPerOctave: -1.5 },
  modulation: { rateScale: 1, depthScale: 1, stereoWidth: 1 },
  texture: {
    noiseColours: { pink: 0.5, brown: 0.3, air: 0.2 },
    events: { glint: 0.4, grain: 0.3, resonance: 0.3 },
    eventsPerMinute: { min: 2, max: 6 },
  },
  variation: {
    brightness: { min: 0.3, max: 0.65, maxChangePerMinute: 0.1 },
    density: { min: 0.45, max: 0.85, maxChangePerMinute: 0.1 },
    swellDb: { min: -3, max: 1.5, maxChangePerMinute: 1.5 },
  },
  layers: {
    levels: { 'harmonic-pad': 1 },
    parameters: {
      'harmonic-pad.brightness': 0.5,
      'harmonic-pad.movement': 0.6,
      'harmonic-pad.reverb-send': 0.85,
      'harmonic-pad.delay-send': 0.45,
      // Texture events sit far back in the room: mostly reverb, a little delay.
      'environmental-texture.reverb-send': 0.95,
      'environmental-texture.delay-send': 0.5,
    },
  },
  // Macro reach: audible across the travel, never out of character. Intensity drops further
  // than it rises (the mix already sits near its loudness target); space can almost dry the
  // room but only adds a little; texture tilts the noise against the tones; movement stills
  // every drift at 0 (the pairs keep beating) and deepens them by half at 1.
  macros: {
    intensityDb: { min: -6, max: 3 },
    brightness: { min: -0.3, max: 0.3 },
    movement: { min: 0, max: 1.5 },
    density: { min: -0.35, max: 0.35 },
    eventRate: { min: 0.25, max: 2 },
    spaceDb: { min: -12, max: 4 },
    textureDb: { min: -6, max: 6 },
  },
  // A full preference bias moves a macro a quarter of its travel: clearly heard, never far.
  personalisation: {
    textures: ['pink', 'brown', 'air', 'glint', 'grain', 'resonance'],
    maxShift: {
      intensity: { less: 0.25, more: 0.25 },
      movement: { less: 0.25, more: 0.25 },
      brightness: { less: 0.25, more: 0.25 },
      density: { less: 0.25, more: 0.25 },
    },
  },
  // The master trim is set on this Soundscape: no trim of its own.
  output: { gainDb: 0 },
  space: {
    reverbSeconds: 4.5,
    reverbDampingHz: 4500,
    preDelaySeconds: 0.03,
    delaySeconds: 0.83,
    delayFeedback: 0.3,
  },
} as const satisfies SoundscapeInput;
