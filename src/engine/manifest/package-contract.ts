/**
 * The piece package contract (architecture review, candidate 4): one description of the format
 * `npm run import-piece` writes and AURA reads. The importer, the loader, the uploader and the
 * tests all read this file, so the chunk layout, budgets and limits cannot drift apart.
 *
 * The JSON is the source of truth; this module gives it typed names. The Python importer reads
 * the same JSON (its `CONTRACT` at the top), and `piece-package.test.ts` holds the two ends
 * together.
 */
import contract from './package-contract.json' with { type: 'json' };

/** The package's top-level format (`package.json` in the zip). */
export const PACKAGE_FORMAT = contract.format;
/** The Python engine's decisions version this port and the importer both follow. */
export const PACKAGE_ENGINE_DECISIONS_VERSION = contract.engineDecisionsVersion;
/** A chunk's core length, seconds. */
export const CHUNK_SECONDS = contract.chunkSeconds;
/** The audio a chunk carries on either side of its core, seconds. */
export const CHUNK_MARGIN_SECONDS = contract.chunkMarginSeconds;
/** LAME's encoder delay plus the MP3 decoder's, frames at the encoding rate. */
export const ENCODER_DELAY_FRAMES = contract.encoderDelayFrames;
/** The MP3 bitrate the import encodes to. */
export const PIECE_BITRATE = contract.bitrate;
/** The largest a Soundscape piece may be, bytes. */
export const PIECE_BUDGET_BYTES = contract.pieceBudgetBytes;
/** The largest a Nature source piece may be, bytes (fetched on demand). */
export const NATURE_BUDGET_BYTES = contract.natureBudgetBytes;
/** The listener's categories. */
export const PACKAGE_CATEGORIES = contract.categories;
/** The longest a Soundscape's title (or a layer label) may be. */
export const PACKAGE_MAX_TITLE_LENGTH = contract.maxTitleLength;
/** The longest a Soundscape's description may be. */
export const PACKAGE_MAX_DESCRIPTION_LENGTH = contract.maxDescriptionLength;
/** A Soundscape's id: a lowercase slug. */
export const PACKAGE_SLUG = contract.slugPattern;
/** The licences AURA may ship recordings under. */
export const PACKAGE_SHIPPABLE_LICENCES = contract.shippableLicences;
/** The Nature grid sources a `nature-source` package may be. */
export const PACKAGE_NATURE_SOURCES = contract.natureSources;
/** A Soundscape's master trim, ±dB. */
export const PACKAGE_MAX_GAIN_DB = contract.maxGainDb;
/** A piece's own level in its Soundscape, ±dB. */
export const PACKAGE_MAX_PIECE_GAIN_DB = contract.maxPieceGainDb;
