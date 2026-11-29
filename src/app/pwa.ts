/**
 * The service worker (handoff 6): registered in production builds only, after the page has
 * loaded so it never competes with the first play. It precaches the app for offline use; a new
 * version waits until the listener accepts it (local-first ticket 11).
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // No offline support this visit; the app works as a normal page.
    });
  });
}
