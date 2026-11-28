/**
 * The visualisation through the whole App (ticket 04): present behind the controls, drawing
 * (WebGL here), hidden from assistive technology, never in the way of focus or taps, and
 * absent when turned off.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

const surface = () => page.getByTestId('visualisation').element() as HTMLElement;

describe('visualisation', () => {
  it('draws behind the Listening view, hidden from assistive technology', async () => {
    await renderApp({ settings: { visualisation: 'full' } });
    await until(() => surface().dataset.renderer === 'webgl');
    expect(surface().getAttribute('aria-hidden')).toBe('true');
    const canvas = surface().querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(getComputedStyle(surface()).pointerEvents).toBe('none');
    expect(getComputedStyle(surface()).position).toBe('fixed');
    // A fraction of the screen's pixels: soft forms need no more.
    const box = surface().getBoundingClientRect();
    expect((canvas?.width ?? 0) * (canvas?.height ?? 0)).toBeLessThanOrEqual(
      Math.max(1, box.width * box.height * 0.26),
    );
  });

  it('never takes focus or the taps meant for the controls', async () => {
    const test = await renderApp({ settings: { visualisation: 'full' } });
    await until(() => surface().dataset.renderer === 'webgl');
    // Tab order: the canvas is never a stop.
    (document.activeElement as HTMLElement | null)?.blur();
    for (let i = 0; i < 8; i++) {
      await userEvent.keyboard('{Tab}');
      expect(surface().contains(document.activeElement)).toBe(false);
    }
    // A tap at the play button's centre reaches the play button.
    const play = page.getByRole('button', { name: 'Play' }).element();
    const box = play.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    expect(play.contains(hit)).toBe(true);
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
  });

  it('is absent when turned off in settings', async () => {
    await renderApp({ settings: { visualisation: 'off' } });
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
    expect(document.querySelector('[data-testid="visualisation"]')).toBeNull();
    expect(document.querySelector('canvas')).toBeNull();
  });
});
