/**
 * Layout, overlays and auto-hide through the whole App (ticket 05): Settings opens as a bottom
 * sheet on a phone and a side panel on a wide screen, back closes it, play/pause works from
 * inside it, its settings persist, and the controls fade when idle but never under keyboard
 * focus or an open overlay.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

afterEach(async () => {
  await page.viewport(DESKTOP.width, DESKTOP.height);
});

const dialog = () => page.getByRole('dialog', { name: 'Settings' });
const controls = () => document.querySelector('[data-idle]')?.getAttribute('data-idle');

async function openSettings() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Settings/ }).click();
  await expect.element(dialog()).toBeVisible();
}

describe('overlays', () => {
  it('on a phone, Settings is a bottom sheet across the full width', async () => {
    await page.viewport(PHONE.width, PHONE.height);
    await renderApp();
    await openSettings();
    // Its slide-in settles first.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const box = dialog().element().getBoundingClientRect();
    expect(box.width).toBeCloseTo(PHONE.width, 0);
    expect(box.bottom).toBeCloseTo(PHONE.height, 0);
    expect(box.top).toBeGreaterThan(0);
  });

  it('on a wide screen, Settings is a side panel with the view beside it', async () => {
    await page.viewport(DESKTOP.width, DESKTOP.height);
    await renderApp();
    await openSettings();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const box = dialog().element().getBoundingClientRect();
    expect(box.right).toBeCloseTo(DESKTOP.width, 0);
    expect(box.height).toBeCloseTo(DESKTOP.height, 0);
    expect(box.width).toBeLessThan(DESKTOP.width / 2);
    // The Listening view's own controls stay usable beside the panel.
    await page.getByRole('radio', { name: 'Relax' }).click();
    await expect.element(page.getByRole('radio', { name: 'Relax' })).toBeChecked();
  });

  it('back closes the overlay (the menu it came from too) and stays in AURA', async () => {
    await renderApp();
    const before = window.history.length;
    await openSettings();
    expect(window.location.hash).toBe('#settings');
    expect(window.history.length).toBe(before + 1);
    window.history.back();
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(window.location.hash).toBe('');
    await expect.element(page.getByRole('heading', { name: 'AURA' })).toBeVisible();
  });

  it('Close and Escape close it, returning focus to the Menu button', async () => {
    await renderApp();
    await openSettings();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Menu' })).toHaveFocus();
    await openSettings();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it('a swipe down on the sheet closes it; a short one does not', async () => {
    await page.viewport(PHONE.width, PHONE.height);
    await renderApp();
    await openSettings();
    const header = dialog().getByRole('heading', { name: 'Settings' }).element().parentElement;
    if (!header) throw new Error('No header.');
    const swipe = (distance: number, ms: number) => {
      const box = header.getBoundingClientRect();
      const fire = (type: string, y: number, time: number) =>
        header.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 3,
            clientX: box.left + 20,
            clientY: y,
            pointerType: 'touch',
            ...({ timeStamp: time } as object),
          }),
        );
      fire('pointerdown', box.top + 10, 0);
      fire('pointermove', box.top + 10 + distance / 2, ms / 2);
      fire('pointermove', box.top + 10 + distance, ms);
      fire('pointerup', box.top + 10 + distance, ms);
    };
    swipe(30, 400);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect.element(dialog()).toBeVisible();
    swipe(200, 400);
    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it('play and pause work from inside the overlay', async () => {
    const test = await renderApp();
    await openSettings();
    await dialog().getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await dialog().getByRole('button', { name: 'Pause' }).click();
    expect(test.engine()?.callsTo('stop')).toHaveLength(1);
  });

  it('settings changed there persist in the settings store', async () => {
    const test = await renderApp();
    await openSettings();
    const timer = page.getByRole('switch', { name: 'Show session timer' });
    await expect.element(timer).toBeChecked();
    await timer.click();
    await expect.element(timer).not.toBeChecked();
    await page.getByLabelText('Hide controls after').selectOptions('10');
    expect(test.services.settings.load()).toMatchObject({
      sessionTimerVisible: false,
      autoHideSeconds: 10,
    });
  });
});

describe('auto-hiding controls', () => {
  it('fade after the delay while playing, and return on a key press', async () => {
    const test = await renderApp({ settings: { autoHideSeconds: 3 } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    (document.activeElement as HTMLElement | null)?.blur();
    expect(controls()).toBe('visible');
    await until(() => controls() === 'fading', 4500);
    await until(() => controls() === 'hidden', 3000);
    await userEvent.keyboard('{Shift}');
    expect(controls()).toBe('visible');
  }, 15_000);

  it('stay while paused', async () => {
    await renderApp({ settings: { autoHideSeconds: 3 } });
    await new Promise((resolve) => setTimeout(resolve, 3600));
    expect(controls()).toBe('visible');
  }, 10_000);

  it('stay while keyboard focus is inside them', async () => {
    const test = await renderApp({ settings: { autoHideSeconds: 3 } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    (page.getByRole('button', { name: 'Menu' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement?.matches(':focus-visible')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 3600));
    expect(controls()).toBe('visible');
  }, 10_000);

  it('stay while an overlay is open', async () => {
    const test = await renderApp({ settings: { autoHideSeconds: 3 } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await openSettings();
    await new Promise((resolve) => setTimeout(resolve, 3600));
    expect(controls()).toBe('visible');
  }, 10_000);
});
