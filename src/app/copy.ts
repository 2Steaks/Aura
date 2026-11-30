/**
 * The interface's words (handoff 5), kept in one place so they can be read together and held
 * to the copy rules: describe sonic character only, never a measured or claimed effect.
 */
import type { ModeId } from '../engine/index.ts';
import type { AudioProblem } from './engine-host.ts';

export interface ModeCopy {
  readonly name: string;
  /** A few words, shown under the Soundscape when nothing more specific is known. */
  readonly tagline: string;
  /** One or two sentences of character. */
  readonly description: string;
}

export const MODE_COPY: Readonly<Record<ModeId, ModeCopy>> = {
  'deep-focus': {
    name: 'Deep Focus',
    tagline: 'Steady and deep',
    description:
      'A low drone under open, unhurried harmony. Restrained and even, it changes slowly and stays in the background.',
  },
  creative: {
    name: 'Creative',
    tagline: 'Open and colourful',
    description:
      'Wider harmony, brighter colours and more organic texture, always gently on the move.',
  },
  relax: {
    name: 'Relax',
    tagline: 'Warm and soft',
    description:
      'Rounded chords in the low mids with long, spacious tails and a soft, breathing pace.',
  },
  sleep: {
    name: 'Sleep',
    tagline: 'Minimal and low',
    description:
      'A quiet low pedal over a soft bed of noise that slowly darkens and settles as the night goes on.',
  },
};

/**
 * The curated Presets' own words, by Preset id (the explorer). Character only; a Preset without
 * an entry shows its Mode's description.
 */
export const PRESET_COPY: Readonly<Record<string, string>> = {
  'deep-focus.flagship':
    'A held low pedal under open fifths and fourths. Long, even chords that change rarely and never pull at your attention.',
  'creative.flagship':
    'Wider harmony with sixths, ninths and the odd seventh, grainy textures and a brighter, more open sky that keeps shifting.',
  'relax.flagship':
    'Warm ninths and sixths in the low mids, a soft breath of noise and long tails in a generous room.',
  'deep-focus.soft-noise':
    'Organic noise and nothing else, balanced between dark and bright. No tones at all: only the colour drifts, very slowly.',
  'deep-focus.adhd':
    'Deep Focus with more going on: a steady, soft beat from a drum machine, chords that change more often and small sounds drifting through.',
  'sleep.flagship':
    'A soft low pedal and a bed of quiet noise. Very little moves, and over a long session the top end slowly closes.',
};

export interface ProblemCopy {
  readonly message: string;
  /** What to do about it, if the listener can do anything. */
  readonly action: string;
}

/** Calm, actionable words for whatever stands between the listener and sound. */
export const PROBLEM_COPY: Readonly<Record<AudioProblem, ProblemCopy>> = {
  unsupported: {
    message: "This browser can't play AURA's sound.",
    action: 'Try a recent version of Safari, Chrome, Edge or Firefox.',
  },
  blocked: {
    message: 'Your browser is holding the sound back.',
    action: 'Tap play again to let it through.',
  },
  interrupted: {
    message: 'Your device paused the sound.',
    action: 'Tap play to carry on.',
  },
  failed: {
    message: "The sound engine couldn't start.",
    action: 'Reload AURA and try again.',
  },
};

/** Paused because the output device changed (ADR 0016). */
export const DEVICE_CHANGED_COPY: ProblemCopy = {
  message: 'Your headphones or speakers changed, so AURA paused.',
  action: 'Tap play to carry on.',
};

/**
 * Words that would claim an effect AURA can't stand behind. Every piece of copy is checked
 * against these (copy.test.ts); describe the sound, never what it does to the listener.
 */
export const CLAIM_WORDS = [
  'brain',
  'cognitive',
  'concentrat',
  'productiv',
  'scien',
  'clinical',
  'therap',
  'heal',
  'anxiety',
  'stress',
  'insomnia',
  'proven',
  'boost',
  'improve',
  'wave',
  'binaural',
  'hz',
  'neuro',
];
