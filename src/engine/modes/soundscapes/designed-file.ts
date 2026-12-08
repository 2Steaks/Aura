/**
 * A designed Soundscape's file (ADR 0024, ADR 0026), as the soundscape tool writes it and the
 * app reads it, and the checks both make on it. Plain data and functions only: the tool runs
 * this in Node, so names that only the engine knows (Layer ids, Pulse Styles and kits, recorded
 * sets) are checked here for their shape, and against the engine where the app builds the
 * Preset (`designed.ts`, which refuses an unknown one) and in the tests.
 */
import { NATURE_SOURCES, type NatureScene, type NatureSourceId } from '../../nature/grid.ts';
import {
  PACKAGE_MAX_DESCRIPTION_LENGTH,
  PACKAGE_MAX_GAIN_DB,
  PACKAGE_MAX_PIECE_GAIN_DB,
  PACKAGE_MAX_TITLE_LENGTH,
  PACKAGE_SLUG,
} from '../../manifest/package-contract.ts';
import type { ModeId } from '../mode.ts';

/** The listener's categories and the Mode each plays in. */
export const SOUNDSCAPE_CATEGORIES = {
  focus: 'deep-focus',
  adhd: 'adhd',
  relax: 'relax',
  sleep: 'sleep',
} as const satisfies Record<string, ModeId>;
export type SoundscapeCategory = keyof typeof SOUNDSCAPE_CATEGORIES;

/**
 * The generative bed: `silent` (every Layer off, the default) or the category's `flagship`
 * Soundscape, with Layer levels and texture events changed where the recipe says.
 */
export interface DesignedBed {
  readonly from: 'flagship' | 'silent';
  /** Layer levels by Layer id, 0–1, over the base's. */
  readonly levels?: Readonly<Record<string, number>>;
  /** Texture events (glint, grain, resonance weights) and how many a minute. */
  readonly texture?: {
    readonly events?: Readonly<Record<string, number>>;
    readonly eventsPerMinute?: { readonly min: number; readonly max: number };
  };
}

/** The beat (the Pulse Layer, ADR 0019): a Style, its tempo, its kit and its level. */
export interface DesignedPulse {
  readonly style: string;
  /** Within the Style's own range (`pulseTempoRange`). */
  readonly tempoBpm: number;
  /** A kit in the beat bank; the category's own when absent. */
  readonly kit?: string;
  /** 0–1. */
  readonly level: number;
}

/** A recorded lane (ADR 0026): a set from `recorded-sets.json`, sequenced or scattered. */
export interface DesignedLane {
  readonly set: string;
  readonly mode: 'sequence' | 'events';
  readonly level: number;
  readonly perMinute?: readonly [number, number];
  readonly pitchSemitones?: readonly [number, number];
  readonly gainDb?: readonly [number, number];
  readonly pan?: number;
  readonly maxVoices?: number;
}

/**
 * A aura-studio piece (ADR 0027), by its manifest id in `src/engine/manifest/pieces/`,
 * played under the bed at `gainDb` (its levelling against the music, ticket 07).
 */
export interface DesignedPiece {
  readonly id: string;
  readonly gainDb?: number;
  /** What each layer is called on its slider, by manifest layer id (the import suggests them). */
  readonly labels?: Readonly<Record<string, string>>;
}

/** A compiled Soundscape file, as the soundscape tool writes it. */
export interface DesignedSoundscape {
  readonly id: string;
  readonly category: SoundscapeCategory;
  readonly title: string;
  readonly icon: string;
  /** How it sounds, never what it does for the listener (`CLAIM_WORDS`). */
  readonly description: string;
  /** The master trim that levels it with its Mode (`output.gainDb`, ±6 dB). */
  readonly gainDb: number;
  readonly bed?: DesignedBed;
  readonly pulse?: DesignedPulse;
  /** A Nature scene (ADR 0024): a fixed mix of up to four Nature sources. */
  readonly nature?: NatureScene;
  readonly recorded?: readonly DesignedLane[];
  readonly piece?: DesignedPiece;
  /** The controls it shows (`SOUNDSCAPE_CONTROLS`); derived from what it has when absent. */
  readonly controls?: readonly string[];
}

export const MAX_TITLE_LENGTH = PACKAGE_MAX_TITLE_LENGTH;
const SLUG = new RegExp(PACKAGE_SLUG);
const MAX_GAIN_DB = PACKAGE_MAX_GAIN_DB;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCategory = (value: unknown): value is SoundscapeCategory =>
  typeof value === 'string' && Object.hasOwn(SOUNDSCAPE_CATEGORIES, value);
const isSource = (value: string): value is NatureSourceId =>
  (NATURE_SOURCES as readonly string[]).includes(value);
const isFinite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isUnit = (value: unknown): value is number => isFinite(value) && value >= 0 && value <= 1;
const isRange = (value: unknown, min: number, max: number) =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((each) => isFinite(each) && each >= min && each <= max) &&
  (value[0] as number) <= (value[1] as number);
const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;

/** Every problem with a compiled file, in words for whoever designed it; none: it is sound. */
export function designedProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['is not an object'];
  const problems: string[] = [];
  if (typeof value.id !== 'string' || !SLUG.test(value.id)) problems.push('id is not a slug');
  if (!isCategory(value.category)) {
    problems.push(`category is not one of ${Object.keys(SOUNDSCAPE_CATEGORIES).join(', ')}`);
  }
  if (!text(value.title, MAX_TITLE_LENGTH)) {
    problems.push(`title is empty or longer than ${MAX_TITLE_LENGTH}`);
  }
  if (typeof value.icon !== 'string' || value.icon.length === 0) problems.push('icon is missing');
  if (!text(value.description, PACKAGE_MAX_DESCRIPTION_LENGTH))
    problems.push('description is empty or too long');
  const gain = value.gainDb;
  if (typeof gain !== 'number' || !Number.isFinite(gain) || Math.abs(gain) > MAX_GAIN_DB) {
    problems.push(`gainDb is not within ±${MAX_GAIN_DB}`);
  }
  let audible = false;
  if (value.nature !== undefined) {
    const nature = value.nature;
    if (!isRecord(nature) || !isRecord(nature.mix)) problems.push('nature.mix is missing');
    else {
      const level = nature.level;
      if (typeof level !== 'number' || !(level > 0 && level <= 1)) {
        problems.push('nature.level is not above 0 and at most 1');
      }
      let heard = 0;
      for (const [source, weight] of Object.entries(nature.mix)) {
        if (!isSource(source)) problems.push(`nature.mix has an unknown source "${source}"`);
        else if (!isUnit(weight)) problems.push(`nature.mix.${source} is not 0–1`);
        else if (weight > 0) heard++;
      }
      if (heard === 0) problems.push('nature.mix has no source above 0');
      else audible = true;
    }
  }
  if (value.bed !== undefined) {
    const bed = value.bed;
    if (!isRecord(bed) || (bed.from !== 'flagship' && bed.from !== 'silent')) {
      problems.push('bed.from is not flagship or silent');
    } else {
      if (bed.levels !== undefined) {
        if (!isRecord(bed.levels)) problems.push('bed.levels is not an object');
        else {
          for (const [layer, level] of Object.entries(bed.levels)) {
            if (!isUnit(level)) problems.push(`bed.levels.${layer} is not 0–1`);
            else if (level > 0) audible = true;
          }
        }
      }
      if (bed.from === 'flagship') audible = true;
    }
  }
  if (value.pulse !== undefined) {
    const pulse = value.pulse;
    if (!isRecord(pulse)) problems.push('pulse is not an object');
    else {
      if (typeof pulse.style !== 'string') problems.push('pulse.style is missing');
      if (!isFinite(pulse.tempoBpm) || pulse.tempoBpm < 30 || pulse.tempoBpm > 200) {
        problems.push('pulse.tempoBpm is not 30–200');
      }
      if (pulse.kit !== undefined && typeof pulse.kit !== 'string') {
        problems.push('pulse.kit is not a name');
      }
      if (!isUnit(pulse.level) || pulse.level === 0)
        problems.push('pulse.level is not above 0 and at most 1');
      else audible = true;
    }
  }
  if (value.recorded !== undefined) {
    if (!Array.isArray(value.recorded)) problems.push('recorded is not a list');
    else {
      value.recorded.forEach((lane: unknown, index) => {
        const where = `recorded[${index}]`;
        if (!isRecord(lane)) return problems.push(`${where} is not an object`);
        if (typeof lane.set !== 'string' || !SLUG.test(lane.set))
          problems.push(`${where}.set is not a slug`);
        if (lane.mode !== 'sequence' && lane.mode !== 'events') {
          problems.push(`${where}.mode is not sequence or events`);
        }
        if (!isUnit(lane.level) || lane.level === 0)
          problems.push(`${where}.level is not above 0 and at most 1`);
        else audible = true;
        if (lane.mode === 'events' && !isRange(lane.perMinute, 0, 600)) {
          problems.push(`${where}.perMinute is not a range within 0–600`);
        }
        if (lane.pitchSemitones !== undefined && !isRange(lane.pitchSemitones, -12, 12)) {
          problems.push(`${where}.pitchSemitones is not a range within ±12`);
        }
        if (lane.gainDb !== undefined && !isRange(lane.gainDb, -24, 6)) {
          problems.push(`${where}.gainDb is not a range within −24 to +6`);
        }
        if (lane.pan !== undefined && !isUnit(lane.pan)) problems.push(`${where}.pan is not 0–1`);
        if (
          lane.maxVoices !== undefined &&
          !(
            Number.isInteger(lane.maxVoices) &&
            (lane.maxVoices as number) >= 1 &&
            (lane.maxVoices as number) <= 8
          )
        ) {
          problems.push(`${where}.maxVoices is not 1–8`);
        }
        return undefined;
      });
    }
  }
  if (value.piece !== undefined) {
    const piece = value.piece;
    if (!isRecord(piece) || typeof piece.id !== 'string' || !SLUG.test(piece.id)) {
      problems.push('piece.id is not a slug');
    } else {
      if (
        piece.gainDb !== undefined &&
        !(isFinite(piece.gainDb) && Math.abs(piece.gainDb) <= PACKAGE_MAX_PIECE_GAIN_DB)
      ) {
        problems.push(`piece.gainDb is not within ±${PACKAGE_MAX_PIECE_GAIN_DB}`);
      }
      if (piece.labels !== undefined) {
        if (!isRecord(piece.labels)) problems.push('piece.labels is not an object');
        else {
          for (const [layer, label] of Object.entries(piece.labels)) {
            if (!text(label, MAX_TITLE_LENGTH)) {
              problems.push(`piece.labels.${layer} is empty or longer than ${MAX_TITLE_LENGTH}`);
            }
          }
        }
      }
      audible = true;
    }
  }
  if (value.controls !== undefined) {
    if (
      !Array.isArray(value.controls) ||
      !value.controls.every((each) => typeof each === 'string')
    ) {
      problems.push('controls is not a list of names');
    }
  }
  if (!audible)
    problems.push(
      'nothing to hear: give it a bed, a beat, a nature scene, a recorded lane or a piece',
    );
  return problems;
}
