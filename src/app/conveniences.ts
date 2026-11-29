/**
 * Small, non-sensitive interface conveniences (handoff 6): the only use of localStorage left,
 * for things like a hint already dismissed. Typed, and guarded: where localStorage is missing,
 * full or throws, a convenience is simply forgotten, and the app renders the same.
 */
const PREFIX = 'aura.convenience.';

export type Convenience = 'ios-install-hint-dismissed' | 'no-saving-notice-dismissed';

export function remembered(key: Convenience): boolean {
  try {
    return window.localStorage.getItem(PREFIX + key) === '1';
  } catch {
    return false;
  }
}

export function remember(key: Convenience, value = true): void {
  try {
    if (value) window.localStorage.setItem(PREFIX + key, '1');
    else window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Not kept: the hint shows again next time, which is harmless.
  }
}
