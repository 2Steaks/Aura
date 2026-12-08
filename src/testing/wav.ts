/**
 * WAV export for critical listening to test renders (test-support code, browser mode only).
 *
 * Tests run in Chromium, so files reach disk through Vitest's browser `commands.writeFile`,
 * which writes relative to the project root on the Node side. Export is opt-in: it only
 * happens when the run sets AURA_WRITE_RENDERS=1 (see `npm run test:renders`), which
 * vite.config.ts passes to the browser as the provided `writeRenders` flag.
 */
import { inject } from 'vitest';
import { commands } from 'vitest/browser';

declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Append base64 data to a file under `renders/` (vite.config.ts). */
    appendRenderChunk(path: string, base64: string): Promise<void>;
  }
}

declare module 'vitest' {
  export interface ProvidedContext {
    /** True when the run should write rendered buffers to `renders/` as WAV files. */
    writeRenders: boolean;
    /** True under `npm run audit`: audit-only sweeps run in full. */
    audit: boolean;
    /** True under `npm run audition`: the audition renders run. */
    audition: boolean;
    /** Under `npm run soundscape`: the designed Soundscape to preview (Preset id), or ''. */
    preview: string;
    /** How long the preview renders, seconds. */
    previewSeconds: number;
    /** Under `npm run compare-piece`: the imported piece to render alone (manifest id), or ''. */
    pieceCompare: string;
    /** How long, and from where on the piece's timeline, seconds. */
    pieceSeconds: number;
    pieceStart: number;
    /** A Nature source to render recorded and synthesised, for its blind A/B (ADR 0029), or ''. */
    natureAb: string;
  }
}

/** Gitignored output directory, relative to the project root. */
export const RENDERS_DIR = 'renders';

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 4;
const FORMAT_IEEE_FLOAT = 3;

/**
 * Encode as an interleaved 32-bit float WAV. Float keeps the render bit-exact, so overs
 * above full scale, denormals and the true noise floor are all still visible in an editor.
 */
export function encodeWav(buffer: AudioBuffer): Uint8Array {
  const { numberOfChannels: channelCount, length, sampleRate } = buffer;
  const dataBytes = length * channelCount * BYTES_PER_SAMPLE;
  const bytes = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i));
  };

  text(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, FORMAT_IEEE_FLOAT, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * BYTES_PER_SAMPLE, true);
  view.setUint16(32, channelCount * BYTES_PER_SAMPLE, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  text(36, 'data');
  view.setUint32(40, dataBytes, true);

  const data = Array.from({ length: channelCount }, (_, ch) => buffer.getChannelData(ch));
  let offset = HEADER_BYTES;
  for (let i = 0; i < length; i++) {
    for (const channel of data) {
      view.setFloat32(offset, channel[i] ?? 0, true);
      offset += BYTES_PER_SAMPLE;
    }
  }
  return bytes;
}

/** Bytes per message to Node: a 6-minute stereo float render is ~140 MB, far over the cap. */
const WRITE_CHUNK_BYTES = 16 * 1024 * 1024;

function toBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export interface SaveRenderOptions {
  /** Override the run-level AURA_WRITE_RENDERS flag (used by the export's own tests). */
  enabled?: boolean;
}

/**
 * Write `buffer` to `renders/<name>.wav` when WAV export is enabled for this run.
 * Returns the project-relative path written, or null when export is off.
 */
export async function saveRender(
  buffer: AudioBuffer,
  name: string,
  { enabled = inject('writeRenders') }: SaveRenderOptions = {},
): Promise<string | null> {
  if (!enabled) return null;
  const safeName = name.replace(/[^a-z0-9._-]+/gi, '-').toLowerCase();
  const path = `${RENDERS_DIR}/${safeName}.wav`;
  // In chunks: one message from the browser to Node is capped well below a long render's size.
  const bytes = encodeWav(buffer);
  await commands.writeFile(path, toBase64(bytes.subarray(0, WRITE_CHUNK_BYTES)), 'base64');
  for (let at = WRITE_CHUNK_BYTES; at < bytes.length; at += WRITE_CHUNK_BYTES) {
    await commands.appendRenderChunk(path, toBase64(bytes.subarray(at, at + WRITE_CHUNK_BYTES)));
  }
  return path;
}
