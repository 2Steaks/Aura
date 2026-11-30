/**
 * The four Mode definitions and their flagship Presets (sound design, handoff 3).
 *
 * This is the data the design sheets in docs/modes/ describe. Numbers here are the starting
 * design targets, not measurements; the listening passes in tickets 03-12 refine them. Every
 * value is validated (clamped to the engine-safe bounds) when the engine is created, so a
 * mistake here can make a Mode dull or wrong, never harsh or dangerous.
 *
 * Keep this file data-only. Harmony, code and behaviour live in the engine.
 */
import type { ModeDefinition, ModePreset } from './mode-definition.ts';
import type { ModeId } from './mode.ts';

/** The four definitions, keyed by Mode. */
export const MODE_DEFINITIONS = {
  'deep-focus': {
    id: 'deep-focus',
    name: 'Deep Focus',
    character: 'Stable, deep, restrained; open fifths and fourths over a drone.',
    transitionSeconds: 16,
    // Events that pull attention (birdsong, a roll of thunder, a pop in the fire, a skitter of leaves, a near
    // cricket) sit back.
    natureTrimDb: { birds: -4, thunder: -4, bonfire: -2, leaves: -2, crickets: -2 },
    sceneDwellSeconds: { min: 150, max: 360 },
    sceneRampSeconds: { min: 30, max: 60 },
    maxChangePerMinute: { brightness: 0.04, density: 0.04, swellDb: 0.8 },
    macroDefaults: { intensity: 0.5, movement: 0.5, texture: 0.5 },
    scenes: [
      {
        id: 'deep-pedal',
        name: 'Deep pedal',
        weight: 1,
        overrides: {
          variation: { brightness: { min: 0.18, max: 0.32, maxChangePerMinute: 0.04 } },
          layers: {
            levels: { 'deep-drone': 1, 'atmospheric-foundation': 0.95 },
            parameters: {
              'harmonic-pad.brightness': 0.3,
              'harmonic-pad.movement': 0.25,
              'atmospheric-foundation.brightness': 0.3,
            },
          },
        },
      },
      {
        id: 'open-fifth',
        name: 'Open fifth',
        weight: 0.8,
        overrides: {
          variation: { brightness: { min: 0.24, max: 0.4, maxChangePerMinute: 0.04 } },
          layers: {
            levels: { 'harmonic-pad': 0.95 },
            parameters: { 'harmonic-pad.brightness': 0.44 },
          },
        },
      },
      {
        id: 'slow-swell',
        name: 'Slow swell',
        weight: 0.6,
        overrides: {
          variation: { swellDb: { min: -2, max: 1, maxChangePerMinute: 0.8 } },
          layers: {
            levels: { 'organic-noise': 0.9, 'atmospheric-foundation': 0.95 },
          },
        },
      },
      {
        id: 'far-horizon',
        name: 'Far horizon',
        weight: 0.5,
        overrides: {
          variation: { density: { min: 0.25, max: 0.45, maxChangePerMinute: 0.04 } },
          layers: {
            levels: { 'harmonic-pad': 0.85 },
            parameters: {
              'harmonic-pad.reverb-send': 0.9,
              'harmonic-pad.delay-send': 0.4,
            },
          },
        },
      },
    ],
  },
  creative: {
    id: 'creative',
    name: 'Creative',
    character: 'Expansive, harmonically varied, organic; wider colours and textures.',
    transitionSeconds: 14,
    sceneDwellSeconds: { min: 60, max: 180 },
    sceneRampSeconds: { min: 20, max: 45 },
    maxChangePerMinute: { brightness: 0.12, density: 0.12, swellDb: 1.5 },
    macroDefaults: { intensity: 0.5, movement: 0.5, texture: 0.5 },
    scenes: [
      {
        id: 'open-sky',
        name: 'Open sky',
        weight: 1,
        overrides: {
          layers: {
            parameters: {
              'harmonic-pad.brightness': 0.6,
              'atmospheric-foundation.width': 1,
              'environmental-texture.width': 1,
            },
          },
          texture: { noiseColours: { air: 0.45 } },
        },
      },
      {
        id: 'six-nine',
        name: 'Six-nine',
        weight: 0.85,
        overrides: {
          variation: { brightness: { min: 0.48, max: 0.72, maxChangePerMinute: 0.12 } },
          layers: { parameters: { 'harmonic-pad.brightness': 0.63 } },
        },
      },
      {
        id: 'grain-drift',
        name: 'Grain drift',
        weight: 0.7,
        overrides: {
          texture: {
            events: { glint: 0.4, grain: 0.9, resonance: 0.2 },
            eventsPerMinute: { min: 2, max: 4.5 },
          },
          layers: { levels: { 'organic-noise': 0.95 } },
        },
      },
      {
        id: 'harmonic-seventh',
        name: 'Harmonic seventh',
        weight: 0.6,
        overrides: {
          space: { reverbSeconds: 6.5 },
          layers: { parameters: { 'harmonic-pad.brightness': 0.5 } },
          texture: { noiseColours: { air: 0.25 } },
        },
      },
      {
        id: 'deep-space',
        name: 'Deep space',
        weight: 0.55,
        overrides: {
          texture: { eventsPerMinute: { min: 0.8, max: 2.5 } },
          layers: {
            levels: { 'harmonic-pad': 0.95 },
            parameters: {
              'harmonic-pad.reverb-send': 0.92,
              'environmental-texture.reverb-send': 1,
            },
          },
        },
      },
    ],
  },
  relax: {
    id: 'relax',
    name: 'Relax',
    character: 'Warm, soft, spacious; ninths and sixths in the low mids, long tails.',
    transitionSeconds: 18,
    sceneDwellSeconds: { min: 120, max: 300 },
    sceneRampSeconds: { min: 30, max: 60 },
    maxChangePerMinute: { brightness: 0.06, density: 0.06, swellDb: 1 },
    macroDefaults: { intensity: 0.5, movement: 0.5, texture: 0.5 },
    scenes: [
      {
        id: 'warm-ninth',
        name: 'Warm ninth',
        weight: 1,
        overrides: {
          layers: {
            parameters: {
              'harmonic-pad.brightness': 0.4,
              'atmospheric-foundation.brightness': 0.45,
            },
          },
        },
      },
      {
        id: 'major-sixth',
        name: 'Major sixth',
        weight: 0.8,
        overrides: {
          variation: { brightness: { min: 0.34, max: 0.55, maxChangePerMinute: 0.06 } },
          layers: { parameters: { 'harmonic-pad.brightness': 0.48 } },
        },
      },
      {
        id: 'soft-breath',
        name: 'Soft breath',
        weight: 0.65,
        overrides: {
          variation: { swellDb: { min: -2, max: 1.5, maxChangePerMinute: 1 } },
          layers: {
            levels: { 'organic-noise': 0.9, 'atmospheric-foundation': 0.95 },
          },
        },
      },
      {
        id: 'long-room',
        name: 'Long room',
        weight: 0.55,
        overrides: {
          space: { reverbSeconds: 8 },
          layers: {
            levels: { 'harmonic-pad': 0.95 },
            parameters: {
              'harmonic-pad.reverb-send': 0.95,
              'environmental-texture.reverb-send': 1,
            },
          },
        },
      },
    ],
  },
  sleep: {
    id: 'sleep',
    name: 'Sleep',
    character: 'Minimal, deep, low; a low pedal and a soft noise bed, slowly darkening.',
    transitionSeconds: 20,
    // docs/modes/sleep.md: "Sleep defaults to a 20 s fade-out when stop is pressed."
    stopFadeSeconds: 20,
    // Nothing that could wake: birdsong and thunder well back, the fire's pops, the leaves and
    // the crickets softer.
    natureTrimDb: { birds: -6, thunder: -6, bonfire: -3, leaves: -3, crickets: -3 },
    sceneDwellSeconds: { min: 240, max: 600 },
    sceneRampSeconds: { min: 45, max: 90 },
    maxChangePerMinute: { brightness: 0.03, density: 0.03, swellDb: 0.5 },
    macroDefaults: { intensity: 0.5, movement: 0.5, texture: 0.5 },
    sessionCurve: {
      seconds: 5400,
      highCutHz: 2200,
      brightnessDelta: -0.08,
      rateScale: 0.8,
      depthScale: 0.8,
    },
    scenes: [
      {
        id: 'low-pedal',
        name: 'Low pedal',
        weight: 1,
        overrides: {
          variation: { brightness: { min: 0.12, max: 0.26, maxChangePerMinute: 0.03 } },
          layers: {
            levels: { 'harmonic-pad': 0.7 },
            parameters: { 'harmonic-pad.brightness': 0.2 },
          },
        },
      },
      {
        id: 'soft-octave',
        name: 'Soft octave',
        weight: 0.75,
        overrides: {
          variation: { brightness: { min: 0.16, max: 0.3, maxChangePerMinute: 0.03 } },
          layers: {
            levels: { 'harmonic-pad': 0.8, 'atmospheric-foundation': 0.9 },
            parameters: { 'harmonic-pad.brightness': 0.24 },
          },
        },
      },
      {
        id: 'night-air',
        name: 'Night air',
        weight: 0.6,
        overrides: {
          variation: { brightness: { min: 0.12, max: 0.22, maxChangePerMinute: 0.03 } },
          layers: {
            levels: { 'organic-noise': 0.9, 'harmonic-pad': 0.65 },
          },
        },
      },
      {
        id: 'low-tide',
        name: 'Low tide',
        weight: 0.55,
        overrides: {
          variation: { brightness: { min: 0.14, max: 0.28, maxChangePerMinute: 0.03 } },
          layers: {
            levels: { 'harmonic-pad': 0.72, 'organic-noise': 0.84 },
            parameters: { 'harmonic-pad.brightness': 0.28 },
          },
        },
      },
    ],
  },
} as const satisfies Record<ModeId, ModeDefinition>;

/** The flagship Preset of each Mode: what the app plays when the Mode is selected. */
export const FLAGSHIP_PRESETS = [
  {
    id: 'deep-focus.flagship',
    mode: 'deep-focus',
    name: 'Deep Focus',
    soundscape: {
      id: 'deep-focus.flagship',
      harmony: {
        // E2-A2. The drone sounds an octave below the shared root, so these put it at
        // 41-55 Hz: deep, but pitch rather than inaudible pressure. Lower roots were tried
        // first and measured 45% sub-bass with almost no low-mid.
        rootsHz: [82.41, 87.31, 98, 110],
        pitchSet: [1, 9 / 8, 4 / 3, 3 / 2],
        chordShapes: [
          {
            weight: 0.6,
            tones: [
              { ratio: 1, weight: 0.8 },
              { ratio: 3 / 2, weight: 0.7 },
              { ratio: 2, weight: 0.55 },
              { ratio: 3, weight: 0.3 },
            ],
          },
          {
            weight: 0.3,
            tones: [
              { ratio: 1, weight: 0.7 },
              { ratio: 4 / 3, weight: 0.6 },
              { ratio: 2, weight: 0.6 },
              { ratio: 8 / 3, weight: 0.25 },
            ],
          },
          {
            weight: 0.1,
            tones: [
              { ratio: 1, weight: 0.75 },
              { ratio: 9 / 8, weight: 0.3 },
              { ratio: 3 / 2, weight: 0.6 },
              { ratio: 2, weight: 0.5 },
            ],
          },
        ],
        voicingHz: { min: 65, max: 520 },
        chordChangeSeconds: { min: 60, max: 150 },
      },
      frequency: { lowCutHz: 30, highCutHz: 4000, tiltDbPerOctave: -2.5 },
      modulation: { rateScale: 0.62, depthScale: 0.58, stereoWidth: 0.75 },
      texture: {
        noiseColours: { pink: 0.4, brown: 0.6, air: 0 },
        events: { glint: 0, grain: 0, resonance: 0 },
        eventsPerMinute: { min: 0, max: 0 },
      },
      variation: {
        brightness: { min: 0.18, max: 0.4, maxChangePerMinute: 0.04 },
        density: { min: 0.3, max: 0.55, maxChangePerMinute: 0.04 },
        swellDb: { min: -2.5, max: 1, maxChangePerMinute: 0.8 },
      },
      layers: {
        // Levels run through a cubic taper in the engine, so these are close to 1: the
        // per-layer gain staging already sets the balance. Deep Focus leans on the drone and
        // foundation by a few dB, not by muting the pad.
        levels: {
          'atmospheric-foundation': 0.9,
          'harmonic-pad': 0.9,
          'deep-drone': 1,
          'organic-noise': 0.85,
          'environmental-texture': 0.8,
        },
        parameters: {
          // A beat here, when the listener turns one on, is the drum machine's (ADR 0022).
          'pulse.kit': 1,
          'atmospheric-foundation.brightness': 0.46,
          'atmospheric-foundation.movement': 0.35,
          'atmospheric-foundation.width': 0.7,
          'harmonic-pad.brightness': 0.48,
          'harmonic-pad.movement': 0.3,
          'deep-drone.sub': 0.7,
          'deep-drone.fifth': 0.55,
          'deep-drone.brightness': 0.5,
          'deep-drone.movement': 0.35,
          'organic-noise.brightness': 0.5,
          'organic-noise.movement': 0.35,
          'environmental-texture.brightness': 0.5,
          'atmospheric-foundation.reverb-send': 0.75,
          'atmospheric-foundation.delay-send': 0.25,
          'harmonic-pad.reverb-send': 0.85,
          'harmonic-pad.delay-send': 0.35,
          'deep-drone.reverb-send': 0.6,
          'deep-drone.delay-send': 0.15,
          'organic-noise.reverb-send': 0.7,
          'organic-noise.delay-send': 0.3,
          'environmental-texture.reverb-send': 0.9,
          'environmental-texture.delay-send': 0.4,
        },
      },
      // Mode-relative macro reach (docs/modes/deep-focus.md, Macros). Texture: the bed +4 dB and
      // the tonal Layers −1.3 dB at 1 (the sheet's pad −2 / bed +2, within the engine's fixed
      // shares). Brightness and density stay near the top of the design; no events to rate.
      macros: {
        intensityDb: { min: -6, max: 3 },
        brightness: { min: -0.2, max: 0.1 },
        movement: { min: 0.4, max: 1.3 },
        density: { min: -0.2, max: 0.15 },
        eventRate: { min: 1, max: 1 },
        spaceDb: { min: -12, max: 3 },
        textureDb: { min: -6, max: 4 },
      },
      // How far listening history may lean this Mode, in macro units each way (personalisation
      // handoff 4). Deep Focus may get quieter, stiller or darker freely, but only a little
      // brighter or busier: it must stay restrained.
      personalisation: {
        maxShift: {
          intensity: { less: 0.25, more: 0.25 },
          movement: { less: 0.25, more: 0.15 },
          brightness: { less: 0.25, more: 0.15 },
          density: { less: 0.25, more: 0.2 },
        },
      },
      // Levels the Mode at the common −20 LUFS target: the mean over Seeds 1–3 (refinement baseline).
      output: { gainDb: 2.7 },
      space: {
        reverbSeconds: 5.5,
        reverbDampingHz: 3500,
        preDelaySeconds: 0.04,
        delaySeconds: 1.1,
        delayFeedback: 0.18,
      },
    },
  },
  {
    id: 'creative.flagship',
    mode: 'creative',
    name: 'Creative',
    soundscape: {
      id: 'creative.flagship',
      harmony: {
        rootsHz: [82.41, 98, 110, 130.81, 146.83],
        pitchSet: [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 7 / 4, 15 / 8],
        chordShapes: [
          {
            weight: 0.35,
            tones: [
              { ratio: 1, weight: 0.7 },
              { ratio: 5 / 4, weight: 0.55 },
              { ratio: 3 / 2, weight: 0.6 },
              { ratio: 9 / 4, weight: 0.35 },
            ],
          },
          {
            weight: 0.25,
            tones: [
              { ratio: 1, weight: 0.7 },
              { ratio: 3 / 2, weight: 0.55 },
              { ratio: 5 / 3, weight: 0.45 },
              { ratio: 9 / 4, weight: 0.3 },
            ],
          },
          {
            weight: 0.2,
            tones: [
              { ratio: 1, weight: 0.75 },
              { ratio: 9 / 8, weight: 0.35 },
              { ratio: 3 / 2, weight: 0.6 },
              { ratio: 2, weight: 0.55 },
            ],
          },
          {
            weight: 0.2,
            tones: [
              { ratio: 1, weight: 0.7 },
              { ratio: 5 / 4, weight: 0.5 },
              { ratio: 3 / 2, weight: 0.55 },
              { ratio: 7 / 4, weight: 0.3 },
            ],
          },
        ],
        voicingHz: { min: 90, max: 900 },
        chordChangeSeconds: { min: 30, max: 75 },
      },
      frequency: { lowCutHz: 35, highCutHz: 7800, tiltDbPerOctave: -1.2 },
      modulation: { rateScale: 1.25, depthScale: 1.12, stereoWidth: 1 },
      texture: {
        noiseColours: { pink: 0.45, brown: 0.15, air: 0.4 },
        events: { glint: 0.5, grain: 0.7, resonance: 0.35 },
        eventsPerMinute: { min: 1.5, max: 4.5 },
      },
      variation: {
        brightness: { min: 0.42, max: 0.72, maxChangePerMinute: 0.12 },
        density: { min: 0.55, max: 0.85, maxChangePerMinute: 0.12 },
        swellDb: { min: -3, max: 2, maxChangePerMinute: 1.5 },
      },
      layers: {
        levels: {
          'atmospheric-foundation': 0.9,
          'harmonic-pad': 1,
          'deep-drone': 0.8,
          'organic-noise': 0.9,
          'environmental-texture': 0.95,
        },
        parameters: {
          'atmospheric-foundation.brightness': 0.62,
          'atmospheric-foundation.movement': 0.65,
          'atmospheric-foundation.width': 1,
          'harmonic-pad.brightness': 0.62,
          'harmonic-pad.movement': 0.72,
          'deep-drone.sub': 0.5,
          'deep-drone.fifth': 0.55,
          'deep-drone.brightness': 0.5,
          'deep-drone.movement': 0.5,
          'organic-noise.brightness': 0.68,
          'organic-noise.movement': 0.65,
          'environmental-texture.brightness': 0.7,
          'environmental-texture.width': 1,
          'atmospheric-foundation.reverb-send': 0.8,
          'atmospheric-foundation.delay-send': 0.35,
          'harmonic-pad.reverb-send': 0.85,
          'harmonic-pad.delay-send': 0.45,
          'deep-drone.reverb-send': 0.55,
          'deep-drone.delay-send': 0.15,
          'organic-noise.reverb-send': 0.85,
          'organic-noise.delay-send': 0.45,
          'environmental-texture.reverb-send': 0.95,
          'environmental-texture.delay-send': 0.55,
        },
      },
      // Mode-relative macro reach (docs/modes/creative.md, Macros): the widest of any Mode.
      // Movement at 0 is a still chord wash; events never faster than 6/min (×1.33 of 4.5).
      // Texture tops out at +4.5 dB (the sheet asks ~+3 for events/noise): at +6 the glints
      // lifted the centroid 0.6 octave and peaks to −5 dBFS.
      macros: {
        intensityDb: { min: -6, max: 3 },
        brightness: { min: -0.3, max: 0.3 },
        movement: { min: 0.15, max: 1.3 },
        density: { min: -0.35, max: 0.35 },
        eventRate: { min: 0.5, max: 1.33 },
        spaceDb: { min: -12, max: 4 },
        textureDb: { min: -9, max: 4.5 },
      },
      // How far listening history may lean this Mode, in macro units each way (personalisation
      // handoff 4). The widest: Creative is meant to be shaped.
      personalisation: {
        maxShift: {
          intensity: { less: 0.25, more: 0.25 },
          movement: { less: 0.25, more: 0.25 },
          brightness: { less: 0.25, more: 0.25 },
          density: { less: 0.25, more: 0.3 },
        },
      },
      // Levels the Mode at the common −20 LUFS target: the mean over Seeds 1–3 (refinement baseline).
      output: { gainDb: 3.0 },
      space: {
        reverbSeconds: 6,
        reverbDampingHz: 5500,
        preDelaySeconds: 0.05,
        delaySeconds: 0.77,
        delayFeedback: 0.35,
      },
    },
  },
  {
    id: 'relax.flagship',
    mode: 'relax',
    name: 'Relax',
    soundscape: {
      id: 'relax.flagship',
      harmony: {
        rootsHz: [73.42, 82.41, 87.31, 98, 110],
        pitchSet: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3],
        chordShapes: [
          {
            weight: 0.4,
            tones: [
              { ratio: 1, weight: 0.75 },
              { ratio: 5 / 4, weight: 0.55 },
              { ratio: 3 / 2, weight: 0.6 },
              { ratio: 9 / 4, weight: 0.3 },
            ],
          },
          {
            weight: 0.35,
            tones: [
              { ratio: 1, weight: 0.75 },
              { ratio: 5 / 4, weight: 0.55 },
              { ratio: 3 / 2, weight: 0.55 },
              { ratio: 5 / 3, weight: 0.4 },
            ],
          },
          {
            weight: 0.25,
            tones: [
              { ratio: 1, weight: 0.8 },
              { ratio: 3 / 2, weight: 0.6 },
              { ratio: 2, weight: 0.5 },
              { ratio: 9 / 4, weight: 0.25 },
            ],
          },
        ],
        voicingHz: { min: 65, max: 700 },
        chordChangeSeconds: { min: 50, max: 120 },
      },
      frequency: { lowCutHz: 35, highCutHz: 5200, tiltDbPerOctave: -2 },
      modulation: { rateScale: 0.72, depthScale: 0.82, stereoWidth: 0.95 },
      texture: {
        noiseColours: { pink: 0.4, brown: 0.25, air: 0.35 },
        events: { glint: 0.25, grain: 0.5, resonance: 0.15 },
        eventsPerMinute: { min: 0.8, max: 2.5 },
      },
      variation: {
        brightness: { min: 0.28, max: 0.55, maxChangePerMinute: 0.06 },
        density: { min: 0.4, max: 0.65, maxChangePerMinute: 0.06 },
        swellDb: { min: -3, max: 1.5, maxChangePerMinute: 1 },
      },
      layers: {
        levels: {
          'atmospheric-foundation': 0.95,
          'harmonic-pad': 1,
          'deep-drone': 0.9,
          'organic-noise': 0.85,
          'environmental-texture': 0.85,
        },
        parameters: {
          'atmospheric-foundation.brightness': 0.42,
          'atmospheric-foundation.movement': 0.5,
          'atmospheric-foundation.width': 0.95,
          'harmonic-pad.brightness': 0.42,
          'harmonic-pad.movement': 0.48,
          'deep-drone.sub': 0.55,
          'deep-drone.fifth': 0.5,
          'deep-drone.brightness': 0.5,
          'deep-drone.movement': 0.45,
          'organic-noise.brightness': 0.45,
          'organic-noise.movement': 0.5,
          'environmental-texture.brightness': 0.55,
          'environmental-texture.width': 0.9,
          'atmospheric-foundation.reverb-send': 0.8,
          'atmospheric-foundation.delay-send': 0.3,
          'harmonic-pad.reverb-send': 0.9,
          'harmonic-pad.delay-send': 0.4,
          'deep-drone.reverb-send': 0.7,
          'deep-drone.delay-send': 0.2,
          'organic-noise.reverb-send': 0.8,
          'organic-noise.delay-send': 0.35,
          'environmental-texture.reverb-send': 0.95,
          'environmental-texture.delay-send': 0.45,
        },
      },
      // Mode-relative macro reach (docs/modes/relax.md, Macros): body rather than brightness;
      // texture at 1 puts the bed +5 dB and the pad −1.7 dB; events never above 3/min (×1.2 of
      // 2.5); at 0 almost pure pad and foundation.
      macros: {
        intensityDb: { min: -6, max: 3 },
        brightness: { min: -0.25, max: 0.1 },
        movement: { min: 0.25, max: 1.3 },
        density: { min: -0.25, max: 0.15 },
        eventRate: { min: 0.5, max: 1.2 },
        spaceDb: { min: -12, max: 4 },
        textureDb: { min: -9, max: 5 },
      },
      // How far listening history may lean this Mode, in macro units each way (personalisation
      // handoff 4). Body rather than brightness: brightening is held back.
      personalisation: {
        maxShift: {
          intensity: { less: 0.25, more: 0.25 },
          movement: { less: 0.25, more: 0.25 },
          brightness: { less: 0.25, more: 0.15 },
          density: { less: 0.25, more: 0.25 },
        },
      },
      // Levels the Mode at the common −20 LUFS target (measured; see mode-measurements.md).
      output: { gainDb: 2.4 },
      space: {
        reverbSeconds: 7.5,
        reverbDampingHz: 4000,
        preDelaySeconds: 0.06,
        delaySeconds: 0.95,
        delayFeedback: 0.25,
      },
    },
  },
  {
    id: 'sleep.flagship',
    mode: 'sleep',
    name: 'Sleep',
    soundscape: {
      id: 'sleep.flagship',
      harmony: {
        // C2-F2. The drone is an octave below (32.7-43.7 Hz): very low, but still pitch on
        // headphones and with harmonics for small speakers.
        rootsHz: [65.41, 73.42, 82.41, 87.31],
        pitchSet: [1, 3 / 2],
        chordShapes: [
          {
            weight: 0.7,
            tones: [
              { ratio: 1, weight: 0.85 },
              { ratio: 3 / 2, weight: 0.6 },
              { ratio: 2, weight: 0.5 },
              { ratio: 3, weight: 0.2 },
            ],
          },
          {
            weight: 0.3,
            tones: [
              { ratio: 1, weight: 0.85 },
              { ratio: 3 / 2, weight: 0.55 },
              { ratio: 2, weight: 0.45 },
            ],
          },
        ],
        voicingHz: { min: 45, max: 350 },
        chordChangeSeconds: { min: 90, max: 180 },
      },
      frequency: { lowCutHz: 27, highCutHz: 3200, tiltDbPerOctave: -3 },
      modulation: { rateScale: 0.4, depthScale: 0.35, stereoWidth: 0.55 },
      texture: {
        noiseColours: { pink: 0.25, brown: 0.7, air: 0.05 },
        events: { glint: 0, grain: 0, resonance: 0 },
        eventsPerMinute: { min: 0, max: 0 },
      },
      variation: {
        brightness: { min: 0.12, max: 0.3, maxChangePerMinute: 0.03 },
        density: { min: 0.2, max: 0.4, maxChangePerMinute: 0.03 },
        swellDb: { min: -2, max: 0.8, maxChangePerMinute: 0.5 },
      },
      layers: {
        levels: {
          'atmospheric-foundation': 0.85,
          'harmonic-pad': 0.75,
          'deep-drone': 1,
          // Under the drone (the design's second presence), ~1.5 dB below it soloed: at 0.95 the
          // brown-heavy bed measured louder than the drone (2026-11-28).
          'organic-noise': 0.87,
          'environmental-texture': 0.5,
        },
        parameters: {
          'atmospheric-foundation.brightness': 0.34,
          'atmospheric-foundation.movement': 0.3,
          'atmospheric-foundation.width': 0.55,
          'harmonic-pad.brightness': 0.3,
          'harmonic-pad.movement': 0.15,
          'deep-drone.sub': 0.4,
          'deep-drone.fifth': 0.4,
          'deep-drone.brightness': 0.42,
          'deep-drone.movement': 0.3,
          'organic-noise.brightness': 0.35,
          'organic-noise.movement': 0.3,
          'environmental-texture.brightness': 0.4,
          'environmental-texture.width': 0.5,
          'atmospheric-foundation.reverb-send': 0.65,
          'atmospheric-foundation.delay-send': 0.2,
          'harmonic-pad.reverb-send': 0.9,
          'harmonic-pad.delay-send': 0.25,
          'deep-drone.reverb-send': 0.7,
          'deep-drone.delay-send': 0.15,
          'organic-noise.reverb-send': 0.6,
          'organic-noise.delay-send': 0.2,
          'environmental-texture.reverb-send': 0.8,
          'environmental-texture.delay-send': 0.25,
        },
      },
      // Mode-relative macro reach (docs/modes/sleep.md, Macros): the narrowest of any Mode.
      // Brightness can barely rise; movement stays the calmest even at 1; texture at 1 puts the
      // bed +2.5 dB and the tonal Layers −0.8 dB; at 0 drone and foundation dominate.
      macros: {
        intensityDb: { min: -6, max: 2 },
        brightness: { min: -0.2, max: 0.05 },
        movement: { min: 0.25, max: 1.2 },
        density: { min: -0.2, max: 0.1 },
        eventRate: { min: 1, max: 1 },
        spaceDb: { min: -12, max: 2 },
        textureDb: { min: -9, max: 2.5 },
      },
      // How far listening history may lean this Mode, in macro units each way (personalisation
      // handoff 4). The narrowest, and nearly one-way: Sleep may get quieter, stiller, darker or
      // sparser, but barely louder, livelier, brighter or busier.
      personalisation: {
        maxShift: {
          intensity: { less: 0.25, more: 0.1 },
          movement: { less: 0.25, more: 0.05 },
          brightness: { less: 0.2, more: 0.05 },
          density: { less: 0.2, more: 0.1 },
        },
      },
      // Levels the Mode 2 LU under the common target (modes/loudness.ts): 4.8 dB measured to reach
      // −20 LUFS (mode-measurements.md), less 2 dB, as the brief asks Sleep to sit quieter.
      output: { gainDb: 2.8 },
      space: {
        reverbSeconds: 8,
        reverbDampingHz: 2500,
        preDelaySeconds: 0.07,
        delaySeconds: 1.3,
        delayFeedback: 0.15,
      },
    },
  },
] as const satisfies readonly ModePreset[];

/** The flagship Preset of a Mode. */
export function flagshipPreset(mode: ModeId): ModePreset {
  const preset = FLAGSHIP_PRESETS.find((each) => each.mode === mode);
  if (!preset) throw new Error(`No flagship Preset for Mode ${mode}.`);
  return preset;
}

/** A Preset by id, or null. */
export function presetById(id: string): ModePreset | null {
  return PRESETS.find((each) => each.id === id) ?? null;
}

/**
 * The four flagship Soundscapes keyed by Mode, ready for `createEngine({ soundscapes })` when
 * an engine only needs the default Preset per Mode.
 */
export const FLAGSHIP_SOUNDSCAPES: Readonly<Partial<Record<ModeId, ModePreset['soundscape']>>> =
  Object.fromEntries(FLAGSHIP_PRESETS.map(({ mode, soundscape }) => [mode, soundscape]));

/**
 * Soft Noise (Deep Focus): a coloured-noise bed, balanced between dark and bright, and nothing
 * else: no drone, no chords, no texture events. The noise is the sound, and it moves only in
 * colour and in slow swells, like weather a long way off. (A faint drone under it was tried
 * first; the owner's listening, 2026-11-29: the noise great, the undertone removed.) Design:
 * docs/modes/deep-focus.md, "Soft Noise".
 *
 * Colour is the noise Layer's two wide bands (brown "wind" around 320 Hz, pink "rain" around
 * 900 Hz, each about two octaves wide) and its brightness, which slides both up or down an
 * octave; the middle of that slide is the design centre. The bands' own gusts are held back
 * (a low modulation depth), so it reads as a steady bed rather than weather. Its own Scenes
 * drift the colour a little either side of the middle; the Mode's would bring the chords
 * back (ADR 0018).
 */
/**
 * Soft Noise's own presence ceiling (share of energy in 2–5 kHz) at the bright end of its Colour
 * control, in place of Deep Focus's 3%: the owner listened at 0.75 and chose it. Its defaults
 * still meet the Mode's limit.
 */
export const SOFT_NOISE_MAX_PRESENCE = 0.05;

const SOFT_NOISE = {
  id: 'deep-focus.soft-noise',
  mode: 'deep-focus',
  name: 'Soft Noise',
  soundscape: {
    id: 'deep-focus.soft-noise',
    harmony: {
      // Required by the schema, inaudible here: every tonal Layer is silent.
      rootsHz: [82.41, 87.31, 98],
      pitchSet: [1, 3 / 2],
      chordShapes: [
        {
          weight: 1,
          tones: [
            { ratio: 1, weight: 0.8 },
            { ratio: 3 / 2, weight: 0.4 },
          ],
        },
      ],
      voicingHz: { min: 65, max: 260 },
      chordChangeSeconds: { min: 300, max: 600 },
    },
    frequency: { lowCutHz: 35, highCutHz: 4500, tiltDbPerOctave: -2 },
    // Slow and shallow: the bands' gusts and the swell move gently, never as weather.
    modulation: { rateScale: 0.45, depthScale: 0.3, stereoWidth: 0.8 },
    texture: {
      noiseColours: { pink: 1, brown: 0.85, air: 0 },
      events: { glint: 0, grain: 0, resonance: 0 },
      eventsPerMinute: { min: 0, max: 0 },
    },
    variation: {
      // The brightness walk moves the pink band's centre: the slow colour drift.
      brightness: { min: 0.4, max: 0.56, maxChangePerMinute: 0.03 },
      density: { min: 0.3, max: 0.45, maxChangePerMinute: 0.03 },
      swellDb: { min: -1.5, max: 0.75, maxChangePerMinute: 0.5 },
    },
    layers: {
      levels: {
        'atmospheric-foundation': 0,
        'harmonic-pad': 0,
        'deep-drone': 0,
        'organic-noise': 1,
        'environmental-texture': 0,
      },
      parameters: {
        // A beat here, when the listener turns one on, is the drum machine's (ADR 0022).
        'pulse.kit': 1,
        'organic-noise.brightness': 0.5,
        'organic-noise.movement': 0.3,
        // A little room, no echoes: delay on noise reads as a comb.
        'organic-noise.reverb-send': 0.35,
        'organic-noise.delay-send': 0,
      },
    },
    macros: {
      intensityDb: { min: -6, max: 3 },
      brightness: { min: -0.2, max: 0.1 },
      movement: { min: 0.4, max: 1.3 },
      density: { min: -0.2, max: 0.15 },
      eventRate: { min: 1, max: 1 },
      spaceDb: { min: -12, max: 3 },
      textureDb: { min: -6, max: 4 },
    },
    personalisation: {
      maxShift: {
        intensity: { less: 0.25, more: 0.25 },
        movement: { less: 0.25, more: 0.15 },
        brightness: { less: 0.25, more: 0.15 },
        density: { less: 0.25, more: 0.2 },
      },
    },
    // Set from measurement against the common −20 LUFS target (refinement ticket 03).
    output: { gainDb: 4.5 },
    space: {
      reverbSeconds: 3,
      reverbDampingHz: 3000,
      preDelaySeconds: 0.02,
      delaySeconds: 1.1,
      delayFeedback: 0,
    },
  },
  // The listener's Colour slider: the centre is the design's middle (0.5), the ends from deep
  // brown (0: centroid about 270 Hz) to brighter (0.75: about 600 Hz). The bright end passes
  // Deep Focus's 3% presence limit (about 4–4.6% in 2–5 kHz) and is allowed for this
  // Soundscape alone at the owner's listening (2026-11-29: 0.75 chosen, nothing harsh heard);
  // its own ceiling is SOFT_NOISE_MAX_PRESENCE. Both ends checked in soft-noise.test.ts.
  colour: { parameter: 'organic-noise.brightness', min: 0, centre: 0.5, max: 0.75 },
  // Colour a little either side of the middle, and a slow swell; never the chords back.
  scenes: [
    {
      id: 'middle',
      name: 'Middle',
      weight: 1,
      overrides: { layers: { parameters: { 'organic-noise.brightness': 0.5 } } },
    },
    {
      id: 'darker',
      name: 'Darker',
      weight: 0.7,
      overrides: {
        variation: { brightness: { min: 0.34, max: 0.48, maxChangePerMinute: 0.03 } },
        layers: { parameters: { 'organic-noise.brightness': 0.4 } },
      },
    },
    {
      id: 'lighter',
      name: 'Lighter',
      weight: 0.6,
      overrides: {
        variation: { brightness: { min: 0.46, max: 0.6, maxChangePerMinute: 0.03 } },
        layers: { parameters: { 'organic-noise.brightness': 0.53 } },
      },
    },
    {
      id: 'swell',
      name: 'Slow swell',
      weight: 0.4,
      overrides: {
        variation: { swellDb: { min: -2, max: 1, maxChangePerMinute: 0.6 } },
        layers: { parameters: { 'organic-noise.brightness': 0.5 } },
      },
    },
  ],
} as const satisfies ModePreset;

/**
 * Every Preset the app offers: each Mode's flagship (its default) first, then the further
 * Soundscapes. `FLAGSHIP_PRESETS` stays the four defaults.
 */
/**
 * ADHD (Deep Focus): the flagship's key, harmony and room with more going on, for a listener who
 * finds the flagship too still. A steady beat is on from the start (Minimal on the drum machine,
 * about 107 BPM, under the bed: ADR 0019, ADR 0022), sparse texture events where the flagship
 * has none, chords that change about twice as often and livelier movement. Named as the owner
 * asked; described only by how it sounds, never by an effect (`CLAIM_WORDS`).
 */
const FOCUS = FLAGSHIP_PRESETS[0].soundscape;
const ADHD = {
  id: 'deep-focus.adhd',
  mode: 'deep-focus',
  name: 'ADHD',
  soundscape: {
    ...FOCUS,
    id: 'deep-focus.adhd',
    harmony: { ...FOCUS.harmony, chordChangeSeconds: { min: 35, max: 80 } },
    modulation: { rateScale: 0.85, depthScale: 0.7, stereoWidth: 0.8 },
    texture: {
      noiseColours: { pink: 0.5, brown: 0.5, air: 0.12 },
      // Soft grains and the odd low resonance; a few glints, kept rare (Deep Focus's presence).
      events: { glint: 0.3, grain: 1, resonance: 0.5 },
      eventsPerMinute: { min: 4, max: 8 },
    },
    layers: {
      levels: { ...FOCUS.layers.levels, 'environmental-texture': 0.85, pulse: 0.7 },
      parameters: {
        ...FOCUS.layers.parameters,
        'harmonic-pad.movement': 0.5,
        'atmospheric-foundation.movement': 0.5,
        'organic-noise.movement': 0.5,
        // The beat: Minimal (index 2) on the drum machine (kit 1), ~107 BPM, close and dry.
        'pulse.style': 2,
        'pulse.tempo': 0.3,
        'pulse.kit': 1,
        'pulse.reverb-send': 0.3,
        'pulse.delay-send': 0,
      },
    },
    macros: { ...FOCUS.macros, eventRate: { min: 0.6, max: 1.4 } },
  },
} as const satisfies ModePreset;

export const PRESETS: readonly ModePreset[] = [...FLAGSHIP_PRESETS, SOFT_NOISE, ADHD];
