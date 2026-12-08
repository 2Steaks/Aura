/**
 * Coloured noise's Colour field (soundscape-library ticket 03): drag the noise icon across a 2D field
 * to choose which noise frequencies play. Across, dark to bright: every band moves down or up.
 * Down, light to deep: how much of the low band is in. The engine glides both and holds the
 * level, so the UI only reports where the marker is (at most once a frame while dragging).
 *
 * Keyboard and screen readers: the field's two axes are two sliders, Colour and Depth, focused
 * in turn; the field shows the focus while either has it.
 */
import { useRef } from 'react';
import { SoundscapeIcon } from '../components/icons.tsx';
import { clamp01, usePadDrag, type PadPosition } from '../components/pad-drag.ts';
import { Slider } from '../components/Slider.tsx';
import styles from './ColourField.module.css';

interface ColourFieldProps {
  /** Across, 0–1 (the Colour value). */
  readonly x: number;
  /** Down, 0–1: 0 light (top), 1 deep (bottom). */
  readonly y: number;
  /** While dragging: the engine only. */
  readonly onMove: (position: PadPosition) => void;
  /** Settled (released, or a key): the engine, and remembered. */
  readonly onChange: (position: PadPosition) => void;
}

export function ColourField({ x, y, onMove, onChange }: ColourFieldProps) {
  const pad = useRef<HTMLDivElement>(null);
  const { held, handlers } = usePadDrag({
    pad,
    toPosition: (across, down) => ({ x: clamp01(across), y: clamp01(down) }),
    onMove,
    onCommit: onChange,
    enabled: true,
  });
  const at = held ?? { x, y };
  return (
    <section className={styles.field} aria-label="Colour">
      <p className={styles.label} aria-hidden="true">
        Colour
      </p>
      <div
        ref={pad}
        className={styles.pad}
        data-testid="colour-field"
        aria-hidden="true"
        onPointerDown={handlers.onPointerDown}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerUp}
      >
        <span className={`${styles.end} ${styles.top}`}>Light</span>
        <span className={`${styles.end} ${styles.bottom}`}>Deep</span>
        <span className={`${styles.end} ${styles.left}`}>Dark</span>
        <span className={`${styles.end} ${styles.right}`}>Bright</span>
        <span className={styles.marker} style={{ left: `${100 * at.x}%`, top: `${100 * at.y}%` }}>
          <SoundscapeIcon icon="noise" className={styles.icon} />
        </span>
      </div>
      <div className="visually-hidden">
        <Slider
          label="Colour"
          ends={['Dark', 'Bright']}
          value={x}
          onChange={(value) => onChange({ x: value, y })}
        />
        <Slider
          label="Depth"
          ends={['Light', 'Deep']}
          value={y}
          onChange={(value) => onChange({ x, y: value })}
        />
      </div>
    </section>
  );
}
