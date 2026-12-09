/**
 * The listening personalisation host (architecture review): a macro drag settles into the
 * session it started in, even when that session ends before the settle timer fires.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStore, createPersonalisation } from '../personalisation/index.ts';
import { ADJUSTMENT_SETTLE_MS, createPersonalisationHost } from './personalisation-host.ts';

const NOW = Date.UTC(2026, 11, 9, 12);

function setup() {
  const personalisation = createPersonalisation({
    store: createMemoryStore(),
    clock: () => NOW,
  });
  const host = createPersonalisationHost(
    async () => personalisation,
    () => NOW,
  );
  return { personalisation, host };
}

afterEach(() => vi.useRealTimers());

describe('a macro drag', () => {
  it('settles into the session it started in, never the next one', async () => {
    vi.useFakeTimers();
    const { personalisation, host } = setup();
    await host.startSession('relax');
    const first = host.sessionId();
    host.noteMacro('relax', 'movement', 0.5, 0.7);
    await host.endSession('user-stop');
    await host.startSession('relax');
    const second = host.sessionId();
    expect(first).not.toBeNull();
    expect(second).not.toBe(first);

    await vi.advanceTimersByTimeAsync(ADJUSTMENT_SETTLE_MS);
    const { events } = await personalisation.exportData();
    const adjustment = events.find((event) => event.type === 'adjustment');
    expect(adjustment?.sessionId).toBe(first);
    expect(adjustment?.sessionId).not.toBe(second);
  });
});
