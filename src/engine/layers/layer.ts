/**
 * The layer contract (architecture §6). Every Layer implements it; the facade knows only
 * this contract and the registry, never a concrete Layer.
 */
import type { ParameterDefinition } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';

/** What the engine hands a Layer when it creates it. */
export interface LayerContext {
  readonly context: BaseAudioContext;
  /** This Layer's own labelled sub-stream of the engine's Random source. */
  readonly random: RandomSource;
}

/** A running Layer instance. `P` is the union of its local parameter names. */
export interface Layer<P extends string = string> {
  /**
   * The Layer's output. The engine connects it through an engine-owned level gain to the
   * master bus, so level is smoothed identically whatever the Layer is built from.
   */
  readonly output: AudioNode;
  /** Begin sounding, fading in on the audio clock. No-op if already sounding. */
  start(): void;
  /** Fade to true silence, then release sources. Never cuts off at a non-zero level. */
  stop(): void;
  /**
   * Apply a value the engine has already clamped to the parameter's safe range. The Layer
   * must reach the graph through `smoothTo` with the definition's smoothing time.
   */
  setParameter(name: P, value: number): void;
  /** Disconnect and stop everything. Idempotent. */
  dispose(): void;
}

/** A Layer type: its typed parameter set plus a factory. */
export interface LayerDefinition<P extends string = string> {
  readonly parameters: Readonly<Record<P, ParameterDefinition>>;
  create(layerContext: LayerContext): Layer<P>;
}
