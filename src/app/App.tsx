import { useState } from 'react';
import { startLive, stopLive } from './liveEngine.ts';

export function App() {
  const [playing, setPlaying] = useState(false);

  function toggle() {
    if (playing) {
      stopLive();
    } else {
      startLive();
    }
    setPlaying(!playing);
  }

  return (
    <main>
      <button type="button" onClick={toggle} aria-pressed={playing}>
        {playing ? 'Stop' : 'Start'}
      </button>
    </main>
  );
}
