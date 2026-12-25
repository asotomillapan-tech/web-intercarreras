import type { Team } from '../../types/tournament';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtClub,
  type DtMatch,
  type DtPlayer,
} from './types';
import {
  CURRENT_DORSAL_MIGRATION_VERSION,
  buildDefaultTacticalPresets,
  pickContrastingAwayColor,
  reassignAllClubDorsals,
  reconcileClubLineup,
} from './clubValuation';
import { formatCareerDateSpanish } from './seasonEngine';
import { generateMechonesTrial } from './careerExtras';
import { getOpeningTransferWindowDates } from './ufroCalendar';

export type DtSaveSlotNumber = 1 | 2 | 3;

export interface DtCompactSlotSummary {
  slot: DtSaveSlotNumber;
  careerId: string;
  managerName: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  disciplineLabel: string;
  seasonYear: number;
  dateLabel: string;
  recordLabel: string;
  updatedAt: number;
}

export type DtSavePayloadEncoding = 'gzip-base64' | 'json';

export interface DtEncodedCareerSave {
  encoding: DtSavePayloadEncoding;
  payload: string;
  checksum: string;
  byteSize: number;
  rawByteSize: number;
}

export const MAX_CLOUD_SAVE_PAYLOAD_CHARS = 450_000;

/**
 * Deterministic fast FNV-1a 64-bit-like dual-32 checksum used to detect no-op saves
 * and skip redundant cloud uploads when career state hasn't changed.
 */
export function computeSaveChecksum(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 0xff) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(36).padStart(7, '0');
  const p2 = (h2 >>> 0).toString(36).padStart(7, '0');
  return `${p1}${p2}_${input.length.toString(36)}`;
}

/**
 * Builds a lightweight metadata summary (~300 bytes) for rendering save slots
 * instantly without loading or decompressing full career payloads.
 */
export function buildCompactSlotSummary(
  slot: DtSaveSlotNumber,
  career: DtCareerState,
  updatedAt: number = Date.now()
): DtCompactSlotSummary | null {
  if (!career || !career.id || !Array.isArray(career.clubs)) return null;
  const club = career.clubs.find((c) => c.id === career.userClubId) ?? career.clubs[0];
  if (!club) return null;
  const meta = DT_DISCIPLINE_GROUP_MAP[career.disciplineGroup];
  const safeEscudo =
    club.escudo && !club.escudo.startsWith('data:') ? club.escudo.slice(0, 320) : undefined;
  return {
    slot,
    careerId: String(career.id).slice(0, 80),
    managerName: String(career.manager?.name || 'DT UFRO').slice(0, 60),
    clubName: String(club.nombre || 'Club UFRO').slice(0, 80),
    clubSigla: String(club.sigla || 'UFRO').slice(0, 12),
    ...(safeEscudo ? { clubEscudo: safeEscudo } : {}),
    disciplineLabel: String(meta?.shortLabel ?? career.disciplineGroup).slice(0, 40),
    seasonYear: Number.isFinite(career.seasonYear) ? Math.trunc(career.seasonYear) : 2027,
    dateLabel: formatCareerDateSpanish(career.currentDateISO),
    recordLabel: `${career.manager?.totalWins ?? 0}G-${career.manager?.totalDraws ?? 0}E-${career.manager?.totalLosses ?? 0}P`,
    updatedAt,
  };
}

/**
 * Compacts a `DtCareerState` prior to local or cloud persistence without losing
 * any user progress, squad data, standings, transfers, tactics, or history:
 * - Strips inline base64 `data:` club crests (restored automatically from live teams on load).
 * - Strips redundant tactical quick-presets on AI-controlled clubs (rebuilt automatically if needed).
 * - Prunes minute-by-minute event logs on completed AI-vs-AI regular-season matches
 *   (preserving scores, scorers, and full boxScore/events on ALL user & playoff matches).
 * - Caps historical news/thread lists so multi-season careers stay compact.
 */
export function compactCareerForStorage(career: DtCareerState): DtCareerState {
  const userClubId = career.userClubId;

  const clubs: DtClub[] = career.clubs.map((c) => {
    const isUser = c.id === userClubId;
    const cleanedEscudo =
      c.escudo && c.escudo.startsWith('data:') ? undefined : c.escudo;
    return {
      ...c,
      escudo: cleanedEscudo,
      tactics: isUser
        ? c.tactics
        : {
            ...c.tactics,
            presets: undefined,
          },
    };
  });

  const matches: DtMatch[] = career.matches.map((m) => {
    const isUserMatch = m.homeClubId === userClubId || m.awayClubId === userClubId;
    const isImportant = isUserMatch || m.competition === 'PLAYOFFS' || m.competition === 'DESPEDIDA';
    if (!m.played || isImportant) {
      return m;
    }
    // Completed AI-vs-AI regular match: drop verbose minute-by-minute highlights & boxScore
    const { boxScore: _bs, ...slim } = m;
    return {
      ...slim,
      highlights: [],
    };
  });

  const newsFeed = Array.isArray(career.newsFeed)
    ? career.newsFeed.slice(0, 80).map((post) => {
        if (!post.visualMeta) return post;
        const { clubEscudo, rivalEscudo, ...restMeta } = post.visualMeta;
        return {
          ...post,
          visualMeta: {
            ...restMeta,
            ...(clubEscudo && !clubEscudo.startsWith('data:') ? { clubEscudo } : {}),
            ...(rivalEscudo && !rivalEscudo.startsWith('data:') ? { rivalEscudo } : {}),
          },
        };
      })
    : [];
  const threads = Array.isArray(career.threads)
    ? career.threads.slice(0, 60).map((t) => ({
        ...t,
        messages: Array.isArray(t.messages) ? t.messages.slice(-24) : [],
      }))
    : [];

  return {
    ...career,
    clubs,
    matches,
    newsFeed,
    threads,
  };
}

/**
 * Safely hydrates a parsed or stringified `DtCareerState` from local or cloud storage,
 * restoring missing crests from live tournament teams and guarding per-club tactic
 * reconciliation so a minor data discrepancy never discards a user's saved career.
 */
export function hydrateCareerState(
  raw: string | DtCareerState | null | undefined,
  liveTeams?: Team[]
): DtCareerState | null {
  if (!raw) return null;
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as DtCareerState;
    if (!parsed || !parsed.id || !parsed.userClubId || !Array.isArray(parsed.clubs) || parsed.clubs.length === 0) {
      return null;
    }
    const teamCrestMap = new Map<string, string>();
    if (Array.isArray(liveTeams)) {
      for (const t of liveTeams) {
        if (t.escudo && !t.escudo.startsWith('data:')) {
          teamCrestMap.set(t.id, t.escudo);
        } else if (t.escudo) {
          teamCrestMap.set(t.id, t.escudo);
        }
      }
    }

    const parsedPlayers: DtPlayer[] = Array.isArray(parsed.players) ? parsed.players : [];
    const meta = DT_DISCIPLINE_GROUP_MAP[parsed.disciplineGroup];

    const hydratedClubs = parsed.clubs.map((c) => {
      const clubSquad = parsedPlayers.filter((p) => p.teamId === c.id);
      let reconciledTactics = c.tactics;
      if (parsed.disciplineGroup && clubSquad.length > 0 && c.tactics) {
        try {
          reconciledTactics = reconcileClubLineup(c.tactics, clubSquad, parsed.disciplineGroup);
        } catch {
          reconciledTactics = c.tactics;
        }
      }
      if (
        c.id === parsed.userClubId &&
        meta &&
        reconciledTactics &&
        (!reconciledTactics.presets || reconciledTactics.presets.length === 0)
      ) {
        reconciledTactics = {
          ...reconciledTactics,
          presets: buildDefaultTacticalPresets(
            meta.sportType,
            reconciledTactics.formation,
            reconciledTactics.specialTasks
          ),
        };
      }
      return {
        ...c,
        escudo: c.escudo || teamCrestMap.get(c.id),
        awayColor: c.awayColor || pickContrastingAwayColor(c.primaryColor),
        kitPattern: c.kitPattern || 'solid',
        stadiumName: c.stadiumName || 'Cancha Principal Campus Andrés Bello',
        fanChant: c.fanChant || `¡Vamos ${c.sigla}, orgullo de la UFRO!`,
        tactics: reconciledTactics,
      };
    });

    const uClub =
      hydratedClubs.find((c) => c.id === parsed.userClubId) ?? hydratedClubs[0];
    const shouldMigrateDorsals =
      (parsed.dorsalMigrationVersion ?? 0) < CURRENT_DORSAL_MIGRATION_VERSION;
    const migratedPlayers = shouldMigrateDorsals
      ? reassignAllClubDorsals(parsedPlayers)
      : parsedPlayers;
    const openingWin = getOpeningTransferWindowDates(parsed.seasonYear || 2027);
    const hydrated: DtCareerState = {
      ...parsed,
      openingTransferWindowStartISO:
        parsed.openingTransferWindowStartISO ?? openingWin.startISO,
      openingTransferWindowEndISO:
        parsed.openingTransferWindowEndISO ?? openingWin.endISO,
      dorsalMigrationVersion: CURRENT_DORSAL_MIGRATION_VERSION,
      clubs: hydratedClubs,
      players: migratedPlayers,
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      threads: Array.isArray(parsed.threads) ? parsed.threads : [],
      newsFeed: Array.isArray(parsed.newsFeed) ? parsed.newsFeed : [],
      pendingTransfers: Array.isArray(parsed.pendingTransfers) ? parsed.pendingTransfers : [],
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      settings: {
        primaryColor: parsed.settings?.primaryColor ?? uClub?.primaryColor ?? '#707ef9',
        awayColor:
          parsed.settings?.awayColor ??
          uClub?.awayColor ??
          pickContrastingAwayColor(parsed.settings?.primaryColor ?? '#707ef9'),
        kitPattern: parsed.settings?.kitPattern ?? uClub?.kitPattern ?? 'solid',
        fanClubName: parsed.settings?.fanClubName ?? uClub?.fanClubName ?? 'Barra UFRO',
        fanChant: parsed.settings?.fanChant ?? uClub?.fanChant ?? '¡Vamos UFRO!',
        stadiumName:
          parsed.settings?.stadiumName ??
          uClub?.stadiumName ??
          'Cancha Principal Campus Andrés Bello',
        periodDurationSeconds: parsed.settings?.periodDurationSeconds ?? 30,
        soundEnabled: parsed.settings?.soundEnabled ?? true,
        defaultSimSpeed: parsed.settings?.defaultSimSpeed ?? 1,
      },
      fundraisers: parsed.fundraisers ?? { lastUsedByType: {}, totalRaised: 0 },
      awardsHistory: parsed.awardsHistory ?? [],
      totyGalaPendingYear: parsed.totyGalaPendingYear ?? null,
      totyGalaCompletedYears: parsed.totyGalaCompletedYears ?? [],
      activeSponsor: parsed.activeSponsor ?? null,
      performanceClauses: parsed.performanceClauses ?? [],
      graduationWarningSentYears: parsed.graduationWarningSentYears ?? [],
      seasonHistory: parsed.seasonHistory ?? [],
    };
    if (!hydrated.mechonesTrial) {
      try {
        hydrated.mechonesTrial = generateMechonesTrial(hydrated);
      } catch {
        // Non-fatal
      }
    }
    return hydrated;
  } catch {
    return null;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readStreamToUint8(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

/**
 * Compacts and compresses a `DtCareerState` using native Gzip (`CompressionStream`),
 * shrinking a typical 450 KB save down to ~40–65 KB (~85–90% reduction).
 * Transparently falls back to compact JSON if `CompressionStream` is unavailable.
 */
export async function encodeCareerForStorage(
  career: DtCareerState
): Promise<DtEncodedCareerSave> {
  const compacted = compactCareerForStorage(career);
  const jsonStr = JSON.stringify(compacted);
  const checksum = computeSaveChecksum(jsonStr);
  const rawByteSize = new TextEncoder().encode(jsonStr).byteLength;

  if (typeof CompressionStream !== 'undefined') {
    try {
      const inputBytes = new TextEncoder().encode(jsonStr);
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      const writePromise = writer.write(inputBytes).then(() => writer.close());
      const compressedBytes = await readStreamToUint8(cs.readable);
      await writePromise;
      const b64 = uint8ToBase64(compressedBytes);
      if (b64.length < jsonStr.length) {
        return {
          encoding: 'gzip-base64',
          payload: b64,
          checksum,
          byteSize: b64.length,
          rawByteSize,
        };
      }
    } catch {
      // Fall through to compact JSON
    }
  }

  return {
    encoding: 'json',
    payload: jsonStr,
    checksum,
    byteSize: jsonStr.length,
    rawByteSize,
  };
}

/**
 * Decodes either a gzip-base64 or compact JSON payload back into a hydrated `DtCareerState`.
 */
export async function decodeCareerFromStorage(
  encoding: DtSavePayloadEncoding,
  payload: string,
  liveTeams?: Team[]
): Promise<DtCareerState | null> {
  if (!payload || typeof payload !== 'string') return null;
  try {
    if (encoding === 'gzip-base64') {
      if (typeof DecompressionStream === 'undefined') {
        return null;
      }
      const compressedBytes = base64ToUint8(payload);
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(compressedBytes as BufferSource).then(() => writer.close());
      const decompressedBytes = await readStreamToUint8(ds.readable);
      await writePromise;
      const jsonStr = new TextDecoder().decode(decompressedBytes);
      return hydrateCareerState(jsonStr, liveTeams);
    }
    return hydrateCareerState(payload, liveTeams);
  } catch {
    return null;
  }
}
