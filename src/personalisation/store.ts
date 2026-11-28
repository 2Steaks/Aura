/**
 * The personalisation store port (handoff 4) and its IndexedDB adapter. The port is small on
 * purpose: the profile is derived from the event log, so the store only appends, reads and
 * deletes. Handoff 6 builds migrations and other stores on top of this adapter.
 */
import type { PersonalisationEvent, SessionRecord, StoredEvent } from './events.ts';
import type { Favourite } from './favourites.ts';

export interface PersonalisationStore {
  /** Store an event; resolves once it is durable. */
  append(event: PersonalisationEvent): Promise<void>;
  /** Every stored event, oldest first. */
  events(): Promise<readonly StoredEvent[]>;
  /** Write a session record, replacing any with the same id. */
  putSession(session: SessionRecord): Promise<void>;
  /** Every session record, oldest first. */
  sessions(): Promise<readonly SessionRecord[]>;
  /** Delete a session and every event recorded in it, together. */
  deleteSession(id: string): Promise<void>;
  /** Save a favourite, replacing any with the same id. */
  putFavourite(favourite: Favourite): Promise<void>;
  /** Every favourite, oldest first. */
  favourites(): Promise<readonly Favourite[]>;
  deleteFavourite(id: string): Promise<void>;
  /** Delete every event, session and favourite. */
  deleteAll(): Promise<void>;
  /** Close the connection (tests, and before deleting the database). */
  close(): void;
}

/** The database AURA keeps personal data in, on this device only. */
export const DATABASE_NAME = 'aura-personalisation';
/** 2: sessions (personalisation ticket 04). 3: favourites (ticket 07). */
const DATABASE_VERSION = 3;
const EVENTS = 'events';
const SESSIONS = 'sessions';
const FAVOURITES = 'favourites';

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
    if (!db.objectStoreNames.contains(SESSIONS)) {
      db.createObjectStore(SESSIONS, { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains(FAVOURITES)) {
      db.createObjectStore(FAVOURITES, { keyPath: 'id' });
    }
  };
  const db = await request(open);
  const run = async <T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
    storeName: string = EVENTS,
  ): Promise<T> => {
    const transaction = db.transaction(storeName, mode);
    const result = request(work(transaction.objectStore(storeName)));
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
    async putSession(session) {
      await run('readwrite', (store) => store.put(session), SESSIONS);
    },
    async sessions() {
      const all = await run(
        'readonly',
        (store) => store.getAll() as IDBRequest<SessionRecord[]>,
        SESSIONS,
      );
      return all.sort((a, b) => a.startedAt - b.startedAt);
    },
    async deleteSession(id) {
      // One transaction over both stores: the session and its events go together or not at all.
      const transaction = db.transaction([EVENTS, SESSIONS], 'readwrite');
      const events = transaction.objectStore(EVENTS);
      const all = (await request(events.getAll())) as StoredEvent[];
      for (const event of all) if (event.sessionId === id) events.delete(event.id);
      transaction.objectStore(SESSIONS).delete(id);
      await transactionDone(transaction);
    },
    async putFavourite(favourite) {
      await run('readwrite', (store) => store.put(favourite), FAVOURITES);
    },
    async favourites() {
      const all = await run(
        'readonly',
        (store) => store.getAll() as IDBRequest<Favourite[]>,
        FAVOURITES,
      );
      return all.sort((a, b) => a.savedAt - b.savedAt);
    },
    async deleteFavourite(id) {
      await run('readwrite', (store) => store.delete(id), FAVOURITES);
    },
    async deleteAll() {
      const transaction = db.transaction([EVENTS, SESSIONS, FAVOURITES], 'readwrite');
      transaction.objectStore(EVENTS).clear();
      transaction.objectStore(SESSIONS).clear();
      transaction.objectStore(FAVOURITES).clear();
      await transactionDone(transaction);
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
  let sessions = new Map<string, SessionRecord>();
  let favourites = new Map<string, Favourite>();
  let next = 1;
  return {
    append(event) {
      events.push({ ...event, id: next++ });
      return Promise.resolve();
    },
    events() {
      return Promise.resolve([...events]);
    },
    putSession(session) {
      sessions.set(session.id, session);
      return Promise.resolve();
    },
    sessions() {
      return Promise.resolve([...sessions.values()].sort((a, b) => a.startedAt - b.startedAt));
    },
    deleteSession(id) {
      events = events.filter((event) => event.sessionId !== id);
      sessions.delete(id);
      return Promise.resolve();
    },
    putFavourite(favourite) {
      favourites.set(favourite.id, favourite);
      return Promise.resolve();
    },
    favourites() {
      return Promise.resolve([...favourites.values()].sort((a, b) => a.savedAt - b.savedAt));
    },
    deleteFavourite(id) {
      favourites.delete(id);
      return Promise.resolve();
    },
    deleteAll() {
      events = [];
      sessions = new Map();
      favourites = new Map();
      return Promise.resolve();
    },
    close() {},
  };
}
