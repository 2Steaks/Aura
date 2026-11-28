/**
 * Intensity, texture, movement and volume through the whole App (ticket 03): every input sends
 * values through the facade (macros for the sound, volume on its own), at most once a frame
 * while dragging, announced as percentages, and remembered per Mode.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { FakeEngine } from '../testing/fake-engine.ts';
import { renderApp, until } from '../testing/render-app.tsx';

async function openControls() {
  await page.getByRole('button', { name: 'Sound controls' }).click();
}

async function playing(): Promise<FakeEngine> {
  const test = await renderApp();
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
  const engine = test.engine();
  if (!engine) throw new Error('No engine.');
  return engine;
}

const values = (engine: FakeEngine, macro: string) =>
  engine
    .callsTo('setMacro')
    .filter(([id]) => id === macro)
    .map(([, value]) => value as number);

/** Drag a slider's thumb from `from` to `to` (fractions of the track) in `steps` moves. */
async function drag(name: string, from: number, to: number, steps = 20) {
  const slider = page.getByRole('slider', { name }).element() as HTMLElement;
  const box = slider.getBoundingClientRect();
  const y = box.top + box.height / 2;
  const x = (fraction: number) => box.left + box.width * fraction;
  const fire = (type: string, fraction: number) =>
    slider.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 7,
        button: 0,
        buttons: 1,
        clientX: x(fraction),
        clientY: y,
        pointerType: 'touch',
      }),
    );
  fire('pointerdown', from);
  for (let i = 1; i <= steps; i++) {
    fire('pointermove', from + ((to - from) * i) / steps);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  fire('pointerup', to);
}

describe('sound controls', () => {
  it('open from the dock, each a labelled slider announcing a percentage', async () => {
    await renderApp();
    const toggle = page.getByRole('button', { name: 'Sound controls' });
    await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
    await openControls();
    await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Intensity', 'Texture', 'Movement', 'Volume']) {
      await expect.element(page.getByRole('slider', { name })).toBeVisible();
    }
    // The designed sound: every macro at its centre.
    await expect
      .element(page.getByRole('slider', { name: 'Intensity' }))
      .toHaveAttribute('aria-valuetext', '50%');
  });

  it('dragging intensity sends rising values to the engine, at most one a frame', async () => {
    const engine = await playing();
    await openControls();
    const before = values(engine, 'intensity').length;
    await drag('Intensity', 0.1, 0.9);
    const sent = values(engine, 'intensity').slice(before);
    expect(sent.length).toBeGreaterThan(3);
    // Never more than the frames the drag took (20 moves, plus the release).
    expect(sent.length).toBeLessThanOrEqual(22);
    for (let i = 1; i < sent.length; i++) expect(sent[i]).toBeGreaterThanOrEqual(sent[i - 1] ?? 0);
    expect(sent.at(-1)).toBeCloseTo(0.9, 2);
    expect(engine.getState().macros.intensity).toBeCloseTo(0.9, 2);
    await expect
      .element(page.getByRole('slider', { name: 'Intensity' }))
      .toHaveAttribute('aria-valuetext', '90%');
  });

  it('keys step the value: arrows, Page Up/Down, Home and End', async () => {
    const engine = await playing();
    await openControls();
    (page.getByRole('slider', { name: 'Movement' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(engine.getState().macros.movement).toBeCloseTo(0.55, 5);
    await userEvent.keyboard('{PageDown}');
    expect(engine.getState().macros.movement).toBeCloseTo(0.35, 5);
    await userEvent.keyboard('{Home}');
    expect(engine.getState().macros.movement).toBe(0);
    await userEvent.keyboard('{End}');
    expect(engine.getState().macros.movement).toBe(1);
    // Space on a slider is the slider's, not play/pause.
    await userEvent.keyboard(' ');
    expect(engine.getState().playing).toBe(true);
  });

  it('the scroll wheel moves a control', async () => {
    const engine = await playing();
    await openControls();
    const slider = page.getByRole('slider', { name: 'Texture' }).element();
    slider.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -240, bubbles: true, cancelable: true }),
    );
    await until(() => engine.getState().macros.texture > 0.5);
    expect(engine.getState().macros.texture).toBeCloseTo(0.7, 2);
  });

  it('volume is its own control: it never touches intensity', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await openControls();
    (page.getByRole('slider', { name: 'Volume' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{PageDown}');
    const engine = test.engine();
    expect(engine?.getState().volume).toBeCloseTo(0.6, 5);
    expect(engine?.callsTo('setMacro').filter(([id]) => id === 'intensity')).toHaveLength(1);
    expect(test.services.settings.load().volume).toBeCloseTo(0.6, 5);
  });

  it('values set in Relax are restored after Deep Focus and back', async () => {
    const test = await renderApp({ settings: { mode: 'relax' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await openControls();
    (page.getByRole('slider', { name: 'Intensity' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{End}');
    expect(test.engine()?.getState().macros.intensity).toBe(1);

    await page.getByRole('radio', { name: 'Deep Focus' }).click();
    expect(test.engine()?.getState().macros.intensity).toBe(0.5);
    await expect
      .element(page.getByRole('slider', { name: 'Intensity' }))
      .toHaveAttribute('aria-valuetext', '50%');

    await page.getByRole('radio', { name: 'Relax' }).click();
    expect(test.engine()?.getState().macros.intensity).toBe(1);
    await expect
      .element(page.getByRole('slider', { name: 'Intensity' }))
      .toHaveAttribute('aria-valuetext', '100%');
  });

  it('remembered values and volume reach the engine before its first start', async () => {
    const test = await renderApp({
      settings: { mode: 'sleep', macros: { sleep: { movement: 0.2 } }, volume: 0.4 },
    });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().macros.movement).toBe(0.2);
    expect(test.engine()?.getState().volume).toBe(0.4);
  });

  it('every slider is at least 44 px tall to touch', async () => {
    await renderApp();
    await openControls();
    for (const slider of page.getByRole('slider').elements()) {
      expect(slider.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
  });
});
