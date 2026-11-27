import type { RandomSource } from '../random/random-source.ts';

/** A sine LFO, output ±1, starting at a seeded random phase: sin(2π·rate·t + phase). */
export interface SineLfo {
  readonly node: OscillatorNode;
  /** Phase at the oscillator's time zero, radians. */
  readonly phase: number;
  readonly rate: number;
}

export function sineLfo(context: BaseAudioContext, random: RandomSource, rate: number): SineLfo {
  const phase = random.range(0, 2 * Math.PI);
  const wave = new PeriodicWave(context, {
    real: [0, Math.sin(phase)],
    imag: [0, Math.cos(phase)],
    disableNormalization: true,
  });
  return {
    node: new OscillatorNode(context, { frequency: rate, periodicWave: wave }),
    phase,
    rate,
  };
}
