/**
 * The transition matrix (QA, handoff 7, ticket 04): nothing in AURA jolts the listener. Every
 * ordered Mode switch, start, stop, pause and resume, the sleep fade, the worst-case jump on
 * every listener control, and a full personal preference applied mid-play: each is rendered,
 * checked for clicks and for loudness jumps between 1 s windows, and saved as a WAV for the
 * listening pass. The fast run takes a representative subset; `npm run audit` takes them all.
 *
 * A Mode switch is checked against the louder of the two Modes' own movement: the material
 * itself breathes (swells of a few dB over seconds), so the limit is what a switch adds.
 */
import { describe, expect, inject, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  largestLoudnessJump,
  levelOverTime,
  shortTermLoudness,
} from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FLAGSHIP_PRESETS,
  MACRO_IDS,
  MODE_DEFINITIONS,
  MODE_IDS,
  PREFERENCE_DIMENSIONS,
  type Engine,
  type ModeId,
} from './index.ts';

const AUDIT = inject('audit');
/** Largest 1 s loudness step a transition may add over the material's own. */
const MAX_ADDED_JUMP_LU = 1.5;
/** Largest 1 s loudness step anywhere once a sound has faded in. */
const MAX_JUMP_LU = 4;
const SETTLED = 9;

async function render(
  seconds: number,
  script: (engine: Engine, context: OfflineAudioContext) => void,
  mode: ModeId = 'deep-focus',
) {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(1),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(mode);
  script(engine, context);
  const rendered = await context.startRendering();
  assertNumericallyClean(rendered);
  return rendered;
}

const jump = (buffer: AudioBuffer, from = SETTLED) =>
  largestLoudnessJump(buffer, 1, { from }).jumpLu;

const pairs = MODE_IDS.flatMap((from) =>
  MODE_IDS.filter((to) => to !== from).map((to) => [from, to] as const),
);
const shownPairs = AUDIT
  ? pairs
  : pairs.filter(([from, to]) => from === 'deep-focus' && to === 'sleep');

describe('transition matrix: Mode switches', () => {
  for (const [from, to] of shownPairs) {
    it(`${from} → ${to}: no click, no jump beyond the Modes' own`, async () => {
      const seconds = 50;
      const switched = await render(
        seconds,
        (engine, context) => {
          engine.start();
          at(context, 15, () => engine.setMode(to));
        },
        from,
      );
      await saveRender(switched, `matrix-mode-${from}-to-${to}`);
      assertNoClicks(switched);
      // The two Modes' own movement over the same stretch, unswitched.
      const own = Math.max(
        jump(await render(seconds, (engine) => engine.start(), from)),
        jump(await render(seconds, (engine) => engine.start(), to)),
      );
      expect(jump(switched)).toBeLessThanOrEqual(own + MAX_ADDED_JUMP_LU);
    }, 300_000);
  }
});

describe('transition matrix: start, stop, pause, resume, sleep fade', () => {
  it('start fades in; stop fades out to true silence; pause and resume glide', async () => {
    const rendered = await render(40, (engine, context) => {
      engine.start();
      at(context, 14, () => engine.stop());
      at(context, 15, () => engine.start()); // resume mid-fade
      at(context, 26, () => engine.stop());
    });
    await saveRender(rendered, 'matrix-start-stop-pause-resume');
    assertNoClicks(rendered);
    // Steady playback between the fades: no jump.
    expect(largestLoudnessJump(rendered, 1, { from: 7, to: 14 }).jumpLu).toBeLessThan(MAX_JUMP_LU);
    // The fades themselves fall steadily: never a rise of more than 1 dB between quarter seconds.
    for (const [from, to] of [
      [14, 15],
      [26, 32],
    ] as const) {
      const levels = levelOverTime(rendered, 0.25, { from, to }).map(({ rms }) => rms);
      for (let k = 1; k < levels.length; k++) {
        expect((levels[k] ?? 0) / Math.max(1e-12, levels[k - 1] ?? 0)).toBeLessThan(10 ** (1 / 20));
      }
    }
    // The last stop reaches exact silence well before the end.
    assertPeakBelow(rendered, 1e-6, { from: 36 });
  }, 120_000);

  it('the sleep fade winds down to true silence on time', async () => {
    const rendered = await render(
      150,
      (engine) => {
        engine.start();
        engine.setSleepTimer(130, 120);
      },
      'sleep',
    );
    await saveRender(rendered, 'matrix-sleep-fade');
    assertNoClicks(rendered);
    expect(jump(rendered)).toBeLessThan(MAX_JUMP_LU);
    assertPeakBelow(rendered, 1e-6, { from: 135 });
    // The wind-down (its last 120 s) falls steadily: no 5 s window louder than the one before
    // by more than the material's own breathing.
    const windows = shortTermLoudness(rendered, 5, { from: 10, to: 130 }).filter(
      ({ lufs }) => Number.isFinite(lufs) && lufs > -70,
    );
    for (let i = 1; i < windows.length; i++) {
      expect((windows[i]?.lufs ?? 0) - (windows[i - 1]?.lufs ?? 0)).toBeLessThan(1);
    }
    expect((windows.at(-1)?.lufs ?? 0) - (windows[0]?.lufs ?? 0)).toBeLessThan(-20);
  }, 300_000);
});

describe('transition matrix: worst-case control jumps', () => {
  const macros = AUDIT ? MACRO_IDS : (['intensity', 'space'] as const);
  for (const id of macros) {
    it(`${id}: 0 → 1 → 0 at once glides, click-free`, async () => {
      const rendered = await render(40, (engine, context) => {
        engine.start();
        at(context, 12, () => engine.setMacro(id, 0));
        at(context, 20, () => engine.setMacro(id, 1));
        at(context, 28, () => engine.setMacro(id, 0));
      });
      await saveRender(rendered, `matrix-macro-${id}`);
      assertNoClicks(rendered);
      expect(jump(rendered)).toBeLessThan(MAX_JUMP_LU);
    }, 120_000);
  }

  it('volume: full to almost nothing and back, click-free', async () => {
    const rendered = await render(24, (engine, context) => {
      engine.start();
      at(context, 10, () => engine.setVolume(0.05));
      at(context, 16, () => engine.setVolume(1));
    });
    await saveRender(rendered, 'matrix-volume');
    // A volume move is the listener's: quick by design, so only clicks are checked.
    assertNoClicks(rendered);
  }, 120_000);

  it('a full personal preference applied mid-play glides in', async () => {
    const full = Object.fromEntries(PREFERENCE_DIMENSIONS.map((d) => [d, -1])) as Record<
      (typeof PREFERENCE_DIMENSIONS)[number],
      number
    >;
    const rendered = await render(40, (engine, context) => {
      engine.start();
      at(context, 14, () =>
        engine.setPreferenceBias({
          lean: full,
          narrowing: Object.fromEntries(PREFERENCE_DIMENSIONS.map((d) => [d, 1])) as typeof full,
        }),
      );
    });
    await saveRender(rendered, 'matrix-preference');
    assertNoClicks(rendered);
    expect(jump(rendered)).toBeLessThan(MAX_JUMP_LU);
  }, 120_000);
});
