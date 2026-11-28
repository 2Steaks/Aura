/**
 * Conductor (sound design, handoff 3, ticket 04): the long-form evolution of one Mode.
 *
 * It moves the Soundscape between the Mode definition's designed Scenes: choices are weighted,
 * the last two Scenes are excluded, dwell times and ramp lengths are drawn inside the Mode's
 * ranges, and every change is a long ramp. The harmonic and textural fields a Scene changes
 * (variation ranges, texture weights, chord-shape weights) are applied at the start of its
 * ramp through `applySoundscape`; the Layer levels and Parameters it changes are interpolated
 * on each control tick so the audible move is gradual.
 *
 * Decisions are drawn from the injected Random source and scheduled on the Control clock, so
 * an offline render and the live app make the same choices for the same Seed. The conductor
 * does not change harmony directly: the Generative director keeps owning chords and voice-
 * leading, and the Scene's chord-shape weights steer its future choices.
 */
import type { ControlClock } from '../clock/control-clock.ts';
import type { LayerId, ParameterId } from '../layers/registry.ts';
import type { ModeDefinition, SceneDefinition } from '../modes/mode-definition.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { mergeSoundscape } from '../soundscape/merge.ts';
import { validateSoundscape } from '../soundscape/validate.ts';

/** Scenes remembered and not chosen again. With four or more Scenes, no short cycle can form. */
const RECENT_SCENES = 2;

/** The Scene the conductor is holding or ramping into. */
export interface ConductorScene {
  readonly id: string;
  readonly name: string;
  /** Context time this Scene's ramp began. */
  readonly since: number;
  /** Context time the next Scene change is due (ramp end plus dwell). */
  readonly until: number;
}

export interface ConductorOptions {
  readonly definition: ModeDefinition;
  /** The validated Preset Soundscape the Scenes are layered onto. */
  readonly base: Soundscape;
  readonly random: RandomSource;
  readonly clock: ControlClock;
  /** Current context time, used to anchor the first Scene and every tick. */
  readonly now: () => number;
  /**
   * Context time the first Scene may begin (default: now). A Mode transition passes its end,
   * so the first Scene's ramp never cuts short the transition's own glides.
   */
  readonly startAt?: number | undefined;
  /**
   * Apply a Scene's complete Soundscape for the fields that steer future generative choices
   * (variation ranges, texture weights, chord shapes, space). Called at the start of a ramp.
   */
  applySoundscape(soundscape: Soundscape, scene: SceneDefinition): void;
  /** Set a Layer level target; the engine smooths it. Called on each tick of a ramp. */
  setLayerLevel(layer: LayerId, level: number): void;
  /** Set a Parameter target; the engine smooths it. Called on each tick of a ramp. */
  setParameter(id: ParameterId, value: number): void;
  /** Current Layer level targets, the start of the next ramp. */
  layerLevels(): Readonly<Record<LayerId, number>>;
  /** Current Parameter targets, the start of the next ramp. */
  parameters(): Readonly<Record<ParameterId, number>>;
}

export interface Conductor {
  /** The Scene being held or ramped into now; null before the first Scene begins. */
  state(): ConductorScene | null;
  /** Advance to `now` (context seconds): start due Scenes and apply ramp steps. */
  tick(now: number): void;
  /** Stop changing anything. Safe to call twice. */
  dispose(): void;
}

interface PreparedScene {
  readonly scene: SceneDefinition;
  readonly soundscape: Soundscape;
}

interface Ramp {
  readonly start: number;
  readonly end: number;
  readonly fromLevels: Readonly<Record<LayerId, number>>;
  readonly toLevels: Readonly<Record<LayerId, number>>;
  readonly levelKeys: readonly LayerId[];
  readonly fromParameters: Readonly<Record<ParameterId, number>>;
  readonly toParameters: Readonly<Record<ParameterId, number>>;
  readonly parameterKeys: readonly ParameterId[];
  finalized: boolean;
}

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
/** Smoothstep: a long ramp that eases out of the old Scene and into the new one. */
const ease = (t: number) => t * t * (3 - 2 * t);

export function createConductor(options: ConductorOptions): Conductor {
  const { definition, base, random, clock } = options;
  const prepared: readonly PreparedScene[] = definition.scenes.map((scene) => ({
    scene,
    soundscape: validateSoundscape(mergeSoundscape(base, scene.overrides)),
  }));
  if (prepared.length === 0) throw new Error('A Mode definition needs at least one Scene.');

  const recent: number[] = [];
  let disposed = false;
  let current: {
    readonly entry: PreparedScene;
    readonly since: number;
    readonly until: number;
  } | null = null;
  let ramp: Ramp | null = null;

  function chooseScene(): number {
    const weights = prepared.map(({ scene }, index) =>
      recent.includes(index) ? 0 : Math.max(0, scene.weight),
    );
    // If excluding the recent Scenes would leave nothing, fall back to all positive weights.
    const usable = weights.some((weight) => weight > 0)
      ? weights
      : prepared.map(({ scene }) => Math.max(0, scene.weight));
    const fallback = usable.some((weight) => weight > 0) ? usable : prepared.map(() => 1);
    const total = fallback.reduce((sum, weight) => sum + weight, 0);
    let target = random.next() * total;
    let chosen = fallback.length - 1;
    for (const [index, weight] of fallback.entries()) {
      if (target < weight) {
        chosen = index;
        break;
      }
      target -= weight;
    }
    recent.push(chosen);
    if (recent.length > RECENT_SCENES) recent.shift();
    return chosen;
  }

  function startScene(now: number): void {
    const entry = prepared[chooseScene()];
    if (!entry) return;
    const fromLevels = options.layerLevels();
    const fromParameters = options.parameters();
    const { levels: toLevels, parameters: toParameters } = entry.soundscape.layers;
    const levelKeys = (Object.keys(toLevels) as LayerId[]).filter(
      (key) => fromLevels[key] !== toLevels[key],
    );
    const parameterKeys = (Object.keys(toParameters) as ParameterId[]).filter(
      (key) => fromParameters[key] !== toParameters[key],
    );
    const rampSeconds = random.range(
      definition.sceneRampSeconds.min,
      definition.sceneRampSeconds.max,
    );
    const dwellSeconds = random.range(
      definition.sceneDwellSeconds.min,
      definition.sceneDwellSeconds.max,
    );
    ramp = {
      start: now,
      end: now + rampSeconds,
      fromLevels,
      toLevels,
      levelKeys,
      fromParameters,
      toParameters,
      parameterKeys,
      finalized: false,
    };
    current = { entry, since: now, until: now + rampSeconds + dwellSeconds };
    options.applySoundscape(entry.soundscape, entry.scene);
  }

  function applyRamp(now: number): void {
    if (!ramp || ramp.finalized) return;
    const duration = Math.max(ramp.end - ramp.start, 1e-9);
    const t = Math.min(1, Math.max(0, (now - ramp.start) / duration));
    const progress = ease(t);
    for (const key of ramp.levelKeys) {
      options.setLayerLevel(
        key,
        lerp(ramp.fromLevels[key] ?? 0, ramp.toLevels[key] ?? 0, progress),
      );
    }
    for (const key of ramp.parameterKeys) {
      options.setParameter(
        key,
        lerp(ramp.fromParameters[key] ?? 0, ramp.toParameters[key] ?? 0, progress),
      );
    }
    if (t >= 1) ramp.finalized = true;
  }

  function tick(now: number): void {
    if (disposed) return;
    if (!current) {
      if (startAt > now) return;
      // On its own timeline: anchored where it was due, not when the tick happened.
      startScene(startAt);
    }
    // A late tick starts each due Scene on its own timeline, not when the tick happened.
    let guard = 0;
    while (!disposed && current && now >= current.until && guard++ < 8) {
      startScene(current.until);
    }
    applyRamp(now);
  }

  const startAt = options.startAt ?? options.now();
  if (startAt <= options.now()) startScene(startAt);
  clock.every(() => tick(options.now()));

  return {
    state() {
      if (!current) return null;
      return {
        id: current.entry.scene.id,
        name: current.entry.scene.name,
        since: current.since,
        until: current.until,
      };
    },
    tick,
    dispose() {
      disposed = true;
    },
  };
}
