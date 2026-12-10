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
  DEFAULT_UI_SETTINGS,
  readSettings,
  SETTINGS_KEY,
  type SettingsRepository,
  type UiSettings,
} from './settings.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from './soundscape-catalogue.ts';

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
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): Promise<SettingsRepository> {
  let settings: UiSettings = DEFAULT_UI_SETTINGS;
  try {
    const stored = await store.preferences();
    if (stored !== undefined) {
      settings = readSettings(stored, catalogue);
    } else {
      const old = legacy?.getItem(SETTINGS_KEY) ?? null;
      if (old !== null) {
        settings = readSettings(JSON.parse(old), catalogue);
        await store.putPreferences(settings);
        legacy?.removeItem(SETTINGS_KEY);
      }
    }
  } catch (error) {
    storage.report(error);
  }
  const listeners = new Set<() => void>();
  const adopt = (next: UiSettings) => {
    settings = readSettings(next, catalogue);
    for (const listener of listeners) listener();
  };
  return {
    load: () => settings,
    save(next) {
      adopt(next);
      store.putPreferences(settings).catch((error: unknown) => storage.report(error));
    },
    adopt,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
