/**
 * The manifest player's scheduling decisions, pure (architecture review): what each segment
 * fades with, where the layer's gain ramps land, and an event's level, playback rate, fade,
 * low-pass, pan and motion. The player keeps buffer assembly and node construction; every
 * audible choice it makes on top of `ManifestDecisions` is made here, so it can be asserted
 * without an audio graph.
 */
import type { PieceEvent } from './timeline.ts';
import type { ManifestDecisions } from './plan.ts';
import type { FadeIn, FadeOut } from './curves.ts';

/** Gain curves are scheduled as ramps between points this far apart. */
export const AUTOMATION_STEP_SECONDS = 0.25;

/** One point on a layer's gain curve: context time, the piece time it belongs to, its dB. */
export interface GainPoint {
  readonly contextTime: number;
  readonly pieceTime: number;
  readonly db: number;
}

/** Which side of the run a piece time sits on: context time and piece time move together. */
export interface RunOrigin {
  readonly context: number;
  readonly piece: number;
}

/**
 * The gain ramps after `after`, one per step, while the next point is at most `until`. The
 * caller anchors the value at `after` itself, as the player does when it starts a run or takes
 * over mid-way.
 */
export function gainRampPoints(
  decisions: Pick<ManifestDecisions, 'layerGainDb'>,
  layerId: string,
  origin: RunOrigin,
  after: number,
  until: number,
  driftPoints?: Map<number, number>,
  step: number = AUTOMATION_STEP_SECONDS,
): GainPoint[] {
  const points: GainPoint[] = [];
  let at = after;
  while (at < until) {
    at += step;
    const pieceTime = origin.piece + (at - origin.context);
    points.push({
      contextTime: at,
      pieceTime,
      db: decisions.layerGainDb(layerId, pieceTime, driftPoints),
    });
  }
  return points;
}

/** The fades a segment's slices use: none at the run's first, squared where a take continues. */
export function segmentFades(
  decisions: Pick<ManifestDecisions, 'sequentialContiguous'>,
  layerId: string,
  segment: number,
): { readonly in: FadeIn; readonly out: FadeOut } {
  return {
    in:
      segment === 0
        ? 'none'
        : decisions.sequentialContiguous(layerId, segment)
          ? 'squared'
          : 'equal-power',
    out: decisions.sequentialContiguous(layerId, segment + 1) ? 'squared' : 'equal-power',
  };
}

/** What an event's placement needs besides its decoded phrases. */
export interface EventPlan {
  /** Piece time, seconds. */
  readonly onset: number;
  /** The event's gain plus the layer's curve at its onset, less the curve's base, dB. */
  readonly gainDb: number;
  /** One playback rate: pitch with the stretch removed inside the tolerance. */
  readonly rate: number;
  readonly fadeInSeconds: number;
  readonly lowpassHz: number | null;
  readonly azimuthDeg: number;
  /** Degrees per second of movement; 0 holds still. */
  readonly speedDegPerS: number;
}

/** What the event planner reads of its layer: its id, and its own fade-in when it declares one. */
export interface EventTiming {
  readonly id: string;
  readonly timing?: { readonly fade_in_s?: number };
}

export function eventPlan(
  decisions: Pick<ManifestDecisions, 'automation' | 'gainDb'>,
  layer: EventTiming,
  event: PieceEvent,
): EventPlan {
  const automation = decisions.automation.get(layer.id)?.gain_db;
  const curve = decisions.gainDb(layer.id, event.onset_s) - (automation?.base ?? 0);
  return {
    onset: event.onset_s,
    gainDb: event.gain_db + curve,
    rate: event.pitch_ratio * (Math.abs(event.stretch - 1) > 1e-3 ? 1 / event.stretch : 1),
    fadeInSeconds: layer.timing?.fade_in_s ?? 0,
    lowpassHz: event.lowpass_hz,
    azimuthDeg: event.azimuth_deg,
    speedDegPerS: event.speed_deg_per_s,
  };
}

/** Equal-power pan gains for an azimuth, and how far behind the listener it is (0–1). */
export function eventPan(azimuthDeg: number): {
  readonly left: number;
  readonly right: number;
  readonly p: number;
  readonly rear: number;
} {
  const p = Math.sin((azimuthDeg * Math.PI) / 180);
  const th = ((p + 1) * Math.PI) / 4;
  return {
    left: Math.cos(th),
    right: Math.sin(th),
    p,
    rear: Math.max(0, (Math.abs(((((azimuthDeg + 180) % 360) + 360) % 360) - 180) - 90) / 90),
  };
}

/** The far ear's delay for a pan: distance across the head at the speed of sound. */
export function eventDelaySeconds(pan: number, sampleRate: number): number {
  const frames = Math.round(Math.abs(pan) * 0.00063 * sampleRate);
  return frames / sampleRate;
}

/** A moving source's azimuth at `t` seconds into the event, wrapped to −180…180. */
export function movingAzimuth(azimuthDeg: number, speedDegPerS: number, t: number): number {
  return ((((azimuthDeg + speedDegPerS * t + 180) % 360) + 360) % 360) - 180;
}
