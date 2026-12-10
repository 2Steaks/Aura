/**
 * The interface's view of the Local Store (handoff 6): its status, asking the browser to keep
 * the data, and storage problems reported calmly while playback carries on. Preferences live
 * in the store; `createStoreSettings` gives the UI its synchronous settings repository over
 * them, carrying over what earlier versions kept in localStorage.
 */
import {
  StorageError,
  type PersonalisationStore,
  type StoreStatus,
} from '../personalisation/index.ts';
import {
  createSettingsCodec,
  SETTINGS_KEY,
  type SettingsCodec,
  type SettingsRepository,
  type UiSettings,
} from './settings.ts';

export interface StorageService {
  status(): Promise<StoreStatus>;
  /** Ask the browser to keep AURA's data; once is enough, later calls are cheap. */
  requestPersistence(): Promise<boolean>;
  /** The latest storage problem, if any (for `useSyncExternalStore`). */
  problem(): StorageError | null;
  report(error: unknown): void;
  dismissProblem(): void;
  subscribe(listener: () => void): () => void;
}

export function createStorageService(store: PersonalisationStore): StorageService {
  let problem: StorageError | null = null;
  let asked: Promise<boolean> | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    status: () => store.status(),
    requestPersistence: () => (asked ??= store.requestPersistence()),
    problem: () => problem,
    report(error) {
      problem =
        error instanceof StorageError
          ? error
          : new StorageError('failed', error instanceof Error ? error.message : String(error));
      notify();
    },
    dismissProblem() {
      problem = null;
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** localStorage, if this browser lets AURA use it. */
function legacyStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The UI settings over the Local Store: read once here, then served from memory (so `load` is
 * synchronous and stable) and written through on every save. Settings kept in localStorage by
 * earlier versions are carried over on first run, then removed from there.
 */
export async function createStoreSettings(
  store: PersonalisationStore,
  storage: StorageService,
  legacy: Storage | null = legacyStorage(),
  codec: SettingsCodec = createSettingsCodec({ platform: 'desktop' }),
): Promise<SettingsRepository> {
  let settings: UiSettings = codec.defaults;
  try {
    const stored = await store.preferences();
    if (stored !== undefined) {
      settings = codec.decode(stored);
    } else {
      const old = legacy?.getItem(SETTINGS_KEY) ?? null;
      if (old !== null) {
        settings = codec.decode(JSON.parse(old));
        await store.putPreferences(codec.encode(settings));
        legacy?.removeItem(SETTINGS_KEY);
      }
    }
  } catch (error) {
    storage.report(error);
  }
  const listeners = new Set<() => void>();
  const adopt = (next: UiSettings) => {
    settings = codec.decode(next);
    for (const listener of listeners) listener();
  };
  return {
    defaults: codec.defaults,
    decode: codec.decode,
    load: () => settings,
    save(next) {
      adopt(next);
      store.putPreferences(codec.encode(settings)).catch((error: unknown) => storage.report(error));
    },
    adopt,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
