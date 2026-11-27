/**
 * Master bus: master gain (trim) → sub-sonic high-pass → safety limiter → soft-clip backstop →
 * dispose gate → destination, with a meter tap (a splitter into one AnalyserNode per channel)
 * on the final output.
 *
 * Gain staging (architecture §5.1), measured in Chromium: Layers carry their own headroom and
 * peak around −20 dBFS before the bus (the harmonic pad: −20.0 to −20.4 dBFS at default
 * settings, −18.4 to −18.9 dBFS at maximum level, brightness and movement, over five Seeds).
 * The master gain is unity, so that is also the output peak today. Summing the full layer set
 * (handoff 2) is expected to bring programme peaks towards −6 dBFS; the master gain is the trim
 * for that, set once the whole mix can be measured. The safety limiter (threshold −1.5 dBFS)
 * and the soft-clip backstop (identity below −3 dBFS) therefore never act on normal programme,
 * which a test proves (output scales exactly linearly with input). They are a seatbelt for
 * mistakes and extreme settings, not part of the sound.
 */
import { afterAudioTime } from './audio-clock.ts';

/** The maximum sample peak AURA may ever output: −1 dBFS. */
export const CEILING_DBFS = -1;

/**
 * Master trim. Unity: the headroom is in the Layers' own gain staging (section 5.1), so a
 * Layer's level before the bus is its level at the output. Handoff 2 sets this once the full
 * mix is measured.
 */
export const MASTER_GAIN = 1;

/**
 * Sub-sonic high-pass (architecture §5.1): removes rumble and DC that nobody hears but that
 * would still use up headroom, push the limiter and drive small speakers into distortion.
 * A 2nd-order Butterworth at 25 Hz: −13 dB at 12 Hz, nothing at DC, −0.5 dB at 41 Hz (E1,
 * the lowest a drone root is expected to go) and −0.02 dB at the pad's lowest root, 98 Hz.
 */
const SUBSONIC_CUTOFF_HZ = 25;
/** Butterworth: linear Q 1/√2. Web Audio's high-pass Q is in dB, so that is −3.01 dB. */
const SUBSONIC_Q = 20 * Math.log10(Math.SQRT1_2);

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
 * Upper bound on how long after its input goes silent the bus output is exactly zero: the
 * compressor's look-ahead (about 6 ms in Chromium) plus the oversampling filters of the
 * backstop (together ~14.6 ms of delay), plus the ring-down of the bus's filters below
 * −130 dBFS to exact zero. Chromium stops processing a node once its inputs are silent and
 * its tail is over; the space stage's reverb and delay have long tails, so the bus keeps
 * processing and its ring-down plays out in full: measured at ~24 ms in all. Fades that must
 * reach silence *at the output* by a deadline finish this much earlier.
 */
export const MASTER_BUS_LATENCY_SECONDS = 0.03;

/**
 * After a stop, the output gate closes over this long, ending exactly at the stop's deadline.
 * Everything audible has long faded by then (the Layers finish `MASTER_BUS_LATENCY_SECONDS`
 * before the deadline); the gate only cuts the bus filters' ring-down, below −130 dBFS, so
 * the output is exactly zero at the deadline whatever was playing.
 */
const STOP_GATE_SECONDS = 0.01;
/** A start reopens a closing or closed gate over this long (the Layers fade in from 0 anyway). */
const OPEN_GATE_SECONDS = 0.02;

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
  /** Close the output gate so the output is exactly zero from `deadline` on (see stop). */
  silenceBy(deadline: number): void;
  /** Reopen the output gate (a start, possibly during a stop's fade-out). */
  open(): void;
  /** Mute the output click-free, then disconnect every bus node. Idempotent. */
  dispose(): void;
}

export function createMasterBus(context: BaseAudioContext, drive = 1): MasterBus {
  const master = new GainNode(context, { gain: MASTER_GAIN * drive });
  const subsonic = new BiquadFilterNode(context, {
    type: 'highpass',
    frequency: SUBSONIC_CUTOFF_HZ,
    Q: SUBSONIC_Q,
  });
  const limiter = new DynamicsCompressorNode(context, {
    threshold: LIMITER_THRESHOLD_DBFS,
    knee: 0,
    ratio: 20,
    attack: 0.001,
    release: 0.15,
  });
  const backstop = new WaveShaperNode(context, { curve: backstopCurve(), oversample: '4x' });
  // Output gate: unity while playing, closed after a stop and on dispose. Its level is always
  // computed from its own schedule, never read mid-automation.
  const gate = new GainNode(context, { gain: 1 });
  /** The gate's level at `time`, from the schedule set below. */
  let gateAt: (time: number) => number = () => 1;
  function rampGate(from: number, to: number, target: number): void {
    const start = gateAt(from);
    gate.gain.cancelScheduledValues(from);
    gate.gain.setValueAtTime(start, from);
    gate.gain.linearRampToValueAtTime(target, to);
    gateAt = (time) =>
      time <= from
        ? start
        : time >= to
          ? target
          : start + ((target - start) * (time - from)) / (to - from);
  }
  master
    .connect(subsonic)
    .connect(limiter)
    .connect(backstop)
    .connect(gate)
    .connect(context.destination);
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
    silenceBy(deadline) {
      if (disposed) return;
      rampGate(Math.max(context.currentTime, deadline - STOP_GATE_SECONDS), deadline, 0);
    },
    open() {
      if (disposed) return;
      const now = context.currentTime;
      rampGate(now, now + (gateAt(now) < 1 ? OPEN_GATE_SECONDS : 0), 1);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const now = context.currentTime;
      rampGate(now, now + DISPOSE_FADE_SECONDS, 0);
      afterAudioTime(context, DISPOSE_FADE_SECONDS, () => {
        for (const node of [master, subsonic, limiter, backstop, gate, splitter, ...meters])
          node.disconnect();
      });
    },
  };
}
