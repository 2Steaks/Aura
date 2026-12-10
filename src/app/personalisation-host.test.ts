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

describe('the session kernel', () => {
  it('owns the live session id; the data facade stays separate', async () => {
    const { host } = setup();
    expect(host.session.id()).toBeNull();
    await host.session.start('relax');
    const id = host.session.id();
    expect(id).not.toBeNull();
    await host.session.touch();
    await host.session.end('user-stop');
    expect(host.session.id()).toBeNull();
    // The data facade is reachable without the session kernel.
    expect(await (await host.open()).history()).toHaveLength(1);
  });
});

describe('a macro drag', () => {
  it('settles into the session it started in, never the next one', async () => {
    vi.useFakeTimers();
    const { personalisation, host } = setup();
    await host.session.start('relax');
    const first = host.session.id();
    host.session.noteMacro('relax', 'movement', 0.5, 0.7);
    await host.session.end('user-stop');
    await host.session.start('relax');
    const second = host.session.id();
    expect(first).not.toBeNull();
    expect(second).not.toBe(first);

    await vi.advanceTimersByTimeAsync(ADJUSTMENT_SETTLE_MS);
    const { events } = await personalisation.exportData();
    const adjustment = events.find((event) => event.type === 'adjustment');
    expect(adjustment?.sessionId).toBe(first);
    expect(adjustment?.sessionId).not.toBe(second);
  });
});
