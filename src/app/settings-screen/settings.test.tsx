/**
 * Settings completion and the accessibility and copy sweep (ticket 13): visualisation, motion
 * and wake-lock settings persist and take effect; the background note matches the platform;
 * every interactive element on every screen has an accessible name; the main controls are all
 * reachable by keyboard; no screen claims an effect.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { CLAIM_WORDS } from '../copy.ts';
import { defaultBatterySaver, readSettings } from '../settings.ts';
import { renderApp, until } from '../testing/render-app.tsx';
import { BACKGROUND_NOTES, detectPlatform } from './background.ts';

async function openScreen(name: RegExp) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name }).click();
}

const layer = () => document.querySelector<HTMLElement>('[data-testid="visualisation"]');

describe('settings', () => {
  it('visualisation off, dimmed and on take effect at once and persist', async () => {
    const test = await renderApp({ settings: { visualisation: 'full' } });
    await until(() => layer()?.dataset.renderer === 'webgl');
    await openScreen(/^Settings/);
    await page.getByLabelText('Visualisation').selectOptions('off');
    await until(() => layer() === null);
    await page.getByLabelText('Visualisation').selectOptions('dim');
    await until(() => layer()?.dataset.setting === 'dim');
    expect(test.services.settings.load().visualisation).toBe('dim');
  });

  it('the reduced-motion override reaches the visualisation and persists', async () => {
    const test = await renderApp({ settings: { visualisation: 'full', reducedMotion: 'off' } });
    expect(layer()?.dataset.reducedMotion).toBe('false');
    await openScreen(/^Settings/);
    await page.getByLabelText('Reduce motion').selectOptions('on');
    await until(() => layer()?.dataset.reducedMotion === 'true');
    expect(test.services.settings.load().reducedMotion).toBe('on');
  });

  describe('keep screen awake', () => {
    const original = Object.getOwnPropertyDescriptor(Navigator.prototype, 'wakeLock');
    afterEach(() => {
      if (original) Object.defineProperty(Navigator.prototype, 'wakeLock', original);
      else delete (Navigator.prototype as { wakeLock?: unknown }).wakeLock;
    });

    it('holds a wake lock while playing and lets go on pause', async () => {
      const release = vi.fn(() => Promise.resolve());
      const request = vi.fn(() => Promise.resolve({ release }));
      Object.defineProperty(Navigator.prototype, 'wakeLock', {
        configurable: true,
        get: () => ({ request }),
      });
      const test = await renderApp({ settings: { keepAwake: true } });
      await page.getByRole('button', { name: 'Play' }).click();
      await until(() => test.engine()?.getState().playing === true);
      await until(() => request.mock.calls.length === 1);
      expect(request).toHaveBeenCalledWith('screen');
      await page.getByRole('button', { name: 'Pause' }).click();
      await until(() => release.mock.calls.length === 1);
    });

    it('asks for nothing when off, and degrades silently when refused', async () => {
      const request = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
      Object.defineProperty(Navigator.prototype, 'wakeLock', {
        configurable: true,
        get: () => ({ request }),
      });
      const off = await renderApp({ settings: { keepAwake: false } });
      await page.getByRole('button', { name: 'Play' }).click();
      await until(() => off.engine()?.getState().playing === true);
      expect(request).not.toHaveBeenCalled();
      await openScreen(/^Settings/);
      await page.getByRole('switch', { name: 'Keep screen awake while playing' }).click();
      await until(() => request.mock.calls.length === 1);
      // Refused: nothing breaks, playback carries on.
      expect(off.engine()?.getState().playing).toBe(true);
      expect(off.services.settings.load().keepAwake).toBe(true);
    });
  });

  it('the background note fits the platform, and never promises background play on iOS', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/605.1.15';
    const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15';
    const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0 Mobile';
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0';
    expect(detectPlatform(iphone, 5)).toBe('ios');
    expect(detectPlatform(ipad, 5)).toBe('ios');
    expect(detectPlatform(android, 5)).toBe('android');
    expect(detectPlatform(mac, 0)).toBe('desktop');
    expect(BACKGROUND_NOTES.ios).toMatch(/may pause/);
    expect(BACKGROUND_NOTES.ios).not.toMatch(/keeps playing/);
  });

  it('battery saver starts on for phones and tablets, off on desktop, and a choice is kept', () => {
    expect(defaultBatterySaver('ios')).toBe(true);
    expect(defaultBatterySaver('android')).toBe(true);
    expect(defaultBatterySaver('desktop')).toBe(false);
    // This test runs in desktop Chromium: the default follows the platform.
    expect(readSettings({}).batterySaver).toBe(false);
    expect(readSettings({ batterySaver: true }).batterySaver).toBe(true);
  });
});

/** Every element a person can operate. */
const INTERACTIVE =
  'button, a[href], input, select, textarea, [role="slider"], [role="switch"], [role="radio"], [role="tab"]';

const SCREENS = [
  /^Soundscapes/,
  /^Favourites/,
  /^Sound design/,
  /^Your sound/,
  /^History/,
  /^Settings/,
  /^Privacy & data/,
];

describe('accessibility and copy sweep', () => {
  it('every interactive element on every screen has an accessible name', async () => {
    const test = await renderApp({ settings: { mode: 'sleep' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    const check = async () => {
      for (const element of document.querySelectorAll<HTMLElement>(INTERACTIVE)) {
        if (element.closest('[aria-hidden="true"]')) continue;
        await expect.element(element).toHaveAccessibleName();
      }
    };
    await check();
    for (const screen of SCREENS) {
      await openScreen(screen);
      await expect.element(page.getByRole('dialog')).toBeVisible();
      await check();
      await page.getByRole('button', { name: 'Close' }).click();
    }
  });

  it('no screen claims an effect on the listener', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    const texts = [document.body.innerText];
    for (const screen of SCREENS) {
      await openScreen(screen);
      await expect.element(page.getByRole('dialog')).toBeVisible();
      texts.push(document.body.innerText);
      await page.getByRole('button', { name: 'Close' }).click();
    }
    for (const text of texts) {
      // Whole words only: "hz" inside a unit such as "kHz" is a measurement, not a claim.
      for (const word of CLAIM_WORDS) {
        expect(text.toLowerCase()).not.toMatch(new RegExp(`\\b${word}`));
      }
    }
  });

  it('the Listening view’s controls are all reachable by keyboard, with a visible focus ring', async () => {
    await renderApp();
    (document.activeElement as HTMLElement | null)?.blur();
    const reached = new Set<string>();
    for (let i = 0; i < 12; i++) {
      await userEvent.keyboard('{Tab}');
      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body) continue;
      reached.add(active.getAttribute('aria-label') ?? active.textContent ?? '');
      expect(getComputedStyle(active).outlineStyle).not.toBe('none');
    }
    for (const name of ['Menu', 'Deep Focus', 'Sound controls', 'Play']) {
      expect([...reached]).toContain(name);
    }
  });
});

describe('battery saver (local-first ticket 10)', () => {
  it('switches the engine to its reduced tier and back, and is kept', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().qualityTier).toBe('full');
    await openScreen(/^Settings/);
    await page.getByRole('switch', { name: 'Battery saver' }).click();
    await until(() => test.engine()?.getState().qualityTier === 'reduced');
    expect(test.services.settings.load().batterySaver).toBe(true);
    await page.getByRole('switch', { name: 'Battery saver' }).click();
    await until(() => test.engine()?.getState().qualityTier === 'full');
  });

  it('applies before the first start when it was left on', async () => {
    const test = await renderApp({ settings: { batterySaver: true } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().qualityTier).toBe('reduced');
  });
});
