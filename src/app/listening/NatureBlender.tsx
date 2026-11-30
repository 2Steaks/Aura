/**
 * The Nature blender (ADR 0021): nine outdoor sounds on a 3×3 grid and one marker. Drag or tap
 * anywhere on the grid and the sources around the marker blend; the engine glides the blend,
 * so the UI only reports where the marker is. A switch turns nature on and off, and a slider
 * sets how loud it sits under the music. Sources not built yet keep their place, dimmed.
 *
 * Keyboard: the grid takes focus and the arrow keys move the marker (Shift for larger steps).
 * Screen readers: each cell is a button that moves the marker onto it, and the grid's
 * description says what the marker blends.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { AVAILABLE_NATURE_SOURCES, NATURE_GRID } from '../../engine/index.ts';
import { NatureIcon } from '../components/icons.tsx';
import { Slider } from '../components/Slider.tsx';
import { Switch } from '../components/Switch.tsx';
import { useServices, useUiSettings } from '../services.ts';
import type { NatureSetting } from '../settings.ts';
import { describeBlend, NATURE_NAMES, natureBlend } from './nature.ts';
import styles from './NatureBlender.module.css';

const STEP = 0.05;
const BIG_STEP = 0.25;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function NatureBlender() {
  const { audio, settings } = useServices();
  const saved = useUiSettings().nature;
  /** The marker while the listener drags it; the saved position otherwise. */
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null);
  const pad = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const descriptionId = useId();
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const position = held ?? { x: saved.x, y: saved.y };

  /** Tell the engine and remember it. */
  function apply(next: NatureSetting) {
    audio.setNature(natureBlend(next));
    settings.save({ ...settings.load(), nature: next });
  }

  /** While dragging: the engine follows at most once a frame; saved on release. */
  function follow(x: number, y: number) {
    setHeld({ x, y });
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      audio.setNature(natureBlend({ ...settings.load().nature, x, y }));
    });
  }

  /**
   * The pointer as a grid position: the cell centres are 0, 0.5 and 1, so tapping the middle of
   * a cell lands exactly on its source, and the outer half-cells hold the edge source alone.
   */
  function fromPointer(event: PointerEvent): { x: number; y: number } {
    const box = pad.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return position;
    const along = (offset: number, size: number) => clamp01((offset / size - 1 / 6) * 1.5);
    return {
      x: along(event.clientX - box.left, box.width),
      y: along(event.clientY - box.top, box.height),
    };
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !saved.on) return;
    dragging.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Not an active pointer (synthetic input): moves over the grid still work.
    }
    // Focus for the keys, without scrolling the panel: the grid must not move under the finger.
    event.currentTarget.focus({ preventScroll: true });
    const { x, y } = fromPointer(event);
    follow(x, y);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current !== event.pointerId) return;
    const { x, y } = fromPointer(event);
    follow(x, y);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current !== event.pointerId) return;
    dragging.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    apply({ ...settings.load().nature, ...fromPointer(event) });
    setHeld(null);
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = event.shiftKey ? BIG_STEP : STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move || !saved.on) return;
    event.preventDefault();
    apply({ ...saved, x: clamp01(saved.x + move[0]), y: clamp01(saved.y + move[1]) });
  }

  return (
    <section className={styles.nature} aria-label="Nature">
      <Switch label="Nature" checked={saved.on} onChange={(on) => apply({ ...saved, on })} />
      {saved.on && (
        <>
          <div
            ref={pad}
            className={styles.pad}
            role="group"
            aria-label="Nature blend"
            aria-describedby={descriptionId}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          >
            {NATURE_GRID.map((row, r) =>
              row.map((source, c) => {
                const available = AVAILABLE_NATURE_SOURCES.has(source);
                return (
                  <button
                    key={source}
                    type="button"
                    tabIndex={-1}
                    className={styles.cell}
                    data-available={available}
                    aria-label={
                      available
                        ? NATURE_NAMES[source]
                        : `${NATURE_NAMES[source]}, not yet available`
                    }
                    // A pointer already moved the marker on press; this is for assistive tech.
                    onClick={(event) => {
                      if (event.detail === 0) apply({ ...saved, x: c / 2, y: r / 2 });
                    }}
                  >
                    <NatureIcon source={source} className={styles.icon} />
                    <span className={styles.name}>{NATURE_NAMES[source]}</span>
                  </button>
                );
              }),
            )}
            <span
              className={styles.marker}
              aria-hidden="true"
              style={{
                left: `${(100 * (1 + 4 * position.x)) / 6}%`,
                top: `${(100 * (1 + 4 * position.y)) / 6}%`,
              }}
            />
          </div>
          <p id={descriptionId} className="visually-hidden">
            {describeBlend(position.x, position.y, AVAILABLE_NATURE_SOURCES)}
          </p>
          <Slider
            label="Level"
            name="Nature level"
            ends={['Faint', 'Present']}
            value={saved.level}
            onChange={(level) => apply({ ...settings.load().nature, level })}
          />
        </>
      )}
    </section>
  );
}
