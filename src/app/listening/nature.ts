/**
 * The Nature blender's app side (ADR 0021): the saved setting as the engine's blend, the words
 * and glyphs for each source, and how a blend is described to a screen reader.
 */
import {
  NATURE_SOURCES,
  natureWeights,
  type NatureBlend,
  type NatureSourceId,
} from '../../engine/index.ts';
import type { NatureSetting } from '../settings.ts';

export const NATURE_NAMES: Readonly<Record<NatureSourceId, string>> = {
  brook: 'Lake',
  leaves: 'Leaves',
  birds: 'Morning',
  bonfire: 'Fire',
  wind: 'Wind',
  rain: 'Rain',
  crickets: 'Night',
  thunder: 'Thunder',
  waves: 'Ocean',
};

/**
 * The glyph each cell draws. The ids stay tied to their recordings and synthesis, so the owner's
 * product words do not always name the sound the id was built for (Lake is the brook recording).
 */
export const NATURE_ICONS: Readonly<Record<NatureSourceId, string>> = {
  brook: 'lake',
  leaves: 'leaves',
  birds: 'sun',
  bonfire: 'bonfire',
  wind: 'wind',
  rain: 'rain',
  crickets: 'moon',
  thunder: 'thunder',
  waves: 'waves',
};

/** The saved setting as the engine takes it: null while off. */
export function natureBlend(setting: NatureSetting): NatureBlend | null {
  return setting.on ? { x: setting.x, y: setting.y, level: setting.level } : null;
}

/**
 * What the marker blends, loudest first, as heard: "Rain 70%, Wind 30%". Shares are of power,
 * which is what the ear compares, and sources not built yet are named as such.
 */
export function describeBlend(
  x: number,
  y: number,
  available: ReadonlySet<NatureSourceId>,
): string {
  const weights = natureWeights(x, y);
  const parts = NATURE_SOURCES.filter((id) => weights[id] ** 2 >= 0.05)
    .sort((a, b) => weights[b] - weights[a])
    .map((id) => {
      const share = `${Math.round(weights[id] ** 2 * 100)}%`;
      return `${NATURE_NAMES[id]} ${share}${available.has(id) ? '' : ' (not yet available)'}`;
    });
  return parts.join(', ');
}
