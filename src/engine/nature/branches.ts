/**
 * Forest branches (ADR 0019): trees in the wind (`branches-generator.ts`): rustling leaves
 * that swell with each gust, creaking wood in the strong ones, the odd knock of branch on
 * branch, over moving air. Its gusts are its own, so there is nothing to schedule.
 *
 *   branches (worklet or buffer) → high-pass 120 Hz → low-pass 7 kHz → trim → Bloom envelope
 */
import { createGeneratedSource } from './generated-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so the branches at full weight sit at the same loudness as the other sources. */
const TRIM = 1.78;

export const buildBranches: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 120, Q: 0.6 });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 7000, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(lowPass).connect(trim).connect(envelope.node);
  const source = createGeneratedSource(context, 'branches', seedFrom(random), worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, lowPass, trim],
    controls: { schedule: () => {} },
  };
};
