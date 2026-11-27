/**
 * The one `{ min, max }` shape used across AURA: parameter safe ranges, sound-design ranges
 * (cutoff, beat and drift rates) and, as `Partial<Range>`, the bounds of audio assertions.
 * Dependency-free so test support can import it too.
 */
export interface Range {
  /** Inclusive lower bound. */
  readonly min: number;
  /** Inclusive upper bound. */
  readonly max: number;
}
