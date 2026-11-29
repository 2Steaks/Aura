/**
 * Platform signals through the Audio Lifecycle controller (local-first ticket 08), scripted:
 * a change of output device pauses by default (the short fade) or carries on; lock-screen and
 * media-key play and pause drive playback and show what's playing; another tab starting makes
 * this one fade out, and this one starting tells the others.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FADE_OUT_SECONDS } from '../engine/index.ts';
import type { PlatformSignals, TabMessage } from './platform-signals.ts';
import { createTestServices, type TestServices } from './testing/test-services.ts';

function scriptedSignals() {
  const deviceListeners = new Set<() => void>();
  const tabListeners = new Set<(message: TabMessage) => void>();
  const media = {
    playing: null as boolean | null,
    described: [] as { title: string; artist: string }[],
    play: null as (() => void) | null,
    pause: null as (() => void) | null,
  };
  const posted: TabMessage[] = [];
  const signals: PlatformSignals = {
    onDeviceChange(listener) {
      deviceListeners.add(listener);
      return () => deviceListeners.delete(listener);
    },
    media: {
      describe: (title, artist) => media.described.push({ title, artist }),
      setPlaying: (playing) => {
        media.playing = playing;
      },
      onPlay: (handler) => {
        media.play = handler;
      },
      onPause: (handler) => {
        media.pause = handler;
      },
    },
    tabs: {
      post: (message) => posted.push(message),
      listen(listener) {
        tabListeners.add(listener);
        return () => tabListeners.delete(listener);
      },
    },
  };
  return {
    signals,
    media,
    posted,
    deviceChange: () => deviceListeners.forEach((listener) => listener()),
    fromOtherTab: (message: TabMessage) => tabListeners.forEach((listener) => listener(message)),
  };
}

let made: TestServices[] = [];
afterEach(() => {
  for (const each of made) each.services.audio.dispose();
  made = [];
});

async function until(done: () => boolean, timeoutMs = 2000) {
  const started = performance.now();
  while (!done()) {
    if (performance.now() - started > timeoutMs) throw new Error('Timed out waiting.');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function playingWith(script: ReturnType<typeof scriptedSignals>) {
  const test = createTestServices({ signals: script.signals });
  made.push(test);
  test.services.audio.start();
  await until(() => test.services.audio.getState().playback === 'playing');
  return test;
}

describe('output device changes', () => {
  it('pause by default: a short fade to device-changed, and a tap carries on', async () => {
    const script = scriptedSignals();
    const test = await playingWith(script);
    script.deviceChange();
    expect(test.services.audio.getState().playback).toBe('device-changed');
    expect(test.engine()?.callsTo('stop')).toEqual([[FADE_OUT_SECONDS]]);
    test.services.audio.start();
    await until(() => test.services.audio.getState().playback === 'playing');
  });

  it('keep playing, when the listener chose it', async () => {
    const script = scriptedSignals();
    const test = await playingWith(script);
    test.services.audio.setDevicePolicy('continue');
    script.deviceChange();
    expect(test.services.audio.getState().playback).toBe('playing');
    expect(test.engine()?.callsTo('stop')).toHaveLength(0);
  });

  it('a change while paused does nothing', async () => {
    const script = scriptedSignals();
    const test = await playingWith(script);
    test.services.audio.stop();
    script.deviceChange();
    expect(test.services.audio.getState().playback).toBe('paused');
  });
});

describe('lock screen and media keys', () => {
  it('show what is playing, and play and pause drive playback', async () => {
    const script = scriptedSignals();
    const test = await playingWith(script);
    expect(script.media.playing).toBe(true);
    expect(script.media.described.at(-1)).toEqual({ title: 'deep-focus', artist: 'AURA' });
    script.media.pause?.();
    expect(test.services.audio.getState().playback).toBe('paused');
    expect(script.media.playing).toBe(false);
    script.media.play?.();
    await until(() => test.services.audio.getState().playback === 'playing');
    expect(script.media.playing).toBe(true);
  });

  it('let go of the handlers when disposed', async () => {
    const script = scriptedSignals();
    const test = await playingWith(script);
    test.services.audio.dispose();
    expect(script.media.play).toBeNull();
    expect(script.media.pause).toBeNull();
  });
});

describe('one tab at a time', () => {
  it('starting tells the other tabs; another tab starting fades this one out', async () => {
    const script = scriptedSignals();
    const test = await playingWith(script);
    expect(script.posted).toHaveLength(1);
    const own = script.posted[0];
    // Its own message is ignored…
    if (own) script.fromOtherTab(own);
    expect(test.services.audio.getState().playback).toBe('playing');
    // …another tab's fades this one out with the short fade.
    script.fromOtherTab({ type: 'playing', from: 'another-tab' });
    expect(test.services.audio.getState().playback).toBe('paused');
    expect(test.engine()?.callsTo('stop')).toEqual([[FADE_OUT_SECONDS]]);
  });
});
