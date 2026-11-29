/**
 * Rain (ADR 0019): the drop field from `rain-generator.ts`, in the rain AudioWorklet when its
 * module is loaded, otherwise from a looping buffer of the same generator (ADR 0008), shaped
 * by a gentle band: the rumble below 150 Hz goes, and the top rolls off above about 7 kHz so
 * the patter sizzles without hissing. Movement is in the generator (its intensity wanders),
 * so there is nothing to schedule.
 *
 *   drops (worklet or buffer) → high-pass 150 Hz → low-pass 7 kHz → trim → Bloom envelope
 */
import { rainStream } from './rain-generator.ts';
import { RAIN_PROCESSOR_NAME, type RainProcessorOptions } from './protocol.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/**
 * Seconds of rain in the fallback buffer. The intensity walk and the drop pattern repeat at
 * this period, so it is longer than the noise colours' buffers; generating it takes a few tens
 * of milliseconds, once per Bloom.
 */
const FALLBACK_BUFFER_SECONDS = 12;
const LOOP_CROSSFADE_SECONDS = 0.25;

/** Calibrated so rain at full weight sits at the same loudness as the other sources. */
const TRIM = 0.91;

export const buildRain: NatureSourceBuilder = (context, random, { envelope }, worklets) => {
  const seed = seedFrom(random);
  const highPass = new BiquadFilterNode(context, { type: 'highpass', frequency: 150, Q: 0.6 });
  const lowPass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 7000, Q: 0.6 });
  const trim = new GainNode(context, { gain: TRIM });
  highPass.connect(lowPass).connect(trim).connect(envelope.node);

  const source = rainSource(context, seed, worklets);
  source.output.connect(highPass);
  return {
    sources: [source.lifetime],
    nodes: [...source.nodes, highPass, lowPass, trim],
    controls: { schedule: () => {} },
  };
};

interface RainSource {
  readonly output: AudioNode;
  /** Started and stopped with the Bloom; its `ended` releases everything. */
  readonly lifetime: AudioScheduledSourceNode;
  readonly nodes: readonly AudioNode[];
}

function rainSource(context: BaseAudioContext, seed: number, worklets: boolean): RainSource {
  if (worklets) {
    try {
      const node = new AudioWorkletNode(context, RAIN_PROCESSOR_NAME, {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { seed } satisfies RainProcessorOptions,
      });
      // A worklet node has no start/stop: a silent stand-in carries the Bloom's lifetime and
      // tells the processor to stop when it ends.
      const lifetime = new ConstantSourceNode(context, { offset: 0 });
      lifetime.addEventListener('ended', () => node.port.postMessage('end'));
      return { output: node, lifetime, nodes: [node] };
    } catch {
      // Not loaded on this context: fall back below.
    }
  }
  const source = new AudioBufferSourceNode(context, {
    buffer: rainBuffer(context, seed),
    loop: true,
  });
  return { output: source, lifetime: source, nodes: [] };
}

/** A seamlessly looping stereo buffer of rain from the shared generator. */
function rainBuffer(context: BaseAudioContext, seed: number): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.round(FALLBACK_BUFFER_SECONDS * rate);
  const fade = Math.round(LOOP_CROSSFADE_SECONDS * rate);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const stream = rainStream(seed, rate);
  for (let i = 0; i < length; i++) {
    stream.next();
    left[i] = stream.left;
    right[i] = stream.right;
  }
  // The end continues into the start on an equal-power blend, as in the noise fallback.
  for (let i = 0; i < fade; i++) {
    stream.next();
    const t = (i + 0.5) / fade;
    const into = Math.sin((t * Math.PI) / 2);
    const outOf = Math.cos((t * Math.PI) / 2);
    left[i] = (left[i] ?? 0) * into + stream.left * outOf;
    right[i] = (right[i] ?? 0) * into + stream.right * outOf;
  }
  return buffer;
}
