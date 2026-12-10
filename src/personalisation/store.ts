/**
 * The Local Store (handoffs 4 and 6): the only code that touches IndexedDB. The contract is
 * implemented once (`createStore`); the two backings below only provide a transaction over
 * named areas. That keeps the rules that matter — ordering, the settings default, deleting a
 * session or a Mode with its events, and the all-or-nothing import — in one place, and leaves
 * IndexedDB and memory to differ only in how they store bytes. `openLocalStore` falls back to
 * memory where IndexedDB is unavailable (some private windows) and says so in its status.
 */
import { isRetiredMode, withMovedPreset, type ModeId } from '../engine/index.ts';
import {
  DEFAULT_SETTINGS,
  type PersonalisationEvent,
  type PersonalisationSettings,
  type SessionRecord,
  type StoredEvent,
} from './events.ts';
import type { Favourite } from './favourites.ts';

/** Everything the store holds. */
export interface StoredData {
  readonly settings: PersonalisationSettings;
  readonly events: readonly StoredEvent[];
  readonly sessions: readonly SessionRecord[];
  readonly favourites: readonly Favourite[];
}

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
  /** The learning controls (defaults when never set). */
  settings(): Promise<PersonalisationSettings>;
  putSettings(settings: PersonalisationSettings): Promise<void>;
  /** Delete one Mode's events, sessions and favourites, together. */
  deleteMode(mode: ModeId): Promise<void>;
  /** Delete every event, session, favourite and setting. */
  deleteAll(): Promise<void>;
  /**
   * Replace everything with `data`, atomically: if anything fails, nothing changes (import,
   * ticket 10). Events keep their ids, so their order in the log is preserved. When
   * `preferences` is given, it is written in the same transaction (a whole-file import); when
   * it is omitted, the interface's preferences stay.
   */
  replaceAll(data: StoredData, preferences?: unknown): Promise<void>;
  /** The interface's preferences as last saved (handoff 6), or undefined if never. */
  preferences(): Promise<unknown>;
  putPreferences(preferences: unknown): Promise<void>;
  /** Which implementation, which schema, and what the browser says about space and keeping. */
  status(): Promise<StoreStatus>;
  /** Ask the browser to keep this data rather than evict it; resolves with whether it will. */
  requestPersistence(): Promise<boolean>;
  /** Close the connection (tests, and before deleting the database). */
  close(): void;
}

export interface StoreStatus {
  /** `memory`: IndexedDB is unavailable, and nothing outlives this page. */
  readonly implementation: 'indexeddb' | 'memory';
  readonly schemaVersion: number;
  /** Migrations applied to this database, oldest first. */
  readonly migrations: readonly MigrationRecord[];
  /** Whether the browser has agreed to keep the data; null where it can't say. */
  readonly persisted: boolean | null;
  /** Bytes used and available to this site, where the browser reports them. */
  readonly usage: { readonly used: number; readonly quota: number } | null;
}

export interface MigrationRecord {
  readonly from: number;
  readonly to: number;
  /** Wall-clock time it ran, ms. */
  readonly at: number;
}

/**
 * A storage failure, typed so the interface can say something calm and specific. Playback never
 * depends on storage: callers report these and carry on.
 */
export class StorageError extends Error {
  constructor(
    readonly kind: 'quota' | 'closed' | 'failed',
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

function storageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError') {
    return new StorageError('quota', 'This device has no room left for AURA to save into.');
  }
  if (name === 'InvalidStateError') {
    return new StorageError('closed', 'AURA was updated in another tab; reload to save again.');
  }
  const reason = error instanceof Error ? error.message : String(error);
  return new StorageError('failed', `Saving failed (${reason}).`);
}

interface StorageManagerLike {
  persisted?(): Promise<boolean>;
  persist?(): Promise<boolean>;
  estimate?(): Promise<{ usage?: number; quota?: number }>;
}

const storageManager = (): StorageManagerLike | null =>
  (globalThis.navigator as { storage?: StorageManagerLike } | undefined)?.storage ?? null;

async function browserStatus(): Promise<Pick<StoreStatus, 'persisted' | 'usage'>> {
  const manager = storageManager();
  const persisted = manager?.persisted ? await manager.persisted().catch(() => null) : null;
  const estimate = manager?.estimate ? await manager.estimate().catch(() => null) : null;
  return {
    persisted,
    usage:
      estimate && estimate.usage !== undefined && estimate.quota !== undefined
        ? { used: estimate.usage, quota: estimate.quota }
        : null,
  };
}

async function askToPersist(): Promise<boolean> {
  const manager = storageManager();
  return manager?.persist ? manager.persist().catch(() => false) : false;
}

/** The database AURA keeps personal data in, on this device only. */
export const DATABASE_NAME = 'aura-personalisation';
/**
 * 2: sessions (personalisation ticket 04). 3: favourites (ticket 07). 4: settings (09).
 * 5: the interface's preferences, and a meta store with the migration log (handoff 6).
 * 6: the Creative Mode removed (ADR 0023), and its events, sessions and favourites with it.
 */
export const DATABASE_VERSION = 7;

/** The areas the repository names; both backings provide the same six. */
type Area = 'events' | 'sessions' | 'favourites' | 'settings' | 'preferences' | 'meta';
const EVENTS: Area = 'events';
const SESSIONS: Area = 'sessions';
const FAVOURITES: Area = 'favourites';
const SETTINGS: Area = 'settings';
const SETTINGS_KEY = 'personalisation';
const PREFERENCES: Area = 'preferences';
const PREFERENCES_KEY = 'interface';
const META: Area = 'meta';
const MIGRATIONS_KEY = 'migrations';
const PERSONAL: readonly Area[] = [EVENTS, SESSIONS, FAVOURITES, SETTINGS];
const ALL_STORES: readonly Area[] = [EVENTS, SESSIONS, FAVOURITES, SETTINGS, PREFERENCES];

/**
 * One transaction over named areas. A backing provides these primitives only; ordering, the
 * settings default, cascading deletes and the import's all-or-nothing rule live in the
 * repository below.
 */
interface StoreTransaction {
  all<T>(area: Area): Promise<T[]>;
  get<T>(area: Area, key: IDBValidKey): Promise<T | undefined>;
  /**
   * Insert, failing on a duplicate key; a new event without an id gets the next one. A write
   * may complete synchronously (memory) or asynchronously (IndexedDB); the repository awaits
   * either, and pagehide's fire-and-forget write still lands before it returns.
   */
  add(area: Area, value: unknown, key?: IDBValidKey): void | Promise<void>;
  put(area: Area, value: unknown, key?: IDBValidKey): void | Promise<void>;
  delete(area: Area, key: IDBValidKey): void | Promise<void>;
  clear(area: Area): void | Promise<void>;
}

interface StoreBacking {
  readonly implementation: 'indexeddb' | 'memory';
  /** All of `work` commits together, or none of it does. */
  transact<T>(
    areas: readonly Area[],
    mode: 'readonly' | 'readwrite',
    work: (transaction: StoreTransaction) => Promise<T> | T,
  ): Promise<T>;
  status(): Promise<StoreStatus>;
  requestPersistence(): Promise<boolean>;
  close(): void;
}

/**
 * The Local Store contract, implemented once. A backing only moves values in and out; every
 * rule a caller relies on is here.
 */
function createStore(backing: StoreBacking): PersonalisationStore {
  const read = <T>(area: Area, work: (transaction: StoreTransaction) => Promise<T> | T) =>
    backing.transact([area], 'readonly', work);
  const all = <T>(area: Area) => read(area, (transaction) => transaction.all<T>(area));
  const write = <T>(
    areas: readonly Area[],
    work: (transaction: StoreTransaction) => Promise<T> | T,
  ) => backing.transact(areas, 'readwrite', work);

  return {
    async append(event) {
      await write([EVENTS], (transaction) => transaction.add(EVENTS, event));
    },
    async events() {
      const events = await all<StoredEvent>(EVENTS);
      return events.sort((a, b) => a.id - b.id);
    },
    async putSession(session) {
      await write([SESSIONS], (transaction) => transaction.put(SESSIONS, session));
    },
    async sessions() {
      const sessions = await all<SessionRecord>(SESSIONS);
      return sessions.sort((a, b) => a.startedAt - b.startedAt);
    },
    async deleteSession(id) {
      // One transaction over both stores: the session and its events go together or not at all.
      await write([EVENTS, SESSIONS], async (transaction) => {
        const events = await transaction.all<StoredEvent>(EVENTS);
        for (const event of events) {
          if (event.sessionId === id) await transaction.delete(EVENTS, event.id);
        }
        await transaction.delete(SESSIONS, id);
      });
    },
    async putFavourite(favourite) {
      await write([FAVOURITES], (transaction) => transaction.put(FAVOURITES, favourite));
    },
    async favourites() {
      const favourites = await all<Favourite>(FAVOURITES);
      return favourites.sort((a, b) => a.savedAt - b.savedAt);
    },
    async deleteFavourite(id) {
      await write([FAVOURITES], (transaction) => transaction.delete(FAVOURITES, id));
    },
    async settings() {
      const stored = await read(SETTINGS, (transaction) =>
        transaction.get<PersonalisationSettings>(SETTINGS, SETTINGS_KEY),
      );
      return { ...DEFAULT_SETTINGS, ...stored };
    },
    async putSettings(settings) {
      await write([SETTINGS], (transaction) => transaction.put(SETTINGS, settings, SETTINGS_KEY));
    },
    async deleteMode(mode) {
      // One transaction: the Mode's events, sessions and favourites go together or not at all.
      await write([EVENTS, SESSIONS, FAVOURITES], async (transaction) => {
        for (const area of [EVENTS, SESSIONS, FAVOURITES] as const) {
          const records = await transaction.all<{ mode: ModeId; id: IDBValidKey }>(area);
          for (const record of records) {
            if (record.mode === mode) await transaction.delete(area, record.id);
          }
        }
      });
    },
    async deleteAll() {
      await write(ALL_STORES, async (transaction) => {
        for (const area of ALL_STORES) await transaction.clear(area);
      });
    },
    async replaceAll(data, preferences) {
      // One transaction over every personal store, plus the interface's preferences when the
      // import carries them: a failed write (a duplicate id, a quota error) aborts it, and
      // nothing from before changes. Without preferences, what the interface saved stays.
      const areas = preferences === undefined ? PERSONAL : [...PERSONAL, PREFERENCES];
      await write(areas, async (transaction) => {
        for (const area of PERSONAL) await transaction.clear(area);
        for (const event of data.events) await transaction.add(EVENTS, event);
        for (const session of data.sessions) await transaction.add(SESSIONS, session);
        for (const favourite of data.favourites) await transaction.add(FAVOURITES, favourite);
        await transaction.put(SETTINGS, data.settings, SETTINGS_KEY);
        if (preferences !== undefined) {
          await transaction.put(PREFERENCES, preferences, PREFERENCES_KEY);
        }
      });
    },
    preferences() {
      return read(PREFERENCES, (transaction) => transaction.get(PREFERENCES, PREFERENCES_KEY));
    },
    async putPreferences(preferences) {
      await write([PREFERENCES], (transaction) =>
        transaction.put(PREFERENCES, preferences, PREFERENCES_KEY),
      );
    },
    status: () => backing.status(),
    requestPersistence: () => backing.requestPersistence(),
    close: () => backing.close(),
  };
}

/**
 * The schema's history, in order: each step takes the database from the version before to its
 * own. A step that changes data shapes rewrites records here, in the upgrade transaction.
 */
const MIGRATIONS: readonly {
  readonly version: number;
  upgrade(db: IDBDatabase, transaction: IDBTransaction): void;
}[] = [
  {
    version: 1,
    upgrade: (db) => db.createObjectStore(EVENTS, { keyPath: 'id', autoIncrement: true }),
  },
  { version: 2, upgrade: (db) => db.createObjectStore(SESSIONS, { keyPath: 'id' }) },
  { version: 3, upgrade: (db) => db.createObjectStore(FAVOURITES, { keyPath: 'id' }) },
  { version: 4, upgrade: (db) => db.createObjectStore(SETTINGS) },
  {
    version: 5,
    upgrade(db) {
      db.createObjectStore(PREFERENCES);
      db.createObjectStore(META);
    },
  },
  {
    version: 6,
    upgrade(_db, transaction) {
      for (const name of [EVENTS, SESSIONS, FAVOURITES]) {
        const cursor = transaction.objectStore(name).openCursor();
        cursor.onsuccess = () => {
          const at = cursor.result;
          if (!at) return;
          if (isRetiredMode((at.value as { mode?: unknown }).mode)) at.delete();
          at.continue();
        };
      }
    },
  },
  {
    // ADHD became its own Mode (ticket 04): records of its old Deep Focus Preset move with it.
    version: 7,
    upgrade(_db, transaction) {
      for (const name of [EVENTS, SESSIONS, FAVOURITES]) {
        const cursor = transaction.objectStore(name).openCursor();
        cursor.onsuccess = () => {
          const at = cursor.result;
          if (!at) return;
          const moved = withMovedPreset(at.value);
          if (moved !== at.value) at.update(moved);
          at.continue();
        };
      }
    },
  },
];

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

/** The IndexedDB backing: requests inside one transaction, its failures typed. */
function indexedDbBacking(db: IDBDatabase): StoreBacking {
  let closed = false;
  // Another tab upgrading the database: step aside at once, so it never waits on this one.
  db.onversionchange = () => {
    closed = true;
    db.close();
  };
  const transaction = (names: readonly Area[], mode: IDBTransactionMode) => {
    if (closed)
      throw new StorageError('closed', 'AURA was updated in another tab; reload to save again.');
    try {
      return db.transaction([...names], mode);
    } catch (error) {
      throw storageError(error);
    }
  };
  const transactionFor = (each: IDBTransaction): StoreTransaction => ({
    all: <T>(area: Area) => request(each.objectStore(area).getAll() as IDBRequest<T[]>),
    get: <T>(area: Area, key: IDBValidKey) =>
      request(each.objectStore(area).get(key) as IDBRequest<T | undefined>),
    add: (area, value, key) =>
      request(
        key === undefined
          ? each.objectStore(area).add(value)
          : each.objectStore(area).add(value, key),
      ).then(() => undefined),
    put: (area, value, key) =>
      request(
        key === undefined
          ? each.objectStore(area).put(value)
          : each.objectStore(area).put(value, key),
      ).then(() => undefined),
    delete: (area, key) => request(each.objectStore(area).delete(key)).then(() => undefined),
    clear: (area) => request(each.objectStore(area).clear()).then(() => undefined),
  });

  return {
    implementation: 'indexeddb',
    async transact(areas, mode, work) {
      const each = transaction(areas, mode);
      const done = transactionDone(each);
      try {
        const result = await work(transactionFor(each));
        await done;
        return result;
      } catch (error) {
        try {
          each.abort();
        } catch {
          // Already aborted or completed; the failure is the one to report.
        }
        await done.catch(() => undefined);
        throw storageError(error);
      }
    },
    async status() {
      const migrations = (await readMeta()) ?? [];
      return {
        implementation: 'indexeddb',
        schemaVersion: db.version,
        migrations,
        ...(await browserStatus()),
      };
    },
    requestPersistence: askToPersist,
    close() {
      closed = true;
      db.close();
    },
  };

  async function readMeta(): Promise<MigrationRecord[] | undefined> {
    const each = transaction([META], 'readonly');
    try {
      const result = request(
        each.objectStore(META).get(MIGRATIONS_KEY) as IDBRequest<MigrationRecord[] | undefined>,
      );
      await transactionDone(each);
      return await result;
    } catch (error) {
      throw storageError(error);
    }
  }
}

/**
 * Open (creating if needed) the personalisation database. The repository above owns the
 * contract; this function only opens the connection and applies the schema's migrations.
 */
export async function createIndexedDbStore(
  name: string = DATABASE_NAME,
  factory: IDBFactory = indexedDB,
): Promise<PersonalisationStore> {
  const open = factory.open(name, DATABASE_VERSION);
  open.onupgradeneeded = (event) => {
    const db = open.result;
    const upgrade = open.transaction;
    if (!upgrade) return;
    const from = event.oldVersion;
    const to = event.newVersion ?? DATABASE_VERSION;
    // Each step brings the database from the version before it, in order, inside the one
    // upgrade transaction: all of them apply, or none.
    for (const step of MIGRATIONS) {
      if (step.version > from && step.version <= to) step.upgrade(db, upgrade);
    }
    const meta = upgrade.objectStore(META);
    const read = meta.get(MIGRATIONS_KEY);
    read.onsuccess = () => {
      const log = (read.result as MigrationRecord[] | undefined) ?? [];
      meta.put([...log, { from, to, at: Date.now() }], MIGRATIONS_KEY);
    };
  };
  let db: IDBDatabase;
  try {
    db = await request(open);
  } catch (error) {
    throw storageError(error);
  }
  return createStore(indexedDbBacking(db));
}

/** One event's key: its own id, or the next number after the ones stored. */
function nextEventId(events: ReadonlyMap<IDBValidKey, unknown>): number {
  return Math.max(0, ...([...events.keys()] as number[])) + 1;
}

/**
 * The memory backing: for tests that need many events quickly, and the app's fallback where
 * IndexedDB is unavailable. A write transaction works on a copy and commits it only on success,
 * so the repository's all-or-nothing rules hold here too. Nothing outlives the page.
 */
function memoryBacking(): StoreBacking {
  const areas = new Map<Area, Map<IDBValidKey, unknown>>(
    [EVENTS, SESSIONS, FAVOURITES, SETTINGS, PREFERENCES, META].map((area) => [area, new Map()]),
  );
  const area = (name: Area) => {
    const found = areas.get(name);
    if (!found) throw new Error(`No memory area ${name}.`);
    return found;
  };
  return {
    implementation: 'memory',
    transact(names, mode, work) {
      const working = new Map<Area, Map<IDBValidKey, unknown>>();
      for (const name of names) working.set(name, new Map(area(name)));
      const copy = (name: Area) => {
        const found = working.get(name);
        if (!found) throw new Error(`Area ${name} is not in this transaction.`);
        return found;
      };
      const keyOf = (name: Area, value: unknown): IDBValidKey => {
        if (name === EVENTS) {
          const id = (value as { id?: unknown }).id;
          return typeof id === 'number' ? id : nextEventId(copy(EVENTS));
        }
        const id = (value as { id?: unknown }).id;
        if (typeof id !== 'string') throw new Error(`${name} record has no id.`);
        return id;
      };
      const transaction: StoreTransaction = {
        all: <T>(name: Area) => Promise.resolve([...copy(name).values()] as T[]),
        get: <T>(name: Area, key: IDBValidKey) =>
          Promise.resolve(copy(name).get(key) as T | undefined),
        add: (name, value, key) => {
          const id = key ?? keyOf(name, value);
          if (copy(name).has(id)) throw new Error(`Duplicate key ${String(id)} in ${name}.`);
          const stored =
            name === EVENTS && (value as { id?: unknown }).id === undefined
              ? { ...(value as object), id }
              : value;
          copy(name).set(id, stored);
        },
        put: (name, value, key) => {
          copy(name).set(key ?? keyOf(name, value), value);
        },
        delete: (name, key) => {
          copy(name).delete(key);
        },
        clear: (name) => {
          copy(name).clear();
        },
      };
      // A write-only job (a session, a preference) commits before this call returns, so a
      // pagehide handler's un-awaited save is never lost to a microtask; a job that reads and
      // writes commits when its promise settles.
      const result = work(transaction);
      const commit = () => {
        if (mode === 'readwrite') for (const name of names) areas.set(name, copy(name));
      };
      if (result instanceof Promise) {
        return result.then((value) => {
          commit();
          return value;
        });
      }
      commit();
      return Promise.resolve(result);
    },
    status: () =>
      Promise.resolve({
        implementation: 'memory',
        schemaVersion: DATABASE_VERSION,
        migrations: [],
        persisted: false,
        usage: null,
      }),
    requestPersistence: () => Promise.resolve(false),
    close() {},
  };
}

/** An in-memory store with the same contract as IndexedDB, through the same repository. */
export function createMemoryStore(): PersonalisationStore {
  return createStore(memoryBacking());
}

/**
 * The Local Store for the app: IndexedDB, or the in-memory store with the same contract where
 * IndexedDB can't be opened (blocked, or a private window that refuses it). The status says
 * which, so the interface can say plainly that nothing will be saved.
 */
export async function openLocalStore(
  name: string = DATABASE_NAME,
  /** Null where the browser has no IndexedDB at all. */
  factory: IDBFactory | null = (globalThis.indexedDB as IDBFactory | undefined) ?? null,
): Promise<PersonalisationStore> {
  if (!factory) return createMemoryStore();
  try {
    return await createIndexedDbStore(name, factory);
  } catch {
    return createMemoryStore();
  }
}
