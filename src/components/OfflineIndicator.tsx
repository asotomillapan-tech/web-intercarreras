import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  loadOfflineMatchQueue,
  subscribeOfflineMatchQueue,
} from '../domain/offlineMatchQueue';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [queuedCount, setQueuedCount] = useState<number>(() => loadOfflineMatchQueue().length);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const refresh = () => setQueuedCount(loadOfflineMatchQueue().length);
    refresh();
    return subscribeOfflineMatchQueue(refresh);
  }, []);

  const handleManualSync = () => {
    if (!isOnline || syncing) return;
    setSyncing(true);
    window.dispatchEvent(new CustomEvent('ufro-request-offline-flush'));
    setTimeout(() => {
      setQueuedCount(loadOfflineMatchQueue().length);
      setSyncing(false);
    }, 1200);
  };

  if (isOnline && queuedCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 flex flex-wrap items-center gap-3 rounded-2xl bg-[#16130b]/95 border border-amber-400/35 px-4 py-2.5 text-xs text-amber-100 shadow-2xl shadow-black/80 backdrop-blur-md"
    >
      {!isOnline ? (
        <>
          <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            Sin conexión —{' '}
            {queuedCount > 0
              ? `${queuedCount} cambio${queuedCount !== 1 ? 's' : ''} de cancha guardado${queuedCount !== 1 ? 's' : ''} localmente para re-sincronizar.`
              : 'Mostrando horarios y tablas guardadas en tu dispositivo.'}
          </span>
        </>
      ) : (
        <>
          <RefreshCw className={`w-4 h-4 text-amber-300 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
          <span>
            {queuedCount} actualización{queuedCount !== 1 ? 'es' : ''} de cancha pendiente
            {queuedCount !== 1 ? 's' : ''} de subir.
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={handleManualSync}
            className="px-3 py-1 rounded-full bg-amber-300 text-[#050507] hover:bg-amber-200 disabled:opacity-50 font-medium text-[11px] transition-colors cursor-pointer"
          >
            {syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
          </button>
        </>
      )}
    </div>
  );
}
