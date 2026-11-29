/**
 * Layer independence (QA, handoff 7, ticket 05): muting or soloing one Layer leaves every other
 * Layer's output exactly as it was. With the limiter idle and the backstop below its knee the
 * bus is linear, so the full mix minus the mix without a Layer must equal that Layer alone,
 * sample for sample (within float rounding): if muting one Layer changed another, it wouldn't.
 */
import { describe, expect, it } from 'vitest';
import { offlineContext } from '../testing/render-harness.ts';
import { createEngine, createRandomSource, LAYER_IDS, type LayerId } from './index.ts';

const SECONDS = 12;

async function render(muted: readonly LayerId[]): Promise<AudioBuffer> {
  const context = offlineContext(SECONDS);
  const engine = createEngine({ context, random: createRandomSource(5) });
  for (const layer of muted) engine.setLayerLevel(layer, 0);
  engine.start();
  return context.startRendering();
}

function largestDifference(full: AudioBuffer, without: AudioBuffer, alone: AudioBuffer): number {
  let worst = 0;
  for (let channel = 0; channel < full.numberOfChannels; channel++) {
    const [a, b, c] = [full, without, alone].map((buffer) => buffer.getChannelData(channel));
    for (let i = 0; i < (a?.length ?? 0); i++) {
      worst = Math.max(worst, Math.abs((a?.[i] ?? 0) - (b?.[i] ?? 0) - (c?.[i] ?? 0)));
    }
  }
  return worst;
}

describe('layer independence', () => {
  it('each Layer adds exactly itself: muting it changes nothing else', async () => {
    const full = await render([]);
    for (const layer of LAYER_IDS) {
      const without = await render([layer]);
      const alone = await render(LAYER_IDS.filter((each) => each !== layer));
      // −100 dBFS: float rounding in the summing order, nothing audible.
      expect(largestDifference(full, without, alone), layer).toBeLessThan(1e-5);
    }
  }, 300_000);
});
