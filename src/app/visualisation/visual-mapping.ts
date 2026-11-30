/**
 * The visual mapping (ticket 04): pure functions from what the engine is doing to what the
 * visualisation draws. No DOM, no time of its own: the renderer passes the time step in.
 *
 * Drivers, all slow by design:
 * - the Mode picks the palette and the motion profile (Sleep slowest and dimmest);
 * - the macros as heard (`appliedMacros`, including the personal lean): movement speeds and
 *   roughens the flow, intensity brightens and thickens it, space spreads it;
 * - the slow modulation: the brightness walk shifts the glow, the swell walk breathes;
 * - Layer activity thickens the field; a Sleep wind-down dims it;
 * - the output level, already smoothed over seconds by the caller, lifts brightness a little.
 * Nothing is driven per frame by the spectrum.
 */
import type { EngineSnapshot, ModeId } from '../../engine/index.ts';

export type Rgb = readonly [number, number, number];

export interface Palette {
  /** The darkest field colour. */
  readonly deep: Rgb;
  /** The body of the flowing forms. */
  readonly body: Rgb;
  /** The soft glow where forms are densest. */
  readonly glow: Rgb;
  /** The Mode's accent, used sparingly in the brightest folds. */
  readonly accent: Rgb;
}

export interface VisualParams {
  readonly palette: Palette;
  /** How fast the field flows, 0–1. */
  readonly flowSpeed: number;
  /** How folded and broken-up the forms are, 0–1. */
  readonly turbulence: number;
  /** How much of the field is filled with form, 0–1. */
  readonly density: number;
  /** Overall light, 0–1. */
  readonly brightness: number;
  /** How widely the forms spread across the screen, 0–1. */
  readonly spread: number;
  /** Breathing cycles per second (a slow swell of light), 0.01–0.12. */
  readonly breathingRate: number;
  /** How much the breathing moves the light, 0–0.3. */
  readonly breathingDepth: number;
  /** Hue drift of the glow towards the accent, 0–1. */
  readonly glowShift: number;
}

export interface VisualInput {
  readonly snapshot: EngineSnapshot | null;
  /** The Mode shown (before the first start the snapshot is null). */
  readonly mode: ModeId;
  /** The output level, 0–1, smoothed over seconds (`levelFromDbfs` then `smoothToward`). */
  readonly level: number;
  readonly reducedMotion: boolean;
}

/** Bounds every output stays within, whatever the input. */
export const VISUAL_BOUNDS = {
  flowSpeed: { min: 0, max: 1 },
  turbulence: { min: 0, max: 1 },
  density: { min: 0, max: 1 },
  brightness: { min: 0, max: 1 },
  spread: { min: 0, max: 1 },
  breathingRate: { min: 0.01, max: 0.12 },
  breathingDepth: { min: 0, max: 0.3 },
  glowShift: { min: 0, max: 1 },
} as const;

type Scalar = keyof typeof VISUAL_BOUNDS;
export const SCALARS = Object.keys(VISUAL_BOUNDS) as Scalar[];

interface ModeProfile {
  readonly palette: Palette;
  readonly flowSpeed: number;
  readonly turbulence: number;
  readonly density: number;
  readonly brightness: number;
  readonly spread: number;
  readonly breathingRate: number;
}

/** Each Mode's look: the palette and its resting motion, matched to its sound's character. */
export const MODE_PROFILES: Readonly<Record<ModeId, ModeProfile>> = {
  'deep-focus': {
    palette: {
      deep: [6, 10, 26],
      body: [22, 44, 92],
      glow: [58, 112, 168],
      accent: [127, 198, 230],
    },
    flowSpeed: 0.3,
    turbulence: 0.28,
    density: 0.5,
    brightness: 0.55,
    spread: 0.5,
    breathingRate: 0.05,
  },
  relax: {
    palette: {
      deep: [12, 9, 28],
      body: [62, 42, 98],
      glow: [132, 96, 160],
      accent: [199, 169, 220],
    },
    flowSpeed: 0.24,
    turbulence: 0.36,
    density: 0.55,
    brightness: 0.55,
    spread: 0.65,
    breathingRate: 0.04,
  },
  sleep: {
    palette: { deep: [4, 5, 16], body: [20, 22, 58], glow: [52, 56, 112], accent: [143, 151, 204] },
    flowSpeed: 0.12,
    turbulence: 0.16,
    density: 0.4,
    brightness: 0.3,
    spread: 0.4,
    breathingRate: 0.025,
  },
  // Deep Focus's blues, warmed towards teal, and quicker: a little more going on.
  adhd: {
    palette: {
      deep: [5, 14, 24],
      body: [18, 60, 84],
      glow: [48, 140, 150],
      accent: [120, 214, 206],
    },
    flowSpeed: 0.4,
    turbulence: 0.36,
    density: 0.58,
    brightness: 0.6,
    spread: 0.55,
    breathingRate: 0.07,
  },
};

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** Output level in dBFS to 0–1: −60 dBFS and below is 0, −12 dBFS and above is 1. */
export function levelFromDbfs(dbfs: number): number {
  return Number.isFinite(dbfs) ? clamp((dbfs + 60) / 48, 0, 1) : 0;
}

/** Paused: the field keeps a little life, slower and dimmer. */
const PAUSED = { speed: 0.3, brightness: 0.55, density: 0.75 };
/** Reduced motion: nearly still, no breathing; light and colour may still shift slowly. */
const REDUCED_MOTION_SPEED = 0.02;

/** The visual parameters a snapshot asks for now, before smoothing. */
export function visualTarget({ snapshot, mode, level, reducedMotion }: VisualInput): VisualParams {
  const profile = MODE_PROFILES[snapshot?.mode ?? mode];
  const macros = snapshot?.appliedMacros;
  const movement = clamp(macros?.movement ?? 0.5, 0, 1);
  const intensity = clamp(macros?.intensity ?? 0.5, 0, 1);
  const space = clamp(macros?.space ?? 0.5, 0, 1);
  const texture = clamp(macros?.texture ?? 0.5, 0, 1);
  const playing = snapshot?.playing ?? false;
  const activities = snapshot ? Object.values(snapshot.activity) : [];
  const activity =
    activities.length > 0 ? activities.reduce((sum, each) => sum + each, 0) / activities.length : 0;
  const windDown = clamp(snapshot?.windDown ?? 0, 0, 1);
  // The brightness walk moves within about ±0.3 brightness units; the swell within ±6 dB.
  const walk = clamp((snapshot?.movement.brightness ?? 0) / 0.3, -1, 1);
  const swell = clamp(Math.abs(snapshot?.movement.swellDb ?? 0) / 6, 0, 1);

  let flowSpeed = profile.flowSpeed * (0.45 + 1.1 * movement);
  let turbulence = profile.turbulence * (0.6 + 0.5 * movement + 0.4 * (texture - 0.5));
  let density =
    profile.density * (0.7 + 0.4 * intensity) * (0.75 + 0.25 * (playing ? activity : 0.6));
  let brightness =
    profile.brightness * (0.75 + 0.35 * intensity + 0.25 * (level - 0.5)) * (1 - 0.65 * windDown);
  const spread = profile.spread * (0.7 + 0.6 * space);
  let breathingRate = profile.breathingRate * (0.7 + 0.6 * movement);
  let breathingDepth = 0.08 + 0.12 * swell;
  const glowShift = 0.5 + 0.5 * walk;

  if (!playing) {
    flowSpeed *= PAUSED.speed;
    brightness *= PAUSED.brightness;
    density *= PAUSED.density;
    breathingDepth *= 0.5;
  }
  if (reducedMotion) {
    flowSpeed = Math.min(flowSpeed, REDUCED_MOTION_SPEED);
    turbulence = Math.min(turbulence, profile.turbulence);
    breathingRate = VISUAL_BOUNDS.breathingRate.min;
    breathingDepth = 0;
  }

  return bound({
    palette: profile.palette,
    flowSpeed,
    turbulence,
    density,
    brightness,
    spread,
    breathingRate,
    breathingDepth,
    glowShift,
  });
}

function bound(params: VisualParams): VisualParams {
  const result: Record<string, unknown> = { ...params };
  for (const key of SCALARS) {
    const { min, max } = VISUAL_BOUNDS[key];
    result[key] = clamp(params[key], min, max);
  }
  return result as unknown as VisualParams;
}

/** Seconds for the visuals to move most (63%) of the way to a new target. */
export const VISUAL_SMOOTHING_SECONDS = 2.5;

const mixRgb = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

/**
 * One smoothing step: an exponential approach over `seconds`, so however fast the input
 * changes (a Mode switch, a jump to pause), the visuals move slowly and never cut.
 */
export function smoothToward(
  current: VisualParams,
  target: VisualParams,
  seconds: number,
  timeConstant = VISUAL_SMOOTHING_SECONDS,
): VisualParams {
  const amount = 1 - Math.exp(-Math.max(0, seconds) / timeConstant);
  const result: Record<string, unknown> = {};
  for (const key of SCALARS) result[key] = current[key] + (target[key] - current[key]) * amount;
  const palette: Palette = {
    deep: mixRgb(current.palette.deep, target.palette.deep, amount),
    body: mixRgb(current.palette.body, target.palette.body, amount),
    glow: mixRgb(current.palette.glow, target.palette.glow, amount),
    accent: mixRgb(current.palette.accent, target.palette.accent, amount),
  };
  return { ...(result as unknown as VisualParams), palette };
}

/** A smoothed scalar (the output level envelope). */
export function smoothValue(
  current: number,
  target: number,
  seconds: number,
  timeConstant: number,
) {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, seconds) / timeConstant));
}
