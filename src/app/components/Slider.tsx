/**
 * A calm, large slider (ticket 03): value 0–1, shown as a fill without numbers, announced as a
 * percentage. Touch or mouse drag anywhere on the track, scroll wheel, and arrow, Page and
 * Home/End keys. While dragging, `onChange` is sent at most once per animation frame (the last
 * value always arrives); the engine does the smoothing.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import styles from './Slider.module.css';

interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** Words for the two ends, shown small under the track. */
  readonly ends?: readonly [string, string];
  /**
   * Show the value precisely beside the label (the advanced panel), as this formats it; it is
   * also what a screen reader hears. Without it the value is a fill only, read as a percentage.
   */
  readonly format?: (value: number) => string;
  /** Marked as changed from the design (the advanced panel). */
  readonly changed?: boolean;
  /** Label and value above the track rather than beside it (narrow panels). */
  readonly stacked?: boolean;
  /** The accessible name, when the visible label leans on its section ("Brightness"). */
  readonly name?: string;
}

const STEP = 0.05;
const PAGE = 0.2;
/** Wheel distance (pixels) for the whole travel. */
const WHEEL_TRAVEL = 1200;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const percent = (value: number) => `${Math.round(value * 100)}%`;

export function Slider({
  label,
  value,
  onChange,
  ends,
  format,
  changed = false,
  stacked = false,
  name,
}: SliderProps) {
  const track = useRef<HTMLDivElement>(null);
  /** The value while the listener holds the control; the given value otherwise. */
  const [held, setHeld] = useState<number | null>(null);
  const frame = useRef<number | null>(null);
  const queued = useRef<number | null>(null);
  const send = useRef(onChange);
  useEffect(() => {
    send.current = onChange;
  }, [onChange]);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const shown = held ?? value;

  function flush() {
    frame.current = null;
    if (queued.current === null) return;
    const next = queued.current;
    queued.current = null;
    send.current(next);
  }

  /** At most one send per frame. */
  function update(next: number) {
    const clamped = clamp(next);
    setHeld(clamped);
    queued.current = clamped;
    frame.current ??= requestAnimationFrame(flush);
  }

  /** Now (keys, release): no frame to wait for. */
  function commit(next: number) {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    queued.current = null;
    send.current(clamp(next));
  }

  function fromPointer(event: PointerEvent): number {
    const box = track.current?.getBoundingClientRect();
    if (!box || box.width === 0) return shown;
    return clamp((event.clientX - box.left) / box.width);
  }

  /** The pointer holding the control, if any. */
  const dragging = useRef<number | null>(null);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragging.current = event.pointerId;
    try {
      // Keep receiving moves when the finger leaves the track.
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Not an active pointer (synthetic input): moves over the track still work.
    }
    event.currentTarget.focus();
    update(fromPointer(event));
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current !== event.pointerId) return;
    update(fromPointer(event));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current !== event.pointerId) return;
    dragging.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    commit(fromPointer(event));
    setHeld(null);
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, number> = {
      ArrowRight: STEP,
      ArrowUp: STEP,
      ArrowLeft: -STEP,
      ArrowDown: -STEP,
      PageUp: PAGE,
      PageDown: -PAGE,
    };
    let next: number | null = null;
    if (event.key in steps) next = shown + (steps[event.key] ?? 0);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = 1;
    if (next === null) return;
    event.preventDefault();
    commit(next);
  }

  // A non-passive listener, so the page doesn't scroll while the wheel moves the control.
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    let wheelValue: number | null = null;
    let settle: ReturnType<typeof setTimeout> | null = null;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : -event.deltaY;
      wheelValue = clamp(
        (wheelValue ?? Number(element?.getAttribute('aria-valuenow')) / 100) + delta / WHEEL_TRAVEL,
      );
      update(wheelValue);
      if (settle) clearTimeout(settle);
      settle = setTimeout(() => {
        wheelValue = null;
        setHeld(null);
      }, 400);
    }
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      if (settle) clearTimeout(settle);
    };
    // `update` only touches refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={styles.field} data-stacked={stacked}>
      <span className={styles.label} aria-hidden="true">
        {label}
        {changed && <span className={styles.changed} title="Changed from the design" />}
        {format && <span className={styles.value}>{format(shown)}</span>}
      </span>
      <div
        ref={track}
        className={styles.track}
        role="slider"
        tabIndex={0}
        aria-label={name ?? label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(shown * 100)}
        aria-valuetext={format ? format(shown) : percent(shown)}
        aria-description={changed ? 'Changed from the design' : undefined}
        aria-orientation="horizontal"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <span className={styles.rail} aria-hidden="true">
          <span className={styles.fill} style={{ width: percent(shown) }} />
          <span className={styles.thumb} style={{ left: percent(shown) }} />
        </span>
      </div>
      {ends && (
        <span className={styles.ends} aria-hidden="true">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      )}
    </div>
  );
}
