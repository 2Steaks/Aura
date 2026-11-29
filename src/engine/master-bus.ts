/**
 * Master bus: master gain (trim) → sub-sonic high-pass → guardrail low-pass → tilt shelf →
 * safety limiter → soft-clip backstop → dispose gate → destination, with a meter tap (a
 * splitter into one AnalyserNode per channel) on the final output.
 *
 * Gain staging (architecture §5.1; audio-engine ticket 08), measured in Chromium at nominal
 * settings, before the trim: each Layer soloed peaks at −21 to −27 dBFS (foundation −22.6,
 * drone −22.1, pad −21.0, noise −22.5, texture −26.8 dBFS), and the full neutral mix peaks at
 * −11.5 to −13.6 dBFS at −22.5 to −25.3 LUFS (Seeds 1–3). The trim (+4 dB) brings the mix to
 * the sound-design loudness target of about −20 LUFS with peaks near −8 dBFS, so the safety
 * limiter (threshold −1.5 dBFS) and the soft-clip backstop (identity below −3 dBFS) never act
 * on normal programme, which a test proves (output scales exactly linearly with input). They
 * are a seatbelt for mistakes and extreme settings, not part of the sound.
 */
import { afterAudioTime } from './audio-clock.ts';
import { MAX_SHELVING_Q_DB } from './params/filter-limits.ts';
import { NEUTRAL_SOUNDSCAPE } from './soundscape/default-soundscape.ts';
import type { Soundscape } from './soundscape/soundscape.ts';

/** The maximum sample peak AURA may ever output: −1 dBFS. */
export const CEILING_DBFS = -1;

/**
 * Master trim, dB: lifts the measured neutral mix (−22.5 to −25.3 LUFS) to about −20 LUFS,
 * the common loudness target, leaving peaks 6 dB or more under the limiter (see above).
 */
export const MASTER_GAIN_DB = 4;
const MASTER_GAIN = 10 ** (MASTER_GAIN_DB / 20);

/**
 * Guardrail low-pass (spec: spectral guardrails): a Butterworth at this multiple of the
 * Soundscape's high-cut, inside 3–12 kHz. Every Layer already filters its own top end; this
 * catches whatever is left above the Soundscape's intended band (an extreme brightness, a
 * room reflection) without colouring the band itself (−0.26 dB at the high-cut).
 */
const GUARDRAIL_HIGH_CUT_RATIO = 1.5;
const GUARDRAIL_HZ = { min: 3000, max: 12000 } as const;

/** The guardrail's cutoff for a Soundscape's high-cut. */
export const guardrailHz = (highCutHz: number) =>
  Math.min(GUARDRAIL_HZ.max, Math.max(GUARDRAIL_HZ.min, highCutHz * GUARDRAIL_HIGH_CUT_RATIO));

/**
 * Spectral tilt: the Soundscape's `tiltDbPerOctave` relative to the neutral default's, as a
 * gentle high shelf at 2 kHz giving this many dB per dB/octave (about two octaves of slope
 * above the pivot). Relative, because the Layers were voiced against the neutral tilt: the
 * neutral Soundscape gets a flat shelf, a darker Mode a gentle cut. Capped: at most a 9 dB cut,
 * and a 1.5 dB lift (a lift is where harshness comes from).
 */
const TILT_SHELF_HZ = 2000;
const TILT_SHELF_DB_PER_TILT = 2;
const TILT_SHELF_DB = { min: -9, max: 1.5 } as const;

/** The tilt shelf's gain, dB, for a Soundscape's tilt. */
export function tiltShelfDb(tiltDbPerOctave: number): number {
  const relative = tiltDbPerOctave - NEUTRAL_SOUNDSCAPE.frequency.tiltDbPerOctave;
  return Math.min(
    TILT_SHELF_DB.max,
    Math.max(TILT_SHELF_DB.min, relative * TILT_SHELF_DB_PER_TILT),
  );
}

/** A new Soundscape's spectrum glides in over this long: a Mode change is never a step. */
const SPECTRUM_GLIDE_SECONDS = 4;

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

/** The listener's volume at creation: full, the level sound design measured against. */
export const DEFAULT_VOLUME = 1;
/** Time constant of a volume change: quick enough to feel direct, slow enough never to click. */
export const VOLUME_SMOOTHING_SECONDS = 0.06;

/**
 * Volume (0–1) to gain: a cubic taper, close to how loudness is heard, so the control's travel
 * is spread evenly by ear (0.5 is about −18 dB, 0.8 about −6 dB). 0 is silence.
 */
export const volumeGain = (volume: number) => Math.min(1, Math.max(0, volume)) ** 3;

/**
 * Below this the image is mono (refinement, handoff 8, ticket 06): a single speaker or one
 * earbud keeps all the bass, and low frequencies never wander between the ears.
 */
export const MONO_BASS_HZ = 100;

/**
 * Mono bass: the stereo signal split into mid and side, the side high-passed (4th order) at
 * `MONO_BASS_HZ`, then recombined. Above it the image is untouched; below it, centred. Linear,
 * so everything downstream behaves as before.
 */
function createMonoBass(context: BaseAudioContext) {
  const input = new GainNode(context, { gain: 1, channelCount: 2, channelCountMode: 'explicit' });
  const split = new ChannelSplitterNode(context, { numberOfOutputs: 2 });
  const mid = new GainNode(context, { gain: 0.5 });
  const sideLeft = new GainNode(context, { gain: 0.5 });
  const sideRight = new GainNode(context, { gain: -0.5 });
  const side = new GainNode(context, { gain: 1 });
  const highpass = [0, 1].map(
    () =>
      new BiquadFilterNode(context, {
        type: 'highpass',
        frequency: MONO_BASS_HZ,
        // Butterworth: Web Audio's high-pass Q is in dB.
        Q: SUBSONIC_Q,
      }),
  );
  const invert = new GainNode(context, { gain: -1 });
  const merge = new ChannelMergerNode(context, { numberOfInputs: 2 });
  input.connect(split);
  split.connect(mid, 0);
  split.connect(mid, 1);
  split.connect(sideLeft, 0);
  split.connect(sideRight, 1);
  sideLeft.connect(side);
  sideRight.connect(side);
  const [first, second] = highpass as [BiquadFilterNode, BiquadFilterNode];
  side.connect(first).connect(second);
  // Left = mid + side; right = mid − side.
  mid.connect(merge, 0, 0);
  mid.connect(merge, 0, 1);
  second.connect(merge, 0, 0);
  second.connect(invert).connect(merge, 0, 1);
  return {
    input,
    output: merge,
    nodes: [input, split, mid, sideLeft, sideRight, side, first, second, invert, merge],
  };
}

const SILENT: OutputLevel = { peakDbfs: -Infinity, rmsDbfs: -Infinity };

export interface MasterBus {
  /** Where every source connects. */
  readonly input: AudioNode;
  /** Sample peak and RMS of what is leaving the bus now (after the limiter and backstop). */
  level(): OutputLevel;
  /** How much the safety limiter is pulling the level down now, dB (0 when it isn't). */
  limiterReductionDb(): number;
  /** The listener's volume as it is right now (0–1), mid-glide included. */
  heardVolume(): number;
  /**
   * Set the listener's volume, 0–1 (handoff 5), after the limiter: it scales what leaves the
   * bus without changing how anything before it behaves. Glides briefly, never steps, unless
   * `immediate` (nothing is sounding).
   */
  setVolume(volume: number, immediate?: boolean): void;
  /** Close the output gate so the output is exactly zero from `deadline` on (see stop). */
  silenceBy(deadline: number): void;
  /** Reopen the output gate (a start, possibly during a stop's fade-out). */
  open(): void;
  /** Mute the output click-free, then disconnect every bus node. Idempotent. */
  dispose(): void;
  /**
   * Follow a Soundscape's spectrum (guardrail cutoff and tilt) and output trim: gliding while
   * playing (over `glideSeconds`), at once when `fresh` (nothing playing).
   */
  follow(soundscape: BusSoundscape, fresh: boolean, glideSeconds?: number): void;
}

/** What the master bus reads from a Soundscape. */
export type BusSoundscape = Pick<Soundscape, 'frequency' | 'output'>;

/**
 * The master gain for a Soundscape: the trim, the test drive, and the Soundscape's own output
 * trim, which levels each Mode at the loudness target (dark Modes measure lower in K-weighted
 * loudness at the same Layer levels).
 */
const masterGainFor = (drive: number, { output }: BusSoundscape) =>
  MASTER_GAIN * drive * 10 ** (output.gainDb / 20);

export function createMasterBus(
  context: BaseAudioContext,
  drive = 1,
  initial: BusSoundscape = NEUTRAL_SOUNDSCAPE,
): MasterBus {
  const { frequency } = initial;
  const master = new GainNode(context, { gain: masterGainFor(drive, initial) });
  const subsonic = new BiquadFilterNode(context, {
    type: 'highpass',
    frequency: SUBSONIC_CUTOFF_HZ,
    Q: SUBSONIC_Q,
  });
  const guardrail = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: guardrailHz(frequency.highCutHz),
    Q: MAX_SHELVING_Q_DB,
  });
  const tilt = new BiquadFilterNode(context, {
    type: 'highshelf',
    frequency: TILT_SHELF_HZ,
    gain: tiltShelfDb(frequency.tiltDbPerOctave),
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
  const volume = new GainNode(context, { gain: volumeGain(DEFAULT_VOLUME) });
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
  master.connect(subsonic).connect(guardrail).connect(tilt);
  const monoBass = createMonoBass(context);
  tilt.connect(monoBass.input);
  monoBass.output
    .connect(limiter)
    .connect(backstop)
    .connect(volume)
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
    limiterReductionDb: () => (disposed ? 0 : Math.abs(limiter.reduction)),
    heardVolume: () => Math.cbrt(Math.max(0, volume.gain.value)),
    setVolume(next, immediate = false) {
      if (disposed) return;
      const now = context.currentTime;
      if (immediate) {
        volume.gain.cancelScheduledValues(0);
        volume.gain.setValueAtTime(volumeGain(next), now);
      } else {
        volume.gain.setTargetAtTime(volumeGain(next), now, VOLUME_SMOOTHING_SECONDS);
      }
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
        for (const node of [
          master,
          subsonic,
          guardrail,
          tilt,
          ...monoBass.nodes,
          limiter,
          backstop,
          volume,
          gate,
          splitter,
          ...meters,
        ])
          node.disconnect();
      });
    },
    follow(next, fresh, glideSeconds = SPECTRUM_GLIDE_SECONDS) {
      if (disposed) return;
      const now = context.currentTime;
      const targets: [AudioParam, number][] = [
        [guardrail.frequency, guardrailHz(next.frequency.highCutHz)],
        [tilt.gain, tiltShelfDb(next.frequency.tiltDbPerOctave)],
        [master.gain, masterGainFor(drive, next)],
      ];
      for (const [param, value] of targets) {
        if (fresh) {
          param.cancelScheduledValues(0);
          param.setValueAtTime(value, now);
        } else {
          param.setTargetAtTime(value, now, glideSeconds / 3);
        }
      }
    },
  };
}
