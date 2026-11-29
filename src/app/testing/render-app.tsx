/**
 * Render the whole App the way the browser does, into the test page, with test services.
 * Tests then drive it through `page` and `userEvent` (vitest/browser): roles, names, taps and
 * keys, never component internals.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, vi } from 'vitest';
import { App } from '../App.tsx';
import {
  createTestServices,
  type TestServices,
  type TestServicesOptions,
} from './test-services.ts';

// A real browser: updates render as they would for the listener, not inside act().
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
// UI expectations retry until the test times out: keep a failure reasonably quick, with room
// for the full suite's load.
vi.setConfig({ testTimeout: 20_000 });

// No animations or transitions in tests: their end states are what the tests assert, and a
// sliding sheet is not "stable" enough to click while the suite is busy.
const still = document.createElement('style');
still.textContent =
  '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; transition-delay: 0s !important; }';
document.head.append(still);

let mounted: { root: Root; container: HTMLElement; services: TestServices } | null = null;

export async function renderApp(options: TestServicesOptions = {}): Promise<TestServices> {
  const services = createTestServices(options);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<App services={services.services} developer={false} />);
  });
  mounted = { root, container, services };
  return services;
}

afterEach(() => {
  if (!mounted) return;
  const { root, container, services } = mounted;
  act(() => root.unmount());
  container.remove();
  services.services.audio.dispose();
  mounted = null;
});

/** Resolves once `done` holds, checking every few milliseconds (fails after `timeoutMs`). */
export async function until(
  done: () => boolean | Promise<boolean>,
  timeoutMs = 2000,
): Promise<void> {
  const started = performance.now();
  while (!(await done())) {
    if (performance.now() - started > timeoutMs) throw new Error('Timed out waiting.');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
