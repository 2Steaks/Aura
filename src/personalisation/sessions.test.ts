/**
 * Sessions and history (personalisation, handoff 4, ticket 04), through the facade with a fixed
 * clock: what each way of ending teaches, crash recovery, and deletion that leaves the profile
 * exactly as if the session had never happened.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createIndexedDbStore,
  createMemoryStore,
  createPersonalisation,
  LONG_SESSION_MS,
  SHORT_SESSION_MS,
  type PersonalisationStore,
  type SessionEndReason,
} from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);
const MINUTE = 60_000;

function facade(store: PersonalisationStore = createMemoryStore(), start = NOW) {
  const clock = { now: start };
  return {
    store,
    clock,
    personalisation: createPersonalisation({ store, clock: () => clock.now }),
  };
}

/** A profile leaning to less movement in Sleep, from taps outside any session. */
async function leaned() {
  const setup = facade();
  for (let i = 0; i < 5; i++) await setup.personalisation.recordFeedback('sleep', 'movement', -1);
  return setup;
}

/** Movement in Sleep before and after one session of `length` ended by `reason`. */
async function afterSession(length: number, reason: SessionEndReason) {
  const { clock, personalisation } = await leaned();
  const before = (await personalisation.preference('sleep')).movement;
  const { id } = await personalisation.startSession('sleep');
  clock.now += length;
  await personalisation.endSession(id, reason);
  const after = (await personalisation.preference('sleep')).movement;
  return { before, after };
}

describe('what a session teaches', () => {
  it('a long session the listener stopped mildly confirms what played', async () => {
    const { before, after } = await afterSession(LONG_SESSION_MS + MINUTE, 'user-stop');
    expect(after.evidence).toBeGreaterThan(before.evidence);
    expect(after.lean).toBeLessThan(before.lean);
    // The weakest signal: less than a single tap would add.
    expect(after.evidence - before.evidence).toBeLessThan(0.5);
  });

  it('a long session ended by the sleep timer also confirms it', async () => {
    const { before, after } = await afterSession(LONG_SESSION_MS + MINUTE, 'sleep-timer');
    expect(after.evidence).toBeGreaterThan(before.evidence);
  });

  it('a very short session the listener stopped weakly counts against it', async () => {
    const { before, after } = await afterSession(SHORT_SESSION_MS / 2, 'user-stop');
    expect(Math.abs(after.lean)).toBeLessThan(Math.abs(before.lean));
    expect(Math.abs(after.lean)).toBeGreaterThan(Math.abs(before.lean) * 0.8);
  });

  it('interruptions, closed tabs and short sleep-timer sessions never count', async () => {
    for (const [length, reason] of [
      [SHORT_SESSION_MS / 2, 'interruption'],
      [LONG_SESSION_MS * 2, 'interruption'],
      [SHORT_SESSION_MS / 2, 'unexpected'],
      [SHORT_SESSION_MS / 2, 'sleep-timer'],
    ] as const) {
      const { after } = await afterSession(length, reason);
      // Exactly as if no session had happened, at the same moment (old evidence decays).
      const without = await leaned();
      without.clock.now += length;
      expect(after).toEqual((await without.personalisation.preference('sleep')).movement);
    }
  });

  it('a session of the designed sound (no lean) has nothing to confirm or reject', async () => {
    const { clock, personalisation } = facade();
    const { id } = await personalisation.startSession('relax');
    clock.now += LONG_SESSION_MS * 2;
    await personalisation.endSession(id, 'user-stop');
    expect((await personalisation.preference('relax')).movement.evidence).toBe(0);
  });
});

describe('history and recovery', () => {
  it('lists sessions newest first, with length, ending and feedback', async () => {
    const { clock, personalisation } = facade();
    const first = await personalisation.startSession('deep-focus');
    await personalisation.recordFeedback('deep-focus', 'brightness', -1, first.id);
    clock.now += 30 * MINUTE;
    await personalisation.endSession(first.id, 'user-stop');
    clock.now += MINUTE;
    const second = await personalisation.startSession('creative');
    const [latest, earlier] = await personalisation.history();
    expect(latest).toMatchObject({ id: second.id, mode: 'creative', durationMs: null });
    expect(earlier).toMatchObject({
      id: first.id,
      endReason: 'user-stop',
      durationMs: 30 * MINUTE,
      feedbackCount: 1,
    });
  });

  it('a session left open by a closed tab is recovered as ended unexpectedly', async () => {
    const store = createMemoryStore();
    const crashed = facade(store);
    const { id } = await crashed.personalisation.startSession('sleep');
    crashed.clock.now += 5 * MINUTE;
    await crashed.personalisation.recordFeedback('sleep', 'movement', -1, id);
    // The tab closes; later the app starts again with a new facade on the same store.
    const reopened = facade(store, NOW + 60 * MINUTE);
    await reopened.personalisation.startSession('sleep');
    const recovered = (await reopened.personalisation.history()).find((each) => each.id === id);
    expect(recovered).toMatchObject({ endReason: 'unexpected', durationMs: 5 * MINUTE });
  });

  it('deleting a session leaves the profile exactly as if it had never happened', async () => {
    // With the session: taps outside, then a long session with feedback inside it.
    const { clock, personalisation } = await leaned();
    const { id } = await personalisation.startSession('sleep');
    await personalisation.recordFeedback('sleep', 'brightness', 1, id);
    clock.now += LONG_SESSION_MS * 2;
    await personalisation.endSession(id, 'user-stop');
    await personalisation.deleteSession(id);
    // Without it: the same taps, nothing else, at the same clock time.
    const never = await leaned();
    never.clock.now = clock.now;
    expect(await personalisation.preference('sleep')).toEqual(
      await never.personalisation.preference('sleep'),
    );
    expect(await personalisation.history()).toEqual([]);
  });
});

describe('sessions on IndexedDB', () => {
  let store: PersonalisationStore;
  beforeEach(async () => {
    store = await createIndexedDbStore('aura-personalisation-test');
    await store.deleteAll();
  });
  afterEach(() => store.close());

  it('keeps sessions across re-opening, and deletes a session with its events', async () => {
    const { personalisation } = facade(store);
    const { id } = await personalisation.startSession('relax');
    await personalisation.recordFeedback('relax', 'density', 1, id);
    await personalisation.recordFeedback('relax', 'density', 1);
    store.close();
    store = await createIndexedDbStore('aura-personalisation-test');
    const again = facade(store);
    expect((await again.personalisation.history()).map((each) => each.id)).toEqual([id]);
    await again.personalisation.deleteSession(id);
    expect(await again.personalisation.history()).toEqual([]);
    // The feedback outside the session stays.
    expect((await again.personalisation.preference('relax')).density.evidence).toBeCloseTo(1, 6);
  });
});

describe('sessions for the interface (handoff 5)', () => {
  /** A snapshot of an engine in Relax (not playing: no render needed). */
  async function relaxSnapshot() {
    const { createEngine, createRandomSource } = await import('../engine/index.ts');
    const { offlineContext } = await import('../testing/render-harness.ts');
    const engine = createEngine({ context: offlineContext(1), random: createRandomSource(5) });
    engine.setMode('relax');
    engine.setMacro('movement', 0.2);
    return engine.getState();
  }

  it('keeps the Preset a session started with, to resume it', async () => {
    const { personalisation } = facade();
    await personalisation.startSession('relax', 'relax.flagship');
    const [session] = await personalisation.history();
    expect(session?.preset).toBe('relax.flagship');
  });

  it('the last checkpoint gives a session left open by a killed page its real length', async () => {
    const { clock, personalisation } = facade();
    const { id } = await personalisation.startSession('sleep');
    clock.now += 25 * MINUTE;
    await personalisation.touchSession(id);
    clock.now += 2 * MINUTE;
    // The tab closed; the next start recovers the session.
    await personalisation.startSession('sleep');
    const recovered = (await personalisation.history()).find((each) => each.id === id);
    expect(recovered?.endReason).toBe('unexpected');
    expect(recovered?.durationMs).toBe(25 * MINUTE);
  });

  it('a session can be rated after it ended, as heard at its end', async () => {
    const { clock, personalisation } = facade();
    const { id } = await personalisation.startSession('relax');
    clock.now += 10 * MINUTE;
    await personalisation.endSession(id, 'user-stop', await relaxSnapshot());
    expect((await personalisation.history())[0]?.rating).toBeNull();
    const before = (await personalisation.preference('relax')).movement;
    expect(await personalisation.rateSession(id, true)).toBe(true);
    const [session] = await personalisation.history();
    expect(session?.rating).toBe(true);
    expect(session?.fingerprint?.mode).toBe('relax');
    // Liking a low-movement sound leans towards less movement.
    expect((await personalisation.preference('relax')).movement.lean).toBeLessThan(before.lean);
    // Changing one's mind: the latest rating is shown.
    await personalisation.rateSession(id, false);
    expect((await personalisation.history())[0]?.rating).toBe(false);
  });

  it('a session without what was audible can’t be rated', async () => {
    const { personalisation } = facade();
    const { id } = await personalisation.startSession('relax');
    await personalisation.endSession(id, 'user-stop');
    expect(await personalisation.rateSession(id, true)).toBe(false);
    expect(await personalisation.rateSession('no-such-session', true)).toBe(false);
    expect((await personalisation.history())[0]?.rating).toBeNull();
  });
});
