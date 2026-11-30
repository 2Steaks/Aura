/**
 * Rain (ADR 0019): the drop field (`drop-field.ts`, `RAIN`), shaped by a gentle band: the
 * rumble below 150 Hz goes, and the top rolls off above about 7 kHz so the patter sizzles
 * without hissing. Movement is in the generator (its intensity wanders), so there is nothing
 * to schedule.
 *
 *   drops (worklet or buffer) → high-pass 150 Hz → low-pass 7 kHz → trim → Bloom envelope
 */
import { createGeneratedSource } from './generated-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so rain at full weight sits at the same loudness as the other sources. */
const TRIM = 0.91;

export const buildRain: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 150, Q: 0.6 });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 7000, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(lowPass).connect(trim).connect(envelope.node);
  const source = createGeneratedSource(context, 'rain', seedFrom(random), worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, lowPass, trim],
    controls: { schedule: () => {} },
  };
};
