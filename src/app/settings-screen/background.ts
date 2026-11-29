/**
 * What this browser does with sound in the background (ticket 13), said honestly: AURA can't
 * keep playing where the browser stops it, and never claims otherwise.
 */
export type Platform = 'ios' | 'android' | 'desktop';

export function detectPlatform(
  userAgent = navigator.userAgent,
  touchPoints = navigator.maxTouchPoints,
): Platform {
  // iPadOS reports itself as a Mac; a Mac with a touch screen is an iPad.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) {
    return 'ios';
  }
  if (/Android/.test(userAgent)) return 'android';
  return 'desktop';
}

export const BACKGROUND_NOTES: Readonly<Record<Platform, string>> = {
  ios: 'On iPhone and iPad, Safari may pause the sound when the screen locks or you switch to another app, and AURA can’t prevent that. Leave AURA open in front while you listen; Keep screen awake helps. The sleep timer still ends the sound gently. AURA asks Safari to play even with the ring/silent switch on; on iOS before 17 the switch may still mute it.',
  android:
    'On Android the sound usually keeps playing with the screen off or in another app, but battery saving can pause it. If it stops, open AURA and tap play.',
  desktop:
    'The sound keeps playing in a background tab or a minimised window. Closing the tab or the browser stops it.',
};
