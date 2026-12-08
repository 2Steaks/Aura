/**
 * The Nature blender's app side (ADR 0021): the saved setting as the engine's blend, the words
 * for each source, and how a blend is described to a screen reader.
 */
import {
  NATURE_SOURCES,
  natureWeights,
  type NatureBlend,
  type NatureSourceId,
} from '../../engine/index.ts';
import type { NatureSetting } from '../settings.ts';

export const NATURE_NAMES: Readonly<Record<NatureSourceId, string>> = {
  birds: 'Birds',
  brook: 'Brook',
  rain: 'Rain',
  // The id stays `leaves`; since 2026-12-08 the cell is a windy forest, recorded (ADR 0029).
  leaves: 'Windy forest',
  wind: 'Wind',
  thunder: 'Thunder',
  bonfire: 'Bonfire',
  crickets: 'Crickets',
  waves: 'Waves',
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
