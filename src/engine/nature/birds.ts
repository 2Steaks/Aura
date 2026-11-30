/**
 * Distant birds (ADR 0019): the dawn chorus (`birds-generator.ts`), heard from a little way
 * off. Its movement is in the songs, so there is nothing to schedule; the band clears the
 * rumble from the air bed and keeps the top soft.
 *
 *   birds (worklet or buffer) → high-pass 300 Hz → low-pass 6 kHz → trim → Bloom envelope
 */
import { createGeneratedSource } from './generated-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so the birds at full weight sit at the same loudness as the other sources. */
const TRIM = 0.345;

export const buildBirds: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 300, Q: 0.6 });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 6000, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(lowPass).connect(trim).connect(envelope.node);
  const source = createGeneratedSource(context, 'birds', seedFrom(random), worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, lowPass, trim],
    controls: { schedule: () => {} },
  };
};
