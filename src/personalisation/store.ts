/**
 * The personalisation store port (handoff 4) and its IndexedDB adapter. The port is small on
 * purpose: the profile is derived from the event log, so the store only appends, reads and
 * deletes. Handoff 6 builds migrations and other stores on top of this adapter.
 */
import type { PersonalisationEvent, StoredEvent } from './events.ts';

export interface PersonalisationStore {
  /** Store an event; resolves once it is durable. */
  append(event: PersonalisationEvent): Promise<void>;
  /** Every stored event, oldest first. */
  events(): Promise<readonly StoredEvent[]>;
  /** Delete every event. */
  deleteAll(): Promise<void>;
  /** Close the connection (tests, and before deleting the database). */
  close(): void;
}

/** The database AURA keeps personal data in, on this device only. */
export const DATABASE_NAME = 'aura-personalisation';
const DATABASE_VERSION = 1;
const EVENTS = 'events';

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });

const transactionDone = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
  });

/** Open (creating if needed) the personalisation database. */
export async function createIndexedDbStore(
  name: string = DATABASE_NAME,
  factory: IDBFactory = indexedDB,
): Promise<PersonalisationStore> {
  const open = factory.open(name, DATABASE_VERSION);
  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains(EVENTS)) {
      db.createObjectStore(EVENTS, { keyPath: 'id', autoIncrement: true });
    }
  };
  const db = await request(open);
  const run = async <T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const transaction = db.transaction(EVENTS, mode);
    const result = request(work(transaction.objectStore(EVENTS)));
    await transactionDone(transaction);
    return result;
  };
  return {
    async append(event) {
      await run('readwrite', (store) => store.add(event));
    },
    async events() {
      const all = await run('readonly', (store) => store.getAll() as IDBRequest<StoredEvent[]>);
      return all.sort((a, b) => a.id - b.id);
    },
    async deleteAll() {
      await run('readwrite', (store) => store.clear());
    },
    close() {
      db.close();
    },
  };
}

/**
 * An in-memory store with the same contract, for tests that need many events quickly. Not
 * persistent: the app always uses the IndexedDB store.
 */
export function createMemoryStore(): PersonalisationStore {
  let events: StoredEvent[] = [];
  let next = 1;
  return {
    append(event) {
      events.push({ ...event, id: next++ });
      return Promise.resolve();
    },
    events() {
      return Promise.resolve([...events]);
    },
    deleteAll() {
      events = [];
      return Promise.resolve();
    },
    close() {},
  };
}
