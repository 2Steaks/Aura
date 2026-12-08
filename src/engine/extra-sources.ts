/**
 * The extra sound sources (architecture review, candidate 5): Nature, the recorded lanes and a
 * piece sum in after the space stage, beside the dry mix. The engine used to start, fade, wind
 * down and dispose each by hand at every lifecycle point; this collection owns that fan-out, so
 * a new source kind (or a change to how a fade is aligned) is one edit rather than eight.
 *
 * The sources keep their own interfaces and state; only the lifecycle they share lives here.
 */
export interface ExtraSource {
  /** The node this source sums into the mix. */
  readonly output: AudioNode;
  start(): void;
  stop(fadeSeconds: number): void;
  dispose(fadeSeconds: number): void;
  /** Role-aware wind-down (a piece's events and textures recede before its bed). Optional. */
  setWindDown?(progress: number): void;
}

export interface ExtraSources {
  /** The sources' outputs, in the order they were given. */
  readonly outputs: readonly AudioNode[];
  start(): void;
  stop(fadeSeconds: number): void;
  dispose(fadeSeconds: number): void;
  /** Only the sources with a role-aware wind-down receive it. */
  setWindDown(progress: number): void;
}

export function createExtraSources(sources: readonly ExtraSource[]): ExtraSources {
  return {
    outputs: sources.map((source) => source.output),
    start() {
      for (const source of sources) source.start();
    },
    stop(fadeSeconds) {
      for (const source of sources) source.stop(fadeSeconds);
    },
    dispose(fadeSeconds) {
      for (const source of sources) source.dispose(fadeSeconds);
    },
    setWindDown(progress) {
      for (const source of sources) source.setWindDown?.(progress);
    },
  };
}
