/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { App } from '@/app/app';
import '@/styles/globals.css';

// After a deploy, an open tab still asks for chunk files that no longer exist: reload once to pick up the new build.
window.addEventListener('unhandledrejection', (event) => {
  const message = String((event.reason as Error | undefined)?.message ?? '');

  if (!message.includes('dynamically imported module') || sessionStorage.getItem('chunk-reload')) {
    return;
  }
  sessionStorage.setItem('chunk-reload', '1');
  window.location.reload();
});

const elem = document.getElementById('root');

if (!elem) {
  throw new Error('Root element not found');
}

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.hot) {
  const root = ((import.meta.hot.data as { root?: Root }).root ??= createRoot(elem));

  root.render(app);
} else {
  createRoot(elem).render(app);
}
