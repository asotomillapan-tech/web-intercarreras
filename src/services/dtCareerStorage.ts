import type { Team } from '../types/tournament';
import type { DtCareerState } from '../domain/dtCareer/types';
import {
  buildCompactSlotSummary,
  compactCareerForStorage,
  computeSaveChecksum,
  decodeCareerFromStorage,
  encodeCareerForStorage,
  hydrateCareerState,
  MAX_CLOUD_SAVE_PAYLOAD_CHARS,
  type DtCompactSlotSummary,
  type DtSavePayloadEncoding,
  type DtSaveSlotNumber,
} from '../domain/dtCareer/saveStorage';
import { tursoRequest } from './tursoApiClient';

const LEGACY_STORAGE_KEY = 'ufro_dt_career_save_v1';
const SUMMARIES_STORAGE_KEY = 'notfc_save_summaries_v2';
const SLOT_KEYS: Record<DtSaveSlotNumber, string> = {
  1: 'notfc_save_slot_1',
  2: 'notfc_save_slot_2',
  3: 'notfc_save_slot_3',
};

const IDB_NAME = 'notfc_career_saves_db';
const IDB_VERSION = 1;
const IDB_STORE = 'slots';

export interface LocalSlotEnvelope {
  v: 2;
  slot: DtSaveSlotNumber;
  encoding: DtSavePayloadEncoding;
  payload: string;
  checksum: string;
  updatedAt: number;
  summary: DtCompactSlotSummary;
}

export interface LocalLoadedSlot {
  career: DtCareerState;
  summary: DtCompactSlotSummary;
  checksum: string;
  updatedAt: number;
  source: 'idb' | 'localStorage';
}

export interface CloudSlotMeta {
  slot: DtSaveSlotNumber;
  careerId: string;
  encoding: DtSavePayloadEncoding;
  checksum: string;
  byteSize: number;
  summary: DtCompactSlotSummary;
  updatedAt: number;
}

export interface CloudSlotFull extends CloudSlotMeta {
  payload: string;
}

// ---------------------------------------------------------------------------
// IndexedDB Layer (50MB+ quota — immune to 5MB localStorage ceiling)
// ---------------------------------------------------------------------------

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openSavesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!idbPromise) {
    idbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'slot' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return idbPromise;
}

async function idbReadSlot(slot: DtSaveSlotNumber): Promise<LocalSlotEnvelope | null> {
  const db = await openSavesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(slot);
      req.onsuccess = () => resolve((req.result as LocalSlotEnvelope | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbWriteSlot(envelope: LocalSlotEnvelope): Promise<boolean> {
  const db = await openSavesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(envelope);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDeleteSlot(slot: DtSaveSlotNumber): Promise<boolean> {
  const db = await openSavesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(slot);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

// ---------------------------------------------------------------------------
// localStorage Fast Summaries + Compact Mirror Layer
// ---------------------------------------------------------------------------

function readSummariesMapFromLocalStorage(): Partial<Record<DtSaveSlotNumber, DtCompactSlotSummary>> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(SUMMARIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<DtSaveSlotNumber, DtCompactSlotSummary>>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSummaryToLocalStorage(slot: DtSaveSlotNumber, summary: DtCompactSlotSummary | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const current = readSummariesMapFromLocalStorage();
    if (summary) {
      current[slot] = summary;
    } else {
      delete current[slot];
    }
    const serialized = JSON.stringify(current);
    try {
      window.localStorage.setItem(SUMMARIES_STORAGE_KEY, serialized);
    } catch {
      // If localStorage is completely full (e.g. tournament public cache), free non-critical photo cache and retry
      try {
        window.localStorage.removeItem('ufro_editorial_photos_cache_v1');
        window.localStorage.setItem(SUMMARIES_STORAGE_KEY, serialized);
      } catch {
        // IndexedDB still persists the full save safely
      }
    }
  } catch {
    // Non-fatal
  }
}

function parseLocalStorageSlotSync(
  raw: string | null,
  _slot: DtSaveSlotNumber,
  liveTeams?: Team[]
): { envelope?: LocalSlotEnvelope; legacyCareer?: DtCareerState } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalSlotEnvelope> & Partial<DtCareerState>;
    if (parsed && parsed.v === 2 && typeof parsed.payload === 'string' && parsed.encoding) {
      return { envelope: parsed as LocalSlotEnvelope };
    }
    // Legacy v1 raw DtCareerState JSON
    const hydrated = hydrateCareerState(parsed as DtCareerState, liveTeams);
    if (hydrated) {
      return { legacyCareer: hydrated };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Synchronous instant read for initial render: returns any locally cached slot summaries
 * (~1 KB) plus any synchronous JSON slots already in localStorage.
 * Followed immediately by `loadAllLocalCareerSlotsAsync()` which reads full IndexedDB + Gzipped saves.
 */
export function loadSyncSlotSummaries(): Record<DtSaveSlotNumber, DtCompactSlotSummary | null> {
  const out: Record<DtSaveSlotNumber, DtCompactSlotSummary | null> = {
    1: null,
    2: null,
    3: null,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return out;
    const cached = readSummariesMapFromLocalStorage();
    for (const s of [1, 2, 3] as DtSaveSlotNumber[]) {
      if (cached[s]) {
        out[s] = cached[s]!;
      } else {
        const parsed = parseLocalStorageSlotSync(window.localStorage.getItem(SLOT_KEYS[s]), s);
        if (parsed?.envelope?.summary) {
          out[s] = parsed.envelope.summary;
        } else if (parsed?.legacyCareer) {
          out[s] = buildCompactSlotSummary(s, parsed.legacyCareer, 0);
        }
      }
    }
    if (!out[1]) {
      const legacy = parseLocalStorageSlotSync(window.localStorage.getItem(LEGACY_STORAGE_KEY), 1);
      if (legacy?.legacyCareer) {
        out[1] = buildCompactSlotSummary(1, legacy.legacyCareer, 0);
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return out;
}

/**
 * Loads all 3 local NOT F.C save slots from IndexedDB (primary) and localStorage (fallback/migration),
 * automatically migrating any legacy raw saves into compact compressed IndexedDB storage.
 */
export async function loadAllLocalCareerSlotsAsync(
  liveTeams?: Team[]
): Promise<Record<DtSaveSlotNumber, LocalLoadedSlot | null>> {
  const result: Record<DtSaveSlotNumber, LocalLoadedSlot | null> = {
    1: null,
    2: null,
    3: null,
  };

  // Auto-migrate very old single-slot key if present
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const hydrated = hydrateCareerState(legacyRaw, liveTeams);
        if (hydrated) {
          const existingIdb = await idbReadSlot(1);
          if (!existingIdb && !window.localStorage.getItem(SLOT_KEYS[1])) {
            await persistCareerSlotLocal(1, hydrated);
          }
          window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        }
      }
    }
  } catch {
    // Non-fatal
  }

  for (const slot of [1, 2, 3] as DtSaveSlotNumber[]) {
    let best: LocalLoadedSlot | null = null;

    // 1. Check IndexedDB primary store
    const idbEnv = await idbReadSlot(slot);
    if (idbEnv && idbEnv.payload) {
      const career = await decodeCareerFromStorage(idbEnv.encoding, idbEnv.payload, liveTeams);
      if (career) {
        const summary =
          buildCompactSlotSummary(slot, career, idbEnv.updatedAt) ?? idbEnv.summary;
        best = {
          career,
          summary,
          checksum: idbEnv.checksum,
          updatedAt: idbEnv.updatedAt || 0,
          source: 'idb',
        };
      }
    }

    // 2. Check localStorage mirror / legacy v1 raw saves (pick whichever is newer)
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(SLOT_KEYS[slot]);
        const lsParsed = parseLocalStorageSlotSync(raw, slot, liveTeams);
        if (lsParsed?.envelope) {
          const env = lsParsed.envelope;
          if (!best || (env.updatedAt || 0) > best.updatedAt) {
            const career = await decodeCareerFromStorage(env.encoding, env.payload, liveTeams);
            if (career) {
              const summary =
                buildCompactSlotSummary(slot, career, env.updatedAt) ?? env.summary;
              best = {
                career,
                summary,
                checksum: env.checksum,
                updatedAt: env.updatedAt || 0,
                source: 'localStorage',
              };
              // Heal IndexedDB copy in background
              void idbWriteSlot(env);
            }
          }
        } else if (lsParsed?.legacyCareer && !best) {
          const career = lsParsed.legacyCareer;
          const summary = buildCompactSlotSummary(slot, career, Date.now());
          if (summary) {
            const compactStr = JSON.stringify(compactCareerForStorage(career));
            best = {
              career,
              summary,
              checksum: computeSaveChecksum(compactStr),
              updatedAt: summary.updatedAt,
              source: 'localStorage',
            };
            // Upgrade legacy raw save to compact compressed IndexedDB + mirror
            void persistCareerSlotLocal(slot, career, summary.updatedAt);
          }
        }
      }
    } catch {
      // Ignore localStorage read errors
    }

    if (best) {
      writeSummaryToLocalStorage(slot, best.summary);
    }
    result[slot] = best;
  }

  return result;
}

/**
 * Persists a NOT F.C career reliably to IndexedDB (primary, compressed) AND
 * mirrors compact metadata + compressed backup into localStorage (never failing silently on quota).
 */
export async function persistCareerSlotLocal(
  slot: DtSaveSlotNumber,
  career: DtCareerState | null,
  updatedAt: number = Date.now()
): Promise<{
  ok: boolean;
  savedToIdb: boolean;
  savedToLocalStorage: boolean;
  checksum: string;
  updatedAt: number;
  byteSize: number;
  summary: DtCompactSlotSummary | null;
}> {
  if (!career) {
    const idbOk = await idbDeleteSlot(slot);
    let lsOk = true;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(SLOT_KEYS[slot]);
      }
    } catch {
      lsOk = false;
    }
    writeSummaryToLocalStorage(slot, null);
    return {
      ok: idbOk || lsOk,
      savedToIdb: idbOk,
      savedToLocalStorage: lsOk,
      checksum: '',
      updatedAt,
      byteSize: 0,
      summary: null,
    };
  }

  const summary = buildCompactSlotSummary(slot, career, updatedAt);
  if (!summary) {
    return {
      ok: false,
      savedToIdb: false,
      savedToLocalStorage: false,
      checksum: '',
      updatedAt,
      byteSize: 0,
      summary: null,
    };
  }

  const encoded = await encodeCareerForStorage(career);
  const envelope: LocalSlotEnvelope = {
    v: 2,
    slot,
    encoding: encoded.encoding,
    payload: encoded.payload,
    checksum: encoded.checksum,
    updatedAt,
    summary,
  };

  // 1. Always write tiny summary (~300B) so slot cards render immediately on next visit
  writeSummaryToLocalStorage(slot, summary);

  // 2. Primary store: IndexedDB (50MB+ quota)
  const savedToIdb = await idbWriteSlot(envelope);

  // 3. Secondary mirror: compact compressed envelope in localStorage (~40-70 KB instead of 2-4 MB!)
  let savedToLocalStorage = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const serialized = JSON.stringify(envelope);
      try {
        window.localStorage.setItem(SLOT_KEYS[slot], serialized);
        savedToLocalStorage = true;
      } catch {
        // Free non-essential editorial photos cache and retry once
        try {
          window.localStorage.removeItem('ufro_editorial_photos_cache_v1');
          window.localStorage.setItem(SLOT_KEYS[slot], serialized);
          savedToLocalStorage = true;
        } catch {
          // If localStorage is still tight, remove any stale bloated copy in this slot
          // because IndexedDB already holds the full authoritative save safely.
          if (savedToIdb) {
            try {
              window.localStorage.removeItem(SLOT_KEYS[slot]);
            } catch {
              // Ignore
            }
          }
        }
      }
    }
  } catch {
    savedToLocalStorage = false;
  }

  return {
    ok: savedToIdb || savedToLocalStorage,
    savedToIdb,
    savedToLocalStorage,
    checksum: encoded.checksum,
    updatedAt,
    byteSize: encoded.byteSize,
    summary,
  };
}

/**
 * Best-effort synchronous flush on `beforeunload` / tab close so even if an async
 * Gzip write hasn't finished yet, a compact JSON snapshot is written immediately.
 */
export function flushCareerSlotSyncBackup(
  slot: DtSaveSlotNumber,
  career: DtCareerState,
  updatedAt: number = Date.now()
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const summary = buildCompactSlotSummary(slot, career, updatedAt);
    if (!summary) return;
    writeSummaryToLocalStorage(slot, summary);
    const compacted = compactCareerForStorage(career);
    const jsonStr = JSON.stringify(compacted);
    const env: LocalSlotEnvelope = {
      v: 2,
      slot,
      encoding: 'json',
      payload: jsonStr,
      checksum: computeSaveChecksum(jsonStr),
      updatedAt,
      summary,
    };
    window.localStorage.setItem(SLOT_KEYS[slot], JSON.stringify(env));
  } catch {
    // IndexedDB async writes handle large saves cleanly
  }
}

// ---------------------------------------------------------------------------
// Authenticated Cloud Saves (Turso `/api/db/dt-career/saves`)
// ---------------------------------------------------------------------------

/**
 * Fetches lightweight metadata (~1 KB total) for all 3 cloud slots of the signed-in user.
 */
export async function fetchCloudCareerSlotSummaries(): Promise<
  Record<DtSaveSlotNumber, CloudSlotMeta | null>
> {
  const out: Record<DtSaveSlotNumber, CloudSlotMeta | null> = {
    1: null,
    2: null,
    3: null,
  };
  const res = await tursoRequest<{ slots?: CloudSlotMeta[] }>('/dt-career/saves', {
    method: 'GET',
    requiresAuth: true,
  });
  for (const item of res.slots ?? []) {
    if (item && (item.slot === 1 || item.slot === 2 || item.slot === 3)) {
      out[item.slot] = item;
    }
  }
  return out;
}

/**
 * Downloads and decodes a single cloud save slot on demand.
 */
export async function downloadCloudCareerSlot(
  slot: DtSaveSlotNumber,
  liveTeams?: Team[]
): Promise<{ career: DtCareerState; meta: CloudSlotMeta } | null> {
  const res = await tursoRequest<{ save?: CloudSlotFull | null }>(
    `/dt-career/saves/${slot}`,
    {
      method: 'GET',
      requiresAuth: true,
    }
  );
  const save = res.save;
  if (!save || !save.payload) return null;
  const career = await decodeCareerFromStorage(save.encoding, save.payload, liveTeams);
  if (!career) return null;
  const summary = buildCompactSlotSummary(slot, career, save.updatedAt) ?? save.summary;
  return {
    career,
    meta: {
      slot,
      careerId: save.careerId || career.id,
      encoding: save.encoding,
      checksum: save.checksum,
      byteSize: save.byteSize,
      summary,
      updatedAt: save.updatedAt,
    },
  };
}

/**
 * Uploads a compacted + Gzip-compressed career slot to Turso cloud storage.
 * Automatically deduplicates via checksum on both client and server (0 DB writes on no-op).
 */
export async function uploadCareerSlotToCloud(
  slot: DtSaveSlotNumber,
  career: DtCareerState,
  updatedAt: number = Date.now()
): Promise<{
  ok: boolean;
  skipped: boolean;
  checksum: string;
  byteSize: number;
  updatedAt: number;
  summary: DtCompactSlotSummary;
}> {
  const summary = buildCompactSlotSummary(slot, career, updatedAt);
  if (!summary) {
    throw new Error('No se pudo construir el resumen de la carrera para subir a la nube.');
  }
  const encoded = await encodeCareerForStorage(career);
  if (encoded.payload.length > MAX_CLOUD_SAVE_PAYLOAD_CHARS) {
    throw new Error('La partida excede el límite máximo de guardado en la nube.');
  }

  const res = await tursoRequest<{
    ok?: boolean;
    skipped?: boolean;
    checksum?: string;
    byteSize?: number;
    updatedAt?: number;
  }>(`/dt-career/saves/${slot}`, {
    method: 'PUT',
    requiresAuth: true,
    body: {
      careerId: career.id,
      encoding: encoded.encoding,
      checksum: encoded.checksum,
      updatedAt,
      summary,
      payload: encoded.payload,
    },
  });

  return {
    ok: Boolean(res.ok),
    skipped: Boolean(res.skipped),
    checksum: res.checksum ?? encoded.checksum,
    byteSize: res.byteSize ?? encoded.byteSize,
    updatedAt: res.updatedAt ?? updatedAt,
    summary,
  };
}

/**
 * Deletes a single slot from cloud storage for the signed-in user.
 */
export async function deleteCloudCareerSlot(slot: DtSaveSlotNumber): Promise<void> {
  await tursoRequest(`/dt-career/saves/${slot}`, {
    method: 'DELETE',
    requiresAuth: true,
  });
}
