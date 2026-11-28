/** The personalisation module's public surface (handoff 4). A pure re-export. */
export {
  createPersonalisation,
  TRACER_LEAN_PER_TAP,
  type Personalisation,
  type PersonalisationOptions,
} from './personalisation.ts';
export { createIndexedDbStore, DATABASE_NAME, type PersonalisationStore } from './store.ts';
export type { PersonalisationEvent, StoredEvent } from './events.ts';
