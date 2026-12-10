/**
 * The settings codec (architecture review): platform defaults and decoding are an explicit
 * input, not an import-time `navigator` read, and the repository serves the codec's answers.
 */
import { describe, expect, it } from 'vitest';
import { createMemorySettings, createSettingsCodec } from './settings.ts';

describe('the settings codec', () => {
  it('owns the defaults and the decode for a platform', () => {
    const phone = createSettingsCodec({ platform: 'ios' });
    expect(phone.defaults.batterySaver).toBe(true);
    expect(phone.decode({}).batterySaver).toBe(true);
    expect(phone.decode({ batterySaver: false }).batterySaver).toBe(false);

    const desktop = createSettingsCodec({ platform: 'desktop' });
    expect(desktop.defaults.batterySaver).toBe(false);
    expect(desktop.decode({}).batterySaver).toBe(false);
  });

  it('round-trips a stored value through encode and decode', () => {
    const codec = createSettingsCodec({ platform: 'android' });
    const stored = codec.encode(codec.decode({ volume: 0.42, batterySaver: false }));
    expect(codec.decode(stored)).toMatchObject({ volume: 0.42, batterySaver: false });
  });

  it('a repository decodes and exposes defaults through the codec', () => {
    const repo = createMemorySettings();
    expect(repo.defaults.batterySaver).toBe(false);
    expect(repo.decode({ batterySaver: true }).batterySaver).toBe(true);
  });
});
