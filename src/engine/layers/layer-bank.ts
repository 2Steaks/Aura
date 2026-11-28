/**
 * Creates every registered Layer, owns their level gains and holds the clamped control
 * values the facade reports in its snapshot.
 */
import { afterAudioTime } from '../audio-clock.ts';
import { connectSummed } from '../mix.ts';
import type { Director } from '../director/director.ts';
import type { HarmonicCentre } from '../harmony/harmonic-centre.ts';
import type { ModulationBank } from '../modulation/modulation-bank.ts';
import { clampToRange, LAYER_LEVEL, levelToGain, smoothGainTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import type { EventStats, Layer, LayerDefinition } from './layer.ts';
import {
  isLayerId,
  LAYER_IDS,
  type SendParameter,
  LAYERS,
  PARAMETERS,
  parseParameterId,
  recordOf,
  type LayerId,
  type ParameterId,
} from './registry.ts';

export interface LayerBank {
  start(): void;
  /** Fade every Layer to exact silence over `fadeSeconds`. */
  stop(fadeSeconds: number): void;
  /** Fade every Layer out over `fadeSeconds`, then release all Layer nodes. */
  dispose(fadeSeconds: number): void;
  setLevel(id: LayerId, level: number): void;
  setParameter(id: ParameterId, value: number): void;
  /**
   * Make `soundscape` the one Layers read, and glide every Layer level and Parameter to its
   * starting values (`fresh`, nothing playing: set them at once, as a newly created engine
   * would have them). Its harmonic content is heard from each Layer's next Bloom.
   */
  load(soundscape: Soundscape, fresh: boolean): void;
  /**
   * Make `soundscape` the one Layers read from their next Bloom, leaving every Layer level and
   * Parameter where it is. The conductor uses this for a Scene, and ramps levels itself.
   */
  adopt(soundscape: Soundscape): void;
  levels(): Record<LayerId, number>;
  /**
   * How much each Layer is sounding, 0–1: its level (through the taper, so a muted Layer is
   * 0) times its own fade state. From schedules, not audio analysis.
   */
  activity(): Record<LayerId, number>;
  parameters(): Record<ParameterId, number>;
  /** Short-lived events sounding across the Layers, and the nodes they hold. */
  events(): EventStats;
}

interface LayerEntry {
  readonly layer: Layer;
  readonly levelGain: GainNode;
  /** Post-level sends to the space stage, by send Parameter. */
  readonly sends: Readonly<Record<SendParameter, GainNode>>;
}

/** Where the bank's Layers go: the dry mix and the space stage's two send inputs. */
export interface LayerBankDestinations {
  readonly dry: AudioNode;
  readonly reverb: AudioNode;
  readonly delay: AudioNode;
}

/**
 * The one guard for values arriving from outside the engine: an unknown id (a stale preset,
 * an untyped caller, so no `range`) or a NaN/±Infinity value is ignored, never thrown on
 * (architecture §4.1). Returns the value clamped into `range`, or null to ignore the call.
 */
function accept(range: Range | undefined, value: number): number | null {
  return range ? clampToRange(range, value) : null;
}

/** Look up a Layer id from outside the engine; null if no such Layer exists. */
function lookUpLayer(id: string): LayerId | null {
  return isLayerId(id) ? id : null;
}

export function createLayerBank(
  context: BaseAudioContext,
  random: RandomSource,
  destinations: LayerBankDestinations,
  initial: Soundscape,
  shared: {
    readonly harmony: HarmonicCentre;
    readonly modulation: ModulationBank;
    readonly director: Director;
    readonly worklets: boolean;
  },
): LayerBank {
  let soundscape = initial;
  const entries = recordOf(
    LAYER_IDS.map((id): [LayerId, LayerEntry] => {
      const definition: LayerDefinition = LAYERS[id];
      const layer = definition.create({
        context,
        random: random.fork(id),
        soundscape: () => soundscape,
        harmony: shared.harmony,
        modulation: shared.modulation,
        director: shared.director,
        worklets: shared.worklets,
      });
      const levelGain = new GainNode(context, { gain: levelToGain(initial.layers.levels[id]) });
      layer.output.connect(levelGain);
      const send = (name: SendParameter) => {
        const gain = new GainNode(context, {
          gain: levelToGain(initial.layers.parameters[`${id}.${name}`]),
        });
        levelGain.connect(gain);
        return gain;
      };
      return [
        id,
        {
          layer,
          levelGain,
          sends: { 'reverb-send': send('reverb-send'), 'delay-send': send('delay-send') },
        },
      ];
    }),
  );
  /** The clamped targets the snapshot reports. */
  const levels = { ...initial.layers.levels };
  const values = { ...initial.layers.parameters };
  // Layers begin at their definitions' defaults; bring each to the Soundscape's starting
  // value before anything sounds (no Bloom is live yet, so nothing glides audibly).
  // (The sends were built at their starting values above.)
  for (const { id, layer, name, send } of PARAMETERS) {
    if (!send) entries[layer].layer.setParameter(name, values[id]);
  }
  const all = LAYER_IDS.map((id) => entries[id]);
  // Summed in a fixed order: three or more direct connections into one input would make
  // same-Seed renders differ by float rounding (see mix.ts).
  const mixNodes = [
    ...connectSummed(
      context,
      all.map(({ levelGain }) => levelGain),
      destinations.dry,
    ),
    ...connectSummed(
      context,
      all.map(({ sends }) => sends['reverb-send']),
      destinations.reverb,
    ),
    ...connectSummed(
      context,
      all.map(({ sends }) => sends['delay-send']),
      destinations.delay,
    ),
  ];

  function setLevel(id: LayerId, level: number): void {
    const layer = lookUpLayer(id);
    const clamped = accept(layer ? LAYER_LEVEL : undefined, level);
    if (!layer || clamped === null) return;
    levels[layer] = clamped;
    const { gain } = entries[layer].levelGain;
    smoothGainTo(gain, levelToGain(clamped), context, LAYER_LEVEL.smoothingSeconds);
  }

  function setParameter(id: ParameterId, value: number): void {
    const target = parseParameterId(id);
    const clamped = accept(target?.definition, value);
    if (!target || clamped === null) return;
    values[target.id] = clamped;
    const entry = entries[target.layer];
    if (target.send) {
      smoothGainTo(
        entry.sends[target.send].gain,
        levelToGain(clamped),
        context,
        target.definition.smoothingSeconds,
      );
    } else {
      entry.layer.setParameter(target.name, clamped);
    }
  }

  return {
    start() {
      for (const { layer } of all) layer.start();
    },
    stop(fadeSeconds) {
      for (const { layer } of all) layer.stop(fadeSeconds);
    },
    dispose(fadeSeconds) {
      for (const { layer } of all) {
        layer.stop(fadeSeconds);
        layer.dispose();
      }
      afterAudioTime(context, fadeSeconds, () => {
        for (const { levelGain, sends } of all) {
          levelGain.disconnect();
          for (const gain of Object.values(sends)) gain.disconnect();
        }
        for (const node of mixNodes) node.disconnect();
      });
    },
    load(next, fresh) {
      soundscape = next;
      for (const id of LAYER_IDS) setLevel(id, next.layers.levels[id]);
      for (const { id } of PARAMETERS) setParameter(id, next.layers.parameters[id]);
      if (!fresh) return;
      // Nothing is sounding: no glide is needed, and none may differ from a fresh engine's.
      const now = context.currentTime;
      const setNow = (param: AudioParam, value: number) => {
        param.cancelScheduledValues(0);
        param.setValueAtTime(value, now);
      };
      for (const id of LAYER_IDS) {
        const entry = entries[id];
        setNow(entry.levelGain.gain, levelToGain(levels[id]));
        for (const [send, gain] of Object.entries(entry.sends) as [SendParameter, GainNode][]) {
          setNow(gain.gain, levelToGain(values[`${id}.${send}`]));
        }
      }
    },
    adopt(next) {
      soundscape = next;
    },
    setLevel,
    setParameter,
    parameters() {
      return { ...values };
    },
    levels() {
      return { ...levels };
    },
    events() {
      const total = { active: 0, scheduled: 0, nodes: 0 };
      for (const { layer } of all) {
        const stats = layer.events?.();
        total.active += stats?.active ?? 0;
        total.scheduled += stats?.scheduled ?? 0;
        total.nodes += stats?.nodes ?? 0;
      }
      return total;
    },
    activity() {
      return recordOf(
        LAYER_IDS.map(
          (id) => [id, levelToGain(levels[id]) * entries[id].layer.activity()] as const,
        ),
      );
    },
  };
}
