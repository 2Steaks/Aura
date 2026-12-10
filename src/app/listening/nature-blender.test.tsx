/**
 * The Nature blender through the whole App (ADR 0021), as the Nature Soundscape's one control
 * (ticket 05): no switch and no level; the saved blend plays as the Soundscape; dragging or
 * tapping the grid moves the marker, at most once a frame, landing exactly on a source at a
 * cell's centre; the arrow keys nudge it; sources not built yet are marked; and the marker is
 * remembered for next time. Music Soundscapes have no blender and play no nature.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { NatureBlend } from '../../engine/index.ts';
import { NATURE_SOURCES } from '../../engine/index.ts';
import { DEFAULT_UI_SETTINGS } from '../settings.ts';
import { describeBlend, NATURE_NAMES } from './nature.ts';
import type { FakeEngine } from '../testing/fake-engine.ts';
import { renderApp, until } from '../testing/render-app.tsx';

const NATURE_ON = { ...DEFAULT_UI_SETTINGS.nature, on: true };
const NATURE = { mode: 'relax' as const };

/** Relax's Nature Soundscape, playing, with Sound controls open. */
async function playing(settings = {}) {
  const test = await renderApp({ settings: { ...NATURE, ...settings } });
  await page
    .getByRole('list', { name: 'Relax Soundscapes' })
    .getByRole('button', { name: 'Nature' })
    .click();
  await until(() => test.engine()?.getState().preset === 'relax.nature');
  const engine = test.engine();
  if (!engine) throw new Error('No engine.');
  await page.getByRole('button', { name: 'Sound controls' }).click();
  return { test, engine };
}

const blends = (engine: FakeEngine) =>
  engine.callsTo('setNature').map(([blend]) => blend as NatureBlend | null);
const lastBlend = (engine: FakeEngine) => blends(engine).at(-1);

/** Press, move and release on the grid at fractions of its box, one move per frame. */
async function dragGrid(points: readonly (readonly [number, number])[]) {
  const pad = page.getByRole('group', { name: 'Nature blend' }).element() as HTMLElement;
  const box = pad.getBoundingClientRect();
  const fire = (type: string, [fx, fy]: readonly [number, number]) =>
    pad.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 9,
        button: 0,
        buttons: 1,
        clientX: box.left + box.width * fx,
        clientY: box.top + box.height * fy,
        pointerType: 'touch',
      }),
    );
  const [first, ...rest] = points;
  if (!first) return;
  fire('pointerdown', first);
  for (const point of rest) {
    fire('pointermove', point);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  fire('pointerup', points.at(-1) ?? first);
}

describe('the Nature blender', () => {
  it('is the Nature Soundscape’s one control: no switch, no level; it plays the saved blend', async () => {
    const { engine } = await playing();
    await expect.element(page.getByRole('group', { name: 'Nature blend' })).toBeVisible();
    expect(page.getByRole('switch', { name: 'Nature' }).query()).toBeNull();
    expect(page.getByRole('slider', { name: 'Nature level' }).query()).toBeNull();
    const { x, y, level } = DEFAULT_UI_SETTINGS.nature;
    expect(lastBlend(engine)).toEqual({ x, y, level });
    expect(engine.getState().nature.sounding).toEqual(['rain']);
  });

  it('a music Soundscape has no blender and plays no nature, even with an old overlay on', async () => {
    const test = await renderApp({ settings: { mode: 'relax', nature: NATURE_ON } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    expect(page.getByRole('group', { name: 'Nature blend' }).query()).toBeNull();
    expect(lastBlend(test.engine() as FakeEngine)).toBeNull();
  });

  it('a press in the middle of a cell lands exactly on its source', async () => {
    const { engine } = await playing({ nature: NATURE_ON });
    // The centre of the bottom right cell: waves.
    await dragGrid([[5 / 6, 5 / 6]]);
    expect(lastBlend(engine)).toMatchObject({ x: 1, y: 1 });
    expect(engine.getState().nature.weights.waves).toBeCloseTo(1, 12);
  });

  it('a drag sends the marker along at most once a frame, and saves where it ends', async () => {
    const { test, engine } = await playing({ nature: NATURE_ON });
    const before = blends(engine).length;
    const path = Array.from({ length: 20 }, (_, i) => [5 / 6 - (i / 19) * (2 / 6), 1 / 6] as const);
    await dragGrid(path);
    const sent = blends(engine).slice(before);
    expect(sent.length).toBeGreaterThan(3);
    expect(sent.length).toBeLessThanOrEqual(22);
    // From the morning birds to the leaves along the top row.
    const end = sent.at(-1);
    expect(end?.x).toBeCloseTo(0.5, 2);
    expect(end?.y).toBeCloseTo(0, 2);
    expect(test.services.settings.load().nature.x).toBeCloseTo(0.5, 2);
  });

  it('the arrow keys nudge the marker', async () => {
    const { engine } = await playing({ nature: { ...NATURE_ON, x: 0.5, y: 0.5 } });
    const grid = page.getByRole('group', { name: 'Nature blend' });
    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(lastBlend(engine)).toMatchObject({ x: 0.55, y: 0.5 });
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(lastBlend(engine)).toMatchObject({ x: 0.55, y: 0.75 });
  });

  it('names every source and describes the blend', async () => {
    await playing({ nature: { ...NATURE_ON, x: 1, y: 0.25 } });
    for (const name of Object.values(NATURE_NAMES)) {
      await expect.element(page.getByRole('button', { name, exact: true })).toBeInTheDocument();
    }
    await expect
      .element(page.getByRole('group', { name: 'Nature blend' }))
      .toHaveAccessibleDescription('Morning 50%, Rain 50%');
  });

  it('a source taken off the grid (one that failed its listening check) is named as such', () => {
    const withoutThunder = new Set(NATURE_SOURCES.filter((id) => id !== 'thunder'));
    expect(describeBlend(0.75, 1, withoutThunder)).toBe(
      'Thunder 50% (not yet available), Ocean 50%',
    );
  });

  it('a source activated without a pointer moves the marker onto it', async () => {
    const { engine } = await playing({ nature: NATURE_ON });
    (page.getByRole('button', { name: 'Wind', exact: true }).element() as HTMLElement).click();
    expect(lastBlend(engine)).toMatchObject({ x: 0.5, y: 0.5 });
  });

  it('opens next time as it was left', async () => {
    // Saved off (the old overlay's switch): the Nature Soundscape plays it all the same.
    const saved = { on: false, x: 0.75, y: 0.75, level: 0.4 };
    const { engine } = await playing({ nature: saved });
    expect(engine.getState().nature.blend).toEqual({ x: 0.75, y: 0.75, level: 0.4 });
  });
});
