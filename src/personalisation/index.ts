/** The personalisation module's public surface (handoff 4). A pure re-export. */
export {
  createPersonalisation,
  scaleBias,
  type Personalisation,
  type PersonalisationOptions,
  type SessionSummary,
} from './personalisation.ts';
export {
  DIMENSION_CAP,
  EVIDENCE_SCALE,
  GLOBAL_CARRY,
  HALF_LIFE_MS,
  RATING_POSITION_THRESHOLD,
  LONG_SESSION_MS,
  SESSION_LEAN_THRESHOLD,
  SHORT_SESSION_MS,
  SIGNAL_WEIGHTS,
  type DimensionPreference,
  type ModePreference,
  type ModeTexturePreference,
  type TexturePreference,
} from './model.ts';
export {
  createIndexedDbStore,
  createMemoryStore,
  DATABASE_NAME,
  DATABASE_VERSION,
  openLocalStore,
  StorageError,
  type MigrationRecord,
  type PersonalisationStore,
  type StoreStatus,
} from './store.ts';
export { fingerprintOf, type SoundscapeFingerprint } from './fingerprint.ts';
export {
  EXPORT_FORMAT,
  SCHEMA_VERSION,
  type ExportDocument,
  type ImportCheck,
} from './transfer.ts';
export { SHOWN_LEAN, type DimensionProfile, type ProfileView } from './profile.ts';
export {
  ANCHOR_PULL,
  ANCHOR_RADIUS,
  ANCHOR_THRESHOLD,
  ANCHOR_VISIT_EVERY,
  applyFavourite,
  cleanName,
  FAVOURITE_NAME_LENGTH,
  MAX_ANCHORS,
  type Anchor,
  type Favourite,
  type FavouriteDetails,
  type FavouriteOverrides,
} from './favourites.ts';
export {
  DEFAULT_SETTINGS,
  INFLUENCE,
  SESSION_END_REASONS,
  type PersonalisationSettings,
  type PersonalisationEvent,
  type SessionEndReason,
  type SessionRecord,
  type StoredEvent,
} from './events.ts';
