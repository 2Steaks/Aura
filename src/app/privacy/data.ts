/**
 * Data management for the Privacy & data screen (ticket 12): one place that reads, exports,
 * checks, imports and deletes everything AURA keeps on this device, which is the personal data
 * (personalisation's store: signals, sessions, favourites, learning settings) and the interface
 * settings. The personal data keeps its own versioned file format; the interface settings ride
 * along in it as `interfaceSettings`, checked and applied separately.
 */
import type { ImportCheck } from '../../personalisation/index.ts';
import type { AppServices } from '../services.ts';
import { DEFAULT_UI_SETTINGS, readSettings, type UiSettings } from '../settings.ts';

export interface ExportFile {
  readonly name: string;
  readonly text: string;
}

/** Everything, as one readable, versioned JSON file. */
export async function exportAll({ personalisation, settings }: AppServices): Promise<ExportFile> {
  const { name, text } = await personalisation.exportData();
  const document = JSON.parse(text) as Record<string, unknown>;
  return {
    name,
    text: JSON.stringify({ ...document, interfaceSettings: settings.load() }, null, 2),
  };
}

export type FullCheck = ImportCheck & { readonly interfaceSettings?: UiSettings };

/** Check a file without changing anything; the interface settings, if any, made safe. */
export async function checkAll({ personalisation }: AppServices, text: string): Promise<FullCheck> {
  const check = await personalisation.checkImport(text);
  if (!check.ok) return check;
  const raw = (JSON.parse(text) as { interfaceSettings?: unknown }).interfaceSettings;
  return raw === undefined ? check : { ...check, interfaceSettings: readSettings(raw) };
}

/** Replace everything with the file's, after the listener confirmed. */
export async function importAll(services: AppServices, text: string): Promise<FullCheck> {
  const check = await checkAll(services, text);
  if (!check.ok) return check;
  const result = await services.personalisation.importData(text);
  if (!result.ok) return result;
  if (check.interfaceSettings) services.settings.save(check.interfaceSettings);
  return check;
}

/** Delete everything AURA keeps; the sound plays as designed from now. */
export async function deleteAll({ audio, personalisation, settings }: AppServices): Promise<void> {
  const mode = audio.getState().engine?.mode ?? settings.load().mode;
  const bias = await personalisation.resetAll(mode);
  settings.save(DEFAULT_UI_SETTINGS);
  if (audio.getState().engine) audio.setPreferenceBias(bias);
}

/** Hand a file to the browser to save (nothing leaves the device). */
export function download({ name, text }: ExportFile): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
