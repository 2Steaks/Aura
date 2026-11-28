/**
 * Session history (ticket 06): past sessions, newest first, each with when, the Mode and
 * Soundscape, how long, and your rating. Resume plays its Soundscape again (evolving afresh);
 * a session can be rated later, or deleted along with everything learned from it.
 */
import { useCallback, useEffect, useState } from 'react';
import { FLAGSHIP_PRESETS } from '../../engine/index.ts';
import type { SessionSummary } from '../../personalisation/index.ts';
import { MODE_COPY } from '../copy.ts';
import { duration, when } from '../format.ts';
import { Sheet } from '../overlays/Sheet.tsx';
import { useServices } from '../services.ts';
import styles from './HistorySheet.module.css';

const ENDINGS: Readonly<Record<string, string>> = {
  'user-stop': 'stopped',
  'sleep-timer': 'sleep timer',
  interruption: 'interrupted',
  unexpected: 'app closed',
};

function soundscapeName(session: SessionSummary): string {
  const preset = FLAGSHIP_PRESETS.find((each) => each.id === session.preset);
  const mode = MODE_COPY[session.mode].name;
  return preset && preset.name !== mode ? preset.name : MODE_COPY[session.mode].tagline;
}

interface HistorySheetProps {
  /** Resume a session's Soundscape (the Listening view's own selection logic). */
  readonly onResume: (session: SessionSummary) => void;
}

export function HistorySheet({ onResume }: HistorySheetProps) {
  const { personalisation } = useServices();
  const [sessions, setSessions] = useState<readonly SessionSummary[] | null>(null);
  const refresh = useCallback(
    () => void personalisation.history().then(setSessions),
    [personalisation],
  );
  useEffect(refresh, [refresh]);

  const finished = sessions?.filter((each) => each.durationMs !== null) ?? [];

  return (
    <Sheet title="History">
      {sessions === null ? null : finished.length === 0 ? (
        <p className={styles.empty}>
          Nothing here yet. Each time you listen, the session is kept here, on this device only.
        </p>
      ) : (
        <ul className={styles.list}>
          {finished.map((session) => {
            const name = `${MODE_COPY[session.mode].name}, ${when(session.startedAt)}`;
            return (
              <li key={session.id} className={styles.session} aria-label={name}>
                <div className={styles.summary}>
                  <p className={styles.title}>
                    <span className={styles.mode} data-mode={session.mode}>
                      {MODE_COPY[session.mode].name}
                    </span>{' '}
                    · {soundscapeName(session)}
                  </p>
                  <p className={styles.meta}>
                    {when(session.startedAt)} · {duration(session.durationMs ?? 0)}
                    {session.endReason ? ` · ${ENDINGS[session.endReason] ?? ''}` : ''}
                  </p>
                </div>
                <div className={styles.actions}>
                  <button type="button" className={styles.action} onClick={() => onResume(session)}>
                    Resume
                  </button>
                  {session.fingerprint && (
                    <>
                      <button
                        type="button"
                        className={styles.action}
                        aria-pressed={session.rating === true}
                        onClick={() =>
                          void personalisation.rateSession(session.id, true).then(refresh)
                        }
                      >
                        Liked
                      </button>
                      <button
                        type="button"
                        className={styles.action}
                        aria-pressed={session.rating === false}
                        onClick={() =>
                          void personalisation.rateSession(session.id, false).then(refresh)
                        }
                      >
                        Not for me
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={styles.delete}
                    onClick={() => void personalisation.deleteSession(session.id).then(refresh)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.note}>
        Deleting a session also removes what AURA learned from it. History stays on this device.
      </p>
    </Sheet>
  );
}
