/**
 * The Nature blender (ADR 0021): nine outdoor sounds on a 3×3 grid and one marker. Drag or tap
 * anywhere on the grid and the sources around the marker blend; the engine glides the blend,
 * so the UI only reports where the marker is. It is the Nature Soundscape's one control
 * (ticket 05): no switch and no level of its own, as volume sets how loud it is. Sources not
 * built yet keep their place, dimmed.
 *
 * Keyboard: the grid takes focus and the arrow keys move the marker (Shift for larger steps).
 * Screen readers: each cell is a button that moves the marker onto it, and the grid's
 * description says what the marker blends.
 */
import { useId, useRef, type KeyboardEvent } from 'react';
import { AVAILABLE_NATURE_SOURCES, NATURE_GRID } from '../../engine/index.ts';
import { NatureIcon } from '../components/icons.tsx';
import { clamp01, usePadDrag } from '../components/pad-drag.ts';
import { useServices, useUiSettings } from '../services.ts';
import type { NatureSetting } from '../settings.ts';
import { describeBlend, NATURE_ICONS, NATURE_NAMES, natureBlend } from './nature.ts';
import { rememberNature } from '../control-state.ts';
import styles from './NatureBlender.module.css';

const STEP = 0.05;
const BIG_STEP = 0.25;

export function NatureBlender() {
  const { audio, settings } = useServices();
  const saved = useUiSettings().nature;
  const pad = useRef<HTMLDivElement>(null);
  const descriptionId = useId();

  /** Tell the engine and remember it. */
  function apply(next: NatureSetting) {
    audio.setNature(natureBlend({ ...next, on: true }));
    rememberNature(settings, next);
  }

  const { held, handlers } = usePadDrag({
    pad,
    // The cell centres are 0, 0.5 and 1, so tapping the middle of a cell lands exactly on its
    // source, and the outer half-cells hold the edge source alone.
    toPosition: (across, down) => ({
      x: clamp01((across - 1 / 6) * 1.5),
      y: clamp01((down - 1 / 6) * 1.5),
    }),
    onMove: (at) => audio.setNature(natureBlend({ ...settings.load().nature, ...at, on: true })),
    onCommit: (at) => apply({ ...settings.load().nature, ...at }),
    enabled: true,
  });
  const position = held ?? { x: saved.x, y: saved.y };

  function onKeyDown(event: KeyboardEvent) {
    const step = event.shiftKey ? BIG_STEP : STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    apply({ ...saved, x: clamp01(saved.x + move[0]), y: clamp01(saved.y + move[1]) });
  }

  return (
    <section className={styles.nature} aria-label="Nature">
      <div
        ref={pad}
        className={styles.pad}
        role="group"
        aria-label="Nature blend"
        aria-describedby={descriptionId}
        tabIndex={0}
        onPointerDown={handlers.onPointerDown}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerUp}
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
                  available ? NATURE_NAMES[source] : `${NATURE_NAMES[source]}, not yet available`
                }
                // A pointer already moved the marker on press; this is for assistive tech.
                onClick={(event) => {
                  if (event.detail === 0) apply({ ...saved, x: c / 2, y: r / 2 });
                }}
              >
                <NatureIcon source={NATURE_ICONS[source]} className={styles.icon} />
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
    </section>
  );
}
