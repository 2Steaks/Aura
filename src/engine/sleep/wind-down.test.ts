/**
 * Sleep timer decisions without an audio context: the wind-down's length, its schedule, a
 * steady fall to the end, the stop at the end, and smooth recovery after a cancel or extend.
 */
import { describe, expect, it } from 'vitest';
import { validateSoundscape } from '../soundscape/validate.ts';
import {
  createSleepTimer,
  MAX_WIND_DOWN_SECONDS,
  MIN_WIND_DOWN_SECONDS,
  RECOVERY_SECONDS,
  WIND_DOWN_FLOOR_DB,
  WIND_DOWN_HIGH_CUT_HZ,
  WIND_DOWN_RATE_SCALE,
  windDownSeconds,
  windDownTargets,
} from './wind-down.ts';

const TICK = 2;

/** Tick a timer every `TICK` seconds from `from` to `to`, collecting progress. */
function run(timer: ReturnType<typeof createSleepTimer>, from: number, to: number): number[] {
  const progress: number[] = [];
  for (let t = from; t <= to; t += TICK) progress.push(timer.tick(t));
  return progress;
}

describe('wind-down length', () => {
  it('is 20% of the timer, clamped to 2–5 minutes, never longer than the timer', () => {
    expect(windDownSeconds(15 * 60)).toBe(180);
    expect(windDownSeconds(5 * 60)).toBe(MIN_WIND_DOWN_SECONDS);
    expect(windDownSeconds(90 * 60)).toBe(MAX_WIND_DOWN_SECONDS);
    expect(windDownSeconds(60)).toBe(60);
  });

  it('can be the listener’s own, within the same 2–5 minute clamp', () => {
    expect(windDownSeconds(45 * 60, 240)).toBe(240);
    expect(windDownSeconds(45 * 60, 30)).toBe(MIN_WIND_DOWN_SECONDS);
    expect(windDownSeconds(45 * 60, 3600)).toBe(MAX_WIND_DOWN_SECONDS);
    expect(windDownSeconds(90, 240)).toBe(90);
    expect(windDownSeconds(45 * 60, Number.NaN)).toBe(MAX_WIND_DOWN_SECONDS);
  });

  it('a chosen length moves when the wind-down begins, through the engine', async () => {
    const { createEngine } = await import('../index.ts');
    const { offlineContext } = await import('../../testing/render-harness.ts');
    const engine = createEngine({ context: offlineContext(1) });
    engine.start();
    engine.setSleepTimer(30 * 60, 120);
    const chosen = engine.getState().sleepTimer;
    expect(chosen ? chosen.endsAt - chosen.windDownFrom : null).toBeCloseTo(120, 6);
    engine.setSleepTimer(30 * 60);
    const designed = engine.getState().sleepTimer;
    expect(designed ? designed.endsAt - designed.windDownFrom : null).toBeCloseTo(300, 6);
    engine.dispose();
  });
});

describe('wind-down targets', () => {
  const soundscape = validateSoundscape({
    frequency: { highCutHz: 3200 },
    modulation: { rateScale: 0.6 },
  });

  it('change nothing at 0 and reach the floor, the closed top and the slow rate at 1', () => {
    const start = windDownTargets(0, soundscape);
    expect(start.gain).toBe(1);
    expect(start.highCutHz).toBeCloseTo(3200);
    expect(start.rateScale).toBeCloseTo(0.6);
    const end = windDownTargets(1, soundscape);
    expect(20 * Math.log10(end.gain)).toBeCloseTo(WIND_DOWN_FLOOR_DB);
    expect(end.highCutHz).toBeCloseTo(WIND_DOWN_HIGH_CUT_HZ);
    expect(end.rateScale).toBeCloseTo(0.6 * WIND_DOWN_RATE_SCALE);
  });

  it('never opens the top end of a Soundscape already at the target', () => {
    // 1500 Hz is also the validation floor for a high-cut, so nothing valid is darker.
    const dark = validateSoundscape({ frequency: { highCutHz: 1500 } });
    for (const progress of [0, 0.5, 1]) {
      expect(windDownTargets(progress, dark).highCutHz).toBeCloseTo(1500);
    }
  });
});

describe('the sleep timer', () => {
  it('holds until the wind-down, falls steadily to 1 at the end, then stops once', () => {
    let ended = 0;
    const timer = createSleepTimer(() => ended++);
    timer.set(300, 0); // wind-down 120 s, from 180 s
    const before = run(timer, 0, 178);
    expect(Math.max(...before)).toBe(0);
    expect(timer.state(100)).toMatchObject({ endsAt: 300, remaining: 200, windDownFrom: 180 });
    const during = run(timer, 180, 298);
    for (let i = 1; i < during.length; i++) {
      // Rises by the schedule's step every tick: steady, never a jump.
      expect((during[i] ?? 0) - (during[i - 1] ?? 0)).toBeCloseTo(TICK / 120, 6);
    }
    expect(ended).toBe(0);
    expect(timer.tick(300)).toBe(1);
    expect(ended).toBe(1);
    expect(timer.state(300)).toBeNull();
    timer.tick(302);
    expect(ended).toBe(1);
  });

  it('recovers smoothly from a cancel mid-wind-down, never in a step', () => {
    const timer = createSleepTimer(() => {});
    timer.set(300, 0);
    run(timer, 0, 240); // halfway into the wind-down
    const halfway = timer.tick(242);
    timer.cancel();
    const after = run(timer, 244, 300);
    expect(after.at(-1)).toBe(0);
    let previous = halfway;
    for (const value of after) {
      expect(previous - value).toBeLessThanOrEqual(TICK / RECOVERY_SECONDS + 1e-9);
      previous = value;
    }
  });

  it('extending mid-wind-down recovers smoothly, then winds down again to the new end', () => {
    let ended = 0;
    const timer = createSleepTimer(() => ended++);
    timer.set(300, 0);
    run(timer, 0, 260);
    timer.extend(600, 260);
    expect(timer.state(260)?.endsAt).toBe(900);
    // Two-thirds in, recovery takes about 53 s at the recovery rate.
    const recovering = run(timer, 262, 320);
    expect(recovering.at(-1)).toBe(0);
    run(timer, 322, 898);
    expect(ended).toBe(0);
    expect(timer.tick(900)).toBe(1);
    expect(ended).toBe(1);
  });

  it('reset forgets the timer and the wind-down at once', () => {
    const timer = createSleepTimer(() => {});
    timer.set(300, 0);
    run(timer, 0, 300);
    timer.reset();
    expect(timer.state(300)).toBeNull();
    expect(timer.tick(302)).toBe(0);
  });

  it('ignores a non-positive duration', () => {
    const timer = createSleepTimer(() => {});
    timer.set(0, 0);
    timer.set(-5, 0);
    timer.set(Number.NaN, 0);
    expect(timer.state(0)).toBeNull();
  });
});
