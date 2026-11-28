import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { createProductionServices } from './app/production.ts';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const services = createProductionServices();

createRoot(root).render(
  <StrictMode>
    <App services={services} />
  </StrictMode>,
);
