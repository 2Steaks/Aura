import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { createProductionServices } from './app/production.ts';
import { registerServiceWorker } from './app/pwa.ts';
import { installTestHook } from './app/test-hook.ts';

registerServiceWorker();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// The Local Store opens first (a few milliseconds), so the app renders with its preferences.
void createProductionServices().then((services) => {
  installTestHook(services.audio);
  createRoot(root).render(
    <StrictMode>
      <App services={services} />
    </StrictMode>,
  );
});
