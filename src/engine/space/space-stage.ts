/**
 * Space stage: the shared acoustic space every Layer sits in (spec: audio engine, ticket 02).
 *
 *   reverb send bus → convolver (procedural IR) → high-pass → low-pass ─┐
 *   delay send bus → cross-fed stereo delay ──────────────────────────┬─┼→ return fade → output
 *                         └→ (a little of each echo) → reverb input ──┘ │
 *
 * Reverb: one `ConvolverNode` (architecture §11 allows one) with an impulse response built
 * from the Seed and the Soundscape's space settings (`impulse-response.ts`, ADR 0006), or, in
 * the reduced quality tier, the algorithmic room (a feedback delay network in an AudioWorklet,
 * `feedback-delay-reverb.ts`, ADR 0020) at a fraction of the cost. Only one of them is ever
 * fed; they swap, like any room change, only while the stage is silent. The return is
 * high-passed, so the room never thickens the low end into mud, and low-passed at the
 * Soundscape's damping frequency, so the tail stays soft.
 *
 * Delay: high-passed on the way in (no low end enters the loop), then two delay lines, left
 * and right, at long, unrelated, non-tempo times (the right is the left × an irrational-ish
 * ratio), feeding each other (ping-pong) through a damping low-pass, so each echo is darker
 * than the last and they wander across the image. A slow LFO nudges both times in opposite directions by a few
 * milliseconds: echoes never land on a fixed grid, and the pitch effect stays below 3 cents.
 * Part of the delay's output feeds the reverb, so echoes blur into the room rather than
 * repeating crisply. There is never a rhythmic pattern to latch on to.
 *
 * The return has its own fade envelope, moved with the Layers' fades, so a stop silences the
 * reverb and delay tails within the same fade-out time as the dry sound (a tail is faded,
 * never cut).
 */
import { createFadeEnvelope } from '../fade-envelope.ts';
import { connectSummed } from '../mix.ts';
import type { QualityLimits } from '../quality.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import {
  LINES,
  normalisedGain,
  WANDER_RATE_HZ,
  type ReverbRoom,
  type ReverbVoicing,
} from './feedback-delay-reverb.ts';
import { buildImpulseResponse, impulseSeconds } from './impulse-response.ts';
import {
  REVERB_PROCESSOR_NAME,
  type ReverbMessage,
  type ReverbProcessorOptions,
} from './reverb-protocol.ts';

/** Reverb return high-pass (Hz): below this a long tail only adds mud. */
const REVERB_RETURN_HIGH_PASS_HZ = 140;
/** Butterworth, in Web Audio's dB Q units. */
const BUTTERWORTH_Q = 20 * Math.log10(Math.SQRT1_2);

/** Right delay time = left × this: unrelated to the left, so echoes never form a pattern. */
const DELAY_RIGHT_RATIO = 1.283;
/** Echo darkening per pass (Hz), and the high-pass on the delay's input (Hz). */
const DELAY_DAMPING_HZ = 2400;
const DELAY_HIGH_PASS_HZ = 220;
/** Slow wander of the delay times: ± seconds at this rate. ~2.6 cents peak pitch deviation. */
const DELAY_WANDER_SECONDS = 0.004;
const DELAY_WANDER_RATE_HZ = { min: 0.05, max: 0.09 } as const;
/** How much of each echo also goes into the reverb, blurring it into the room. */
const DELAY_TO_REVERB = 0.5;
/** Longest delay line: the longest configured time × the right-hand ratio, plus the wander. */
const MAX_DELAY_SECONDS = 2 * DELAY_RIGHT_RATIO + 0.05;

export interface SpaceStage {
  /** Layers' reverb sends connect here (one input: sum them first). */
  readonly reverbInput: AudioNode;
  /** Layers' delay sends connect here (one input: sum them first). */
  readonly delayInput: AudioNode;
  /** The wet return, to be summed with the dry mix. */
  readonly output: AudioNode;
  /** Fade the return in (from wherever it is, as the Layers do). */
  start(): void;
  /** Fade the return to exact silence over `fadeSeconds`. */
  stop(fadeSeconds: number): void;
  /**
   * Use `space` from now on. The room is rebuilt at once if the stage is silent; while it is
   * sounding the change waits for the next start after silence (a live crossfade between rooms
   * is audio-engine ticket 09).
   */
  load(space: Soundscape['space']): void;
  /**
   * The quality tier's room (ticket 10, ADR 0020): the algorithmic reverb when the tier asks
   * for it and its worklet is loaded, otherwise the convolver, whose decay is capped at the
   * tier's `reverbSeconds`. Heard like `load`: at once if silent, otherwise from the next start
   * after silence.
   */
  setQuality(limits: Pick<QualityLimits, 'reverbSeconds' | 'algorithmicReverb'>): void;
  /** Which reverb is built now. */
  reverbKind(): ReverbKind;
  /** Disconnect everything once `fadeSeconds` (already passed to `stop`) is over. */
  dispose(fadeSeconds: number): void;
}

export type ReverbKind = 'convolution' | 'algorithmic';

/**
 * Whether the algorithmic reverb's processor can be created on `context` (its module is
 * loaded). Creates one processor and releases it at once.
 */
export function reverbWorkletAvailable(context: BaseAudioContext): boolean {
  try {
    const probe = createReverbNode(context, { phases: [], ratesHz: [] }, PROBE_ROOM);
    post(probe, { type: 'end' });
    return true;
  } catch {
    return false;
  }
}

const PROBE_ROOM: ReverbRoom = { decaySeconds: 1, dampingHz: 4000, preDelaySeconds: 0, gain: 0 };

function createReverbNode(
  context: BaseAudioContext,
  voicing: ReverbVoicing,
  room: ReverbRoom,
): AudioWorkletNode {
  return new AudioWorkletNode(context, REVERB_PROCESSOR_NAME, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    channelCount: 2,
    channelCountMode: 'explicit',
    channelInterpretation: 'speakers',
    processorOptions: { voicing, room } satisfies ReverbProcessorOptions,
  });
}

function post(node: AudioWorkletNode, message: ReverbMessage): void {
  node.port.postMessage(message);
}

export function createSpaceStage(
  context: BaseAudioContext,
  random: RandomSource,
  initial: Soundscape['space'],
  /** The algorithmic reverb's worklet is loaded and allowed (ADR 0008). */
  algorithmicAvailable = false,
): SpaceStage {
  const nodes: AudioNode[] = [];
  const keep = <N extends AudioNode>(node: N): N => {
    nodes.push(node);
    return node;
  };

  // Reverb.
  const reverbInput = keep(new GainNode(context));
  const convolver = keep(new ConvolverNode(context, { disableNormalization: true }));
  const reverbHighPass = keep(
    new BiquadFilterNode(context, {
      type: 'highpass',
      frequency: REVERB_RETURN_HIGH_PASS_HZ,
      Q: BUTTERWORTH_Q,
    }),
  );
  const reverbLowPass = keep(
    new BiquadFilterNode(context, {
      type: 'lowpass',
      frequency: initial.reverbDampingHz,
      Q: BUTTERWORTH_Q,
    }),
  );
  convolver.connect(reverbHighPass).connect(reverbLowPass);
  reverbInput.connect(convolver);
  /** The algorithmic room, built the first time the tier asks for it; then kept. */
  let algorithmic: AudioWorkletNode | null = null;
  let kind: ReverbKind = 'convolution';
  // Seeded once: the same Seed, the same algorithmic room, whenever it is built.
  const voicingRandom = random.fork('algorithmic-room');
  const voicing: ReverbVoicing = {
    phases: Array.from({ length: LINES }, () => voicingRandom.next()),
    ratesHz: Array.from({ length: LINES }, () =>
      voicingRandom.range(WANDER_RATE_HZ.min, WANDER_RATE_HZ.max),
    ),
  };
  const algorithmicRoom = (next: Soundscape['space']): ReverbRoom => {
    const room = {
      decaySeconds: next.reverbSeconds,
      dampingHz: next.reverbDampingHz,
      preDelaySeconds: next.preDelaySeconds,
    };
    return { ...room, gain: normalisedGain(context.sampleRate, voicing, room) };
  };

  // Delay: thinned once on the way in (no low end ever enters the loop), split to two mono
  // lines that feed each other, merged back to stereo.
  const delayInput = keep(
    new BiquadFilterNode(context, {
      type: 'highpass',
      frequency: DELAY_HIGH_PASS_HZ,
      Q: BUTTERWORTH_Q,
    }),
  );
  const splitter = keep(new ChannelSplitterNode(context, { numberOfOutputs: 2 }));
  const merger = keep(new ChannelMergerNode(context, { numberOfInputs: 2 }));
  delayInput.connect(splitter);
  const wanderRate = random.range(DELAY_WANDER_RATE_HZ.min, DELAY_WANDER_RATE_HZ.max);
  const wander = new OscillatorNode(context, { frequency: wanderRate });
  const lines = [0, 1].map((channel) => {
    const delay = keep(new DelayNode(context, { maxDelayTime: MAX_DELAY_SECONDS }));
    const damping = keep(
      new BiquadFilterNode(context, {
        type: 'lowpass',
        frequency: DELAY_DAMPING_HZ,
        Q: BUTTERWORTH_Q,
      }),
    );
    const feedback = keep(new GainNode(context));
    const depth = keep(
      new GainNode(context, { gain: channel === 0 ? DELAY_WANDER_SECONDS : -DELAY_WANDER_SECONDS }),
    );
    wander.connect(depth).connect(delay.delayTime);
    splitter.connect(delay, channel);
    delay.connect(damping);
    damping.connect(feedback);
    damping.connect(merger, 0, channel);
    return { delay, feedback };
  });
  const [left, right] = lines as [(typeof lines)[0], (typeof lines)[0]];
  // Ping-pong: each line's echo feeds the other line.
  left.feedback.connect(right.delay);
  right.feedback.connect(left.delay);
  const delayToReverb = keep(new GainNode(context, { gain: DELAY_TO_REVERB }));
  merger.connect(delayToReverb).connect(reverbInput);

  const envelope = createFadeEnvelope(context);
  keep(envelope.node);
  nodes.push(...connectSummed(context, [reverbLowPass, merger], envelope.node));
  wander.start();

  interface Room {
    readonly space: Soundscape['space'];
    readonly kind: ReverbKind;
  }
  let room: Room = { space: initial, kind };
  let pending: Room | null = null;
  /** The Soundscape's room as asked for, before the quality tier's limit. */
  let requested = initial;
  let reverbLimit = Infinity;
  let wantAlgorithmic = false;
  const limited = (asked: Soundscape['space']): Room => {
    if (wantAlgorithmic && algorithmicAvailable) return { space: asked, kind: 'algorithmic' };
    const space =
      asked.reverbSeconds <= reverbLimit ? asked : { ...asked, reverbSeconds: reverbLimit };
    return { space, kind: 'convolution' };
  };
  function use(asked: Soundscape['space']): void {
    requested = asked;
    const next = limited(asked);
    if (next.kind === room.kind && sameSpace(next.space, room.space)) {
      // Back to the room already built: nothing waits.
      pending = null;
      return;
    }
    if (context.currentTime >= silentFrom) {
      apply(next);
      pending = null;
    } else pending = next;
  }
  /** Context time from which the stage is silent (tails included); Infinity while sounding. */
  let silentFrom = 0;

  function apply({ space: next, kind: nextKind }: Room): void {
    room = { space: next, kind: nextKind };
    if (nextKind === 'algorithmic') {
      const settings = algorithmicRoom(next);
      if (algorithmic) post(algorithmic, { type: 'room', room: settings });
      else {
        algorithmic = keep(createReverbNode(context, voicing, settings));
        algorithmic.connect(reverbHighPass);
      }
      // The convolver stops working once it has nothing to convolve.
      convolver.buffer = null;
    } else {
      // A fresh fork each time: the room depends only on the Seed and the settings, never on
      // how many rooms were built before.
      convolver.buffer = buildImpulseResponse(context, random.fork('room'), next);
    }
    if (nextKind !== kind) {
      reverbInput.disconnect();
      reverbInput.connect(nextKind === 'algorithmic' && algorithmic ? algorithmic : convolver);
      kind = nextKind;
    }
    reverbLowPass.frequency.value = next.reverbDampingHz;
    left.delay.delayTime.value = next.delaySeconds;
    right.delay.delayTime.value = next.delaySeconds * DELAY_RIGHT_RATIO;
    left.feedback.gain.value = next.delayFeedback;
    right.feedback.gain.value = next.delayFeedback;
  }
  apply(room);

  return {
    reverbInput,
    delayInput,
    output: envelope.node,
    start() {
      if (pending && context.currentTime >= silentFrom) {
        apply(pending);
        pending = null;
      }
      silentFrom = Infinity;
      envelope.fadeIn();
    },
    stop(fadeSeconds) {
      const silentAt = envelope.fadeOut(fadeSeconds);
      // After the fade the return is muted, but the room and the delay lines still ring
      // internally until their tails have died away.
      silentFrom = silentAt + roomSeconds(room) + room.space.delaySeconds * 8;
    },
    load(next) {
      use(next);
    },
    setQuality({ reverbSeconds, algorithmicReverb }) {
      reverbLimit = reverbSeconds;
      wantAlgorithmic = algorithmicReverb;
      use(requested);
    },
    reverbKind: () => kind,
    dispose(fadeSeconds) {
      envelope.fadeOut(fadeSeconds);
      wander.stop(context.currentTime + fadeSeconds);
      wander.onended = () => {
        wander.disconnect();
        if (algorithmic) post(algorithmic, { type: 'end' });
        for (const node of nodes) node.disconnect();
      };
    },
  };
}

/**
 * How long a room rings after its input stops, seconds: the convolver's IR length, or the
 * algorithmic room's full decay (it isn't capped) plus its pre-delay and line lengths.
 */
function roomSeconds({ space, kind }: { space: Soundscape['space']; kind: ReverbKind }): number {
  return kind === 'convolution'
    ? impulseSeconds(space)
    : space.preDelaySeconds + space.reverbSeconds + 0.15;
}

const SPACE_FIELDS = [
  'reverbSeconds',
  'reverbDampingHz',
  'preDelaySeconds',
  'delaySeconds',
  'delayFeedback',
] as const satisfies readonly (keyof Soundscape['space'])[];

function sameSpace(a: Soundscape['space'], b: Soundscape['space']): boolean {
  return SPACE_FIELDS.every((field) => a[field] === b[field]);
}
