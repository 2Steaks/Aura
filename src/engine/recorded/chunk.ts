/**
 * One encoded chunk of a recorded source (architecture review, candidate 4): a aura-studio
 * piece's recording and a rendered noise bed carry the same layout — a core with margins on
 * either side — and the same decoder quirks. This module owns that format once: the type, the
 * 5 ms join, the encoder-delay predicate and core offset, and the frame checks. The piece and
 * bed players keep their own scheduling and envelopes.
 */
/** Fetch one encoded recording chunk's bytes: pieces, Nature recordings and beds use this. */
export type RecordingFetch = (url: string) => Promise<ArrayBuffer>;

export interface RecordedChunk {
  /** Relative to the app's base URL or the pieces base. */
  readonly url: string;
  readonly start_frame: number;
  readonly end_frame: number;
  readonly core_start_frame: number;
  readonly core_end_frame: number;
  readonly bytes: number;
  readonly sha256: string;
}

/** Chunks join with a crossfade this long, inside their overlap. */
export const CHUNK_JOIN_SECONDS = 0.005;

/**
 * The delay a decoder may leave in an MP3 chunk, frames at the recording's rate: skipped when
 * the decoded length shows it, which is what keeps the joins on the recorded frames.
 */
export function delayedFrames(
  chunk: RecordedChunk,
  decoded: AudioBuffer,
  rate: number,
  delay: number,
): number {
  const expected = ((chunk.end_frame - chunk.start_frame) / rate) * decoded.sampleRate;
  return delay > 0 && decoded.length >= expected + (delay / rate) * decoded.sampleRate - 1
    ? delay
    : 0;
}

/** Seconds into the decoded chunk at which its core starts. */
export function coreOffsetSeconds(
  chunk: RecordedChunk,
  decoded: AudioBuffer,
  rate: number,
  delay: number,
): number {
  return (
    (chunk.core_start_frame - chunk.start_frame) / rate +
    delayedFrames(chunk, decoded, rate, delay) / rate
  );
}

/**
 * Frames into the decoded chunk at which recording frame `from` begins, for a slice: what the
 * piece player copies and what its joins line up on.
 */
export function chunkShiftFrames(
  from: number,
  chunk: RecordedChunk,
  decoded: AudioBuffer,
  rate: number,
  delay: number,
): number {
  return Math.round(
    ((from - chunk.start_frame + delayedFrames(chunk, decoded, rate, delay)) / rate) *
      decoded.sampleRate,
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);
const isByteCount = (value: unknown): value is number => isInteger(value) && value >= 0;
const isSha256 = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

function framesProblem(where: string, start: unknown, end: unknown): string | null {
  if (!isInteger(start) || !isInteger(end) || start < 0 || end <= start) {
    return `${where} is not a frame range (start ≥ 0, end > start)`;
  }
  return null;
}

/**
 * Every problem with one chunk at `where` (a field path): its URL, byte count and hash, its
 * outer and core frame ranges, and the core staying inside the chunk. The piece package and
 * the bed metadata both come through here.
 */
export function chunkProblems(chunk: unknown, where: string): string[] {
  if (!isRecord(chunk) || !isString(chunk.url)) return [`${where}.url is missing`];
  const problems: string[] = [];
  if (!isByteCount(chunk.bytes)) problems.push(`${where}.bytes is not a byte count`);
  if (!isSha256(chunk.sha256)) problems.push(`${where}.sha256 is not a hex digest`);
  const outer = framesProblem(where, chunk.start_frame, chunk.end_frame);
  if (outer) problems.push(outer);
  const inner = framesProblem(where, chunk.core_start_frame, chunk.core_end_frame);
  if (inner) problems.push(inner);
  if (
    !outer &&
    !inner &&
    isInteger(chunk.start_frame) &&
    isInteger(chunk.core_start_frame) &&
    isInteger(chunk.core_end_frame) &&
    isInteger(chunk.end_frame) &&
    (chunk.core_start_frame < chunk.start_frame || chunk.core_end_frame > chunk.end_frame)
  ) {
    problems.push(`${where}: the core is outside the chunk`);
  }
  return problems;
}
