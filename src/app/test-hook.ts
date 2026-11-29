/**
 * A read-only window onto the engine for the end-to-end suites (QA, handoff 7): its snapshot and
 * output level. Compiled in only when `VITE_AURA_TEST_HOOK` is set (the e2e build); the
 * production bundle has none of it, which `e2e/offline.test.ts` checks.
 */
import type { EngineHost } from './engine-host.ts';

declare global {
  interface Window {
    __aura?: {
      readonly state: () => ReturnType<EngineHost['getState']>;
      readonly outputLevel: () => ReturnType<EngineHost['outputLevel']>;
    };
  }
}

export function installTestHook(audio: EngineHost): void {
  if (import.meta.env.VITE_AURA_TEST_HOOK !== '1') return;
  window.__aura = { state: () => audio.getState(), outputLevel: () => audio.outputLevel() };
}
