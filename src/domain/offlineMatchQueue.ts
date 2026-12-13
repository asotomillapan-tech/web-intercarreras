import type { Match, PlayerStats } from '../types/tournament.ts';

export const OFFLINE_MATCH_QUEUE_KEY = 'ufro_offline_match_queue_v1';
const QUEUE_CHANGE_EVENT = 'ufro-offline-match-queue-changed';

export interface OfflineQueuedPlayerStatUpdate {
  playerId: string;
  stats: PlayerStats;
}

export interface OfflineMatchQueueItem {
  matchId: string;
  match: Match;
  playerStatUpdates: OfflineQueuedPlayerStatUpdate[];
  enqueuedAt: string;
  attempts: number;
  lastError?: string;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage restricted
  }
  return null;
}

function notifyQueueListeners(): void {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUE_CHANGE_EVENT));
  }
}

export function loadOfflineMatchQueue(storage: StorageLike | null = getDefaultStorage()): OfflineMatchQueueItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_MATCH_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineMatchQueueItem =>
        Boolean(item && typeof item.matchId === 'string' && item.match && typeof item.match.id === 'string')
    );
  } catch {
    return [];
  }
}

function saveOfflineMatchQueue(
  items: OfflineMatchQueueItem[],
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    if (items.length === 0) {
      storage.removeItem(OFFLINE_MATCH_QUEUE_KEY);
    } else {
      storage.setItem(OFFLINE_MATCH_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // Storage full or unavailable
  }
  notifyQueueListeners();
}

/**
 * Enqueues a match update for offline resilience. Repeated edits to the same match
 * coalesce into a single latest snapshot while merging any player stat snapshots.
 */
export function enqueueOfflineMatchUpdate(
  params: {
    match: Match;
    playerStatUpdate?: OfflineQueuedPlayerStatUpdate | null;
    errorMessage?: string;
  },
  storage: StorageLike | null = getDefaultStorage()
): OfflineMatchQueueItem[] {
  const current = loadOfflineMatchQueue(storage);
  const existing = current.find((item) => item.matchId === params.match.id);
  const statMap = new Map<string, PlayerStats>();

  if (existing) {
    for (const s of existing.playerStatUpdates) {
      statMap.set(s.playerId, s.stats);
    }
  }
  if (params.playerStatUpdate) {
    statMap.set(params.playerStatUpdate.playerId, params.playerStatUpdate.stats);
  }

  const nextItem: OfflineMatchQueueItem = {
    matchId: params.match.id,
    match: params.match,
    playerStatUpdates: Array.from(statMap.entries()).map(([playerId, stats]) => ({
      playerId,
      stats,
    })),
    enqueuedAt: new Date().toISOString(),
    attempts: existing ? existing.attempts + 1 : 1,
    lastError: params.errorMessage,
  };

  const nextQueue = existing
    ? current.map((item) => (item.matchId === params.match.id ? nextItem : item))
    : [...current, nextItem];

  saveOfflineMatchQueue(nextQueue, storage);
  return nextQueue;
}

export function removeOfflineMatchQueueItem(
  matchId: string,
  storage: StorageLike | null = getDefaultStorage()
): OfflineMatchQueueItem[] {
  const next = loadOfflineMatchQueue(storage).filter((item) => item.matchId !== matchId);
  saveOfflineMatchQueue(next, storage);
  return next;
}

/**
 * Determines whether an error represents a transient network/offline condition
 * (and should be queued locally) vs an authorization/validation error (4xx).
 */
export function isNetworkLikeSyncError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/(401|403|400|404|permiso|autoriz|inválid)/i.test(msg)) return false;
  return (
    err instanceof TypeError ||
    /(failed to fetch|network|offline|timeout|econ|load failed|503|502|504)/i.test(msg)
  );
}

/**
 * Attempts to flush all queued offline pitch updates in order. Successfully synced
 * matches are removed; failed ones remain queued with their latest error recorded.
 */
export async function flushOfflineMatchQueue(
  executor: (item: OfflineMatchQueueItem) => Promise<void>,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ syncedCount: number; remainingCount: number; failedIds: string[] }> {
  const queue = loadOfflineMatchQueue(storage);
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0, failedIds: [] };
  }

  const remaining: OfflineMatchQueueItem[] = [];
  const failedIds: string[] = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      await executor(item);
      syncedCount += 1;
    } catch (err) {
      failedIds.push(item.matchId);
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: err instanceof Error ? err.message : 'Error de sincronización',
      });
    }
  }

  saveOfflineMatchQueue(remaining, storage);
  return { syncedCount, remainingCount: remaining.length, failedIds };
}

export function subscribeOfflineMatchQueue(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handleStorage = (ev: StorageEvent) => {
    if (!ev.key || ev.key === OFFLINE_MATCH_QUEUE_KEY) onChange();
  };
  window.addEventListener(QUEUE_CHANGE_EVENT, onChange);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(QUEUE_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', handleStorage);
  };
}
