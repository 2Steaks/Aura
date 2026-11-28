/**
 * One overlay (ticket 05): a bottom sheet on compact screens, a side panel on wide ones; the
 * arrangement is CSS alone. It keeps a play/pause of its own, so sound can always be stopped,
 * closes with its Close button, Escape, back, or (compact) a swipe down on its top edge, and
 * returns focus to wherever it was opened from.
 */
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { CloseIcon } from '../components/icons.tsx';
import { PlayButton } from '../listening/PlayButton.tsx';
import { PlaybackContext, useOverlays } from './overlays.ts';
import styles from './Sheet.module.css';

/** Swiped this far down (px), or this fast (px/ms) over at least `FLICK_DISTANCE`, it closes. */
const DISMISS_DISTANCE = 120;
const DISMISS_SPEED = 0.6;
const FLICK_DISTANCE = 40;

interface SheetProps {
  readonly title: string;
  readonly children: ReactNode;
}

export function Sheet({ title, children }: SheetProps) {
  const { close } = useOverlays();
  const playback = useContext(PlaybackContext);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ y: number; time: number; pointer: number } | null>(null);

  // Focus moves into the sheet, and back to its opener when it closes.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    heading.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [close]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    // The grab area is the sheet's top edge; its buttons keep their own taps.
    if ((event.target as Element).closest('button')) return;
    start.current = { y: event.clientY, time: event.timeStamp, pointer: event.pointerId };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic input: moves over the grab area still work.
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (start.current?.pointer !== event.pointerId) return;
    setDrag(Math.max(0, event.clientY - start.current.y));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const from = start.current;
    if (from?.pointer !== event.pointerId) return;
    start.current = null;
    const distance = event.clientY - from.y;
    const speed = distance / Math.max(1, event.timeStamp - from.time);
    setDrag(0);
    if (distance > DISMISS_DISTANCE || (distance > FLICK_DISTANCE && speed > DISMISS_SPEED))
      close();
  }

  return (
    <div
      className={styles.scrim}
      // Compact: a tap on the dimmed view above the sheet closes it.
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        className={styles.sheet}
        role="dialog"
        aria-labelledby={headingId}
        data-dragging={drag > 0}
        style={drag > 0 ? { transform: `translateY(${drag}px)` } : undefined}
      >
        <div
          className={styles.header}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className={styles.grabber} aria-hidden="true" />
          <h2 id={headingId} ref={heading} tabIndex={-1} className={styles.title}>
            {title}
          </h2>
          <div className={styles.actions}>
            {playback && (
              <PlayButton
                size="small"
                sounding={playback.sounding}
                starting={playback.starting}
                onToggle={playback.toggle}
              />
            )}
            <button type="button" className={styles.close} aria-label="Close" onClick={close}>
              <CloseIcon />
            </button>
          </div>
        </div>
        <div className={styles.body}>{children}</div>
      </section>
    </div>
  );
}
