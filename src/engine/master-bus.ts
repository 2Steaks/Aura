/**
 * Master bus: master gain (deliberate headroom) → safety limiter → destination.
 *
 * Gain staging (architecture §5.1): layers are designed to peak around −18 dBFS before the
 * bus, and the master gain keeps normal programme peaks well below −6 dBFS, so the safety
 * limiter (threshold just under the −1 dBFS ceiling) is normally inactive. It is a seatbelt
 * for mistakes and extreme settings, not part of the sound.
 */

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

export interface MasterBus {
  /** Where every source connects. */
  readonly input: AudioNode;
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
  let disposed = false;

  return {
    input: master,
    dispose() {
      if (disposed) return;
      disposed = true;
      const now = context.currentTime;
      const silentAt = now + DISPOSE_FADE_SECONDS;
      gate.gain.setValueAtTime(1, now);
      gate.gain.linearRampToValueAtTime(0, silentAt);
      // A silent source used as a timer on the audio clock: disconnect once the ramp is done.
      const timer = new ConstantSourceNode(context, { offset: 0 });
      timer.onended = () => {
        for (const node of [master, limiter, backstop, gate]) node.disconnect();
      };
      timer.start(now);
      timer.stop(silentAt);
    },
  };
}
