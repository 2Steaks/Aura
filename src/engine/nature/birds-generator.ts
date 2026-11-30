/**
 * Distant birdsong, sample by sample (ADR 0021): a dawn chorus heard from a little way off.
 * Shared by the nature AudioWorklet processor and its buffer fallback. Pure, seeded and
 * allocation-free per sample (each bird's repertoire is written once, when it is created).
 *
 * Close, complex song is where synthesis sounds like a toy, so this chorus keeps its birds at
 * a distance and its songs to what pitched tones carry well. Each note is a tone gliding from
 * one pitch to another, sometimes warbling, wavering a little in pitch and level as a real
 * voice does, with a soft rise and fall and a trace of its second harmonic. Four kinds of
 * singer (doves were tried and dropped: by ear their low hoots read as an owl):
 *
 * - **Phrase singers** (robin- or thrush-like): short phrases of varied whistled notes, each
 *   bird singing from its own repertoire of a few phrases, rarely the same twice running.
 * - **Trillers**: a run of quick falling notes, sometimes ending a little higher.
 * - **Chippers**: single short calls, now and then two or three.
 * - **A caller**: two clear notes, the second lower.
 *
 * Each bird sits at its own distance (farther is quieter and duller) and place, and sings in
 * bouts with rests between, so the chorus thickens and thins on its own. A quiet bed of air is
 * the open space around them.
 */
import { stereoNoise, whiteNoise } from '../noise/colours.ts';
import type { StereoStream } from './drop-field.ts';

type Between = readonly [number, number];
type Random = () => number;

interface Note {
  readonly fromHz: number;
  readonly toHz: number;
  readonly seconds: number;
  /** Silence after the note, seconds. */
  readonly gap: number;
  /** Warble: depth as a share of the pitch, and rate, Hz. */
  readonly vibrato: number;
  readonly vibratoHz: number;
  readonly level: number;
}

interface Singer {
  readonly count: number;
  /** A bird's repertoire, written once: each call gives one phrase. */
  readonly phrase: (random: Random, voice: number) => Note[];
  readonly phrases: number;
  readonly phraseEvery: Between;
  readonly amplitude: number;
  /** Share of the second harmonic. */
  readonly harmonic: number;
}

const between = (random: Random, [low, high]: Between) => low + (high - low) * random();
const logBetween = (random: Random, [low, high]: Between) => low * (high / low) ** random();

const SINGERS: readonly Singer[] = [
  {
    // Phrase singers: a few varied whistled notes, from a repertoire of four phrases.
    count: 3,
    phrases: 4,
    phraseEvery: [2.5, 7],
    amplitude: 0.35,
    harmonic: 0.08,
    phrase: (random) =>
      Array.from({ length: Math.round(between(random, [3, 8])) }, () => {
        const fromHz = logBetween(random, [1800, 3800]);
        const sweep = (random() < 0.5 ? -1 : 1) * between(random, [0, 0.7]);
        return {
          fromHz,
          toHz: fromHz * 2 ** sweep,
          seconds: between(random, [0.06, 0.2]),
          gap: between(random, [0.03, 0.09]),
          vibrato: random() < 0.4 ? between(random, [0.01, 0.03]) : 0,
          vibratoHz: between(random, [20, 40]),
          level: between(random, [0.6, 1]),
        };
      }),
  },
  {
    // Trillers: a quick run of falling notes, sometimes ending higher.
    count: 2,
    phrases: 2,
    phraseEvery: [5, 12],
    amplitude: 0.22,
    harmonic: 0.05,
    phrase: (random, voice) => {
      const scale = between(random, [0.85, 1.05]) * (voice % 2 ? 0.92 : 1);
      const period = between(random, [0.05, 0.08]);
      const count = Math.round(between(random, [8, 18]));
      const flourish = random() < 0.5;
      return Array.from({ length: count }, (_, i) => {
        const high = flourish && i >= count - 2 ? 1.2 : 1;
        return {
          fromHz: 4000 * scale * high,
          toHz: 2800 * scale * high,
          seconds: 0.035,
          gap: period - 0.035,
          vibrato: 0,
          vibratoHz: 0,
          level: 0.7 + 0.3 * Math.sin((Math.PI * (i + 1)) / (count + 1)),
        };
      });
    },
  },
  {
    // Chippers: one short call, now and then two or three.
    count: 2,
    phrases: 3,
    phraseEvery: [1.5, 6],
    amplitude: 0.2,
    harmonic: 0.05,
    phrase: (random) => {
      const fromHz = logBetween(random, [3200, 4600]);
      return Array.from(
        { length: random() < 0.7 ? 1 : Math.round(between(random, [2, 3])) },
        () => ({
          fromHz,
          toHz: fromHz * 0.8,
          seconds: 0.04,
          gap: between(random, [0.15, 0.3]),
          vibrato: 0,
          vibratoHz: 0,
          level: between(random, [0.7, 1]),
        }),
      );
    },
  },
  {
    // A caller: two clear notes, the second lower.
    count: 1,
    phrases: 1,
    phraseEvery: [8, 20],
    amplitude: 0.3,
    harmonic: 0.04,
    phrase: (random) => {
      const fromHz = logBetween(random, [3000, 3700]);
      return [
        {
          fromHz,
          toHz: fromHz * 0.99,
          seconds: 0.35,
          gap: 0.06,
          vibrato: 0,
          vibratoHz: 0,
          level: 1,
        },
        {
          fromHz: fromHz * 0.84,
          toHz: fromHz * 0.83,
          seconds: 0.3,
          gap: 0,
          vibrato: 0,
          vibratoHz: 0,
          level: 0.85,
        },
      ];
    },
  },
];

const BOUT_SECONDS: Between = [20, 90];
const REST_SECONDS: Between = [5, 40];
/** 0 is the nearest a bird sits (still some way off), 1 the farthest. */
const DISTANCE: Between = [0.25, 1];
/** A note's rise and fall, as shares of its length. */
const ATTACK = 0.15;
const RELEASE = 0.3;
const BED_LEVEL = 0.22;
/**
 * A real syrinx never holds a pitch or a level quite steady: each note wavers a little,
 * irregularly (noise smoothed to about 25 Hz). Depths as a share of pitch and of level.
 */
const WAVER_HZ = 25;
const PITCH_WAVER = 0.004;
const LEVEL_WAVER = 0.08;
const OUTPUT_GAIN = 0.9;

const MAX_PHRASES = 4;
const MAX_NOTES = 20;
const FIELDS = 7;

export function birdsStream(seed: number, sampleRate: number): StereoStream {
  const random: Random = (() => {
    const white = whiteNoise(seed ^ 0x7f4a7c15);
    return () => (white() + 1) / 2;
  })();
  const bed = stereoNoise('pink', seed ^ 0x2c1b3c6d);
  const total = SINGERS.reduce((sum, singer) => sum + singer.count, 0);
  const samples = (seconds: number) => Math.max(1, Math.round(seconds * sampleRate));

  // Who each bird is: its kind, its repertoire, where it sits.
  const kind = new Uint8Array(total);
  const repertoire = Array.from(
    { length: total },
    () => new Float32Array(MAX_PHRASES * MAX_NOTES * FIELDS),
  );
  const phraseLength = new Int32Array(total * MAX_PHRASES);
  const phraseCount = new Int32Array(total);
  const amplitude = new Float32Array(total);
  const lowpass = new Float32Array(total);
  const panLeft = new Float32Array(total);
  const panRight = new Float32Array(total);
  // Where each bird is in its song.
  const singing = new Uint8Array(total);
  const untilToggle = new Float64Array(total);
  const untilPhrase = new Float64Array(total);
  const phrase = new Int32Array(total).fill(-1);
  const lastPhrase = new Int32Array(total).fill(-1);
  const note = new Int32Array(total);
  const noteAt = new Int32Array(total);
  const noteLength = new Int32Array(total);
  const gapLeft = new Int32Array(total);
  const phase = new Float64Array(total);
  const vibratoPhase = new Float64Array(total);
  const filtered = new Float32Array(total);
  const pitchWaver = new Float32Array(total);
  const levelWaver = new Float32Array(total);
  const waverNoise = whiteNoise(seed ^ 0x510e527f);
  const waverGlide = 1 - Math.exp((-2 * Math.PI * WAVER_HZ) / sampleRate);
  /** Smoothed uniform noise has this standard deviation; dividing by it gives unit wander. */
  const waverScale = 1 / Math.sqrt(waverGlide / (2 - waverGlide) / 3);

  let b = 0;
  SINGERS.forEach((singer, k) => {
    for (let v = 0; v < singer.count; v++, b++) {
      kind[b] = k;
      const notes = repertoire[b];
      const phrases = Math.min(MAX_PHRASES, singer.phrases);
      phraseCount[b] = phrases;
      for (let p = 0; p < phrases; p++) {
        const written = singer.phrase(random, v).slice(0, MAX_NOTES);
        phraseLength[b * MAX_PHRASES + p] = written.length;
        written.forEach((each, n) => {
          const at = (p * MAX_NOTES + n) * FIELDS;
          notes?.set(
            [
              each.fromHz,
              each.toHz,
              each.seconds,
              each.gap,
              each.vibrato,
              each.vibratoHz,
              each.level,
            ],
            at,
          );
        });
      }
      const distance = between(random, DISTANCE);
      amplitude[b] = singer.amplitude * (1 - 0.7 * distance);
      lowpass[b] = 1 - Math.exp((-2 * Math.PI * (7000 - 4500 * distance)) / sampleRate);
      const pan = ((1 + (random() * 2 - 1) * 0.85) * Math.PI) / 4;
      panLeft[b] = Math.cos(pan);
      panRight[b] = Math.sin(pan);
      singing[b] = random() < 0.6 ? 1 : 0;
      untilToggle[b] = samples(between(random, singing[b] ? BOUT_SECONDS : REST_SECONDS));
      untilPhrase[b] = samples(random() * between(random, singer.phraseEvery));
    }
  });

  const field = (bird: number, p: number, n: number, f: number) =>
    repertoire[bird]?.[(p * MAX_NOTES + n) * FIELDS + f] ?? 0;

  function startNote(bird: number): void {
    const p = phrase[bird] ?? 0;
    const n = note[bird] ?? 0;
    noteAt[bird] = 0;
    noteLength[bird] = samples(field(bird, p, n, 2));
    phase[bird] = 0;
    vibratoPhase[bird] = 0;
  }

  /** A new phrase from the bird's repertoire, rarely the one it sang last. */
  function startPhrase(bird: number): void {
    const count = phraseCount[bird] ?? 1;
    let p = Math.floor(random() * count);
    if (count > 1 && p === lastPhrase[bird] && random() < 0.8) p = (p + 1) % count;
    phrase[bird] = p;
    lastPhrase[bird] = p;
    note[bird] = 0;
    gapLeft[bird] = 0;
    startNote(bird);
  }

  const stream: StereoStream = {
    left: 0,
    right: 0,
    next() {
      bed.next();
      let left = bed.left * BED_LEVEL;
      let right = bed.right * BED_LEVEL;
      for (let i = 0; i < total; i++) {
        const singer = SINGERS[kind[i] ?? 0];
        if (!singer) continue;
        const toggle = (untilToggle[i] ?? 0) - 1;
        untilToggle[i] = toggle;
        if (toggle <= 0) {
          singing[i] = singing[i] ? 0 : 1;
          untilToggle[i] = samples(between(random, singing[i] ? BOUT_SECONDS : REST_SECONDS));
        }
        let p = phrase[i] ?? -1;
        if (p < 0) {
          const due = (untilPhrase[i] ?? 0) - 1;
          untilPhrase[i] = due;
          if (due <= 0) {
            untilPhrase[i] = samples(between(random, singer.phraseEvery));
            if (singing[i]) {
              startPhrase(i);
              p = phrase[i] ?? -1;
            }
          }
        }
        let sample = 0;
        if (p >= 0) {
          const gap = gapLeft[i] ?? 0;
          if (gap > 0) {
            gapLeft[i] = gap - 1;
            if (gap - 1 === 0) {
              const n = (note[i] ?? 0) + 1;
              if (n >= (phraseLength[i * MAX_PHRASES + p] ?? 0)) phrase[i] = -1;
              else {
                note[i] = n;
                startNote(i);
              }
            }
          } else {
            const n = note[i] ?? 0;
            const length = noteLength[i] ?? 1;
            const at = noteAt[i] ?? 0;
            const t = at / length;
            const fromHz = field(i, p, n, 0);
            const toHz = field(i, p, n, 1);
            const vibrato = field(i, p, n, 4);
            const vp = (vibratoPhase[i] ?? 0) + (2 * Math.PI * field(i, p, n, 5)) / sampleRate;
            vibratoPhase[i] = vp;
            const pw = (pitchWaver[i] ?? 0) + waverGlide * (waverNoise() - (pitchWaver[i] ?? 0));
            pitchWaver[i] = pw;
            const lw = (levelWaver[i] ?? 0) + waverGlide * (waverNoise() - (levelWaver[i] ?? 0));
            levelWaver[i] = lw;
            const hz =
              fromHz *
              (toHz / fromHz) ** t *
              (1 + vibrato * Math.sin(vp) + PITCH_WAVER * waverScale * pw);
            const ph = (phase[i] ?? 0) + (2 * Math.PI * hz) / sampleRate;
            phase[i] = ph;
            // Raised-cosine rise and fall: no note starts or stops with a step.
            const envelope =
              t < ATTACK
                ? 0.5 - 0.5 * Math.cos((Math.PI * t) / ATTACK)
                : t > 1 - RELEASE
                  ? 0.5 + 0.5 * Math.cos((Math.PI * (t - (1 - RELEASE))) / RELEASE)
                  : 1;
            sample =
              (Math.sin(ph) + singer.harmonic * Math.sin(2 * ph)) *
              envelope *
              field(i, p, n, 6) *
              (1 + LEVEL_WAVER * waverScale * lw) *
              (amplitude[i] ?? 0);
            if (at + 1 >= length) {
              const silence = samples(field(i, p, n, 3));
              gapLeft[i] = silence;
            } else {
              noteAt[i] = at + 1;
            }
          }
        }
        // Distance: a gentle low-pass per bird (it also lets the tail of a note ring off).
        const y = (filtered[i] ?? 0) + (lowpass[i] ?? 0) * (sample - (filtered[i] ?? 0));
        filtered[i] = y;
        left += y * (panLeft[i] ?? 0);
        right += y * (panRight[i] ?? 0);
      }
      stream.left = left * OUTPUT_GAIN;
      stream.right = right * OUTPUT_GAIN;
    },
  };
  return stream;
}
