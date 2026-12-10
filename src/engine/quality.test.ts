/**
 * Quality tiers (audio-engine ticket 10), through the facade: the reduced tier keeps every
 * guardrail the full tier has, costs less (fewer voices and events, a shorter room, a faster
 * render), and switching tier while playing never clicks or jumps.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  bandShare,
  integratedLoudness,
  levelOverTime,
} from '../testing/audio-assertions.ts';
import { at, offlineContext, onQuantum } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FADE_OUT_SECONDS,
  loadEngineWorklets,
  QUALITY_LIMITS,
  type Engine,
  type EngineOptions,
  type QualityTier,
} from './index.ts';

const SEED = 1;
/** −1 dBFS sample peak, from the architecture doc (section 5.1), not from the engine. */
const CEILING = 10 ** (-1 / 20);
const SPAN = { from: FADE_IN_SECONDS + 2 };
/**
 * Offline render speed the benchmark must beat, × real time. Generous on purpose (measured
 * about 10× in the development environment, see the development status): it fails only on a
 * severe regression, never on a busy machine.
 */
const MIN_REAL_TIME_FACTOR = 2;

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
  options: Omit<EngineOptions, 'context'> = {},
  /** Load the engine's worklets first, as the app does (the reduced tier's algorithmic room). */
  worklets = false,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  if (worklets && !(await loadEngineWorklets(context)).all) {
    throw new Error('worklets did not load');
  }
  const engine = createEngine({ random: createRandomSource(SEED), ...options, context });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

describe('the reduced tier', () => {
  it('reports its tier, and ignores unknown ones', () => {
    const engine = createEngine({ context: offlineContext(1), qualityTier: 'reduced' });
    expect(engine.getState().qualityTier).toBe('reduced');
    engine.setQualityTier('ultra' as QualityTier);
    expect(engine.getState().qualityTier).toBe('reduced');
    engine.setQualityTier('full');
    expect(engine.getState().qualityTier).toBe('full');
  });

  it('keeps every guardrail of the full tier, and the same soundscape', async () => {
    const [full, reduced] = [
      await render(120),
      await render(120, () => {}, { qualityTier: 'reduced' }),
    ];
    // A pair for the listening check: the same Seed at each tier.
    await saveRender(full, `full-tier-seed-${SEED}-120s`);
    await saveRender(reduced, `reduced-tier-seed-${SEED}-120s`);
    assertNumericallyClean(reduced);
    assertNoClicks(reduced);
    assertPeakBelow(reduced, 10 ** (-6 / 20));
    expect(bandShare(reduced, { fromHz: 4000 }, SPAN)).toBeLessThan(0.07);
    expect(bandShare(reduced, { toHz: 60 }, SPAN)).toBeLessThan(0.15);
    // Thinner and drier, not a different level: within 2 LU of the full tier.
    expect(
      Math.abs(integratedLoudness(reduced, SPAN) - integratedLoudness(full, SPAN)),
    ).toBeLessThan(2);
  }, 120_000);

  it('switching tier while playing never clicks or jumps', async () => {
    const run = (switching: boolean) =>
      render(90, (engine, context) => {
        if (!switching) return;
        at(context, 30, () => engine.setQualityTier('reduced'));
        at(context, 60, () => engine.setQualityTier('full'));
      });
    const [switched, steady] = [await run(true), await run(false)];
    assertNumericallyClean(switched);
    assertNoClicks(switched);
    assertPeakBelow(switched, CEILING);
    const largestStep = (buffer: AudioBuffer) => {
      const levels = levelOverTime(buffer, 1, { from: 20, to: 90 }).map(
        ({ rms }) => 20 * Math.log10(rms),
      );
      return Math.max(...levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level))));
    };
    expect(largestStep(switched)).toBeLessThan(largestStep(steady) + 1);
  }, 120_000);
});

describe('the reduced room', () => {
  const rooms: ConvolverNode[] = [];
  const Native = globalThis.ConvolverNode;
  beforeEach(() => {
    rooms.length = 0;
    globalThis.ConvolverNode = class extends Native {
      constructor(context: BaseAudioContext, options?: ConvolverOptions) {
        super(context, options);
        rooms.push(this);
      }
    };
  });
  afterEach(() => {
    globalThis.ConvolverNode = Native;
  });

  it('is built no longer than the tier allows, and follows a tier change at silence', async () => {
    const room = { space: { reverbSeconds: 6, preDelaySeconds: 0.03 } };
    const context = offlineContext(1);
    const engine = createEngine({
      context,
      qualityTier: 'reduced',
      soundscapes: { 'deep-focus': room },
    });
    const seconds = () => rooms[0]?.buffer?.duration ?? 0;
    expect(seconds()).toBeLessThanOrEqual(QUALITY_LIMITS.reduced.reverbSeconds + 0.03 + 1e-6);
    // Not playing: the full room is built at once.
    engine.setQualityTier('full');
    expect(seconds()).toBeGreaterThan(QUALITY_LIMITS.reduced.reverbSeconds + 1);
  });
});

describe('the algorithmic room (ADR 0020)', () => {
  it("is the reduced tier's room when the worklets load, and the convolver otherwise", async () => {
    const context = offlineContext(1);
    await loadEngineWorklets(context);
    const reverb = (options: Omit<EngineOptions, 'context'>) =>
      createEngine({ ...options, context }).getState().reverb;
    expect(reverb({ qualityTier: 'reduced' })).toBe('algorithmic');
    expect(reverb({ qualityTier: 'full' })).toBe('convolution');
    expect(reverb({ qualityTier: 'reduced', disableWorklets: true })).toBe('convolution');
    // No worklet module on the context at all: the capped convolver, as before.
    expect(
      createEngine({ context: offlineContext(1), qualityTier: 'reduced' }).getState().reverb,
    ).toBe('convolution');
  });

  it('keeps every guardrail of the full tier, and the same soundscape', async () => {
    const full = await render(120, () => {}, {}, true);
    const reduced = await render(120, () => {}, { qualityTier: 'reduced' }, true);
    await saveRender(reduced, `reduced-tier-algorithmic-room-seed-${SEED}-120s`);
    assertNumericallyClean(reduced);
    assertNoClicks(reduced);
    assertPeakBelow(reduced, 10 ** (-6 / 20));
    expect(bandShare(reduced, { fromHz: 4000 }, SPAN)).toBeLessThan(0.07);
    expect(bandShare(reduced, { toHz: 60 }, SPAN)).toBeLessThan(0.15);
    expect(
      Math.abs(integratedLoudness(reduced, SPAN) - integratedLoudness(full, SPAN)),
    ).toBeLessThan(2);
  }, 120_000);

  it('takes over at the next start after silence, never while sounding, without a click', async () => {
    const kinds: string[] = [];
    const stopAt = 40;
    const restartAt = stopAt + FADE_OUT_SECONDS + 12;
    const buffer = await render(
      restartAt + 20,
      (engine, context) => {
        at(context, 20, () => {
          engine.setQualityTier('reduced');
          kinds.push(engine.getState().reverb);
        });
        at(context, stopAt, () => engine.stop());
        at(context, onQuantum(restartAt), () => {
          engine.start();
          kinds.push(engine.getState().reverb);
        });
      },
      {},
      true,
    );
    expect(kinds).toEqual(['convolution', 'algorithmic']);
    assertNumericallyClean(buffer);
    assertNoClicks(buffer);
    assertPeakBelow(buffer, CEILING);
  }, 120_000);

  it('gives each reduced-tier pad voice one panner instead of two', async () => {
    const Native = globalThis.StereoPannerNode;
    let panners = 0;
    globalThis.StereoPannerNode = class extends Native {
      constructor(context: BaseAudioContext, options?: StereoPannerOptions) {
        super(context, options);
        panners++;
      }
    };
    try {
      const count = async (qualityTier: QualityTier) => {
        panners = 0;
        await render(60, () => {}, { qualityTier });
        return panners;
      };
      const full = await count('full');
      const reduced = await count('reduced');
      expect(reduced).toBeLessThan(full * 0.75);
    } finally {
      globalThis.StereoPannerNode = Native;
    }
  }, 120_000);
});

describe('render speed', () => {
  it(`renders a minute at either tier faster than ${MIN_REAL_TIME_FACTOR}× real time`, async () => {
    const factor = async (qualityTier: QualityTier) => {
      const started = performance.now();
      await render(60, () => {}, { qualityTier });
      return 60 / ((performance.now() - started) / 1000);
    };
    const results = { full: await factor('full'), reduced: await factor('reduced') };
    console.info('real-time factor', JSON.stringify(results));
    expect(results.full).toBeGreaterThan(MIN_REAL_TIME_FACTOR);
    expect(results.reduced).toBeGreaterThan(MIN_REAL_TIME_FACTOR);
  }, 120_000);
});
