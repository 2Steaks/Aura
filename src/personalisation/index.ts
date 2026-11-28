/** The personalisation module's public surface (handoff 4). A pure re-export. */
export {
  createPersonalisation,
  type Personalisation,
  type PersonalisationOptions,
} from './personalisation.ts';
export {
  DIMENSION_CAP,
  EVIDENCE_SCALE,
  GLOBAL_CARRY,
  HALF_LIFE_MS,
  SIGNAL_WEIGHTS,
  type DimensionPreference,
  type ModePreference,
} from './model.ts';
export {
  createIndexedDbStore,
  createMemoryStore,
  DATABASE_NAME,
  type PersonalisationStore,
} from './store.ts';
export type { PersonalisationEvent, StoredEvent } from './events.ts';
