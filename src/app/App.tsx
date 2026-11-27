import { useState } from 'react';
import { liveState, startLive, stopLive } from './liveEngine.ts';

export function App() {
  // The engine's own snapshot, re-read through the adapter after every call.
  const [engineState, setEngineState] = useState(liveState);
  const playing = engineState?.playing ?? false;

  function toggle() {
    setEngineState(playing ? stopLive() : startLive());
  }

  return (
    <main>
      <button type="button" onClick={toggle} aria-pressed={playing}>
        {playing ? 'Stop' : 'Start'}
      </button>
    </main>
  );
}
