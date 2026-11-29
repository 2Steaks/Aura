/**
 * Installing and updating (handoff 6, local-first tickets 06 and 11; ADR 0017).
 *
 * The service worker is registered in production builds only, after the page has loaded, so
 * it never competes with the first play. A new version installs in the background and then
 * waits: it takes over only when the listener accepts the update, which the app offers only
 * while nothing is playing, or when every AURA window has closed (the next launch).
 *
 * Installing: Chromium offers a deferred install prompt, used from Settings; iOS has none, so
 * the app explains Add to Home Screen, in iOS Safari only, until dismissed.
 */
import { useSyncExternalStore } from 'react';

export interface PwaState {
  /** A new version is installed and waiting for the listener. */
  readonly updateReady: boolean;
  /** Chromium's install prompt is available (the app isn't installed). */
  readonly installable: boolean;
  /** Running as an installed app (Home Screen or a desktop window). */
  readonly standalone: boolean;
}

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let state: PwaState = { updateReady: false, installable: false, standalone: isStandalone() };
let waiting: ServiceWorker | null = null;
let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function set(change: Partial<PwaState>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

function isStandalone(): boolean {
  const ios = (navigator as { standalone?: boolean }).standalone === true;
  return ios || window.matchMedia('(display-mode: standalone)').matches;
}

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

/** Watch a registration for a version that has installed and is waiting. */
function watch(registration: ServiceWorkerRegistration): void {
  const offer = (worker: ServiceWorker | null) => {
    // Only an update: a first install has no controller to replace.
    if (!worker || !navigator.serviceWorker.controller) return;
    waiting = worker;
    set({ updateReady: true });
  };
  offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const incoming = registration.installing;
    incoming?.addEventListener('statechange', () => {
      if (incoming.state === 'installed') offer(incoming);
    });
  });
}

export function registerServiceWorker(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // No banner: keep it for Settings' Install button.
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    set({ installable: true });
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    set({ installable: false });
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        watch(registration);
        // Look for a new version now and then while the app stays open.
        setInterval(() => void registration.update().catch(() => {}), 60 * 60 * 1000);
      })
      .catch(() => {
        // No offline support this visit; the app works as a normal page.
      });
  });
}

/**
 * Take the new version now (the listener accepted; nothing is playing). The page reloads once
 * the new worker controls it.
 */
export function applyUpdate(): void {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
    once: true,
  });
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

/** Show Chromium's install prompt (from a tap). */
export async function install(): Promise<void> {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = null;
  set({ installable: false });
  await prompt.prompt();
  await prompt.userChoice;
}
