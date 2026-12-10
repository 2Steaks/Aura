/**
 * Data management for the Privacy & data screen (ticket 12): one place that reads, exports,
 * checks, imports and deletes everything AURA keeps on this device, which is the personal data
 * (personalisation's store: signals, sessions, favourites, learning settings) and the interface
 * settings. The personal data keeps its own versioned file format; the interface settings ride
 * along in it as `interfaceSettings`, checked and applied separately.
 */
import type { ImportCheck } from '../../personalisation/index.ts';
import { detectPlatform, type Platform } from '../settings-screen/background.ts';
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
export async function checkAll(
  { personalisation, catalogue }: AppServices,
  text: string,
): Promise<FullCheck> {
  const check = await personalisation.checkImport(text);
  if (!check.ok) return check;
  const raw = (JSON.parse(text) as { interfaceSettings?: unknown }).interfaceSettings;
  return raw === undefined ? check : { ...check, interfaceSettings: readSettings(raw, catalogue) };
}

/** Replace everything with the file's, after the listener confirmed. */
export async function importAll(services: AppServices, text: string): Promise<FullCheck> {
  const check = await checkAll(services, text);
  if (!check.ok) return check;
  // Personal data and the interface's settings land in one Local Store transaction; only after
  // it succeeds does the settings repository adopt them (no second write).
  const result = await services.personalisation.importData(text, check.interfaceSettings);
  if (!result.ok) return result;
  if (check.interfaceSettings) services.settings.adopt(check.interfaceSettings);
  return check;
}

/** Delete everything AURA keeps; the sound plays as designed from now. */
export async function deleteAll({ audio, personalisation, settings }: AppServices): Promise<void> {
  const mode = audio.getState().engine?.mode ?? settings.load().mode;
  // Settings back to the defaults first, so their write lands before the store is emptied:
  // afterwards nothing at all is kept, the defaults included.
  settings.save(DEFAULT_UI_SETTINGS);
  const bias = await personalisation.resetAll(mode);
  if (audio.getState().engine) audio.setPreferenceBias(bias);
}

/** Forget what was learned, keeping history, favourites and settings; heard at once. */
export async function resetLearned({
  audio,
  personalisation,
  settings,
}: AppServices): Promise<void> {
  const mode = audio.getState().engine?.mode ?? settings.load().mode;
  const bias = await personalisation.resetProfile(mode);
  if (audio.getState().engine) audio.setPreferenceBias(bias);
}

interface ShareNavigator {
  canShare?(data: { files: File[] }): boolean;
  share?(data: { files: File[]; title: string }): Promise<void>;
}

/**
 * Hand a file to the listener to keep (nothing leaves the device unless they send it on). On
 * iPhone and iPad, where a download is hard to find, the share sheet (Save to Files, AirDrop);
 * elsewhere an ordinary download. A share the listener cancels is simply cancelled.
 */
export async function download(
  { name, text }: ExportFile,
  platform: Platform = detectPlatform(),
): Promise<void> {
  const share = navigator as ShareNavigator;
  if (platform === 'ios' && share.share && share.canShare) {
    const file = new File([text], name, { type: 'application/json' });
    if (share.canShare({ files: [file] })) {
      try {
        await share.share({ files: [file], title: 'AURA data' });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        // Sharing failed for another reason: fall back to a download.
      }
    }
  }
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
