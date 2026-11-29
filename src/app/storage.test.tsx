/**
 * The interface on the Local Store (handoff 6, local-first tickets 01–02): a preference changed
 * in the app survives a reload; settings from earlier versions' localStorage are carried over
 * once; where nothing can be saved, a calm notice says so and listening works; a failed save
 * is reported calmly and never stops the sound.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
  createIndexedDbStore,
  StorageError,
  type PersonalisationStore,
} from '../personalisation/index.ts';
import { SETTINGS_KEY } from './settings.ts';
import { createStorageService, createStoreSettings } from './storage.ts';
import { renderApp, until } from './testing/render-app.tsx';

let stores: PersonalisationStore[] = [];
let names: string[] = [];

afterEach(async () => {
  for (const store of stores) store.close();
  for (const name of names) indexedDB.deleteDatabase(name);
  stores = [];
  names = [];
  window.localStorage.removeItem(SETTINGS_KEY);
});

async function open(name: string) {
  const store = await createIndexedDbStore(name);
  stores.push(store);
  return store;
}

describe('preferences on the Local Store', () => {
  it('a preference changed survives a reload', async () => {
    const name = `aura-prefs-${Date.now()}`;
    names.push(name);
    const first = await open(name);
    const settings = await createStoreSettings(first, createStorageService(first), null);
    settings.save({ ...settings.load(), volume: 0.35, mode: 'sleep' });
    await until(async () => (await first.preferences()) !== undefined, 2000);
    first.close();
    // A reload: a new connection, new repository.
    const second = await open(name);
    const reloaded = await createStoreSettings(second, createStorageService(second), null);
    expect(reloaded.load()).toMatchObject({ volume: 0.35, mode: 'sleep' });
  });

  it('carries settings over from an earlier version’s localStorage, once', async () => {
    const name = `aura-prefs-legacy-${Date.now()}`;
    names.push(name);
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ volume: 0.5, mode: 'relax' }));
    const store = await open(name);
    const settings = await createStoreSettings(store, createStorageService(store));
    expect(settings.load()).toMatchObject({ volume: 0.5, mode: 'relax' });
    expect(await store.preferences()).toMatchObject({ volume: 0.5, mode: 'relax' });
    expect(window.localStorage.getItem(SETTINGS_KEY)).toBeNull();
  });

  it('a failed save is reported, and the setting still holds for this visit', async () => {
    const name = `aura-prefs-fail-${Date.now()}`;
    names.push(name);
    const store = await open(name);
    const failing: PersonalisationStore = {
      ...store,
      putPreferences: () => Promise.reject(new StorageError('quota', 'full')),
    };
    const storage = createStorageService(failing);
    const settings = await createStoreSettings(failing, storage, null);
    settings.save({ ...settings.load(), volume: 0.1 });
    expect(settings.load().volume).toBe(0.1);
    await until(() => storage.problem() !== null);
    expect(storage.problem()?.kind).toBe('quota');
  });
});

describe('storage notices in the app', () => {
  it('where nothing can be saved, a calm notice says so, and play still works', async () => {
    const test = await renderApp({ noSaving: true });
    const notice = page.getByText(/isn’t letting AURA save anything here/);
    await expect.element(notice).toBeVisible();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expect.element(notice).not.toBeInTheDocument();
  });

  it('no notice where saving works', async () => {
    await renderApp();
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.body.textContent).not.toContain('isn’t letting AURA save');
  });

  it('a storage problem shows calmly and never stops the sound', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    test.services.storage.report(new StorageError('quota', 'full'));
    await expect.element(page.getByText(/out of space for AURA/)).toBeVisible();
    expect(test.engine()?.getState().playing).toBe(true);
    await userEvent.click(page.getByRole('button', { name: 'Dismiss' }));
    await expect.element(page.getByText(/out of space for AURA/)).not.toBeInTheDocument();
  });
});
