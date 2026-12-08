/**
 * Dragging a marker over a 2D pad, shared by the Nature blender and Coloured noise's Colour field:
 * the pointer is captured on press, the engine follows at most once a frame while it moves, and
 * the position is committed (told to the engine and remembered) on release. While held, the
 * marker shows where the finger is.
 */
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

export interface PadPosition {
  readonly x: number;
  readonly y: number;
}

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

interface PadDrag {
  readonly pad: RefObject<HTMLDivElement | null>;
  /** Where a pointer at this fraction of the pad's width and height puts the marker. */
  readonly toPosition: (across: number, down: number) => PadPosition;
  /** While dragging, once a frame at most. */
  readonly onMove: (position: PadPosition) => void;
  /** On release: tell the engine and remember it. */
  readonly onCommit: (position: PadPosition) => void;
  readonly enabled: boolean;
}

export function usePadDrag({ pad, toPosition, onMove, onCommit, enabled }: PadDrag) {
  /** The marker while the listener drags it; null otherwise (the caller's saved position). */
  const [held, setHeld] = useState<PadPosition | null>(null);
  const dragging = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  function fromPointer(event: PointerEvent): PadPosition | null {
    const box = pad.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    return toPosition(
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.height,
    );
  }

  function follow(position: PadPosition) {
    setHeld(position);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      onMove(position);
    });
  }

  return {
    held,
    handlers: {
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (event.button !== 0 || !enabled) return;
        dragging.current = event.pointerId;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Not an active pointer (synthetic input): moves over the pad still work.
        }
        // Focus for the keys, without scrolling the panel: the pad must not move under the finger.
        event.currentTarget.focus({ preventScroll: true });
        const position = fromPointer(event);
        if (position) follow(position);
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        if (dragging.current !== event.pointerId) return;
        const position = fromPointer(event);
        if (position) follow(position);
      },
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        if (dragging.current !== event.pointerId) return;
        dragging.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        if (frame.current !== null) cancelAnimationFrame(frame.current);
        frame.current = null;
        const position = fromPointer(event);
        if (position) onCommit(position);
        setHeld(null);
      },
    },
  };
}
