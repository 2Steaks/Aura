/**
 * Export and import of personal data (handoff 4, ticket 10). One readable JSON document holds
 * everything the store keeps; the derived profile rides along for reading only and is ignored
 * on import, which recomputes it from the events. An import is checked completely before
 * anything changes, and then replaces everything in one transaction. Nothing ever syncs: a
 * file is the only way data moves between devices, and only when the listener moves it.
 */
import {
  LAYER_IDS,
  MACRO_IDS,
  MODE_IDS,
  PARAMETERS,
  isRetiredMode,
  withMovedPreset,
  PREFERENCE_DIMENSIONS,
  TEXTURE_SOURCES,
} from '../engine/index.ts';
import { SESSION_END_REASONS } from './events.ts';
import type { StoredData } from './store.ts';

/** Identifies an AURA personal-data file. */
export const EXPORT_FORMAT = 'aura-personal-data';
/** The document layout this version writes and reads. Raised whenever the layout changes. */
export const SCHEMA_VERSION = 1;

export interface ExportDocument extends StoredData {
  readonly format: typeof EXPORT_FORMAT;
  readonly schemaVersion: number;
  /** Wall-clock time of the export, ms since the epoch. */
  readonly exportedAt: number;
  readonly appVersion: string;
  /** Each Mode's profile explanations at export time: for reading only, ignored on import. */
  readonly profile: Readonly<Record<string, readonly string[]>>;
}

export type ImportCheck =
  | {
      readonly ok: true;
      readonly data: StoredData;
      readonly summary: {
        readonly exportedAt: number;
        readonly events: number;
        readonly sessions: number;
        readonly favourites: number;
        /** Likes and dislikes among the events. */
        readonly ratings: number;
      };
    }
  | { readonly ok: false; readonly error: string };

class Invalid extends Error {}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function need(condition: boolean, what: string): asserts condition {
  if (!condition) throw new Invalid(what);
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const oneOf = (value: unknown, options: readonly string[]) =>
  typeof value === 'string' && options.includes(value);
const optional = (value: unknown, check: (v: unknown) => boolean) =>
  value === undefined || check(value);

function perDimension(value: unknown, min: number, max: number, what: string): void {
  need(isObject(value), `${what} is missing`);
  for (const dimension of PREFERENCE_DIMENSIONS) {
    const each = value[dimension];
    need(finite(each) && each >= min && each <= max, `${what}.${dimension} is out of range`);
  }
}

function fingerprint(value: unknown, what: string): void {
  need(isObject(value), `${what} is missing`);
  need(oneOf(value.mode, MODE_IDS), `${what} has an unknown Mode`);
  need(finite(value.seed), `${what} has no Seed`);
  perDimension(value.position, -1, 1, `${what}.position`);
  need(isObject(value.textures), `${what}.textures is missing`);
  for (const [source, level] of Object.entries(value.textures)) {
    need(oneOf(source, TEXTURE_SOURCES), `${what} has an unknown texture`);
    need(finite(level), `${what} has an invalid texture level`);
  }
}

function event(value: unknown, index: number): void {
  const what = `event ${index + 1}`;
  need(isObject(value), `${what} is not a record`);
  need(Number.isInteger(value.id) && (value.id as number) > 0, `${what} has no valid id`);
  need(oneOf(value.mode, MODE_IDS), `${what} has an unknown Mode`);
  need(finite(value.at), `${what} has no valid time`);
  need(
    optional(value.sessionId, (v) => typeof v === 'string'),
    `${what} has an invalid session`,
  );
  const dimension = () => need(oneOf(value.dimension, PREFERENCE_DIMENSIONS), `${what} dimension`);
  const texture = () => need(oneOf(value.texture, TEXTURE_SOURCES), `${what} texture`);
  switch (value.type) {
    case 'directional':
    case 'adjustment':
      dimension();
      need(value.direction === 1 || value.direction === -1, `${what} direction`);
      return;
    case 'rating':
      need(typeof value.liked === 'boolean', `${what} rating`);
      fingerprint(value.fingerprint, `${what} fingerprint`);
      return;
    case 'texture-distracting':
      texture();
      return;
    case 'texture-ban':
      texture();
      need(typeof value.banned === 'boolean', `${what} ban`);
      return;
    case 'undo':
      dimension();
      return;
    case 'lock':
      dimension();
      need(typeof value.locked === 'boolean', `${what} lock`);
      return;
    case 'mode-selected':
      return;
    default:
      throw new Invalid(`${what} is of an unknown kind`);
  }
}

function session(value: unknown, index: number): void {
  const what = `session ${index + 1}`;
  need(isObject(value), `${what} is not a record`);
  need(typeof value.id === 'string', `${what} has no id`);
  need(oneOf(value.mode, MODE_IDS), `${what} has an unknown Mode`);
  need(finite(value.startedAt), `${what} has no start`);
  perDimension(value.lean, -1, 1, `${what}.lean`);
  need(optional(value.endedAt, finite), `${what} has an invalid end`);
  need(
    optional(value.endReason, (v) => oneOf(v, SESSION_END_REASONS)),
    `${what} end reason`,
  );
  need(
    optional(value.learn, (v) => typeof v === 'boolean'),
    `${what} learning flag`,
  );
  need(
    optional(value.preset, (v) => v === null || typeof v === 'string'),
    `${what} Preset`,
  );
  need(optional(value.lastSeenAt, finite), `${what} has an invalid checkpoint`);
  if (value.fingerprint !== undefined) fingerprint(value.fingerprint, `${what} fingerprint`);
}

function favourite(value: unknown, index: number): void {
  const what = `favourite ${index + 1}`;
  need(isObject(value), `${what} is not a record`);
  need(typeof value.id === 'string', `${what} has no id`);
  need(finite(value.savedAt), `${what} has no date`);
  need(oneOf(value.mode, MODE_IDS), `${what} has an unknown Mode`);
  need(value.preset === null || typeof value.preset === 'string', `${what} Preset`);
  fingerprint(value.fingerprint, `${what} fingerprint`);
  need(isObject(value.macros), `${what} macros are missing`);
  for (const id of MACRO_IDS) {
    const each = value.macros[id];
    need(finite(each) && each >= 0 && each <= 1, `${what} macro ${id}`);
  }
  need(isObject(value.bias), `${what} bias is missing`);
  perDimension(value.bias.lean, -1, 1, `${what} bias lean`);
  perDimension(value.bias.narrowing, 0, 1, `${what} bias narrowing`);
  need(
    optional(value.signal, (v) => typeof v === 'boolean'),
    `${what} signal flag`,
  );
  need(
    optional(value.name, (v) => typeof v === 'string'),
    `${what} name`,
  );
  if (value.overrides !== undefined) {
    need(isObject(value.overrides), `${what} overrides`);
    const { layerLevels, parameters } = value.overrides;
    need(isObject(layerLevels) && isObject(parameters), `${what} overrides`);
    for (const [layer, level] of Object.entries(layerLevels)) {
      need(oneOf(layer, LAYER_IDS) && finite(level), `${what} Layer override`);
    }
    for (const [id, parameter] of Object.entries(parameters)) {
      need(
        PARAMETERS.some((each) => each.id === id) && finite(parameter),
        `${what} Parameter override`,
      );
    }
  }
}

/** One step per schema version after the first: from the version before, in memory. */
const FILE_MIGRATIONS: Readonly<Record<number, (document: Json) => Json>> = {};

function migrateInMemory(document: Json, from: number): Json {
  let migrated = document;
  for (let version = from + 1; version <= SCHEMA_VERSION; version++) {
    migrated = FILE_MIGRATIONS[version]?.(migrated) ?? migrated;
  }
  return migrated;
}

/**
 * Check a file completely before anything changes. Never throws: a file that isn't AURA
 * personal data, is damaged or truncated, or comes from a newer version gives a clear reason.
 */
export function readImport(text: string): ImportCheck {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is damaged or incomplete: it is not valid JSON.' };
  }
  if (!isObject(parsed) || parsed.format !== EXPORT_FORMAT) {
    return { ok: false, error: "This file isn't AURA personal data." };
  }
  const version = parsed.schemaVersion;
  if (!Number.isInteger(version) || (version as number) < 1) {
    return { ok: false, error: 'The file is damaged or incomplete: its version is missing.' };
  }
  if ((version as number) > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `This file comes from a newer version of AURA (data version ${String(version)}); this version reads up to ${SCHEMA_VERSION}. Nothing was changed.`,
    };
  }
  // Older layouts are brought up to this one in memory, step by step, before any checking;
  // schema 1 is the first, so there is nothing to migrate yet.
  const file = migrateInMemory(parsed, version as number);
  try {
    need(finite(file.exportedAt), 'the export date is missing');
    need(isObject(file.settings), 'the settings are missing');
    need(typeof file.settings.learning === 'boolean', 'the learning setting is missing');
    need(typeof file.settings.applied === 'boolean', 'the applied setting is missing');
    const { strength } = file.settings;
    need(
      optional(strength, (v) => finite(v) && v >= 0 && v <= 1),
      'the influence strength is out of range',
    );
    for (const list of ['events', 'sessions', 'favourites'] as const) {
      need(Array.isArray(file[list]), `the ${list} are missing`);
    }
    // Records of a removed Mode (Creative, ADR 0023) are dropped, so an older file still loads.
    const current = (each: unknown) => !(isObject(each) && isRetiredMode(each.mode));
    // Records of a moved Preset (ADHD, ticket 04) move with it.
    const events = (file.events as unknown[]).filter(current).map(withMovedPreset);
    const sessions = (file.sessions as unknown[]).filter(current).map(withMovedPreset);
    const favourites = (file.favourites as unknown[]).filter(current).map(withMovedPreset);
    events.forEach(event);
    sessions.forEach(session);
    favourites.forEach(favourite);
    const data = {
      settings: {
        learning: file.settings.learning,
        applied: file.settings.applied,
        ...(strength === undefined ? {} : { strength }),
      },
      events,
      sessions,
      favourites,
    } as unknown as StoredData;
    return {
      ok: true,
      data,
      summary: {
        exportedAt: file.exportedAt,
        events: events.length,
        sessions: sessions.length,
        favourites: favourites.length,
        ratings: events.filter((each) => isObject(each) && each.type === 'rating').length,
      },
    };
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    return {
      ok: false,
      error: `The file is damaged or incomplete: ${error.message}. Nothing was changed.`,
    };
  }
}
