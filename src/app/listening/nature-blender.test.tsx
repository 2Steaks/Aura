/**
 * The Nature blender through the whole App (ADR 0019): off by default; the switch sends the
 * saved blend, or null; dragging or tapping the grid moves the marker, at most once a frame,
 * landing exactly on a source at a cell's centre; the arrow keys nudge it; the level is its
 * own slider; sources not built yet are marked; and everything is remembered for next time.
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

async function playing(settings = {}) {
  const test = await renderApp({ settings });
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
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
  it('is off by default, and the engine is told so', async () => {
    const { engine } = await playing();
    await expect
      .element(page.getByRole('switch', { name: 'Nature' }))
      .toHaveAttribute('aria-checked', 'false');
    expect(page.getByRole('group', { name: 'Nature blend' }).query()).toBeNull();
    expect(engine.getState().nature.blend).toBeNull();
  });

  it('turns on at the remembered blend, and off again, remembered', async () => {
    const { test, engine } = await playing();
    await page.getByRole('switch', { name: 'Nature' }).click();
    expect(lastBlend(engine)).toEqual({ x: 1, y: 0, level: DEFAULT_UI_SETTINGS.nature.level });
    expect(engine.getState().nature.sounding).toEqual(['rain']);
    expect(test.services.settings.load().nature.on).toBe(true);
    await page.getByRole('switch', { name: 'Nature' }).click();
    expect(lastBlend(engine)).toBeNull();
    expect(test.services.settings.load().nature.on).toBe(false);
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
    // From rain to brook along the top row.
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
      .toHaveAccessibleDescription('Rain 50%, Thunder 50%');
  });

  it('a source taken off the grid (one that failed its listening check) is named as such', () => {
    const withoutThunder = new Set(NATURE_SOURCES.filter((id) => id !== 'thunder'));
    expect(describeBlend(1, 0.25, withoutThunder)).toBe(
      'Rain 50%, Thunder 50% (not yet available)',
    );
  });

  it('a source activated without a pointer moves the marker onto it', async () => {
    const { engine } = await playing({ nature: NATURE_ON });
    (page.getByRole('button', { name: 'Wind', exact: true }).element() as HTMLElement).click();
    expect(lastBlend(engine)).toMatchObject({ x: 0.5, y: 0.5 });
  });

  it('has its own level, kept apart from the volume', async () => {
    const { test, engine } = await playing({ nature: NATURE_ON });
    const level = page.getByRole('slider', { name: 'Nature level' });
    (level.element() as HTMLElement).focus();
    await userEvent.keyboard('{End}');
    expect(lastBlend(engine)).toMatchObject({ level: 1 });
    expect(test.services.settings.load().nature.level).toBe(1);
    expect(engine.callsTo('setVolume').every(([volume]) => volume !== 1)).toBe(true);
  });

  it('opens next time as it was left', async () => {
    const saved = { on: true, x: 0.75, y: 0.75, level: 0.4 };
    const { engine } = await playing({ nature: saved });
    expect(engine.getState().nature.blend).toEqual({ x: 0.75, y: 0.75, level: 0.4 });
  });
});
