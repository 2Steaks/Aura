/**
 * Performance and resources (QA, handoff 7, ticket 11), Chromium against the e2e build, with
 * numbers written to the console for the baseline document:
 * - time from the tap to audible sound;
 * - the visualisation's frames under 4× CPU throttling, and its loop stopping while hidden;
 * - no growth in JS heap, DOM listeners or event nodes over many play/pause and Mode cycles.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import { outputRms, startHarness, type Harness } from '../preview.ts';

/** Budgets (docs/performance-baseline.md). */
const BUDGET = {
  timeToSoundMs: 1500,
  /** Median frame interval at 4× throttling, ms: the 30 fps cap, with room. */
  throttledFrameMs: 50,
  /** JS heap growth over the cycles, MB. */
  heapGrowthMb: 8,
} as const;

let harness: Harness;
let page: Page;

before(async () => {
  harness = await startHarness('chromium', { rebuild: false });
  page = await harness.browser.newPage();
  // Count the visualisation's animation frames.
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    (window as { __frames?: number }).__frames = 0;
    window.requestAnimationFrame = (callback) =>
      original((time) => {
        const counted = window as { __frames?: number };
        counted.__frames = (counted.__frames ?? 0) + 1;
        callback(time);
      });
  });
  await page.goto(harness.url);
});

after(async () => {
  await harness.close();
});

const frames = () => page.evaluate(() => (window as { __frames?: number }).__frames ?? 0);

describe('performance (chromium)', () => {
  it('sound within budget of the tap', async () => {
    const started = Date.now();
    await page.getByRole('button', { name: 'Coloured noise' }).click();
    for (;;) {
      if ((await outputRms(page)) > -70) break;
      if (Date.now() - started > 10_000) throw new Error('No sound.');
      await page.waitForTimeout(20);
    }
    const took = Date.now() - started;
    console.log(`PERF time to first sound: ${took} ms`);
    assert.ok(took < BUDGET.timeToSoundMs, `${took} ms`);
  });

  it('the visualisation keeps its pace under 4× CPU throttling', async () => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const intervals = await page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const times: number[] = [];
          const tick = (time: number) => {
            times.push(time);
            if (times.length < 90) requestAnimationFrame(tick);
            else resolve(times.slice(1).map((each, i) => each - (times[i] ?? each)));
          };
          requestAnimationFrame(tick);
        }),
    );
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const sorted = [...intervals].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? Infinity;
    console.log(`PERF frame interval at 4× throttling: median ${median.toFixed(1)} ms`);
    assert.ok(median < BUDGET.throttledFrameMs, `${median} ms`);
    // Still sounding: drawing never starves the audio.
    assert.ok((await outputRms(page)) > -60);
  });

  it('the visualisation stops drawing while the page is hidden', async () => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);
    const before = await frames();
    await page.waitForTimeout(1000);
    const during = (await frames()) - before;
    console.log(`PERF animation frames in 1 s hidden: ${during}`);
    assert.ok(during <= 2, `${during} frames while hidden`);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  });

  it('no growth in heap, listeners or event nodes over 30 cycles', async () => {
    const cdp = await page.context().newCDPSession(page);
    const measure = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = (await cdp.send('Runtime.getHeapUsage')) as { usedSize: number };
      const counters = (await cdp.send('Memory.getDOMCounters')) as { jsEventListeners: number };
      return { heap: usedSize / 1e6, listeners: counters.jsEventListeners };
    };
    // The categories with a Soundscape chosen: Relax's Nature, then Focus's Coloured noise.
    await page.getByRole('radio', { name: 'Relax' }).click();
    await page.getByRole('button', { name: 'Nature' }).click();
    const modes = ['Focus', 'Relax'];
    const cycle = async (i: number) => {
      await page.getByRole('radio', { name: modes[i % modes.length] }).click();
      await page.getByRole('button', { name: 'Pause' }).click();
      await page.getByRole('button', { name: 'Play' }).click();
    };
    for (let i = 0; i < 4; i++) await cycle(i);
    await page.waitForTimeout(3000);
    const start = await measure();
    for (let i = 0; i < 30; i++) {
      await cycle(i);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(4000);
    const end = await measure();
    console.log(
      `PERF heap ${start.heap.toFixed(1)} → ${end.heap.toFixed(1)} MB; listeners ${start.listeners} → ${end.listeners}`,
    );
    assert.ok(
      end.heap - start.heap < BUDGET.heapGrowthMb,
      `heap grew ${(end.heap - start.heap).toFixed(1)} MB`,
    );
    assert.ok(
      end.listeners <= start.listeners + 5,
      `listeners ${start.listeners} → ${end.listeners}`,
    );
    const nodes = await page.evaluate(
      () =>
        (
          window as { __aura?: { state(): { engine: { events: { nodes: number } } | null } } }
        ).__aura?.state().engine?.events.nodes ?? 0,
    );
    console.log(`PERF event nodes after the cycles: ${nodes}`);
    assert.ok(nodes < 60, `${nodes} event nodes`);
  });
});
