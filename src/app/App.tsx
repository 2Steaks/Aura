/**
 * The App's composition root (handoff 5): everything it needs arrives as services, so the same
 * App runs on the live engine and IndexedDB in production and on a recording engine and memory
 * in tests. `?dev` opens the developer view instead, until the interface covers its controls.
 */
import './styles/global.css';
import { DeveloperView } from './DeveloperView.tsx';
import { ListeningView } from './listening/ListeningView.tsx';
import { ServicesContext, type AppServices } from './services.ts';

interface AppProps {
  readonly services: AppServices;
  /** Show the developer view (default: when the address has `?dev`). */
  readonly developer?: boolean;
}

export function App({
  services,
  developer = new URLSearchParams(window.location.search).has('dev'),
}: AppProps) {
  return (
    <ServicesContext.Provider value={services}>
      {developer ? <DeveloperView /> : <ListeningView />}
    </ServicesContext.Provider>
  );
}
