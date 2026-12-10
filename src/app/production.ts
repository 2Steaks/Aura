/**
 * The App's production wiring: the live engine, the Local Store (IndexedDB, or memory where the
 * browser refuses it) behind personalisation and the interface's preferences.
 */
import { createPersonalisation, openLocalStore } from '../personalisation/index.ts';
import { APP_VERSION } from './app-version.ts';
import { createLiveEngineHost } from './liveEngine.ts';
import { createPersonalisationHost } from './personalisation-host.ts';
import type { AppServices } from './services.ts';
import { createSettingsCodec } from './settings.ts';
import { detectPlatform } from './settings-screen/background.ts';
import { SOUNDSCAPE_CATALOGUE } from './soundscape-catalogue.ts';
import { createStorageService, createStoreSettings } from './storage.ts';

export async function createProductionServices(): Promise<AppServices> {
  const store = await openLocalStore();
  const storage = createStorageService(store);
  const personalisation = createPersonalisation({
    store,
    clock: () => Date.now(),
    appVersion: APP_VERSION,
  });
  return {
    audio: createLiveEngineHost(SOUNDSCAPE_CATALOGUE),
    personalisation: createPersonalisationHost(() => Promise.resolve(personalisation)),
    settings: await createStoreSettings(
      store,
      storage,
      undefined,
      createSettingsCodec({ platform: detectPlatform(), catalogue: SOUNDSCAPE_CATALOGUE }),
    ),
    now: () => Date.now(),
    storage,
    catalogue: SOUNDSCAPE_CATALOGUE,
    // The e2e build shortens the pause grace so suites needn't wait a minute; the app keeps it.
    ...(import.meta.env.VITE_AURA_SESSION_GRACE_MS
      ? { sessionGraceMs: Number(import.meta.env.VITE_AURA_SESSION_GRACE_MS) }
      : {}),
  };
}
