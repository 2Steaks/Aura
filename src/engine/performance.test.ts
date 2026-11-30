/**
 * The performance budget (architecture §11), checked by construction: every AudioNode the
 * engine creates is counted by instrumenting the node constructors, and every oscillator's
 * start and stop times are recorded, so "how many are sounding at time t" is exact rather than
 * inferred from the audio.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { at, offlineContext } from '../testing/render-harness.ts';
import { DEFAULT_TRANSITION_SECONDS } from './engine.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, FADE_OUT_SECONDS } from './index.ts';

/** From the budget table in architecture §11. */
/** Raised from 275 when the Pulse Layer and the nature bus were combined: see architecture §11. */
const MAX_LIVE_NODES = 300;
const MAX_SOUNDING_OSCILLATORS = 32;
const MAX_LFO_OSCILLATORS = 16;
const MAX_CONVOLVERS = 1;
/**
 * During a Soundscape transition only (ticket 09): the steady budget plus the foundation's
 * and drone's outgoing Blooms (6 + 4), for the transition's length.
 */
const MAX_TRANSITION_OSCILLATORS = MAX_SOUNDING_OSCILLATORS + 10;

/** Oscillators below this rate are LFOs (the slowest audible pad partial is ~98 Hz). */
const LFO_MAX_HZ = 1;

const NODE_TYPES = [
  'AnalyserNode',
  'AudioBufferSourceNode',
  'AudioWorkletNode',
  'BiquadFilterNode',
  'ChannelMergerNode',
  'ChannelSplitterNode',
  'ConstantSourceNode',
  'ConvolverNode',
  'DelayNode',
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
    expect(created.filter((type) => type === 'ConvolverNode').length).toBeLessThanOrEqual(
      MAX_CONVOLVERS,
    );
    const steady = oscillatorsAt(FADE_IN_SECONDS);
    expect(steady.sounding).toBeLessThanOrEqual(MAX_SOUNDING_OSCILLATORS);
    expect(steady.lfos).toBeLessThanOrEqual(MAX_LFO_OSCILLATORS);
  });

  /** The most oscillators sounding at any instant in [from, to), checked every 5 ms. */
  function peakOscillators(from: number, to: number): { sounding: number; lfos: number } {
    const peak = { sounding: 0, lfos: 0 };
    for (let t = from; t < to; t += 0.005) {
      const now = oscillatorsAt(t);
      peak.sounding = Math.max(peak.sounding, now.sounding);
      peak.lfos = Math.max(peak.lfos, now.lfos);
    }
    return peak;
  }

  it(
    'stays within the oscillator budget through several chord changes and busy texture',
    { timeout: 120_000 },
    async () => {
      // Long enough for several chord changes (45–120 s apart in the neutral Soundscape), with
      // texture events at the busiest rate the Soundscape allows, so tonal events overlap the
      // pads' cross-fades.
      const seconds = 300;
      const context = offlineContext(seconds);
      createEngine({
        context,
        random: createRandomSource(1),
        soundscapes: { 'deep-focus': { texture: { eventsPerMinute: { min: 30, max: 30 } } } },
      }).start();
      await context.startRendering();

      const peak = peakOscillators(0, seconds);
      expect(peak.sounding).toBeLessThanOrEqual(MAX_SOUNDING_OSCILLATORS);
      expect(peak.lfos).toBeLessThanOrEqual(MAX_LFO_OSCILLATORS);
      // Released voices end: what is still sounding at the end is one chord's worth plus the
      // other Layers, not every voice ever started.
      const started = oscillators.filter(({ lfo }) => !lfo).length;
      expect(oscillatorsAt(seconds - 1).sounding).toBeLessThan(started);
    },
  );

  it(
    'the reduced tier sounds at most 24 oscillators through chord changes and busy texture',
    { timeout: 120_000 },
    async () => {
      // Pool of 6 pad voices (12), foundation 6, drone 4, at most 1 tonal event, plus slack of
      // one for a voice finishing its fast release as another enters its slot.
      const seconds = 300;
      const context = offlineContext(seconds);
      createEngine({
        context,
        random: createRandomSource(1),
        qualityTier: 'reduced',
        soundscapes: { 'deep-focus': { texture: { eventsPerMinute: { min: 30, max: 30 } } } },
      }).start();
      await context.startRendering();
      expect(peakOscillators(0, seconds).sounding).toBeLessThanOrEqual(24);
    },
  );

  it('bounds a Soundscape transition: at most the cross-fading Blooms, and they are released', async () => {
    const switchAt = 20;
    const seconds = 40;
    const context = offlineContext(seconds);
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      soundscapes: { relax: { harmony: { rootsHz: [146.83] }, id: 'other' } },
    });
    engine.start();
    at(context, switchAt, () => engine.setMode('relax'));
    await context.startRendering();
    const liveAfter = oscillatorsAt(seconds - 1).sounding;
    const during = peakOscillators(switchAt, switchAt + DEFAULT_TRANSITION_SECONDS + 1);
    // The foundation, drone and texture Blooms overlap their successors for the transition
    // (the pads voice-lead in one pool): the steady count plus those Blooms' oscillators.
    // Measured 37, against 21 just before (Seed 1).
    expect(during.sounding).toBeLessThanOrEqual(MAX_TRANSITION_OSCILLATORS);
    expect(during.lfos).toBeLessThanOrEqual(MAX_LFO_OSCILLATORS + 2);
    // Afterwards, back within the steady budget: the old Blooms are gone.
    expect(liveAfter).toBeLessThanOrEqual(MAX_SOUNDING_OSCILLATORS);
  });

  it('costs no more while restarting than while playing: a restart never doubles the graph', async () => {
    /** Peak oscillators over the render, with or without the restarts. */
    async function scenario(restarts: boolean) {
      created = [];
      oscillators = [];
      const context = offlineContext(9);
      const engine = createEngine({ context, random: createRandomSource(1) });
      engine.start();
      if (restarts) {
        // Stop and start again twice within one fade-out, then once in its last moments.
        at(context, 3, () => engine.stop());
        at(context, 3.3, () => engine.start());
        at(context, 3.6, () => engine.stop());
        at(context, 3.9, () => engine.start());
        at(context, 4.5, () => engine.stop());
        at(context, 4.5 + FADE_OUT_SECONDS - 0.04, () => engine.start());
      }
      await context.startRendering();
      return peakOscillators(0, 9);
    }
    const playing = await scenario(false);
    // At every instant, before, during and after the restarts: never more than playing costs.
    expect(await scenario(true)).toEqual(playing);
  });
});
