/**
 * A brook (ADR 0019): the drop field (`drop-field.ts`, `BROOK`): babbling bubbles, soft
 * splashes, now and then a deeper gurgle, over a quiet bed of moving water. The band keeps the
 * water out of the rumble and gently below the top, with a little lift where the babble lives.
 *
 *   brook (worklet or buffer) → high-pass 200 Hz → peak +2.5 dB at 900 Hz → low-pass 5.5 kHz
 *   → trim → Bloom envelope
 */
import { createGeneratedSource } from './generated-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so the brook at full weight sits at the same loudness as the other sources. */
const TRIM = 0.84;

export const buildBrook: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 200, Q: 0.6 });
  const presence = new BiquadFilterNode(context, {
    type: 'peaking',
    frequency: 900,
    Q: 0.7,
    gain: 2.5,
  });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 5500, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(presence).connect(lowPass).connect(trim).connect(envelope.node);
  const source = createGeneratedSource(context, 'brook', seedFrom(random), worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, presence, lowPass, trim],
    controls: { schedule: () => {} },
  };
};
