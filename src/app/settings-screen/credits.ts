/**
 * Credits (ADR 0026): every recorded set whose licence asks for attribution (CC BY) is named here,
 * from its own `credit` in `recorded-sets.json`; sets AURA made from CC0 banks, or the owner's own
 * recordings, need none. The beat's hits and Evening come from CC0 banks (ADR 0022, ADR 0025),
 * named too as a courtesy.
 */
import {
  natureRecordings,
  RECORDED_SETS,
  type NatureRecordings,
} from '../../engine/asset-manifests.ts';
import { PRESETS, type ModePreset } from '../../engine/index.ts';

export const COURTESY_CREDITS: readonly string[] = [
  'Piano, marimba and world percussion: VCSL by Versilian Studios (CC0 1.0), through the music-production skill.',
];

/**
 * The credit lines the app shows: each CC BY set's, those of each piece a Soundscape plays (ADR
 * 0027: written by the import from its catalogue's licences) and of each recorded Nature source
 * (ADR 0029), then the courtesy ones.
 */
export function creditLines(
  sets = RECORDED_SETS,
  presets: readonly Pick<ModePreset, 'piece'>[] = PRESETS,
  nature: NatureRecordings = natureRecordings(),
): string[] {
  const required = Object.values(sets)
    .filter((set) => set.licence.startsWith('CC-BY'))
    .map((set) => set.credit ?? '');
  const fromPieces = presets.flatMap((preset) => preset.piece?.credits ?? []);
  const fromNature = Object.values(nature).flatMap((piece) => piece.credits ?? []);
  return [...new Set([...required, ...fromPieces, ...fromNature, ...COURTESY_CREDITS])].filter(
    (line) => line.length > 0,
  );
}
