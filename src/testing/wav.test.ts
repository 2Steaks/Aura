import { describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';
import { encodeWav, saveRender } from './wav.ts';

function stereo(left: number[], right: number[], sampleRate = 48_000): AudioBuffer {
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: left.length, sampleRate });
  buffer.copyToChannel(Float32Array.from(left), 0);
  buffer.copyToChannel(Float32Array.from(right), 1);
  return buffer;
}

const ascii = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.slice(at, at + 4));

describe('encodeWav', () => {
  it('writes a 32-bit float stereo WAV whose samples read back exactly', () => {
    const bytes = encodeWav(stereo([0, 0.5, -1.25], [0.25, -0.5, 1], 44_100));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    expect(ascii(bytes, 0)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(bytes.byteLength - 8);
    expect(ascii(bytes, 8)).toBe('WAVE');
    expect(ascii(bytes, 12)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(3); // IEEE float
    expect(view.getUint16(22, true)).toBe(2); // channels
    expect(view.getUint32(24, true)).toBe(44_100);
    expect(view.getUint32(28, true)).toBe(44_100 * 2 * 4); // byte rate
    expect(view.getUint16(32, true)).toBe(8); // block align
    expect(view.getUint16(34, true)).toBe(32); // bits per sample

    const dataAt = bytes.byteLength - 3 * 2 * 4;
    expect(ascii(bytes, dataAt - 8)).toBe('data');
    expect(view.getUint32(dataAt - 4, true)).toBe(24);
    // Interleaved L/R frames; values outside [-1, 1] survive so overs stay visible in an editor.
    const samples = Array.from({ length: 6 }, (_, i) => view.getFloat32(dataAt + i * 4, true));
    expect(samples).toEqual([0, 0.25, 0.5, -0.5, -1.25, 1]);
  });
});

describe('saveRender', () => {
  it('writes nothing unless WAV export is enabled', async () => {
    expect(await saveRender(stereo([0.1], [0.1]), 'never-written', { enabled: false })).toBeNull();
  });

  it('writes the encoded render into renders/ when enabled', async () => {
    const buffer = stereo([0.1, 0.2], [0.3, 0.4]);
    const path = await saveRender(buffer, 'wav-selftest', { enabled: true });
    try {
      expect(path).toBe('renders/wav-selftest.wav');
      const written = await commands.readFile(path ?? '', 'base64');
      const bytes = Uint8Array.from(atob(written), (c) => c.charCodeAt(0));
      expect(bytes).toEqual(encodeWav(buffer));
    } finally {
      if (path) await commands.removeFile(path);
    }
  });
});
