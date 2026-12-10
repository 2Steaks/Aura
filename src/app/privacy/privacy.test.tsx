/**
 * Privacy & data through the whole App (ticket 12): the screen says data stays on this device
 * and doesn't sync; the export holds every repository's data; a valid import previews and
 * applies only on confirmation; an invalid one is refused with nothing changed; delete-all
 * asks first and empties everything.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import type { TestServices } from '../testing/test-services.ts';

/** Downloads the page starts: caught before the browser saves them, read back as text. */
const caught: string[] = [];
async function catchDownload(event: MouseEvent) {
  const link = event.target;
  if (!(link instanceof HTMLAnchorElement) || !link.download) return;
  event.preventDefault();
  caught.push(await (await fetch(link.href)).text());
}
document.addEventListener('click', (event) => void catchDownload(event), true);
afterEach(() => {
  caught.length = 0;
});

async function withData(): Promise<TestServices> {
  const test = await renderApp({ settings: { mode: 'relax', volume: 0.6 } });
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
  const facade = await test.services.personalisation.open();
  await facade.recordFeedback('relax', 'brightness', 1);
  const snapshot = test.engine()?.getState();
  if (!snapshot) throw new Error('No engine.');
  await test.services.personalisation.addFavourite(snapshot, { name: 'Kept' });
  return test;
}

async function openPrivacy() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Privacy & data/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Privacy & data' });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

async function chooseFile(text: string) {
  const input = page.getByLabelText('Import from a file').element() as HTMLInputElement;
  const transfer = new DataTransfer();
  transfer.items.add(new File([text], 'aura.json', { type: 'application/json' }));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Privacy & data', () => {
  it('says plainly that data stays on this device and does not sync', async () => {
    await renderApp();
    const dialog = await openPrivacy();
    await expect.element(dialog).toMatchTextContent(/stays on this device/);
    await expect.element(dialog).toMatchTextContent(/does not sync between devices/);
  });

  it('shows the stored data in readable form', async () => {
    await withData();
    const dialog = await openPrivacy();
    await dialog.getByRole('button', { name: 'Show my data' }).click();
    const data = dialog.getByLabelText('Your stored data');
    await expect.element(data).toMatchTextContent(/"name": "Kept"/);
    await expect.element(data).toMatchTextContent(/"interfaceSettings"/);
  });

  it('export downloads a versioned file with every repository in it', async () => {
    await withData();
    const dialog = await openPrivacy();
    await dialog.getByRole('button', { name: 'Export my data' }).click();
    await until(() => caught.length === 1);
    const file = JSON.parse(caught[0] ?? '{}');
    expect(file.format).toBe('aura-personal-data');
    expect(file.schemaVersion).toBe(1);
    expect(file.events.some((event: { type: string }) => event.type === 'directional')).toBe(true);
    expect(file.sessions.length).toBeGreaterThan(0);
    expect(file.favourites[0].name).toBe('Kept');
    expect(file.settings.learning).toBe(true);
    expect(file.profile.relax.length).toBe(4);
    expect(file.interfaceSettings).toMatchObject({ mode: 'relax', volume: 0.6 });
  });

  it('a valid import previews first and applies only when confirmed', async () => {
    const source = await withData();
    const dialog = await openPrivacy();
    await dialog.getByRole('button', { name: 'Export my data' }).click();
    await until(() => caught.length === 1);
    const text = caught[0] ?? '';
    // Start over, then bring the file back.
    await source.services.personalisation.resetAll('relax');
    source.services.settings.save({ ...source.services.settings.load(), volume: 0.2 });
    await chooseFile(text);
    const confirm = dialog.getByRole('alertdialog', { name: 'Import this file?' });
    await expect.element(confirm).toMatchTextContent(/1 favourite,? /);
    // Nothing changed yet.
    expect(await source.services.personalisation.favourites()).toHaveLength(0);
    await confirm.getByRole('button', { name: 'Replace my data' }).click();
    await expect.element(dialog.getByRole('status')).toMatchTextContent(/imported/);
    expect((await source.services.personalisation.favourites())[0]?.name).toBe('Kept');
    expect(source.services.settings.load().volume).toBe(0.6);
  });

  it('cancelling the preview changes nothing', async () => {
    const test = await withData();
    const dialog = await openPrivacy();
    await dialog.getByRole('button', { name: 'Export my data' }).click();
    await until(() => caught.length === 1);
    await test.services.personalisation.resetAll('relax');
    await chooseFile(caught[0] ?? '');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(await test.services.personalisation.favourites()).toHaveLength(0);
  });

  it('an invalid file is refused calmly, with nothing changed', async () => {
    const test = await withData();
    const dialog = await openPrivacy();
    await chooseFile('{"format": "something-else"}');
    await expect.element(dialog.getByRole('status')).toMatchTextContent(/isn't AURA personal data/);
    await chooseFile('{"format": "aura-personal-data", "schemaVersion": 1, "events": [');
    await expect.element(dialog.getByRole('status')).toMatchTextContent(/damaged or incomplete/);
    expect(document.querySelector('[aria-label="Import this file?"]')).toBeNull();
    expect((await test.services.personalisation.favourites())[0]?.name).toBe('Kept');
  });

  it('delete all asks first, then empties every repository', async () => {
    const test = await withData();
    const dialog = await openPrivacy();
    await dialog.getByRole('button', { name: 'Delete all my data' }).click();
    const confirm = dialog.getByRole('alertdialog', { name: 'Delete everything?' });
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    expect(await test.services.personalisation.favourites()).toHaveLength(1);
    await dialog.getByRole('button', { name: 'Delete all my data' }).click();
    await dialog.getByRole('button', { name: 'Yes, delete everything' }).click();
    await expect.element(dialog.getByRole('status')).toMatchTextContent(/Everything was deleted/);
    expect(await test.services.personalisation.favourites()).toHaveLength(0);
    expect(await test.services.personalisation.history()).toHaveLength(0);
    expect((await test.services.personalisation.preference('relax')).brightness.lean).toBe(0);
    expect(test.services.settings.load()).toMatchObject({ volume: 0.8, mode: 'deep-focus' });
  });
});

describe('export on iPhone (local-first ticket 04)', () => {
  it('uses the share sheet with the file, and a cancelled share is just cancelled', async () => {
    const { download } = await import('./data.ts');
    const shared: File[] = [];
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean;
      share?: (data: { files: File[] }) => Promise<void>;
    };
    const original = { canShare: nav.canShare, share: nav.share };
    Object.assign(nav, {
      canShare: () => true,
      share: (data: { files: File[] }) => {
        shared.push(...data.files);
        return Promise.resolve();
      },
    });
    try {
      await download({ name: 'aura-personal-data-2026-11-29.json', text: '{"a":1}' }, 'ios');
      expect(shared).toHaveLength(1);
      expect(shared[0]?.name).toBe('aura-personal-data-2026-11-29.json');
      expect(await shared[0]?.text()).toBe('{"a":1}');
      expect(caught).toHaveLength(0);
      Object.assign(nav, {
        share: () => Promise.reject(new DOMException('cancelled', 'AbortError')),
      });
      await download({ name: 'x.json', text: '{}' }, 'ios');
      expect(caught).toHaveLength(0);
    } finally {
      Object.assign(nav, original);
    }
  });
});

describe('status and reset with a scope (local-first ticket 05)', () => {
  it('shows whether data is saved here and whether the browser keeps it', async () => {
    await renderApp();
    const dialog = await openPrivacy();
    const status = dialog.getByRole('definition').first();
    await expect.element(status).toHaveTextContent('Yes');
    await expect.element(dialog).toMatchTextContent(/Kept by the browser/);
  });

  it('where nothing can be saved, the status says so', async () => {
    await renderApp({ noSaving: true });
    const dialog = await openPrivacy();
    await expect.element(dialog).toMatchTextContent(/No: this browser isn’t allowing it/);
  });

  it('reset what was learned keeps history and favourites, offering an export first', async () => {
    const test = await withData();
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => test.services.personalisation.session.id() === null);
    const dialog = await openPrivacy();
    await dialog.getByRole('button', { name: 'Reset what AURA learned' }).click();
    const confirm = dialog.getByRole('alertdialog', { name: 'Reset what AURA learned?' });
    await confirm.getByRole('button', { name: 'Export first' }).click();
    await until(() => caught.length === 1);
    await confirm.getByRole('button', { name: 'Yes, reset' }).click();
    await expect.element(dialog.getByRole('status')).toMatchTextContent(/plays as designed/);
    expect((await test.services.personalisation.preference('relax')).brightness.lean).toBe(0);
    expect(await test.services.personalisation.favourites()).toHaveLength(1);
    expect(await test.services.personalisation.history()).toHaveLength(1);
    // Heard at once.
    expect(test.engine()?.getState().preferenceBias.lean.brightness).toBe(0);
  });

  it('asks the browser to keep the data once a session has been kept, not on first load', async () => {
    const test = await renderApp();
    let asked = 0;
    const original = test.services.storage.requestPersistence;
    Object.assign(test.services.storage, {
      requestPersistence: () => {
        asked += 1;
        return original();
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(asked).toBe(0);
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.session.id() !== null);
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => asked > 0);
  });
});
