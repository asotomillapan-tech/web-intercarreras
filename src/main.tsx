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
    registerSW({
      immediate: true,
      onRegisterError(error) {
        console.warn('[PWA] Error registrando Service Worker:', error);
      },
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
