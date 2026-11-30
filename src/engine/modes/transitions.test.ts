/**
 * Mode transitions between the flagships (sound design ticket 09): every ordered pair switches
 * without a click, a loudness surge or a harmonic clash beyond what the two Modes do on their
 * own, a change of mind mid-transition ends in the newly requested Mode, and two representative
 * transitions are rendered for listening.
 *
 * Each render plays Mode A, switches at `SWITCH_AT` and plays on until B has settled. The
 * material's own movement (beating, swells, chord changes) is the baseline: a transition is
 * judged against the same render's settled stretches before and after it.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  levelOverTime,
  roughness,
  shortTermLoudness,
} from '../../testing/audio-assertions.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import { saveRender } from '../../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  MODE_IDS,
  type EngineSnapshot,
  type ModeId,
} from '../index.ts';

const SEED = 1;
/** Late enough for A to have faded in and settled. */
const SWITCH_AT = 40;
/** The longest transition is 20 s; the director's transition chord can wait up to ~28 s more. */
const SETTLED_FROM = SWITCH_AT + 50;
const RENDER_SECONDS = SETTLED_FROM + 30;
const BEFORE = { from: 10, to: SWITCH_AT };
const DURING = { from: SWITCH_AT, to: SETTLED_FROM };
const AFTER = { from: SETTLED_FROM, to: RENDER_SECONDS };
const ROUGHNESS_WINDOW_SECONDS = 4;
const db = (linear: number) => 20 * Math.log10(linear);

interface Switched {
  readonly rendered: AudioBuffer;
  readonly states: readonly EngineSnapshot[];
}

async function switchModes(
  from: ModeId,
  to: ModeId,
  then?: { readonly at: number; readonly mode: ModeId },
): Promise<Switched> {
  const context = offlineContext(RENDER_SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(SEED),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(from);
  engine.start();
  at(context, SWITCH_AT, () => engine.setMode(to));
  if (then) at(context, then.at, () => engine.setMode(then.mode));
  const states: EngineSnapshot[] = [];
  at(context, RENDER_SECONDS - 1, () => states.push(engine.getState()));
  return { rendered: await context.startRendering(), states };
}

/** Largest change between consecutive 1 s levels inside `span`, dB. */
function largestStep(rendered: AudioBuffer, span: { from: number; to: number }): number {
  const levels = levelOverTime(rendered, 1, span).map(({ rms }) => db(rms));
  return Math.max(...levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level))));
}

/** Loudest 3 s short-term window inside `span`, LUFS. */
function loudest(rendered: AudioBuffer, span: { from: number; to: number }): number {
  return Math.max(...shortTermLoudness(rendered, 3, span).map(({ lufs }) => lufs));
}

/** Roughest 4 s window inside `span`. */
function roughest(rendered: AudioBuffer, span: { from: number; to: number }): number {
  let max = 0;
  for (let t = span.from; t + ROUGHNESS_WINDOW_SECONDS <= span.to; t += ROUGHNESS_WINDOW_SECONDS) {
    max = Math.max(max, roughness(rendered, { from: t, to: t + ROUGHNESS_WINDOW_SECONDS }));
  }
  return max;
}

const PAIRS = MODE_IDS.flatMap((from) =>
  MODE_IDS.filter((to) => to !== from).map((to) => [from, to] as const),
);

interface Measured {
  readonly step: { readonly before: number; readonly during: number; readonly after: number };
  readonly loudest: { readonly before: number; readonly during: number; readonly after: number };
  readonly rough: { readonly before: number; readonly during: number; readonly after: number };
}

describe('transitions between every pair of flagship Modes', () => {
  const switched = new Map<string, Switched>();
  const measured = new Map<string, Measured>();
  const key = (from: ModeId, to: ModeId) => `${from}→${to}`;

  beforeAll(async () => {
    const results = await Promise.all(PAIRS.map(([from, to]) => switchModes(from, to)));
    for (const [i, [from, to]] of PAIRS.entries()) {
      const result = results[i];
      if (!result) continue;
      switched.set(key(from, to), result);
      const { rendered } = result;
      measured.set(key(from, to), {
        step: {
          before: largestStep(rendered, BEFORE),
          during: largestStep(rendered, DURING),
          after: largestStep(rendered, AFTER),
        },
        loudest: {
          before: loudest(rendered, BEFORE),
          during: loudest(rendered, DURING),
          after: loudest(rendered, AFTER),
        },
        rough: {
          before: roughest(rendered, BEFORE),
          during: roughest(rendered, DURING),
          after: roughest(rendered, AFTER),
        },
      });
    }
    console.info('Transition measurements', Object.fromEntries(measured));
    const representative = [
      ['relax', 'sleep'],
      ['sleep', 'deep-focus'],
    ] as const;
    for (const [from, to] of representative) {
      const result = switched.get(key(from, to));
      if (result) await saveRender(result.rendered, `transition-${from}-to-${to}-seed-${SEED}`);
    }
  }, 600_000);

  const get = (from: ModeId, to: ModeId): Measured => {
    const found = measured.get(key(from, to));
    if (!found) throw new Error(`${key(from, to)} was not rendered`);
    return found;
  };

  for (const [from, to] of PAIRS) {
    describe(key(from, to), () => {
      it('is clean and click-free, and arrives in the new Mode', () => {
        const result = switched.get(key(from, to));
        if (!result) throw new Error('not rendered');
        assertNumericallyClean(result.rendered);
        assertNoClicks(result.rendered);
        const final = result.states.at(-1);
        expect(final?.mode).toBe(to);
        expect(final?.preset).toBe(`${to}.flagship`);
        expect(final?.transition).toBeNull();
      });

      it('glides: no level step or loudness surge beyond the two Modes’ own', () => {
        const { step, loudest: loud } = get(from, to);
        expect(step.during).toBeLessThan(Math.max(step.before, step.after) + MAX_ADDED_STEP_DB);
        expect(loud.during).toBeLessThan(Math.max(loud.before, loud.after) + MAX_SURGE_LU);
      });

      it('adds no harmonic clash beyond the two Modes’ own', () => {
        const { rough } = get(from, to);
        expect(rough.during).toBeLessThan(
          Math.max(rough.before, rough.after) * MAX_ROUGHNESS_RATIO,
        );
      });
    });
  }
});

describe('a change of mind mid-transition', () => {
  let result: Switched;

  beforeAll(async () => {
    // Deep Focus towards Sleep, then, eight seconds in, towards Relax instead.
    result = await switchModes('deep-focus', 'sleep', { at: SWITCH_AT + 8, mode: 'relax' });
  }, 300_000);

  it('is clean and click-free, and ends in the newly requested Mode', () => {
    assertNumericallyClean(result.rendered);
    assertNoClicks(result.rendered);
    const final = result.states.at(-1);
    expect(final?.mode).toBe('relax');
    expect(final?.preset).toBe('relax.flagship');
    expect(final?.transition).toBeNull();
  });

  it('turns without a level step beyond the Modes’ own', () => {
    const before = largestStep(result.rendered, BEFORE);
    const after = largestStep(result.rendered, AFTER);
    expect(largestStep(result.rendered, DURING)).toBeLessThan(
      Math.max(before, after) + MAX_ADDED_STEP_DB,
    );
  });
});

/**
 * Tolerances, from the first measurement (2026-11-28, seed 1, all 12 pairs):
 * - A transition may add at most 1 dB to the largest 1 s level step of the Modes either side
 *   (measured at most +0.54 dB; the engine's own transition test uses the same 1 dB).
 * - Its loudest 3 s window may sit at most 2 LU above the louder side. Measured within ±1 LU
 *   for 11 pairs; Deep Focus → Creative (since removed) reached +1.48 LU in the first seconds
 *   after the switch, an engine-side bump recorded in audio-engine ticket 15. Re-measure the six
 *   remaining pairs, and tighten to 1.5 once that's fixed.
 * - Its roughest 4 s window may be at most 1.6× the rougher side (measured at most 1.52×,
 *   Relax → ADHD, whose beat and events overlap Relax's ninths; 1.40× Sleep → Relax before
 *   ADHD was a Mode; listening check PENDING). A clashing semitone between the two
 *   vocabularies reads several times rougher (see the roughness proof in
 *   audio-assertions.test.ts).
 */
const MAX_ADDED_STEP_DB = 1;
const MAX_SURGE_LU = 2;
const MAX_ROUGHNESS_RATIO = 1.6;
