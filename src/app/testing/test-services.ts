/**
 * The App's test wiring: the recording engine behind the real engine host, personalisation on
 * the in-memory store, and in-memory settings. Only the factories differ from production.
 */
import {
  createMemoryStore,
  createPersonalisation,
  type PersonalisationStore,
} from '../../personalisation/index.ts';
import { FLAGSHIP_PRESETS, PRESETS, type ModePreset } from '../../engine/index.ts';
import { createStorageService } from '../storage.ts';
import { createEngineHost, type HostContext } from '../engine-host.ts';
import type { EngineAssets } from '../engine-assets.ts';
import type { PlatformSignals } from '../platform-signals.ts';
import { createPersonalisationHost } from '../personalisation-host.ts';
import type { AppServices } from '../services.ts';
import { createMemorySettings, type UiSettings } from '../settings.ts';
import { createSoundscapeCatalogue } from '../soundscape-catalogue.ts';
import { createFakeEngine, type FakeEngine } from './fake-engine.ts';

export interface TestServicesOptions {
  /** Throw on creating the context, as a browser without Web Audio would. */
  readonly noWebAudio?: boolean;
  /** The context never reaches `running` (the browser hasn't allowed sound). */
  readonly blocked?: boolean;
  /** Loading the engine's worklet module fails outright. */
  readonly failPrepare?: boolean;
  readonly settings?: Partial<UiSettings>;
  /** The store reports that nothing can be saved (a private window refusing IndexedDB). */
  readonly noSaving?: boolean;
  /** A pause's grace before the session ends, ms (default 0 in tests: a pause ends it). */
  readonly sessionGraceMs?: number;
  /** Scripted platform signals (device changes, lock screen, other tabs). */
  readonly signals?: PlatformSignals;
  /** Wall-clock time for the App and personalisation, ms (default: a clock the test moves). */
  readonly clock?: () => number;
  /** The Presets the engine is built with (default `PRESETS`). */
  readonly presets?: readonly ModePreset[];
  /**
   * The Soundscapes offered. Default: every Preset, the flagships too, each category starting
   * on its flagship, so suites can drive every control (the macros, the Sleep timer) whatever
   * ships; `SOUNDSCAPES` with no `settings.soundscapes` is the app as it ships.
   */
  readonly soundscapes?: readonly ModePreset[];
  /** The recorded assets to install on every engine (default none: the tests' engines need none). */
  readonly assets?: EngineAssets<HostContext>;
}

export interface TestServices {
  readonly services: AppServices;
  /** The engine created last (null before the first start). */
  engine(): FakeEngine | null;
  readonly engines: readonly FakeEngine[];
  /** The stand-in context: set its state to simulate the system pausing audio. */
  readonly context: StandInContext;
  /** The Local Store behind personalisation and preferences. */
  readonly store: PersonalisationStore;
  /** Move the default clock forward, ms. */
  advance(ms: number): void;
}

/** A context without audio: its state is what tests script, and suspensions are counted. */
export interface StandInContext extends HostContext {
  state: string;
  suspensions: number;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

/** Short enough for tests to wait on. */
export const TEST_POLL_MS = 20;
export const TEST_BLOCKED_AFTER_MS = 150;

export function createTestServices(options: TestServicesOptions = {}): TestServices {
  const presets = options.presets ?? PRESETS;
  const catalogue = createSoundscapeCatalogue(presets, options.soundscapes ?? presets);
  const engines: FakeEngine[] = [];
  /** Every stand-in context opened; a closed one is replaced by a fresh one, as in a browser. */
  const contexts: StandInContext[] = [];
  const freshContext = (): StandInContext => {
    const context: StandInContext = {
      state: options.blocked ? 'suspended' : 'running',
      suspensions: 0,
      resume() {
        // A browser holding sound back never lets the context run.
        if (!options.blocked && context.state === 'suspended') context.state = 'running';
        return Promise.resolve();
      },
      suspend() {
        context.suspensions += 1;
        context.state = 'suspended';
        return Promise.resolve();
      },
    };
    return context;
  };
  contexts.push(freshContext());
  const audio = createEngineHost<HostContext>({
    openContext() {
      if (options.noWebAudio) throw new Error('AudioContext is not defined');
      const latest = contexts.at(-1);
      if (latest && latest.state !== 'closed') return latest;
      const next = freshContext();
      contexts.push(next);
      return next;
    },
    prepare: () =>
      options.failPrepare ? Promise.reject(new Error('module failed')) : Promise.resolve(),
    createEngine(_context, seed) {
      const engine = createFakeEngine(seed ?? 1, catalogue.presets);
      engines.push(engine);
      return engine;
    },
    pollMs: TEST_POLL_MS,
    ...(options.assets ? { assets: options.assets } : {}),
    ...(options.signals ? { signals: options.signals } : {}),
    describe: (snapshot) => ({ title: snapshot.mode, artist: 'AURA' }),
    now: () => clock(),
    blockedAfterMs: TEST_BLOCKED_AFTER_MS,
  });
  const memory = createMemoryStore();
  // The memory store stands in for IndexedDB here, and says so unless a test asks otherwise.
  const store: PersonalisationStore = {
    ...memory,
    status: async () => ({
      ...(await memory.status()),
      implementation: options.noSaving ? 'memory' : 'indexeddb',
    }),
  };
  // A clock the test moves by hand, starting at the real time.
  let offset = 0;
  const clock = options.clock ?? (() => Date.now() + offset);
  const personalisation = createPersonalisationHost(
    () => Promise.resolve(createPersonalisation({ store, clock, appVersion: 'test' })),
    clock,
  );
  return {
    services: {
      audio,
      personalisation,
      // The visualisation is off unless a test asks for it: software WebGL in every test page
      // would slow the whole suite, and only the visualisation's own tests look at it.
      // Each category starts on its flagship, chosen, unless a test says otherwise.
      settings: createMemorySettings(
        {
          visualisation: 'off',
          soundscapes: Object.fromEntries(FLAGSHIP_PRESETS.map(({ mode, id }) => [mode, id])),
          ...options.settings,
        },
        catalogue,
      ),
      now: clock,
      storage: createStorageService(store),
      sessionGraceMs: options.sessionGraceMs ?? 0,
      catalogue,
    },
    advance: (ms) => {
      offset += ms;
    },
    engine: () => engines.at(-1) ?? null,
    engines,
    get context() {
      return contexts.at(-1) ?? freshContext();
    },
    store,
  };
}
