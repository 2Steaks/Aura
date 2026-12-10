/**
 * The listening controller (architecture review): what plays when, and how a session is
 * recorded, tested without rendering the app. The environment is scripted, so grace timers,
 * page-hide and visibility are driven directly.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../../engine/index.ts';
import { createTestServices, type TestServices } from '../testing/test-services.ts';
import {
  createListeningController,
  type ListeningController,
  type ListeningEnvironment,
} from './controller.ts';

const SOFT_NOISE = PRESETS.find((each) => each.id === 'deep-focus.soft-noise');
if (!SOFT_NOISE) throw new Error('The catalogue lost Coloured noise.');

let made: { test: TestServices; controller: ListeningController }[] = [];
afterEach(() => {
  for (const { test, controller } of made) {
    controller.dispose();
    test.services.audio.dispose();
  }
  made = [];
});

/** Scriptable timers and page signals, so no test waits on wall-clock grace. */
function environment() {
  const timeouts = new Map<ReturnType<typeof setTimeout>, () => void>();
  const intervals = new Map<ReturnType<typeof setInterval>, () => void>();
  let visibility: (() => void) | null = null;
  let pageHide: (() => void) | null = null;
  let hidden = false;
  const env: ListeningEnvironment = {
    setTimeout(handler) {
      const handle = {} as ReturnType<typeof setTimeout>;
      timeouts.set(handle, handler);
      return handle;
    },
    clearTimeout(handle) {
      timeouts.delete(handle);
    },
    setInterval(handler) {
      const handle = {} as ReturnType<typeof setInterval>;
      intervals.set(handle, handler);
      return handle;
    },
    clearInterval(handle) {
      intervals.delete(handle);
    },
    visibilityHidden: () => hidden,
    onVisibilityChange(listener) {
      visibility = listener;
      return () => {
        visibility = null;
      };
    },
    onPageHide(listener) {
      pageHide = listener;
      return () => {
        pageHide = null;
      };
    },
  };
  return {
    env,
    pendingTimeouts: () => timeouts.size,
    pendingIntervals: () => intervals.size,
    runTimeouts() {
      const runs = [...timeouts.values()];
      timeouts.clear();
      for (const run of runs) run();
    },
    hide() {
      hidden = true;
      visibility?.();
    },
    pageHideNow() {
      pageHide?.();
    },
  };
}

function setup(options: Parameters<typeof createTestServices>[0] = {}): {
  test: TestServices;
  controller: ListeningController;
  env: ReturnType<typeof environment>;
} {
  const test = createTestServices(options);
  const env = environment();
  const controller = createListeningController(test.services, env.env);
  controller.start();
  made.push({ test, controller });
  return { test, controller, env };
}

async function until(done: () => boolean, timeoutMs = 2000) {
  const started = performance.now();
  while (!done()) {
    if (performance.now() - started > timeoutMs) throw new Error('Timed out waiting.');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const playing = (test: TestServices) => test.engine()?.getState().playing === true;

describe('what plays', () => {
  it('opens the stored Mode on its chosen Soundscape, with the stored volume', async () => {
    const { test, controller } = setup({
      settings: {
        mode: 'relax',
        soundscapes: { relax: 'relax.warm-chords-birdsong' },
        volume: 0.35,
      },
    });
    controller.toggle();
    await until(() => playing(test));
    const engine = test.engine()?.getState();
    expect(engine?.mode).toBe('relax');
    expect(engine?.preset).toBe('relax.warm-chords-birdsong');
    expect(engine?.volume).toBe(0.35);
  });

  it('a category with no chosen Soundscape stops; one with a choice moves to it', async () => {
    const { test, controller } = setup({
      soundscapes: [SOFT_NOISE],
      settings: {
        mode: 'deep-focus',
        soundscapes: { 'deep-focus': SOFT_NOISE.id },
      },
    });
    controller.toggle();
    await until(() => playing(test));

    // Sleep offers nothing here: the sound fades out, since nothing plays that wasn't chosen.
    controller.selectCategory('sleep');
    await until(() => controller.getState().playback === 'paused');
    expect(test.services.settings.load().mode).toBe('sleep');
    expect(playing(test)).toBe(false);

    // A category with a chosen Soundscape is loaded; it plays when the listener asks again.
    controller.selectCategory('deep-focus');
    expect(controller.getState().mode).toBe('deep-focus');
    controller.toggle();
    await until(() => playing(test));
    expect(test.engine()?.getState().preset).toBe(SOFT_NOISE.id);
  });

  it('follows a stored Mode change from elsewhere onto its chosen Soundscape', async () => {
    const { test, controller } = setup();
    controller.toggle();
    await until(() => playing(test));
    const saved = test.services.settings.load();
    test.services.settings.save({ ...saved, mode: 'relax' });
    await until(() => test.engine()?.getState().mode === 'relax');
    expect(controller.getState().mode).toBe('relax');
  });
});

describe('the session', () => {
  it('opens with the first sound, continues within the pause grace, and ends after it', async () => {
    const { test, controller, env } = setup({
      sessionGraceMs: 500,
      settings: {
        mode: 'deep-focus',
        soundscapes: { 'deep-focus': SOFT_NOISE.id },
      },
    });
    controller.toggle();
    await until(() => playing(test));
    const first = test.services.personalisation.session.id();
    expect(first).not.toBeNull();

    controller.toggle();
    await until(() => env.pendingTimeouts() === 1);
    expect(test.services.personalisation.session.id()).toBe(first);

    // Back within the grace: the same session carries on.
    controller.toggle();
    await until(() => playing(test));
    expect(test.services.personalisation.session.id()).toBe(first);
    expect(controller.getState().ended).toBeNull();

    // A real pause: the grace runs out and the session ends as the listener's stop.
    test.advance(3 * 60_000);
    controller.toggle();
    await until(() => env.pendingTimeouts() === 1);
    env.runTimeouts();
    await until(() => test.services.personalisation.session.id() === null);
    await until(() => controller.getState().ended !== null);
    const history = await test.services.personalisation.history();
    expect(history[0]?.endReason).toBe('user-stop');
  });

  it('the page going away records an unexpected ending', async () => {
    const { test, controller, env } = setup();
    controller.toggle();
    await until(() => playing(test));
    env.pageHideNow();
    await until(() => test.services.personalisation.session.id() === null);
    const history = await test.services.personalisation.history();
    expect(history[0]?.endReason).toBe('unexpected');
  });

  it('does not notify subscribers for a poll that changes nothing', async () => {
    const { test, controller } = setup();
    controller.toggle();
    await until(() => {
      const state = controller.getState();
      return state.playback === 'playing' && !state.starting;
    });
    let notifications = 0;
    const unsubscribe = controller.subscribe(() => {
      notifications += 1;
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    unsubscribe();
    expect(test.engine()?.getState().playing).toBe(true);
    expect(notifications).toBe(0);
  });

  it('checkpoints while playing and when the page is hidden', async () => {
    const { test, controller, env } = setup();
    const touch = vi.spyOn(test.services.personalisation.session, 'touch');
    controller.toggle();
    await until(() => playing(test));
    expect(env.pendingIntervals()).toBe(1);
    env.hide();
    expect(touch).toHaveBeenCalled();
  });
});
