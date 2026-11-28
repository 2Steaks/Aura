/** The App's production wiring: the live engine, IndexedDB personalisation, localStorage settings. */
import { createIndexedDbStore, createPersonalisation } from '../personalisation/index.ts';
import { APP_VERSION } from './app-version.ts';
import { createLiveEngineHost } from './liveEngine.ts';
import { createPersonalisationHost } from './personalisation-host.ts';
import type { AppServices } from './services.ts';
import { createLocalSettings } from './settings.ts';

export function createProductionServices(): AppServices {
  return {
    audio: createLiveEngineHost(),
    personalisation: createPersonalisationHost(() =>
      createIndexedDbStore().then((store) =>
        createPersonalisation({ store, clock: () => Date.now(), appVersion: APP_VERSION }),
      ),
    ),
    settings: createLocalSettings(),
    now: () => Date.now(),
  };
}
