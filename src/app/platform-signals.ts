/**
 * The platform signals the Audio Lifecycle controller listens to (handoff 6), behind one small
 * interface so the controller can be tested with scripted signals: output devices changing,
 * the lock screen's and media keys' controls (Media Session), and other AURA tabs.
 */
export interface MediaControls {
  /** What the lock screen shows. */
  describe(title: string, artist: string): void;
  setPlaying(playing: boolean): void;
  /** Lock-screen and media-key play and pause; null removes a handler. */
  onPlay(handler: (() => void) | null): void;
  onPause(handler: (() => void) | null): void;
}

export interface TabChannel {
  post(message: TabMessage): void;
  listen(listener: (message: TabMessage) => void): () => void;
}

/** "This tab started playing": every other AURA tab fades out. */
export interface TabMessage {
  readonly type: 'playing';
  readonly from: string;
}

export interface PlatformSignals {
  /** The set of audio output (or input) devices changed: headphones, Bluetooth, a speaker. */
  onDeviceChange(listener: () => void): () => void;
  readonly media: MediaControls | null;
  readonly tabs: TabChannel | null;
}

/** No signals at all (tests that don't need them, browsers that have none). */
export const NO_SIGNALS: PlatformSignals = {
  onDeviceChange: () => () => {},
  media: null,
  tabs: null,
};

const CHANNEL = 'aura-playback';

/** The browser's own signals, each where it exists. */
export function browserSignals(): PlatformSignals {
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  const session = 'mediaSession' in navigator ? navigator.mediaSession : null;
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
  return {
    onDeviceChange(listener) {
      if (!devices?.addEventListener) return () => {};
      devices.addEventListener('devicechange', listener);
      return () => devices.removeEventListener('devicechange', listener);
    },
    media: session
      ? {
          describe(title, artist) {
            session.metadata = new MediaMetadata({
              title,
              artist,
              artwork: [
                { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
              ],
            });
          },
          setPlaying(playing) {
            session.playbackState = playing ? 'playing' : 'paused';
          },
          onPlay: (handler) => session.setActionHandler('play', handler),
          onPause: (handler) => session.setActionHandler('pause', handler),
        }
      : null,
    tabs: channel
      ? {
          post: (message) => channel.postMessage(message),
          listen(listener) {
            const handle = (event: MessageEvent<TabMessage>) => listener(event.data);
            channel.addEventListener('message', handle);
            return () => channel.removeEventListener('message', handle);
          },
        }
      : null,
  };
}
