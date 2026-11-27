/**
 * Master bus: master gain (deliberate headroom) → safety limiter → soft-clip backstop →
 * dispose gate → destination, with a meter tap (a
 * splitter into one AnalyserNode per channel) on the final output.
 *
 * Gain staging (architecture §5.1): layers are designed to peak around −18 dBFS before the
 * bus, and the master gain keeps normal programme peaks well below −6 dBFS, so the safety
 * limiter (threshold just under the −1 dBFS ceiling) is normally inactive. It is a seatbelt
 * for mistakes and extreme settings, not part of the sound.
 */
import { afterAudioTime } from './audio-clock.ts';

/** The maximum sample peak AURA may ever output: −1 dBFS. */
export const CEILING_DBFS = -1;

/** Deliberate headroom: a full-scale source leaves the bus at −20 dBFS. */
export const MASTER_GAIN = 0.1;

/** Limiter threshold: just under the ceiling. */
const LIMITER_THRESHOLD_DBFS = -1.5;

/** The soft-clip backstop is the identity below this level (−3 dBFS), so it never touches normal programme. */
const BACKSTOP_KNEE = 10 ** (-3 / 20);

/** Level the backstop saturates towards: a little under the ceiling, leaving margin for oversampling filter ripple. */
const BACKSTOP_LIMIT = 10 ** (-1.2 / 20);

const BACKSTOP_CURVE_LENGTH = 4097; // odd, so input 0 lands exactly on a curve point

/** Identity up to the knee, then a tanh shoulder that approaches BACKSTOP_LIMIT with matching slope. */
function backstopCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(BACKSTOP_CURVE_LENGTH);
  const room = BACKSTOP_LIMIT - BACKSTOP_KNEE;
  for (let i = 0; i < BACKSTOP_CURVE_LENGTH; i++) {
    const x = (2 * i) / (BACKSTOP_CURVE_LENGTH - 1) - 1;
    const level = Math.abs(x);
    const shaped =
      level <= BACKSTOP_KNEE
        ? level
        : BACKSTOP_KNEE + room * Math.tanh((level - BACKSTOP_KNEE) / room);
    curve[i] = Math.sign(x) * shaped;
  }
  return curve;
}

/**
 * Upper bound on how far the bus delays audio: the compressor's look-ahead (about 6 ms in
 * Chromium) plus the oversampling filters of the backstop. Measured at ~14.6 ms in Chromium.
 * Fades that must reach silence *at the output* by a deadline finish this much earlier.
 */
export const MASTER_BUS_LATENCY_SECONDS = 0.02;

/** Dispose mutes the bus over this long: immediate to the ear, but a ramp, not a click. */
export const DISPOSE_FADE_SECONDS = 0.03;

/**
 * The output meter reads this many of the most recent output frames (~43 ms at 48 kHz): long
 * enough to span several cycles of the lowest pad partials, short enough to follow a fade.
 */
export const OUTPUT_METER_FRAMES = 2048;

/** Output level of the most recent `OUTPUT_METER_FRAMES`, in dBFS; -Infinity is digital silence. */
export interface OutputLevel {
  readonly peakDbfs: number;
  readonly rmsDbfs: number;
}

const SILENT: OutputLevel = { peakDbfs: -Infinity, rmsDbfs: -Infinity };

export interface MasterBus {
  /** Where every source connects. */
  readonly input: AudioNode;
  /** Sample peak and RMS of what is leaving the bus now (after the limiter and backstop). */
  level(): OutputLevel;
  /** Mute the output click-free, then disconnect every bus node. Idempotent. */
  dispose(): void;
}

export function createMasterBus(context: BaseAudioContext, drive = 1): MasterBus {
  const master = new GainNode(context, { gain: MASTER_GAIN * drive });
  const limiter = new DynamicsCompressorNode(context, {
    threshold: LIMITER_THRESHOLD_DBFS,
    knee: 0,
    ratio: 20,
    attack: 0.001,
    release: 0.15,
  });
  const backstop = new WaveShaperNode(context, { curve: backstopCurve(), oversample: '4x' });
  // Unity until dispose, so its level is always known without reading it mid-automation.
  const gate = new GainNode(context, { gain: 1 });
  master.connect(limiter).connect(backstop).connect(gate).connect(context.destination);
  // Meter tap on the final output, so it reads exactly what the listener hears. One analyser
  // per channel: a single AnalyserNode would down-mix to mono, under-reading anything that
  // isn't identical in both channels. Native, and only computed when read (handoff 5's
  // visualisation polls it on its own animation frame).
  const splitter = new ChannelSplitterNode(context, { numberOfOutputs: 2 });
  const meters = [0, 1].map((channel) => {
    const meter = new AnalyserNode(context, { fftSize: OUTPUT_METER_FRAMES });
    splitter.connect(meter, channel);
    return meter;
  });
  gate.connect(splitter);
  const frames = new Float32Array(OUTPUT_METER_FRAMES);
  let disposed = false;

  return {
    input: master,
    level() {
      if (disposed) return SILENT;
      let peak = 0;
      let sumOfSquares = 0;
      for (const meter of meters) {
        meter.getFloatTimeDomainData(frames);
        for (const sample of frames) {
          peak = Math.max(peak, Math.abs(sample));
          sumOfSquares += sample * sample;
        }
      }
      if (peak === 0) return SILENT;
      const rms = Math.sqrt(sumOfSquares / (frames.length * meters.length));
      const toDbfs = (level: number) => 20 * Math.log10(level);
      return { peakDbfs: toDbfs(peak), rmsDbfs: toDbfs(rms) };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const now = context.currentTime;
      const silentAt = now + DISPOSE_FADE_SECONDS;
      gate.gain.setValueAtTime(1, now);
      gate.gain.linearRampToValueAtTime(0, silentAt);
      afterAudioTime(context, DISPOSE_FADE_SECONDS, () => {
        for (const node of [master, limiter, backstop, gate, splitter, ...meters])
          node.disconnect();
      });
    },
  };
}
