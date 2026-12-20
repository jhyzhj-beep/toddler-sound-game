import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { isNativeAndroidApp } from './utils/apiUrl';

// Register offline Service Worker on Web / Android PWA (skip inside native Capacitor APK)
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !isNativeAndroidApp() &&
  import.meta.env.PROD
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
