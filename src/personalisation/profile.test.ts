/**
 * The profile view, undo and lock (personalisation, handoff 4, ticket 08), through the facade
 * with a fixed clock, plus the copy rule: explanations describe sound, nothing else.
 */
import { describe, expect, it } from 'vitest';
import { createEngine, MODE_IDS, PREFERENCE_DIMENSIONS, type MacroId } from '../engine/index.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { createMemoryStore, createPersonalisation, HALF_LIFE_MS } from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);
const DAY = 24 * 60 * 60 * 1000;

function facade() {
  const clock = { now: NOW };
  const personalisation = createPersonalisation({
    store: createMemoryStore(),
    clock: () => clock.now,
  });
  return { clock, personalisation };
}

const sleepState = (macros: Partial<Record<MacroId, number>>) => {
  const engine = createEngine({ context: offlineContext(1) });
  engine.setMode('sleep');
  for (const [id, value] of Object.entries(macros)) engine.setMacro(id as MacroId, value);
  return engine.getState();
};

describe('profile view', () => {
  it('explains each learned preference, with counts that match the recorded signals', async () => {
    const { clock, personalisation } = facade();
    for (let i = 0; i < 3; i++) await personalisation.recordFeedback('sleep', 'movement', -1);
    clock.now += 7 * DAY;
    for (let i = 0; i < 2; i++) await personalisation.recordAdjustment('sleep', 'movement', -1);
    clock.now += 7 * DAY;
    await personalisation.rate(sleepState({ movement: 0.2 }), true);
    const { movement, brightness } = await personalisation.profile('sleep');
    expect(movement).toMatchObject({
      direction: 'less',
      locked: false,
      evidence: { directional: 3, adjustment: 2, rating: 1, favourite: 0, session: 0 },
      since: NOW,
    });
    expect(movement.explanation).toBe(
      `Less movement in Sleep, based on 3 taps, 2 adjustments and 1 rating over the last 2 weeks (confidence ${Math.round(movement.confidence * 100)}%).`,
    );
    expect(brightness.direction).toBe('none');
    expect(brightness.explanation).toBe('No preference learned for brightness in Sleep yet.');
  });

  it('says when a preference is carried over from other Modes', async () => {
    const { personalisation } = facade();
    for (let i = 0; i < 8; i++) await personalisation.recordFeedback('relax', 'brightness', -1);
    const { brightness } = await personalisation.profile('deep-focus');
    expect(brightness.direction).toBe('less');
    expect(brightness.explanation).toContain('carried over from your other Modes');
  });
});

describe('undo and lock', () => {
  it('undo returns the bias to the designed sound, then new evidence builds again', async () => {
    const { clock, personalisation } = facade();
    for (let i = 0; i < 6; i++) await personalisation.recordFeedback('sleep', 'movement', -1);
    // Evidence in another Mode would carry over: undo cancels that too.
    for (let i = 0; i < 6; i++) await personalisation.recordFeedback('relax', 'movement', -1);
    clock.now += 1000;
    await personalisation.undo('sleep', 'movement');
    expect((await personalisation.bias('sleep')).lean.movement).toBe(0);
    expect((await personalisation.profile('sleep')).movement.direction).toBe('none');
    // Other dimensions and Modes are untouched.
    expect((await personalisation.bias('relax')).lean.movement).toBeLessThan(0);
    clock.now += 1000;
    for (let i = 0; i < 3; i++) await personalisation.recordFeedback('sleep', 'movement', 1);
    const after = (await personalisation.bias('sleep')).lean.movement;
    expect(after).toBeGreaterThan(0);
    expect((await personalisation.profile('sleep')).movement.evidence.directional).toBe(3);
  });

  it('lock holds the bias steady through new evidence and time; unlocking ignores what came while locked', async () => {
    const { clock, personalisation } = facade();
    for (let i = 0; i < 4; i++) await personalisation.recordFeedback('deep-focus', 'brightness', 1);
    clock.now += 1000;
    const held = (await personalisation.bias('deep-focus')).lean.brightness;
    await personalisation.setLocked('deep-focus', 'brightness', true);
    for (let i = 0; i < 10; i++)
      await personalisation.recordFeedback('deep-focus', 'brightness', -1);
    clock.now += HALF_LIFE_MS;
    expect((await personalisation.bias('deep-focus')).lean.brightness).toBeCloseTo(held, 12);
    expect((await personalisation.profile('deep-focus')).brightness.locked).toBe(true);
    await personalisation.setLocked('deep-focus', 'brightness', false);
    // Unlocked: the ten taps made while locked still don't count; the old evidence decays again.
    const unlocked = (await personalisation.bias('deep-focus')).lean.brightness;
    expect(unlocked).toBeGreaterThan(0);
    expect(unlocked).toBeLessThan(held);
  });
});

describe('copy', () => {
  it('describes sound characteristics only: no claims about focus, sleep, mood or wellbeing', async () => {
    const { clock, personalisation } = facade();
    const texts: string[] = [];
    for (const mode of MODE_IDS) {
      for (const dimension of PREFERENCE_DIMENSIONS) {
        texts.push(...Object.values(await personalisation.profile(mode)).map((p) => p.explanation));
        for (const direction of [-1, 1] as const) {
          for (let i = 0; i < 4; i++)
            await personalisation.recordFeedback(mode, dimension, direction);
          clock.now += DAY;
          texts.push((await personalisation.profile(mode))[dimension].explanation);
          await personalisation.setLocked(mode, dimension, true);
          texts.push((await personalisation.profile(mode))[dimension].explanation);
          await personalisation.setLocked(mode, dimension, false);
          await personalisation.undo(mode, dimension);
        }
      }
    }
    const forbidden =
      /focus|concentrat|productiv|sleep|insomnia|rest(ful)?\b|relax|calm|stress|anxi|mood|wellbeing|well-being|health|brain|mind|cognit|creativ|energ|heal|therap|improv|help(s)? you/i;
    for (const text of texts) {
      // The Mode names themselves are names, not claims.
      const withoutNames = text.replace(/Deep Focus|Relax|Sleep/g, '');
      expect(withoutNames, text).not.toMatch(forbidden);
    }
    // Every Mode × dimension pair, both directions, locked and not: the sweep really ran.
    expect(texts.length).toBeGreaterThan(30 * MODE_IDS.length);
  });
});
