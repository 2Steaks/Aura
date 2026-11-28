/**
 * The Listening view through the whole App (handoff 5, ticket 01): play and pause go through
 * the engine facade, what is shown comes from the engine's snapshot, and anything standing
 * between the listener and sound reads as a calm message.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

describe('Listening view', () => {
  it('opens on the wordmark, the Mode and a Play control', async () => {
    await renderApp();
    await expect.element(page.getByRole('heading', { name: 'AURA' })).toBeVisible();
    const playing = page.getByRole('region', { name: 'Now playing' });
    await expect.element(playing).toMatchTextContent(/Deep Focus/);
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
  });

  it('tapping play starts the engine; tapping again stops it, the name following', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.callsTo('start')).toHaveLength(1);
    await expect.element(page.getByRole('button', { name: 'Pause' })).toBeVisible();

    await page.getByRole('button', { name: 'Pause' }).click();
    expect(test.engine()?.callsTo('stop')).toHaveLength(1);
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
  });

  it('shows the Mode and Scene from the engine snapshot', async () => {
    const test = await renderApp({ settings: { mode: 'relax' } });
    const playing = page.getByRole('region', { name: 'Now playing' });
    await expect.element(playing).toMatchTextContent(/Relax/);
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    // The last-chosen Mode reached the engine before it started.
    expect(test.engine()?.getState().mode).toBe('relax');
    const scene = test.engine()?.getState().scene;
    expect(scene).not.toBeNull();
    expect(scene?.name).toBeTruthy();
    await expect.element(playing).toMatchTextContent(new RegExp(scene?.name ?? 'missing'));
  });

  it('opens a listening session when sound starts and ends it when stopped', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    const { personalisation } = test.services;
    await until(() => personalisation.sessionId() !== null);
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => personalisation.sessionId() === null);
    const [session] = await personalisation.history();
    expect(session?.mode).toBe('deep-focus');
    expect(session?.endReason).toBe('user-stop');
  });

  it('a browser without Web Audio gets a calm message, not an error', async () => {
    await renderApp({ noWebAudio: true });
    await page.getByRole('button', { name: 'Play' }).click();
    await expect
      .element(page.getByRole('status'))
      .toMatchTextContent(/This browser can't play AURA's sound\./);
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
  });

  it('sound held back by the browser asks for another tap', async () => {
    await renderApp({ blocked: true });
    await page.getByRole('button', { name: 'Play' }).click();
    await expect
      .element(page.getByRole('status'))
      .toMatchTextContent(/Tap play again to let it through/);
  });

  it('an engine that fails to start says what to do', async () => {
    await renderApp({ failPrepare: true });
    await page.getByRole('button', { name: 'Play' }).click();
    await expect.element(page.getByRole('status')).toMatchTextContent(/Reload AURA and try again/);
  });

  it('the system pausing the sound offers Play to carry on, and Play resumes', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    test.context.state = 'interrupted';
    await expect.element(page.getByRole('status')).toMatchTextContent(/Tap play to carry on/);
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
    test.context.state = 'running';
    await page.getByRole('button', { name: 'Play' }).click();
    await expect.element(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.element(page.getByRole('status')).toHaveTextContent('');
  });
});
