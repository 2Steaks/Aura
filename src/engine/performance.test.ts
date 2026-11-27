/**
 * The performance budget (architecture §11), checked by construction: every AudioNode the
 * engine creates is counted by instrumenting the node constructors, and every oscillator's
 * start and stop times are recorded, so "how many are sounding at time t" is exact rather than
 * inferred from the audio.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { at, offlineContext } from '../testing/render-harness.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, FADE_OUT_SECONDS } from './index.ts';

/** From the budget table in architecture §11. */
const MAX_LIVE_NODES = 150;
const MAX_SOUNDING_OSCILLATORS = 32;
const MAX_LFO_OSCILLATORS = 16;

/** Oscillators below this rate are LFOs (the slowest audible pad partial is ~98 Hz). */
const LFO_MAX_HZ = 1;

const NODE_TYPES = [
  'AnalyserNode',
  'BiquadFilterNode',
  'ChannelSplitterNode',
  'ConstantSourceNode',
  'DynamicsCompressorNode',
  'GainNode',
  'OscillatorNode',
  'StereoPannerNode',
  'WaveShaperNode',
] as const;

interface OscillatorRecord {
  readonly lfo: boolean;
  startedAt: number;
  stoppedAt: number;
}

let created: string[] = [];
let oscillators: OscillatorRecord[] = [];
const originals = new Map<string, unknown>();

function instrument(): void {
  const scope = globalThis as unknown as Record<string, new (...args: never[]) => AudioNode>;
  for (const name of NODE_TYPES) {
    const Original = scope[name];
    if (!Original) throw new Error(`${name} is missing`);
    originals.set(name, Original);
    scope[name] = class extends Original {
      constructor(...args: never[]) {
        super(...args);
        created.push(name);
      }
    };
  }
  const Oscillator = originals.get('OscillatorNode') as typeof OscillatorNode;
  scope.OscillatorNode = class extends Oscillator {
    readonly record: OscillatorRecord;
    constructor(context: BaseAudioContext, options?: OscillatorOptions) {
      super(context, options);
      created.push('OscillatorNode');
      this.record = {
        lfo: (options?.frequency ?? 440) < LFO_MAX_HZ,
        startedAt: Infinity,
        stoppedAt: Infinity,
      };
      oscillators.push(this.record);
    }
    override start(when = 0): void {
      super.start(when);
      this.record.startedAt = Math.max(when, this.context.currentTime);
    }
    override stop(when = 0): void {
      super.stop(when);
      this.record.stoppedAt = Math.max(when, this.context.currentTime);
    }
  };
}

function restore(): void {
  const scope = globalThis as unknown as Record<string, unknown>;
  for (const [name, Original] of originals) scope[name] = Original;
  originals.clear();
}

/** Oscillators sounding at render time `t`, split into sounding voices and LFOs. */
function oscillatorsAt(t: number): { sounding: number; lfos: number } {
  const live = oscillators.filter(({ startedAt, stoppedAt }) => startedAt <= t && t < stoppedAt);
  return {
    sounding: live.filter(({ lfo }) => !lfo).length,
    lfos: live.filter(({ lfo }) => lfo).length,
  };
}

describe('performance budget', () => {
  beforeEach(() => {
    created = [];
    oscillators = [];
    instrument();
  });
  afterEach(restore);

  it('stays within the node and oscillator budget while playing', async () => {
    const context = offlineContext(FADE_IN_SECONDS + 1);
    createEngine({ context, random: createRandomSource(1) }).start();
    await context.startRendering();

    // Nothing is released while playing, so everything created is live.
    expect(created.length).toBeLessThanOrEqual(MAX_LIVE_NODES);
    const steady = oscillatorsAt(FADE_IN_SECONDS);
    expect(steady.sounding).toBe(12);
    expect(steady.sounding).toBeLessThanOrEqual(MAX_SOUNDING_OSCILLATORS);
    expect(steady.lfos).toBeLessThanOrEqual(MAX_LFO_OSCILLATORS);
  });

  it('keeps at most one fading Bloom alongside the current one, however often it restarts', async () => {
    const context = offlineContext(8);
    const engine = createEngine({ context, random: createRandomSource(1) });
    engine.start();
    // Stop and start again twice within one fade-out: three Blooms without a cap.
    at(context, 3, () => engine.stop());
    at(context, 3.3, () => engine.start());
    at(context, 3.6, () => engine.stop());
    at(context, 3.9, () => engine.start());
    await context.startRendering();

    const single = oscillatorsAt(2);
    // Shortly after the last restart only two Blooms remain: the current one and the one
    // fading out (the oldest has been released early, with its own short fade).
    const overlap = oscillatorsAt(4.5);
    expect(overlap.sounding).toBe(2 * single.sounding);
    expect(overlap.lfos).toBe(2 * single.lfos);
    expect(overlap.sounding).toBeLessThanOrEqual(MAX_SOUNDING_OSCILLATORS);
    // And once the fade-out is over, only the current Bloom.
    expect(oscillatorsAt(3.6 + FADE_OUT_SECONDS + 0.1)).toEqual(single);
  });
});
