/**
 * Every engine the Audio Lifecycle controller makes gets the app's recorded assets, and the
 * rendered bed follows the snapshot (architecture review, candidate 4): start, reseed and a
 * recovered context all go through one install, and the bed update is asked for while it runs.
 */
import { describe, expect, it, vi } from 'vitest';
import type { HostState } from './engine-host.ts';
import { createTestServices } from './testing/test-services.ts';

/** Resolves once the host's state satisfies `done`. */
function until(
  host: { getState(): HostState; subscribe(listener: () => void): () => void },
  done: (state: HostState) => boolean,
): Promise<HostState> {
  return new Promise((resolve) => {
    if (done(host.getState())) return resolve(host.getState());
    const unsubscribe = host.subscribe(() => {
      if (!done(host.getState())) return;
      unsubscribe();
      resolve(host.getState());
    });
  });
}

describe('the engine’s recorded assets', () => {
  it('installs on every engine (start, reseed, recovery) and keeps the bed in step', async () => {
    const install = vi.fn<(context: unknown, engine: unknown) => Promise<void>>(async () => {});
    const update = vi.fn<(context: unknown, engine: unknown) => Promise<void>>(async () => {});
    const { services, context } = createTestServices({
      assets: { install, update },
    });
    const host = services.audio;
    host.start();
    await until(host, (state) => state.engine?.playing === true);
    expect(install).toHaveBeenCalledTimes(1);
    // The poll and the start both ask for the bed; one call is enough to prove the wiring.
    expect(update).toHaveBeenCalled();

    host.reseed(42);
    expect(install).toHaveBeenCalledTimes(2);

    // A context the browser closed: the next start recovers on a fresh one and installs again.
    context.state = 'closed';
    host.start();
    await until(host, (state) => state.engine?.playing === true);
    expect(install).toHaveBeenCalledTimes(3);
    expect(install.mock.calls.at(-1)?.[1]).not.toBe(install.mock.calls[0]?.[1]);
    host.dispose();
  }, 10_000);
});
