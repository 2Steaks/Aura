/**
 * The whole-file export and import (architecture review): personal data and the interface's
 * settings are checked together and land in one Local Store transaction, so a failed import
 * changes neither. The Privacy screen drives the same functions.
 */
import { describe, expect, it } from 'vitest';
import { createTestServices } from '../testing/test-services.ts';
import { exportAll, importAll } from './data.ts';

async function withData() {
  const test = createTestServices({ settings: { volume: 0.4 } });
  const facade = await test.services.personalisation.open();
  await facade.recordFeedback('relax', 'brightness', 1);
  await test.store.putPreferences(test.services.settings.load());
  const file = await exportAll(test.services);
  return { test, file, document: JSON.parse(file.text) as Record<string, unknown> };
}

describe('the whole-file export', () => {
  it('imports personal data and interface settings together', async () => {
    const { test, document } = await withData();
    const changed = {
      ...document,
      interfaceSettings: { ...(document.interfaceSettings as object), volume: 0.9 },
    };
    const result = await importAll(test.services, JSON.stringify(changed));
    expect(result.ok).toBe(true);
    expect(test.services.settings.load().volume).toBe(0.9);
    expect((await test.store.preferences()) as { volume: number }).toMatchObject({ volume: 0.9 });
  });

  it('changes neither when the personal data cannot be written', async () => {
    const { test, document } = await withData();
    const events = document.events as unknown[];
    const changed = {
      ...document,
      events: [events[0], events[0]],
      interfaceSettings: { ...(document.interfaceSettings as object), volume: 0.9 },
    };
    const result = await importAll(test.services, JSON.stringify(changed));
    expect(result.ok).toBe(false);
    expect(test.services.settings.load().volume).toBe(0.4);
    expect((await test.store.preferences()) as { volume: number }).toMatchObject({ volume: 0.4 });
    expect(await test.services.personalisation.favourites()).toEqual([]);
  });
});
