/**
 * Night crickets (ADR 0019): the cricket chorus (`crickets-generator.ts`), near individuals and
 * a far shimmer over the night air. Its movement is in the songs themselves, so there is
 * nothing to schedule; the band only clears the rumble and keeps the top soft.
 *
 *   crickets (worklet or buffer) → high-pass 150 Hz → low-pass 6 kHz → trim → Bloom envelope
 */
import { createGeneratedSource } from './generated-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so the crickets at full weight sit at the same loudness as the other sources. */
const TRIM = 0.84;

export const buildCrickets: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 150, Q: 0.6 });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 6000, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(lowPass).connect(trim).connect(envelope.node);
  const source = createGeneratedSource(context, 'crickets', seedFrom(random), worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, lowPass, trim],
    controls: { schedule: () => {} },
  };
};
