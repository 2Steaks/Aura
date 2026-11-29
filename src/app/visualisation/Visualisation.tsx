/**
 * The visualisation (ticket 04): a full-bleed canvas behind the Listening view, drawing from the
 * engine's snapshot through the visual mapping. Built so it can never cost sound quality:
 * - frames are capped (30 a second, 20 in Sleep, 15 while paused, 10 with reduced motion) and
 *   rendering stops
 *   while the page is hidden;
 * - the drawing buffer is a fraction of the screen's pixels (soft forms need no more), and
 *   shrinks further if frames start arriving late;
 * - it reads the host's cached snapshot (refreshed four times a second) and the output meter
 *   ten times a second, smoothed over seconds: nothing per-frame from the audio.
 * It is decoration for sighted listeners only: hidden from assistive technology, never
 * focusable, and it ignores the pointer.
 */
import { useEffect, useRef } from 'react';
import type { ModeId } from '../../engine/index.ts';
import { useServices } from '../services.ts';
import type { VisualisationSetting } from '../settings.ts';
import { createCanvasRenderer, createWebGlRenderer } from './renderers.ts';
import {
  levelFromDbfs,
  smoothToward,
  smoothValue,
  visualTarget,
  type VisualParams,
} from './visual-mapping.ts';
import styles from './Visualisation.module.css';

const FRAME_CAP = { normal: 30, sleep: 20, paused: 15, reducedMotion: 10 } as const;
/** The drawing buffer's share of the screen's CSS pixels, and its limits. */
const RESOLUTION = { start: 0.5, min: 0.2, max: 0.5, maxPixels: 640 * 640 } as const;
const LEVEL_READ_MS = 100;
/** The output-level envelope's time constant: slow, a sense of presence, not a meter. */
const LEVEL_SMOOTHING_SECONDS = 1.5;
/** Frames this late, on average, for this long, lower the resolution. */
const LATE_FACTOR = 1.5;
const LATE_WINDOW_FRAMES = 45;

interface VisualisationProps {
  readonly mode: ModeId;
  readonly setting: VisualisationSetting;
  readonly reducedMotion: boolean;
}

export function Visualisation({ mode, setting, reducedMotion }: VisualisationProps) {
  const { audio } = useServices();
  const layer = useRef<HTMLDivElement>(null);
  // The loop reads these through a ref so it never restarts on a re-render.
  const live = useRef({ mode, reducedMotion });
  useEffect(() => {
    live.current = { mode, reducedMotion };
  }, [mode, reducedMotion]);

  useEffect(() => {
    const host = layer.current;
    if (!host || setting === 'off') return;
    // A canvas of its own per run: a disposed WebGL context can't be revived on the same one.
    const element = document.createElement('canvas');
    element.className = styles.canvas ?? '';
    element.setAttribute('aria-hidden', 'true');
    element.tabIndex = -1;
    const renderer = createWebGlRenderer(element) ?? createCanvasRenderer(element);
    if (!renderer) return;
    host.append(element);
    // For tests and diagnostics: which renderer is drawing.
    host.dataset.renderer = renderer.kind;

    let params: VisualParams | null = null;
    let level = 0;
    let lastLevelRead = -Infinity;
    let flow = Math.random() * 100;
    let breath = 0;
    let scale: number = RESOLUTION.start;
    let last = performance.now();
    let lastDrawn = -Infinity;
    let late = 0;
    let frames = 0;
    let request: number | null = null;

    function cap(): number {
      const { mode: shown, reducedMotion: reduced } = live.current;
      if (reduced) return FRAME_CAP.reducedMotion;
      // Paused, the field barely moves: half the frames do.
      if (!audio.getState().engine?.playing) return FRAME_CAP.paused;
      return shown === 'sleep' ? FRAME_CAP.sleep : FRAME_CAP.normal;
    }

    function resize(): { width: number; height: number } {
      const box = element?.getBoundingClientRect();
      const cssWidth = Math.max(1, box?.width ?? 1);
      const cssHeight = Math.max(1, box?.height ?? 1);
      let width = Math.round(cssWidth * scale);
      let height = Math.round(cssHeight * scale);
      const over = Math.sqrt((width * height) / RESOLUTION.maxPixels);
      if (over > 1) {
        width = Math.round(width / over);
        height = Math.round(height / over);
      }
      if (element && (element.width !== width || element.height !== height)) {
        element.width = width;
        element.height = height;
      }
      return { width, height };
    }

    function frame(now: number) {
      request = requestAnimationFrame(frame);
      const interval = 1000 / cap();
      // A small tolerance, so a 60 Hz display reliably lands on every second frame at 30.
      if (now - lastDrawn < interval - 4) return;
      const seconds = Math.min(0.25, (now - last) / 1000);
      // Late frames: the device is struggling, so draw fewer pixels.
      if (lastDrawn > 0) {
        late += now - lastDrawn > interval * LATE_FACTOR ? 1 : 0;
        frames += 1;
        if (frames >= LATE_WINDOW_FRAMES) {
          if (late > frames / 2) scale = Math.max(RESOLUTION.min, scale * 0.8);
          late = 0;
          frames = 0;
        }
      }
      last = now;
      lastDrawn = now;

      if (now - lastLevelRead >= LEVEL_READ_MS) {
        lastLevelRead = now;
        const reading = audio.outputLevel();
        const target = reading ? levelFromDbfs(reading.rmsDbfs) : 0;
        level = smoothValue(level, target, LEVEL_READ_MS / 1000, LEVEL_SMOOTHING_SECONDS);
      }
      const target = visualTarget({
        snapshot: audio.getState().engine,
        mode: live.current.mode,
        level,
        reducedMotion: live.current.reducedMotion,
      });
      params = params ? smoothToward(params, target, seconds) : target;
      flow += params.flowSpeed * seconds * 0.12;
      breath += params.breathingRate * seconds * 2 * Math.PI;
      const { width, height } = resize();
      renderer?.draw({ params, flow, breath }, width, height);
    }

    function start() {
      if (request !== null || document.hidden) return;
      last = performance.now();
      request = requestAnimationFrame(frame);
    }
    function stop() {
      if (request !== null) cancelAnimationFrame(request);
      request = null;
    }
    function onVisibility() {
      if (document.hidden) stop();
      else start();
    }
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.dispose();
      element.remove();
      delete host.dataset.renderer;
    };
  }, [audio, setting]);

  if (setting === 'off') return null;
  return (
    <div
      ref={layer}
      className={styles.layer}
      data-setting={setting}
      data-reduced-motion={reducedMotion}
      data-testid="visualisation"
      aria-hidden="true"
    />
  );
}
