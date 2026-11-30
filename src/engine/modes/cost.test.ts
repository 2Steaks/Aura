/**
 * What each flagship Mode costs (sound design ticket 12), against the performance budget in
 * architecture §11. Every AudioNode is counted by instrumenting the node constructors, and
 * every oscillator's start and stop recorded, as `performance.test.ts` does for the neutral
 * Soundscape. Each Mode runs with its conductor and with the listener macros at their busiest
 * (Intensity, Texture and Density at 1), over three minutes of chord changes and events.
 * Offline render speed is measured too and logged for the record; it depends on the machine,
 * so it is not asserted.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { at, offlineContext } from '../../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  MODE_IDS,
  type ModeId,
} from '../index.ts';

/** From the budget table in architecture §11. */
/**
 * Raised from 275 when the Pulse Layer and the nature bus were combined, and from 300 when ADHD
 * became a Mode with every Layer, the beat and texture events at once: see architecture §11.
 */
const MAX_LIVE_NODES = 450;
const MAX_SOUNDING_OSCILLATORS = 32;
const MAX_LFO_OSCILLATORS = 16;
const MAX_CONVOLVERS = 1;
/** Oscillators below this rate are LFOs. */
const LFO_MAX_HZ = 1;
const SECONDS = 180;
const SPEED_SECONDS = 60;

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

function peakOscillators(from: number, to: number): { sounding: number; lfos: number } {
  const peak = { sounding: 0, lfos: 0 };
  for (let t = from; t < to; t += 0.01) {
    const live = oscillators.filter(({ startedAt, stoppedAt }) => startedAt <= t && t < stoppedAt);
    peak.sounding = Math.max(peak.sounding, live.filter(({ lfo }) => !lfo).length);
    peak.lfos = Math.max(peak.lfos, live.filter(({ lfo }) => lfo).length);
  }
  return peak;
}

function busyEngine(context: OfflineAudioContext, mode: ModeId) {
  const engine = createEngine({
    context,
    random: createRandomSource(1),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(mode);
  for (const id of ['intensity', 'texture', 'density'] as const) engine.setMacro(id, 1);
  engine.start();
  return engine;
}

// Each test renders three minutes, which can take well over a minute under full-suite load.
describe('what each flagship Mode costs, at its busiest', { timeout: 300_000 }, () => {
  beforeEach(() => {
    created = [];
    oscillators = [];
    instrument();
  });
  afterEach(restore);

  for (const mode of MODE_IDS) {
    it(`${mode}: within the node, oscillator, LFO and convolver budget`, async () => {
      const context = offlineContext(SECONDS);
      const engine = busyEngine(context, mode);
      // Everything built at construction and start stays live while playing; on top of it, the
      // texture events hold their own nodes until each ends (the snapshot reports them).
      const base = created.length;
      let liveNodes = base;
      for (let t = FADE_IN_SECONDS + 1; t < SECONDS; t += 5) {
        at(context, t, () => {
          liveNodes = Math.max(liveNodes, base + engine.getState().events.nodes);
        });
      }
      await context.startRendering();
      const peak = peakOscillators(FADE_IN_SECONDS, SECONDS);
      console.info(`${mode} cost`, { liveNodes, ...peak });
      expect(liveNodes).toBeLessThanOrEqual(MAX_LIVE_NODES);
      expect(peak.sounding).toBeLessThanOrEqual(MAX_SOUNDING_OSCILLATORS);
      expect(peak.lfos).toBeLessThanOrEqual(MAX_LFO_OSCILLATORS);
      expect(created.filter((type) => type === 'ConvolverNode').length).toBeLessThanOrEqual(
        MAX_CONVOLVERS,
      );
    });
  }
});

describe('offline render speed per Mode (recorded, not asserted)', { timeout: 300_000 }, () => {
  it('renders every Mode faster than real time', async () => {
    const speeds: Record<string, number> = {};
    for (const mode of MODE_IDS) {
      const context = offlineContext(SPEED_SECONDS);
      busyEngine(context, mode);
      const started = performance.now();
      await context.startRendering();
      speeds[mode] = SPEED_SECONDS / ((performance.now() - started) / 1000);
    }
    console.info('Offline render speed, × real time', speeds);
    // The only assertion: an offline render that can't keep up with real time would mean the
    // live engine can't either.
    for (const speed of Object.values(speeds)) expect(speed).toBeGreaterThan(1);
  });
});
