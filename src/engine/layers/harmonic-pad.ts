/**
 * Harmonic pads (audio-engine ticket 06): the chords. The generative director decides the
 * progression; the pads play it from a pool of at most `MAX_VOICES` voices, holding common
 * tones and cross-fading the rest over many seconds, so a chord change is never heard as a
 * switch.
 *
 * A **voice** is one chord tone: two oscillators on a soft wave a fraction of a hertz apart
 * (they beat slowly), each panned a little either side of the voice's place in the image
 * (the reduced quality tier pans the pair together, at the voice's place: half the panners),
 * through a drift gain (slow level movement) and an envelope gain (its entry and exit).
 *
 *   voice → slot k of a fixed summing chain (slot k receives the chain so far and its voice)
 *   → low-pass (brightness, moving) → level (shared swell) → fade envelope → Layer output
 *
 * On a chord change at time T, scheduled ahead by the director:
 * - a tone already sounding (within a cent) is held: its level glides to the new weight;
 * - a new tone gets a free slot and fades in over the cross-fade on an equal-power curve;
 * - a tone that is no longer in the chord fades out over the cross-fade on the matching
 *   curve, and its nodes are released when it ends;
 * - if every slot is busy, the new tone enters as soon as one frees (a staggered entry,
 *   never an overlap beyond the pool).
 *
 * All slow movement comes from the shared modulation bank (no LFOs of its own): pitch, pan
 * and level drift on shared signals assigned by slot, so voices never move in lockstep; the
 * filter on the brightness walk plus two slow sources; the whole pad on the shared swell.
 * Movement scales every route and the pairs' beat rate, never below a floor: turning it down
 * holds the drifts still, and the shimmer slows no further than the floor, never into a deep
 * swell or a phase-locked, louder one (ticket 13).
 */
import type { Chord } from '../director/director.ts';
import type { ModulationRoute, RoutedDepth } from '../modulation/modulation-bank.ts';
import { MAX_SHELVING_Q_DB } from '../params/filter-limits.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { neverFrom, createBloomLifecycle, type BloomGraph, type BloomShell } from './bloom.ts';
import { beatRateMovement, type Layer, type LayerContext, type LayerDefinition } from './layer.ts';

export type HarmonicPadParameter = 'brightness' | 'movement';

const PARAMETERS: Record<HarmonicPadParameter, ParameterDefinition> = {
  /** Low-pass cutoff, 0–1 mapped exponentially onto `CUTOFF_RANGE_HZ`. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.5, smoothingSeconds: 1.5 },
  /** Depth of every slow drift (level, pan, pitch, filter) and of the pairs' beat rate,
   *  never below its floor. */
  movement: { unit: 'ratio', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
};

/**
 * Brightness 0 → 1 sweeps the cutoff exponentially between these (`max` lowered to the
 * Soundscape's high cut if that is lower), as filter detune in cents, so every change and
 * every route moves in the log domain (architecture §5.3).
 */
const CUTOFF_RANGE_HZ: Range = { min: 200, max: 4000 };

/**
 * Voices in the pool: a six-tone chord plus four tones still fading out. Two oscillators
 * each, so at most 20 of the 32-oscillator budget (architecture §11).
 */
export const MAX_VOICES = 10;

/** The soft wave: 8 harmonics falling as 1/n^1.6, between a triangle and a sawtooth. */
const WAVE_HARMONICS = 8;
const WAVE_ROLLOFF = 1.6;
/** Level of a voice's second oscillator: unequal, so the beating never cancels fully. */
const PAIR_SECOND_LEVEL = 0.3;
/**
 * A voice's pair beats at this rate at movement 1, Hz (periods of 8–30 s at the default):
 * a gentle breathing, never a chorus wobble. The movement Parameter scales it down to
 * `BEAT_RATE_FLOOR`, so it can never slow into a deep swell or reach 0 (phase-locked, louder).
 */
const BEAT_RATE_HZ: Range = { min: 0.055, max: 0.2 };
/** Each oscillator of a pair sits this far either side of the voice's centre (× width). */
const PAIR_PAN_SPREAD = 0.35;
/** Largest offset of a voice's centre from the middle; alternate slots take alternate sides. */
const VOICE_PAN_OFFSET: Range = { min: 0.1, max: 0.3 };

/**
 * How much of the stereo width a voice gets, by register: the lowest voices stay near the
 * centre, as low frequencies do in any mix; full width two octaves above the register floor.
 */
function widthFor(frequencyHz: number, register: Range): number {
  return 0.3 + 0.7 * Math.min(1, Math.max(0, Math.log2(frequencyHz / register.min) / 2));
}

/** Cents of cutoff per brightness unit: the brightness walk moves the cutoff like the knob. */
const CENTS_PER_BRIGHTNESS = 1200 * Math.log2(CUTOFF_RANGE_HZ.max / CUTOFF_RANGE_HZ.min);

/**
 * The routing table at movement 1 (× the Soundscape's depth scale). Voice routes are shared by
 * every voice in the same slot group, so a voice's movement depends on its slot.
 */
const ROUTES = {
  filter: [
    { source: 'brightness', depth: CENTS_PER_BRIGHTNESS },
    { source: 'lfo-slow', depth: 600 },
    { source: 'drift-b', depth: 300 },
  ],
  /** Pitch, ± cents, by slot parity. */
  pitch: [[{ source: 'drift-a', depth: 4 }], [{ source: 'lfo-medium', depth: -4 }]],
  /** Pan centre, ± pan units (× the Soundscape's stereo width), by slot parity. */
  pan: [[{ source: 'drift-b', depth: 0.25 }], [{ source: 'drift-a', depth: -0.25 }]],
  /** Level, ± fraction, by slot modulo 3: the voicing's balance slowly shifts. */
  level: [
    [{ source: 'lfo-medium', depth: 0.3 }],
    [{ source: 'drift-a', depth: -0.3 }],
    [{ source: 'drift-b', depth: 0.3 }],
  ],
  swell: [{ source: 'swell', depth: 1 }],
} as const satisfies Record<
  string,
  readonly ModulationRoute[] | readonly (readonly ModulationRoute[])[]
>;

/**
 * Gain after the filter: sets the Layer's level before the master bus (architecture §5.1).
 * Measured: development status, "Harmonic pads".
 */
const OUTPUT_GAIN = 0.038;

/** Equal-power curves as this many linear segments: within 0.2 dB of the true curve. */
const CURVE_SEGMENTS = 8;
/** Tones within this many cents are the same tone, held through a change. */
const SAME_TONE_CENTS = 1;
/** When the pool is short, the quietest outgoing tones fade over this share of the cross-fade. */
const FAST_RELEASE_SHARE = 0.25;
/** No release is shorter than this: a click-free fade even when changes come at once. */
const MIN_RELEASE_SECONDS = 0.05;

const cutoffCentsFor = (brightness: number, highCutHz: number) =>
  brightness * 1200 * Math.log2(Math.min(CUTOFF_RANGE_HZ.max, highCutHz) / CUTOFF_RANGE_HZ.min);

interface Controls {
  brightness: number;
  movement: number;
}

interface PadBloomControls {
  setBrightness(brightness: number, smoothingSeconds: number): void;
  setMovement(movement: number, smoothingSeconds: number): void;
}

/** The soft oscillator wave at a given level (un-normalised, so levels are exact). */
function softWave(context: BaseAudioContext, level: number): PeriodicWave {
  return new PeriodicWave(context, {
    real: new Float32Array(WAVE_HARMONICS + 1),
    imag: Float32Array.from({ length: WAVE_HARMONICS + 1 }, (_, n) =>
      n === 0 ? 0 : level / n ** WAVE_ROLLOFF,
    ),
    disableNormalization: true,
  });
}

/** Schedule an equal-power fade on `param` from `from` to `to` over [start, start + seconds]. */
function equalPowerFade(
  param: AudioParam,
  start: number,
  seconds: number,
  from: number,
  to: number,
): void {
  param.setValueAtTime(from, start);
  const rising = to > from;
  for (let k = 1; k <= CURVE_SEGMENTS; k++) {
    const x = k / CURVE_SEGMENTS;
    // Rising: sin(πx/2); falling: cos(πx/2). Each is the other's mirror.
    const shape = rising ? Math.sin((Math.PI / 2) * x) : Math.cos((Math.PI / 2) * x);
    const value = rising ? from + (to - from) * shape : to + (from - to) * shape;
    param.linearRampToValueAtTime(value, start + seconds * x);
  }
}

interface Voice {
  readonly slot: number;
  readonly frequencyHz: number;
  /** Context time the voice is silent and its sources stop; Infinity while held. */
  endsAt: number;
  readonly envelope: GainNode;
  readonly oscillators: readonly OscillatorNode[];
  /** Detune at movement 1 for each oscillator (the pair's beating, floored). */
  readonly pairDetunes: readonly number[];
}

function buildBloom(
  { context, random, director, modulation, quality }: LayerContext,
  soundscape: Soundscape,
  initial: Controls,
  { envelope, startAt }: BloomShell,
): BloomGraph<PadBloomControls> {
  const nodes: AudioNode[] = [];
  const moving: RoutedDepth[] = [];
  let movement = initial.movement;
  const signal = (routes: readonly ModulationRoute[]) => {
    const made = modulation.signal(routes, movement);
    nodes.push(...made.nodes);
    moving.push(...made.depths);
    return made.output;
  };

  const { highCutHz } = soundscape.frequency;
  const { stereoWidth } = soundscape.modulation;
  const register = soundscape.harmony.voicingHz;
  const filter = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: CUTOFF_RANGE_HZ.min,
    detune: cutoffCentsFor(initial.brightness, highCutHz),
    // Butterworth: no resonant bump at the cutoff.
    Q: MAX_SHELVING_Q_DB,
  });
  signal(ROUTES.filter).connect(filter.detune);
  const level = new GainNode(context, { gain: OUTPUT_GAIN });
  signal(ROUTES.swell.map(({ source, depth }) => ({ source, depth: depth * OUTPUT_GAIN }))).connect(
    level.gain,
  );
  filter.connect(level).connect(envelope.node);
  nodes.push(filter, level);

  // Shared voice movement, by slot group.
  const pitchSignals = ROUTES.pitch.map((routes) => signal(routes));
  const panSignals = ROUTES.pan.map((routes) =>
    signal(routes.map(({ source, depth }) => ({ source, depth: depth * stereoWidth }))),
  );
  const levelSignals = ROUTES.level.map((routes) => signal(routes));

  // The fixed summing chain: slot k's node receives the chain so far and slot k's voice, so
  // no node ever has more than two inputs (sample-identical renders, see mix.ts).
  const slots = Array.from({ length: MAX_VOICES }, () => new GainNode(context));
  for (let k = 1; k < slots.length; k++) slots[k - 1]?.connect(slots[k] as GainNode);
  slots[slots.length - 1]?.connect(filter);
  nodes.push(...slots);

  const loudWave = softWave(context, 1);
  const quietWave = softWave(context, PAIR_SECOND_LEVEL);
  const firstSide = random.next() < 0.5 ? -1 : 1;
  /** The voice most recently placed in each slot (it may have ended since). */
  const voices: (Voice | null)[] = new Array<Voice | null>(MAX_VOICES).fill(null);
  /** Voices whose sources haven't ended. */
  const live = new Set<Voice>();

  function startVoice(
    slot: number,
    frequencyHz: number,
    at: number,
    voiceRandom: RandomSource,
  ): Voice {
    const width = widthFor(frequencyHz, register) * stereoWidth;
    const side = slot % 2 === 0 ? firstSide : -firstSide;
    const centre = side * width * voiceRandom.range(VOICE_PAN_OFFSET.min, VOICE_PAN_OFFSET.max);
    const beat = voiceRandom.range(BEAT_RATE_HZ.min, BEAT_RATE_HZ.max);
    const louderSide = voiceRandom.next() < 0.5 ? -1 : 1;
    const drift = new GainNode(context, { gain: 1 });
    levelSignals[slot % levelSignals.length]?.connect(drift.gain);
    const voiceEnvelope = new GainNode(context, { gain: 0 });
    drift.connect(voiceEnvelope).connect(slots[slot] as GainNode);
    const voiceNodes: AudioNode[] = [drift, voiceEnvelope];
    const pairDetunes: number[] = [];
    // The reduced tier's shared panner, at the voice's place (read per voice: a tier change
    // is heard from the next new voice).
    const shared = quality().padPairPanning ? null : new StereoPannerNode(context, { pan: centre });
    if (shared) {
      panSignals[slot % panSignals.length]?.connect(shared.pan);
      shared.connect(drift);
      voiceNodes.push(shared);
    }
    const oscillators = [
      { wave: loudWave, offsetHz: -beat / 2, panSide: louderSide },
      { wave: quietWave, offsetHz: beat / 2, panSide: -louderSide },
    ].map(({ wave, offsetHz, panSide }) => {
      const oscillator = new OscillatorNode(context, {
        frequency: frequencyHz,
        periodicWave: wave,
      });
      const perUnitMovement = 1200 * Math.log2((frequencyHz + offsetHz) / frequencyHz);
      oscillator.detune.value = perUnitMovement * beatRateMovement(movement);
      pairDetunes.push(perUnitMovement);
      pitchSignals[slot % pitchSignals.length]?.connect(oscillator.detune);
      if (shared) oscillator.connect(shared);
      else {
        const panner = new StereoPannerNode(context, {
          pan: centre + panSide * width * PAIR_PAN_SPREAD,
        });
        panSignals[slot % panSignals.length]?.connect(panner.pan);
        oscillator.connect(panner).connect(drift);
        voiceNodes.push(panner);
      }
      oscillator.start(at);
      return oscillator;
    });
    const voice: Voice = {
      slot,
      frequencyHz,
      endsAt: Infinity,
      envelope: voiceEnvelope,
      oscillators,
      pairDetunes,
    };
    const [first] = oscillators;
    if (first) {
      first.onended = () => {
        for (const oscillator of oscillators) oscillator.disconnect();
        for (const node of voiceNodes) node.disconnect();
        live.delete(voice);
      };
    }
    live.add(voice);
    voices[slot] = voice;
    return voice;
  }

  function releaseVoice(voice: Voice, at: number, seconds: number, fromLevel: number): void {
    equalPowerFade(voice.envelope.gain, at, seconds, fromLevel, 0);
    voice.endsAt = at + seconds;
    for (const oscillator of voice.oscillators) oscillator.stop(voice.endsAt);
  }

  /** The weight each held voice is at (or heading to), for gliding to the next chord's. */
  const heldLevel = new Map<Voice, number>();

  /**
   * Play `chord` from its time: `entrySeconds` 0 means at once (the Bloom's own fade-in).
   *
   * The change is planned before anything is scheduled: held tones stay; outgoing tones fade
   * out over the cross-fade; incoming tones take free slots and fade in. If the pool is short
   * of slots (an outgoing chord and an incoming one with few common tones), the quietest
   * outgoing tones fade out faster, over `FAST_RELEASE_SHARE` of the cross-fade, and incoming
   * tones take their slots as they free: the change stays seamless, never a gap.
   */
  function playChord(chord: Chord, entrySeconds: number): void {
    const at = Math.max(chord.at, startAt);
    const held = [...heldLevel.keys()];
    const kept = new Map<Voice, number>();
    const incoming: { frequencyHz: number; weight: number }[] = [];
    for (const tone of chord.tones) {
      const same = held.find(
        (voice) =>
          !kept.has(voice) &&
          Math.abs(1200 * Math.log2(tone.frequencyHz / voice.frequencyHz)) < SAME_TONE_CENTS,
      );
      if (same) kept.set(same, tone.weight);
      else incoming.push(tone);
    }
    const outgoing = held.filter((voice) => !kept.has(voice));
    const release = Math.max(entrySeconds, MIN_RELEASE_SECONDS);

    // Slots free at the change, and slots the outgoing tones free (at their release's end),
    // within the quality tier's pool: a smaller pool takes effect at a change, never mid-chord.
    const freeNow: number[] = [];
    const pool = Math.min(MAX_VOICES, quality().padVoices);
    for (let k = 0; k < pool; k++) {
      const occupant = voices[k];
      if (!occupant || occupant.endsAt <= at) freeNow.push(k);
    }
    const shortfall = Math.max(0, incoming.length - freeNow.length);
    // The quietest outgoing tones make way first.
    const byWeight = [...outgoing].sort(
      (a, b) => (heldLevel.get(a) ?? 0) - (heldLevel.get(b) ?? 0),
    );
    const fast = new Set(byWeight.slice(0, shortfall));
    const fastSeconds = Math.max(MIN_RELEASE_SECONDS, release * FAST_RELEASE_SHARE);

    for (const voice of outgoing) {
      releaseVoice(voice, at, fast.has(voice) ? fastSeconds : release, heldLevel.get(voice) ?? 0);
      heldLevel.delete(voice);
    }
    for (const [voice, weight] of kept) {
      const from = heldLevel.get(voice) ?? weight;
      if (entrySeconds > 0 && from !== weight) {
        voice.envelope.gain.setValueAtTime(from, at);
        voice.envelope.gain.linearRampToValueAtTime(weight, at + entrySeconds);
      }
      heldLevel.set(voice, weight);
    }

    // Each chord's per-voice draws come from its own sub-stream: the same chord, the same voices.
    const chordRandom = random.fork(`chord-${chord.index}`);
    const slotsInOrder = [
      ...freeNow.map((slot) => ({ slot, enterAt: at })),
      ...[...fast].map((voice) => ({ slot: voice.slot, enterAt: at + fastSeconds })),
    ];
    for (const [i, { frequencyHz, weight }] of incoming.entries()) {
      const place = slotsInOrder[i];
      if (!place) break; // more tones than the pool can ever hold: the quietest are left out
      const voice = startVoice(place.slot, frequencyHz, place.enterAt, chordRandom);
      // A late entry shortens its fade so every tone has arrived when the change ends.
      const fadeIn = Math.max(0, entrySeconds - (place.enterAt - at));
      if (fadeIn > 0) equalPowerFade(voice.envelope.gain, place.enterAt, fadeIn, 0, weight);
      else voice.envelope.gain.setValueAtTime(weight, place.enterAt);
      heldLevel.set(voice, weight);
    }
  }

  /** The last chord played, so a revived Bloom catches up on what it missed. */
  let lastPlayed = -1;
  const follow = (chord: Chord, entrySeconds: number) => {
    if (chord.index <= lastPlayed) return;
    lastPlayed = chord.index;
    playChord(chord, entrySeconds);
  };
  // The chord sounding at the Bloom's start comes in with the Bloom's own fade; changes
  // already announced, and every later one, cross-fade on the director's schedule.
  follow(director.chordAt(startAt), 0);
  const catchUp = (after: number) => {
    for (const chord of director.upcoming(after))
      follow(chord, chord.crossfadeSeconds ?? director.crossfadeSeconds);
  };
  catchUp(startAt);
  let unsubscribe = director.subscribe((chord) =>
    follow(chord, chord.crossfadeSeconds ?? director.crossfadeSeconds),
  );

  /**
   * Stop every voice at `time` unless it already ends sooner. `stop` replaces an earlier
   * scheduled stop, so this must never push a releasing voice's end later.
   */
  const stopVoicesBy = (time: number) => {
    for (const voice of live) {
      const end = Math.min(voice.endsAt, time);
      for (const oscillator of voice.oscillators) oscillator.stop(end);
    }
  };
  // The Bloom's lifetime stand-in: the voices are this Layer's real sources.
  const lifetime = new ConstantSourceNode(context, { offset: 0 });
  lifetime.addEventListener('ended', () => unsubscribe());

  return {
    sources: [lifetime],
    onRelease(silentAt) {
      // No new voices for a Bloom on its way out, and none outlive its silence.
      unsubscribe();
      stopVoicesBy(silentAt);
    },
    onRevive() {
      // Voices carry on to their own musical ends (held ones: no end yet).
      for (const voice of live) {
        for (const oscillator of voice.oscillators) {
          oscillator.stop(voice.endsAt === Infinity ? neverFrom(context) : voice.endsAt);
        }
      }
      unsubscribe = director.subscribe((chord) =>
        follow(chord, chord.crossfadeSeconds ?? director.crossfadeSeconds),
      );
      catchUp(Math.max(startAt, director.chordAt(context.currentTime).at - 1e-9));
    },
    nodes,
    controls: {
      setBrightness(brightness, smoothingSeconds) {
        smoothTo(filter.detune, cutoffCentsFor(brightness, highCutHz), context, smoothingSeconds);
      },
      setMovement(next, smoothingSeconds) {
        movement = next;
        for (const { gain, depth } of moving) {
          smoothTo(gain.gain, depth * next, context, smoothingSeconds);
        }
        for (const voice of live) {
          for (const [i, oscillator] of voice.oscillators.entries()) {
            smoothTo(
              oscillator.detune,
              (voice.pairDetunes[i] ?? 0) * beatRateMovement(next),
              context,
              smoothingSeconds,
            );
          }
        }
      },
    },
  };
}

function createHarmonicPad(layerContext: LayerContext): Layer<HarmonicPadParameter> {
  const output = new GainNode(layerContext.context);
  const controls: Controls = {
    brightness: PARAMETERS.brightness.default,
    movement: PARAMETERS.movement.default,
  };
  const blooms = createBloomLifecycle(layerContext.context, output, (shell) =>
    buildBloom(layerContext, layerContext.soundscape(), { ...controls }, shell),
  );

  return {
    output,
    start: blooms.start,
    stop: blooms.stop,
    dispose: blooms.dispose,
    activity: blooms.activity,
    setParameter(name, value, smoothingSeconds = PARAMETERS[name].smoothingSeconds) {
      controls[name] = value;
      for (const { controls: bloom } of blooms.live) {
        if (name === 'brightness') bloom.setBrightness(value, smoothingSeconds);
        else bloom.setMovement(value, smoothingSeconds);
      }
    },
  };
}

export const harmonicPadLayer: LayerDefinition<HarmonicPadParameter> = {
  parameters: PARAMETERS,
  create: createHarmonicPad,
};
