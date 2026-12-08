import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import ErrorBoundary from './components/ErrorBoundary';
import App from './App';
import { APP_VERSION } from './utils/securityLicense';
import './index.css';

// Clear stale Workbox/CacheStorage caches automatically whenever app version upgrades
async function bustStaleCachesOnUpgrade() {
  try {
    const prevVer = localStorage.getItem('fp_build_version');
    if (prevVer !== APP_VERSION) {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      localStorage.setItem('fp_build_version', APP_VERSION);
    }
  } catch {}
}

bustStaleCachesOnUpgrade();

// Register Offline-First PWA Service Worker with auto-activation on update
if ('serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateSW(true);
    },
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
