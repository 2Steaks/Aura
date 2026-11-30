/**
 * Wind-blown leaves (ADR 0019): a canopy moving in gusts and dry leaves skittering on the
 * ground (`leaves-generator.ts`). Its gusts are its own, so there is nothing to schedule; the
 * band clears the rumble and keeps the top soft.
 *
 *   leaves (worklet or buffer) → high-pass 200 Hz → low-pass 6 kHz → trim → Bloom envelope
 */
import { createGeneratedSource } from './generated-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so the leaves at full weight sit at the same loudness as the other sources. */
const TRIM = 2.17;

export const buildLeaves: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 200, Q: 0.6 });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 6000, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(lowPass).connect(trim).connect(envelope.node);
  const source = createGeneratedSource(context, 'leaves', seedFrom(random), worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, lowPass, trim],
    controls: { schedule: () => {} },
  };
};
