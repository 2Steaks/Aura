/**
 * Creates every registered Layer, owns their level gains and holds the clamped control
 * values the facade reports in its snapshot.
 */
import { afterAudioTime } from '../audio-clock.ts';
import type { ControlClock } from '../clock/control-clock.ts';
import { connectSummed } from '../mix.ts';
import type { Director } from '../director/director.ts';
import type { HarmonicCentre } from '../harmony/harmonic-centre.ts';
import type { ModulationBank } from '../modulation/modulation-bank.ts';
import {
  composeBrightness,
  layerGain,
  MACRO,
  spaceGain,
  type MacroValues,
} from '../macros/macros.ts';
import {
  clampToRange,
  LAYER_LEVEL,
  levelToGain,
  silentAfter,
  smoothGainTo,
} from '../params/parameter.ts';
import type { NoiseBedBank } from '../beds/player.ts';
import type { BeatSampleBank } from '../pulse/beat-bank.ts';
import type { QualityLimits } from '../quality.ts';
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

/**
 * A Layer at level 0 rests: its sources stop, so it costs no processing, and it starts again
 * when its level rises (its own fade-in under the level's glide). A silent Layer otherwise
 * computes as much as a heard one: on a phone, Coloured noise spent most of its time on the five
 * silent Layers under its noise, and broke up when the phone was busy (2026-12-08). It stops
 * once the level's glide has reached exact silence, over this short fade (inaudible: the level
 * is already 0).
 */
const REST_FADE_SECONDS = 0.5;

export interface LayerBank {
  start(): void;
  /** Fade every Layer to exact silence over `fadeSeconds`. */
  stop(fadeSeconds: number): void;
  /** Fade every Layer out over `fadeSeconds`, then release all Layer nodes. */
  dispose(fadeSeconds: number): void;
  /** A quality-tier change: Layers whose source depends on it cross-fade now (ADR 0031). */
  qualityChanged(seconds: number): void;
  setLevel(id: LayerId, level: number, smoothingSeconds?: number): void;
  /** Whether this Layer carries its own room and bypasses the space sends (ADR 0031). */
  dry(id: LayerId): boolean;
  setParameter(id: ParameterId, value: number, smoothingSeconds?: number): void;
  /**
   * Make `soundscape` the one Layers read, and glide every Layer level and Parameter to its
   * starting values (`fresh`, nothing playing: set them at once, as a newly created engine
   * would have them). Its harmonic content is heard from each Layer's next Bloom.
   */
  load(soundscape: Soundscape, fresh: boolean): void;
  /**
   * Move into `soundscape` while playing (ticket 09): every Layer level, Parameter and macro
   * reach glides to it over `seconds`, and every Layer that can cross-fades into it (a new
   * Bloom built from it) over the same time.
   */
  transition(soundscape: Soundscape, seconds: number): void;
  /**
   * Make `soundscape` the one Layers read from their next Bloom, leaving every Layer level and
   * Parameter where it is. The conductor uses this for a Scene, and ramps levels itself.
   */
  adopt(soundscape: Soundscape): void;
  levels(): Record<LayerId, number>;
  /**
   * Each Layer's level as it is right now in the graph (QA observability): the level gain's
   * current value, back through the taper, mid-glide included.
   */
  heardLevels(): Record<LayerId, number>;
  /**
   * How much each Layer is sounding, 0–1: its level (through the taper, so a muted Layer is
   * 0) times its own fade state. From schedules, not audio analysis.
   */
  activity(): Record<LayerId, number>;
  parameters(): Record<ParameterId, number>;
  /** Short-lived events sounding across the Layers, and the nodes they hold. */
  events(): EventStats;
  /**
   * Apply macro values (already clamped): the macro gains and the composed brightness
   * Parameters glide over the macro smoothing time. The Layer levels and Parameter
   * values reported stay the ones set, before the macros.
   */
  setMacros(macros: MacroValues): void;
}

interface LayerEntry {
  readonly layer: Layer;
  /** The intensity and texture macros' gain, between the Layer and its level. */
  readonly macroGain: GainNode;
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
    readonly clock: ControlClock;
    readonly harmony: HarmonicCentre;
    readonly modulation: ModulationBank;
    readonly director: Director;
    readonly worklets: boolean;
    readonly quality: () => QualityLimits;
    readonly beatSamples: () => BeatSampleBank | null;
    readonly noiseBed: () => NoiseBedBank | null;
  },
  initialMacros: MacroValues,
): LayerBank {
  let soundscape = initial;
  let macros = initialMacros;
  const entries = recordOf(
    LAYER_IDS.map((id): [LayerId, LayerEntry] => {
      const definition: LayerDefinition = LAYERS[id];
      const layer = definition.create({
        context,
        random: random.fork(id),
        soundscape: () => soundscape,
        clock: shared.clock,
        harmony: shared.harmony,
        modulation: shared.modulation,
        director: shared.director,
        worklets: shared.worklets,
        quality: shared.quality,
        beatSamples: shared.beatSamples,
        noiseBed: shared.noiseBed,
      });
      const macroGain = new GainNode(context, { gain: layerGain(id, macros, initial) });
      const levelGain = new GainNode(context, { gain: levelToGain(initial.layers.levels[id]) });
      layer.output.connect(macroGain).connect(levelGain);
      const send = (name: SendParameter) => {
        const gain = new GainNode(context, {
          gain: layer.dry?.() ? 0 : levelToGain(initial.layers.parameters[`${id}.${name}`]),
        });
        levelGain.connect(gain);
        return gain;
      };
      return [
        id,
        {
          layer,
          macroGain,
          levelGain,
          sends: { 'reverb-send': send('reverb-send'), 'delay-send': send('delay-send') },
        },
      ];
    }),
  );
  /** The clamped targets the snapshot reports. */
  const levels = { ...initial.layers.levels };
  /** Whether the bank is playing, and which Layers are started (the rest are resting). */
  let playing = false;
  const awake = new Set<LayerId>();
  /** Each Layer's latest level change, so a rest scheduled before it is dropped. */
  const changes: Record<string, number> = {};
  const values = { ...initial.layers.parameters };
  // Layers begin at their definitions' defaults; bring each to the Soundscape's starting
  // value before anything sounds (no Bloom is live yet, so nothing glides audibly).
  // (The sends were built at their starting values above.)
  for (const { id, layer, name, send } of PARAMETERS) {
    if (!send) entries[layer].layer.setParameter(name, composed(name, values[id]));
  }
  const all = LAYER_IDS.map((id) => entries[id]);
  for (const id of LAYER_IDS) entries[id].layer.levelChanged?.(levels[id]);
  // The space macro scales everything sent to the room, after the per-Layer sends are summed.
  const spaceGains = {
    reverb: new GainNode(context, { gain: spaceGain(macros, initial) }),
    delay: new GainNode(context, { gain: spaceGain(macros, initial) }),
  };
  spaceGains.reverb.connect(destinations.reverb);
  spaceGains.delay.connect(destinations.delay);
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
      spaceGains.reverb,
    ),
    ...connectSummed(
      context,
      all.map(({ sends }) => sends['delay-send']),
      spaceGains.delay,
    ),
  ];

  /** A Layer Parameter's value with the macros composed on (brightness only). */
  function composed(name: string, value: number): number {
    return name === 'brightness' ? composeBrightness(value, macros, soundscape) : value;
  }

  /** Glide every macro gain and macro-composed Parameter to the current macros. */
  function applyMacros(smoothingSeconds: number): void {
    for (const id of LAYER_IDS) {
      smoothGainTo(
        entries[id].macroGain.gain,
        layerGain(id, macros, soundscape),
        context,
        smoothingSeconds,
      );
    }
    for (const gain of Object.values(spaceGains)) {
      smoothGainTo(gain.gain, spaceGain(macros, soundscape), context, smoothingSeconds);
    }
    for (const { id, layer, name, send } of PARAMETERS) {
      if (send || name !== 'brightness') continue;
      entries[layer].layer.setParameter(name, composed(name, values[id]), smoothingSeconds);
    }
  }

  /** `smoothingSeconds`: a transition's glide instead of the level's own (ticket 09). */
  function setLevel(id: LayerId, level: number, smoothingSeconds?: number): void {
    const layer = lookUpLayer(id);
    const clamped = accept(layer ? LAYER_LEVEL : undefined, level);
    if (!layer || clamped === null) return;
    levels[layer] = clamped;
    entries[layer].layer.levelChanged?.(clamped);
    const { gain } = entries[layer].levelGain;
    const seconds = smoothingSeconds ?? LAYER_LEVEL.smoothingSeconds;
    smoothGainTo(gain, levelToGain(clamped), context, seconds);
    rest(layer, seconds);
  }

  /** Wake a Layer whose level is above 0; let one at 0 rest once its glide is silent. */
  function rest(id: LayerId, glideSeconds: number): void {
    const change = (changes[id] = (changes[id] ?? 0) + 1);
    if (!playing) return;
    if (levels[id] > 0) {
      if (!awake.has(id)) {
        awake.add(id);
        entries[id].layer.start();
      }
      return;
    }
    if (!awake.has(id)) return;
    afterAudioTime(context, Math.max(0, silentAfter(Math.max(0, glideSeconds))), () => {
      if (!playing || changes[id] !== change || levels[id] > 0 || !awake.has(id)) return;
      awake.delete(id);
      entries[id].layer.stop(REST_FADE_SECONDS);
    });
  }

  function setParameter(id: ParameterId, value: number, smoothingSeconds?: number): void {
    const target = parseParameterId(id);
    const clamped = accept(target?.definition, value);
    if (!target || clamped === null) return;
    values[target.id] = clamped;
    const entry = entries[target.layer];
    if (target.send) {
      smoothGainTo(
        entry.sends[target.send].gain,
        entry.layer.dry?.() ? 0 : levelToGain(clamped),
        context,
        smoothingSeconds ?? target.definition.smoothingSeconds,
      );
    } else {
      entry.layer.setParameter(target.name, composed(target.name, clamped), smoothingSeconds);
    }
  }

  return {
    qualityChanged(seconds) {
      for (const id of LAYER_IDS) {
        const entry = entries[id];
        entry.layer.qualityChanged?.(seconds);
        const dry = entry.layer.dry?.() ?? false;
        for (const [send, gain] of Object.entries(entry.sends) as [SendParameter, GainNode][]) {
          smoothGainTo(gain.gain, dry ? 0 : levelToGain(values[`${id}.${send}`]), context, seconds);
        }
      }
    },
    start() {
      playing = true;
      for (const id of LAYER_IDS) {
        if (levels[id] <= 0 || awake.has(id)) continue;
        awake.add(id);
        entries[id].layer.start();
      }
      // A Layer that carries its own room (the bed, ADR 0031) must not also feed the space.
      for (const id of LAYER_IDS) {
        const entry = entries[id];
        if (entry.layer.dry?.() !== true) continue;
        for (const gain of Object.values(entry.sends)) {
          gain.gain.setValueAtTime(0, context.currentTime);
        }
      }
    },
    stop(fadeSeconds) {
      playing = false;
      for (const id of awake) entries[id].layer.stop(fadeSeconds);
      awake.clear();
    },
    dispose(fadeSeconds) {
      playing = false;
      awake.clear();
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
        for (const { macroGain } of all) macroGain.disconnect();
        for (const gain of Object.values(spaceGains)) gain.disconnect();
      });
    },
    load(next, fresh) {
      soundscape = next;
      for (const id of LAYER_IDS) setLevel(id, next.layers.levels[id]);
      for (const { id } of PARAMETERS) setParameter(id, next.layers.parameters[id]);
      // A Soundscape brings its own macro reach.
      applyMacros(MACRO.smoothingSeconds);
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
        setNow(entry.macroGain.gain, layerGain(id, macros, soundscape));
        for (const [send, gain] of Object.entries(entry.sends) as [SendParameter, GainNode][]) {
          setNow(gain.gain, entry.layer.dry?.() ? 0 : levelToGain(values[`${id}.${send}`]));
        }
      }
      for (const gain of Object.values(spaceGains))
        setNow(gain.gain, spaceGain(macros, soundscape));
    },
    transition(next, seconds) {
      soundscape = next;
      for (const id of LAYER_IDS) setLevel(id, next.layers.levels[id], seconds);
      for (const { id } of PARAMETERS) setParameter(id, next.layers.parameters[id], seconds);
      applyMacros(seconds);
      for (const { layer } of all) layer.transition?.(seconds);
    },
    adopt(next) {
      soundscape = next;
    },
    setLevel,
    dry(id) {
      return entries[id].layer.dry?.() ?? false;
    },
    setParameter,
    setMacros(next) {
      macros = next;
      applyMacros(MACRO.smoothingSeconds);
    },
    parameters() {
      return { ...values };
    },
    levels() {
      return { ...levels };
    },
    heardLevels() {
      return Object.fromEntries(
        LAYER_IDS.map((id) => [id, Math.cbrt(Math.max(0, entries[id].levelGain.gain.value))]),
      ) as Record<LayerId, number>;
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
