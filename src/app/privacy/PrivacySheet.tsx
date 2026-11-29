/**
 * Privacy & data (ticket 12): what AURA keeps, where and why, in plain words; your data to
 * read, export, import (checked and previewed, applied only when you confirm) and delete.
 * Nothing here talks to a server: there isn't one.
 */
import { useCallback, useEffect, useId, useState, type ChangeEvent } from 'react';
import type { StoreStatus } from '../../personalisation/index.ts';
import { when } from '../format.ts';
import { detectPlatform } from '../settings-screen/background.ts';
import { Sheet } from '../overlays/Sheet.tsx';
import { useServices } from '../services.ts';
import {
  checkAll,
  deleteAll,
  download,
  exportAll,
  importAll,
  resetLearned,
  type ExportFile,
  type FullCheck,
} from './data.ts';
import styles from './PrivacySheet.module.css';

const megabytes = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} kB`
    : bytes < 1e9
      ? `${(bytes / 1e6).toFixed(1)} MB`
      : `${(bytes / 1e9).toFixed(1)} GB`;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Pending = { readonly text: string; readonly check: Extract<FullCheck, { ok: true }> };

export function PrivacySheet() {
  const services = useServices();
  const fileId = useId();
  const [shown, setShown] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const [confirming, setConfirming] = useState<'learned' | 'all' | null>(null);
  const [status, setStatus] = useState<StoreStatus | null>(null);
  /**
   * The export, ready before it's asked for: the iOS share sheet only opens straight from a tap,
   * so the tap mustn't wait on the store first.
   */
  const [prepared, setPrepared] = useState<ExportFile | null>(null);
  const prepare = useCallback(() => {
    void exportAll(services).then(setPrepared);
    void services.storage.status().then(setStatus);
  }, [services]);
  useEffect(prepare, [prepare]);

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setPending(null);
    setMessage(null);
    if (!file) return;
    const text = await file.text();
    const check = await checkAll(services, text);
    if (check.ok) setPending({ text, check });
    else setMessage({ text: check.error, problem: true });
  }

  async function applyImport() {
    if (!pending) return;
    const result = await importAll(services, pending.text);
    setPending(null);
    setShown(null);
    prepare();
    setMessage(
      result.ok
        ? { text: 'Your data was imported. It replaced what was here before.', problem: false }
        : { text: result.error, problem: true },
    );
  }

  return (
    <Sheet title="Privacy & data">
      <section className={styles.section} aria-label="What AURA keeps">
        <p className={styles.lead}>Everything AURA keeps stays on this device.</p>
        <p className={styles.text}>
          There are no accounts and no servers, and nothing is sent anywhere. AURA keeps the
          feedback you give, your listening sessions, your favourites and what it has learned from
          them, so it can shape the sound the way you like it. It also keeps how you've set the app
          up, such as your sound controls and settings.
        </p>
        <p className={styles.text}>
          <strong>Your data does not sync between devices.</strong> Each browser on each device has
          its own. To move it, export it here and import the file on the other device. Clearing this
          site's data in your browser deletes it.
        </p>
        {detectPlatform() === 'ios' && (
          <p className={styles.text}>
            On iPhone and iPad, Safari may clear data for web apps that aren’t on the Home Screen
            and haven’t been used for a while. Adding AURA to your Home Screen and exporting now and
            then keeps it safe.
          </p>
        )}
        {status && (
          <dl className={styles.status} aria-label="Storage status">
            <dt>Saved on this device</dt>
            <dd>
              {status.implementation === 'memory' ? 'No: this browser isn’t allowing it' : 'Yes'}
            </dd>
            {status.usage && (
              <>
                <dt>Space used</dt>
                <dd>
                  {megabytes(status.usage.used)} of {megabytes(status.usage.quota)} available
                </dd>
              </>
            )}
            <dt>Kept by the browser</dt>
            <dd>
              {status.persisted === true
                ? 'Yes, it won’t be cleared to free space'
                : status.persisted === false
                  ? 'Not guaranteed: it may be cleared if space runs low'
                  : 'This browser doesn’t say'}
            </dd>
          </dl>
        )}
      </section>

      <section className={styles.section} aria-label="Your data">
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.action}
            aria-expanded={shown !== null}
            onClick={() =>
              shown === null
                ? void exportAll(services).then((file) => setShown(file.text))
                : setShown(null)
            }
          >
            {shown === null ? 'Show my data' : 'Hide my data'}
          </button>
          <button
            type="button"
            className={styles.action}
            onClick={() =>
              void (prepared
                ? download(prepared)
                : exportAll(services).then((file) => download(file)))
            }
          >
            Export my data
          </button>
          <input
            id={fileId}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            aria-label="Import from a file"
            onChange={(event) => void chooseFile(event)}
          />
          <label htmlFor={fileId} className={styles.action}>
            Import from a file
          </label>
        </div>
        {shown !== null && (
          <pre className={styles.data} tabIndex={0} aria-label="Your stored data">
            {shown}
          </pre>
        )}
      </section>

      <div role="status" aria-live="polite">
        {message && (
          <p className={message.problem ? styles.problem : styles.text}>{message.text}</p>
        )}
      </div>

      {pending && (
        <section className={styles.confirm} role="alertdialog" aria-label="Import this file?">
          <p className={styles.lead}>Import this file?</p>
          <p className={styles.text}>
            Exported {when(pending.check.summary.exportedAt)}:{' '}
            {count(pending.check.summary.events, 'piece of feedback', 'pieces of feedback')} (
            {count(pending.check.summary.ratings, 'rating', 'ratings')}),{' '}
            {count(pending.check.summary.sessions, 'session', 'sessions')} and{' '}
            {count(pending.check.summary.favourites, 'favourite', 'favourites')}
            {pending.check.interfaceSettings ? ', with app settings' : ''}. It replaces everything
            here; nothing is merged.
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.danger} onClick={() => void applyImport()}>
              Replace my data
            </button>
            <button type="button" className={styles.action} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </section>
      )}

      <section className={styles.section} aria-label="Start again">
        {confirming === null ? (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.action}
              onClick={() => setConfirming('learned')}
            >
              Reset what AURA learned
            </button>
            <button type="button" className={styles.danger} onClick={() => setConfirming('all')}>
              Delete all my data
            </button>
          </div>
        ) : (
          <div
            className={styles.confirm}
            role="alertdialog"
            aria-label={confirming === 'all' ? 'Delete everything?' : 'Reset what AURA learned?'}
          >
            <p className={styles.text}>
              {confirming === 'all'
                ? 'Delete everything AURA keeps on this device: feedback, sessions, favourites, what it learned, and your settings? This can’t be undone.'
                : 'Forget everything AURA has learned about how you like each Mode? Your history, favourites and settings stay. This can’t be undone.'}{' '}
              You can export your data first.
            </p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.action}
                onClick={() =>
                  void (prepared
                    ? download(prepared)
                    : exportAll(services).then((file) => download(file)))
                }
              >
                Export first
              </button>
              <button
                type="button"
                className={styles.danger}
                onClick={() => {
                  const scope = confirming;
                  void (scope === 'all' ? deleteAll(services) : resetLearned(services)).then(() => {
                    setConfirming(null);
                    setShown(null);
                    prepare();
                    setMessage({
                      text:
                        scope === 'all'
                          ? 'Everything was deleted.'
                          : 'What AURA learned was reset. Every Mode now plays as designed.',
                      problem: false,
                    });
                  });
                }}
              >
                {confirming === 'all' ? 'Yes, delete everything' : 'Yes, reset'}
              </button>
              <button type="button" className={styles.action} onClick={() => setConfirming(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </Sheet>
  );
}
