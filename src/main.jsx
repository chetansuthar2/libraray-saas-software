import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';

if (typeof window !== 'undefined') {
  const blockEvent = (e) => {
    e.preventDefault();
    e.stopPropagation();
    return false;
  };

  window.addEventListener('contextmenu', blockEvent, true);

  window.addEventListener(
    'keydown',
    (e) => {
      const key = String(e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === 'F12' || e.keyCode === 123) {
        return blockEvent(e);
      }
      if (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 'k', 'e'].includes(key)) {
        return blockEvent(e);
      }
      if (e.metaKey && e.altKey && ['i', 'j', 'c', 'u'].includes(key)) {
        return blockEvent(e);
      }
      if (ctrlOrMeta && ['u', 's'].includes(key)) {
        return blockEvent(e);
      }
      return undefined;
    },
    true
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

