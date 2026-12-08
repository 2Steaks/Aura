/**
 * A aura-studio piece's layers on screen (ADR 0027): a Soundscape with a piece shows one
 * slider per layer it can play, named as the recipe or manifest names it; moving one sets that
 * layer and remembers it for the piece; a remembered level comes back when the piece plays.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { EngineHost } from '../engine-host.ts';
import { createMemorySettings } from '../settings.ts';
import { renderApp, until } from '../testing/render-app.tsx';
import { applyRememberedPieceLayers } from './remembered-controls.ts';

const layer = (id: string, label: string, level = 1, unsupported: string | null = null) => ({
  id,
  label,
  role: 'texture',
  level,
  muted: false,
  segments: 0,
  unsupported,
});
const PIECE = {
  id: 'woodland',
  position: 1200,
  hasBank: true,
  decodedBytes: 0,
  peakDecodedBytes: 0,
  layers: [
    layer('bed-forest-air', 'Forest after rain'),
    layer('texture-canopy-wind', 'Canopy wind', 0.5),
    layer('event-robin', 'Robin', 1, 'event layers (manifest-player ticket 10)'),
  ],
};

describe('a piece’s layers', () => {
  it('shows a slider per playable layer and sets and remembers what the listener moves', async () => {
    const test = await renderApp({ settings: { mode: 'relax' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    expect(page.getByRole('group', { name: 'Layers' }).query()).toBeNull();

    const engine = test.engine();
    if (!engine) throw new Error('no engine');
    engine.push({ piece: PIECE });
    const group = page.getByRole('group', { name: 'Layers' });
    await expect.element(group).toBeVisible();
    const names = group
      .getByRole('slider')
      .elements()
      .map((each) => each.getAttribute('aria-label'));
    expect(names).toEqual(['Forest after rain', 'Canopy wind']);

    (group.getByRole('slider', { name: 'Canopy wind' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    const [args] = engine.callsTo('setPieceLayer').slice(-1);
    expect(args?.[0]).toBe('texture-canopy-wind');
    expect((args?.[1] as { level: number }).level).toBeCloseTo(0.55, 5);
    expect(
      test.services.settings.load().pieceLayers['woodland']?.['texture-canopy-wind'],
    ).toBeCloseTo(0.55, 5);
  });

  it('brings a remembered level back when the piece plays', () => {
    const settings = createMemorySettings({ pieceLayers: { woodland: { 'bed-forest-air': 0.3 } } });
    const set: unknown[][] = [];
    const audio = {
      getState: () => ({ engine: { piece: PIECE } }),
      setPieceLayer: (...args: unknown[]) => set.push(args),
    } as unknown as EngineHost;
    applyRememberedPieceLayers(audio, settings);
    expect(set).toEqual([['bed-forest-air', { level: 0.3 }]]);
  });
});
