/**
 * The App's injected dependencies (handoff 5): the engine host, the personalisation host and
 * the settings repository. The UI reaches each only through this context and never constructs
 * one; production wiring is in `production.ts`, the tests' in `testing/test-services.ts`.
 */
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { EngineHost, HostState } from './engine-host.ts';
import type { PersonalisationHost } from './personalisation-host.ts';
import type { SettingsRepository, UiSettings } from './settings.ts';
import type { StorageService } from './storage.ts';

export interface AppServices {
  readonly audio: EngineHost;
  readonly personalisation: PersonalisationHost;
  readonly settings: SettingsRepository;
  /** Wall-clock time, ms since the epoch: the session timer's and history's clock. */
  readonly now: () => number;
  /** The Local Store's status and problems. */
  readonly storage: StorageService;
  /** How long a pause may last and still continue the session, ms (default a minute). */
  readonly sessionGraceMs?: number;
}

export const ServicesContext = createContext<AppServices | null>(null);

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('The App renders inside ServicesContext.');
  return services;
}

/** The engine host's state: the engine's own snapshot, plus anything in the way of sound. */
export function useHostState(): HostState {
  const { audio } = useServices();
  return useSyncExternalStore(audio.subscribe, audio.getState);
}

/** The UI settings, live: components re-render when any is saved. */
export function useUiSettings(): UiSettings {
  const { settings } = useServices();
  return useSyncExternalStore(settings.subscribe, settings.load);
}

/** The latest storage problem, live. */
export function useStorageProblem() {
  const { storage } = useServices();
  return useSyncExternalStore(storage.subscribe, storage.problem);
}
