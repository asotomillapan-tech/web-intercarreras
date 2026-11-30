import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  const standaloneMedia = window.matchMedia('(display-mode: standalone)');
  const syncStandaloneClass = () => {
    const isIosStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    document.documentElement.classList.toggle(
      'pwa-standalone',
      standaloneMedia.matches || isIosStandalone
    );
  };
  syncStandaloneClass();
  standaloneMedia.addEventListener?.('change', syncStandaloneClass);

  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) {
      registerSW({
        immediate: true,
        onRegisterError(error) {
          console.warn('[PWA] Error registrando Service Worker:', error);
        },
      });
    } else {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((registration) => {
            registration.unregister().catch(() => {});
          });
        })
        .catch(() => {});
    }
  }
}

createRoot(document.getElementById('root')!).render(<App />);
