/**
 * The listener's controls inside each Mode (sound design ticket 10). Each flagship narrows the
 * engine's macro reach to its own character. Here every Mode is rendered with Intensity,
 * Movement and Texture all at 0, and all jumped to 1 mid-render: at both extremes it must stay
 * clean, click-free and quiet enough to leave the limiter idle, keep its loudness inside its
 * designed reach, stay near its own brightness, and keep its place in the brightness order.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  bandShare,
  integratedLoudness,
  spectralCentroid,
} from '../../testing/audio-assertions.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  MODE_IDS,
  type ModeId,
} from '../index.ts';

const SEED = 1;
const JUMP_AT = 30;
const RENDER_SECONDS = 90;
/** Analysed once the jump's glide has settled; every extreme is compared over this stretch. */
const SETTLED = { from: JUMP_AT + 10, to: RENDER_SECONDS };
const LISTENER_MACROS = ['intensity', 'movement', 'texture'] as const;
/** The limiter acts at −1.5 dBFS and the soft clip below −3 (see the bounds below). */
const IDLE_LIMITER_PEAK_DBFS = -4;

interface Extreme {
  readonly rendered: AudioBuffer;
  readonly lufs: number;
  readonly centroidHz: number;
  readonly highShare: number;
  readonly peakDbfs: number;
}

async function renderAt(mode: ModeId, value: 0 | 0.5 | 1): Promise<Extreme> {
  const context = offlineContext(RENDER_SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(SEED),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(mode);
  if (value === 0) for (const id of LISTENER_MACROS) engine.setMacro(id, 0);
  engine.start();
  // The top is reached by a sudden jump from neutral, so the same render checks for clicks.
  if (value === 1) {
    at(context, JUMP_AT, () => {
      for (const id of LISTENER_MACROS) engine.setMacro(id, 1);
    });
  }
  const rendered = await context.startRendering();
  let peak = 0;
  for (let channel = 0; channel < rendered.numberOfChannels; channel++) {
    for (const sample of rendered.getChannelData(channel)) peak = Math.max(peak, Math.abs(sample));
  }
  return {
    rendered,
    lufs: integratedLoudness(rendered, SETTLED),
    centroidHz: spectralCentroid(rendered, SETTLED),
    highShare: bandShare(rendered, { fromHz: 4000 }, SETTLED),
    peakDbfs: 20 * Math.log10(peak),
  };
}

describe('Intensity, Movement and Texture inside each Mode', () => {
  const low = new Map<ModeId, Extreme>();
  const neutral = new Map<ModeId, Extreme>();
  const high = new Map<ModeId, Extreme>();
  const get = (map: Map<ModeId, Extreme>, mode: ModeId): Extreme => {
    const found = map.get(mode);
    if (!found) throw new Error(`${mode} was not rendered`);
    return found;
  };

  beforeAll(async () => {
    const jobs = MODE_IDS.flatMap((mode) => [
      renderAt(mode, 0).then((result) => low.set(mode, result)),
      renderAt(mode, 0.5).then((result) => neutral.set(mode, result)),
      renderAt(mode, 1).then((result) => high.set(mode, result)),
    ]);
    await Promise.all(jobs);
    console.info(
      'Macro extremes',
      Object.fromEntries(
        MODE_IDS.map((mode) => {
          const describe = ({ lufs, centroidHz, highShare, peakDbfs }: Extreme) => ({
            lufs,
            centroidHz,
            highShare,
            peakDbfs,
          });
          return [mode, { low: describe(get(low, mode)), high: describe(get(high, mode)) }];
        }),
      ),
    );
  }, 600_000);

  for (const mode of MODE_IDS) {
    describe(mode, () => {
      it('is clean at both extremes, and the sudden jump to the top is click-free', () => {
        for (const { rendered } of [get(low, mode), get(high, mode)]) {
          assertNumericallyClean(rendered);
          assertNoClicks(rendered);
        }
      });

      it('leaves the limiter idle even at the top', () => {
        expect(get(high, mode).peakDbfs).toBeLessThan(IDLE_LIMITER_PEAK_DBFS);
      });

      it('keeps its loudness inside its designed reach', () => {
        const { min, max } = LOUDNESS_REACH_LUFS;
        expect(get(low, mode).lufs).toBeGreaterThan(min);
        expect(get(high, mode).lufs).toBeLessThan(max);
        expect(get(high, mode).lufs).toBeGreaterThan(get(low, mode).lufs);
      });

      it('stays near its own brightness, with a soft top end', () => {
        for (const extreme of [get(low, mode), get(high, mode)]) {
          const octaves = Math.abs(Math.log2(extreme.centroidHz / get(neutral, mode).centroidHz));
          expect(octaves).toBeLessThan(MAX_CENTROID_OCTAVES);
          expect(extreme.highShare).toBeLessThan(MAX_HIGH_SHARE[mode]);
        }
      });
    });
  }

  it('keeps the brightness order at both extremes: Creative brightest, Sleep darkest', () => {
    for (const map of [low, high]) {
      const centroid = (mode: ModeId) => get(map, mode).centroidHz;
      expect(centroid('creative')).toBeGreaterThan(
        Math.max(centroid('deep-focus'), centroid('relax')),
      );
      expect(centroid('sleep')).toBeLessThan(Math.min(centroid('deep-focus'), centroid('relax')));
    }
  });
});

/**
 * Bounds, from the first measurement (2026-11-28, seed 1) and the design sheets:
 * - Loudness: the listener's Intensity reaches −6 to +3 dB, and Texture moves the balance, so
 *   the extremes must stay within −26 and −16 LUFS of the −20 target (measured −23.3 to −17.5).
 * - Brightness: each sheet's centroid range spans about 0.9 octave, so an extreme may move at
 *   most half an octave from the same Mode with its macros neutral, over the same stretch of
 *   the same render (the engine's materials are darker than the sheets' absolute ranges, see
 *   audio-engine ticket 12, so the comparison is relative).
 * - High band: each sheet's own cap (Deep Focus 2.5%, Creative 7%, Relax 3%, Sleep 1%).
 * - Peaks under −4 dBFS at the top: 1 dB before the soft clip (−3) and 2.5 before the limiter.
 *   At nominal settings the distinctness test holds every Mode under −6.
 */
const LOUDNESS_REACH_LUFS = { min: -26, max: -16 };
const MAX_CENTROID_OCTAVES = 0.5;
const MAX_HIGH_SHARE: Readonly<Record<ModeId, number>> = {
  'deep-focus': 0.025,
  creative: 0.07,
  relax: 0.03,
  sleep: 0.01,
};
