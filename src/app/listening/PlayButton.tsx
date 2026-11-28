import { PauseIcon, PlayIcon } from '../components/icons.tsx';
import styles from './PlayButton.module.css';

interface PlayButtonProps {
  /** Sound is playing (or starting): the button pauses. */
  readonly sounding: boolean;
  readonly starting: boolean;
  readonly onToggle: () => void;
  /** `small` in an overlay's header; the Listening view's own is large. */
  readonly size?: 'large' | 'small';
}

/** The one play/pause control. Its name says what a tap will do. */
export function PlayButton({ sounding, starting, onToggle, size = 'large' }: PlayButtonProps) {
  return (
    <button
      type="button"
      className={styles.play}
      data-sounding={sounding}
      data-starting={starting}
      data-size={size}
      aria-label={sounding ? 'Pause' : 'Play'}
      onClick={onToggle}
    >
      <span className={styles.ring} aria-hidden="true" />
      {sounding ? <PauseIcon className={styles.icon} /> : <PlayIcon className={styles.icon} />}
    </button>
  );
}
