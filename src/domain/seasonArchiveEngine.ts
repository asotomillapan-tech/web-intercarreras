import type { TournamentState } from '../types/tournament.ts';

export const LEGACY_DATA_SEASON = '2026';

function extractValidSeasonYear(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^20\d{2}$/.test(trimmed)) {
    const n = Number(trimmed);
    if (n >= 2024 && n <= 2035) return trimmed;
  }
  const isoMatch = /^(20\d{2})[-/]/.exec(trimmed);
  if (isoMatch) {
    const n = Number(isoMatch[1]);
    if (n >= 2024 && n <= 2035) return isoMatch[1];
  }
  return null;
}

export function resolveRecordSeason(
  record: {
    temporada?: string;
    season?: string;
    fecha?: string;
  },
  fallbackSeason: string = LEGACY_DATA_SEASON
): string {
  const explicit = extractValidSeasonYear(record.temporada) ?? extractValidSeasonYear(record.season);
  if (explicit) return explicit;

  const fromDate = extractValidSeasonYear(record.fecha);
  if (fromDate && Number(fromDate) >= 2027) {
    return fromDate;
  }

  return fallbackSeason;
}

export function getAvailableSeasons(state: TournamentState): string[] {
  const set = new Set<string>();
  const active = extractValidSeasonYear(state.temporada) ?? LEGACY_DATA_SEASON;
  set.add(active);

  const hasLegacyRecords =
    state.teams.length > 0 ||
    state.players.length > 0 ||
    state.matches.length > 0 ||
    state.transfers.length > 0 ||
    state.totyBallots.length > 0 ||
    state.photos.length > 0;

  if (hasLegacyRecords) {
    set.add(LEGACY_DATA_SEASON);
  }

  for (const t of state.teams) set.add(resolveRecordSeason(t));
  for (const m of state.matches) set.add(resolveRecordSeason(m));
  for (const ph of state.photos) set.add(resolveRecordSeason(ph));

  return Array.from(set).sort((a, b) => Number(b) - Number(a));
}

export interface SeasonSummaryCounts {
  season: string;
  teams: number;
  players: number;
  matches: number;
  finishedMatches: number;
}

export function computeSeasonSummaryCounts(
  state: TournamentState,
  season: string
): SeasonSummaryCounts {
  const scoped = filterTournamentStateForSeason(state, season);
  return {
    season,
    teams: scoped.teams.length,
    players: scoped.players.length,
    matches: scoped.matches.length,
    finishedMatches: scoped.matches.filter((m) => m.status === 'FINALIZADO').length,
  };
}

/**
 * Produces a non-destructive view of TournamentState scoped to a single season.
 * Legacy records without an explicit `temporada` field belong to 2026 so switching
 * the active season to 2027 presents a clean 2027 competition while preserving 2026
 * intact as a browsable historical archive.
 */
export function filterTournamentStateForSeason(
  state: TournamentState,
  viewingSeason: string
): TournamentState {
  const targetSeason = extractValidSeasonYear(viewingSeason) ?? state.temporada ?? LEGACY_DATA_SEASON;

  const teamSeasonById = new Map<string, string>();
  for (const t of state.teams) {
    teamSeasonById.set(t.id, resolveRecordSeason(t));
  }

  const teams = state.teams.filter((t) => teamSeasonById.get(t.id) === targetSeason);
  const teamIdsInSeason = new Set(teams.map((t) => t.id));

  const players = state.players.filter((p) => {
    const explicit = extractValidSeasonYear(p.temporada);
    if (explicit) return explicit === targetSeason;
    const parentTeamSeason = teamSeasonById.get(p.teamId);
    if (parentTeamSeason) return parentTeamSeason === targetSeason;
    return targetSeason === LEGACY_DATA_SEASON;
  });

  const matches = state.matches.filter((m) => {
    const explicit = extractValidSeasonYear(m.temporada);
    if (explicit) return explicit === targetSeason;
    const homeSeason = teamSeasonById.get(m.homeTeamId);
    const awaySeason = teamSeasonById.get(m.awayTeamId);
    if (homeSeason || awaySeason) {
      return homeSeason === targetSeason || awaySeason === targetSeason;
    }
    return resolveRecordSeason(m) === targetSeason;
  });
  const matchIdsInSeason = new Set(matches.map((m) => m.id));

  const transfers = state.transfers.filter((tr) => {
    const explicit = extractValidSeasonYear(tr.temporada);
    if (explicit) return explicit === targetSeason;
    if (teamIdsInSeason.has(tr.fromTeamId) || teamIdsInSeason.has(tr.toTeamId)) return true;
    return resolveRecordSeason(tr) === targetSeason;
  });

  const mvpVotes = state.mvpVotes.filter((v) => {
    const explicit = extractValidSeasonYear(v.temporada);
    if (explicit) return explicit === targetSeason;
    if (matchIdsInSeason.has(v.matchId)) return true;
    return targetSeason === LEGACY_DATA_SEASON && !state.matches.some((m) => m.id === v.matchId);
  });

  const championshipMvpVotes = state.championshipMvpVotes.filter(
    (v) => resolveRecordSeason(v) === targetSeason
  );
  const positionAwardVotes = state.positionAwardVotes.filter(
    (v) => resolveRecordSeason(v) === targetSeason
  );
  const totyBallots = state.totyBallots.filter((b) => resolveRecordSeason(b) === targetSeason);

  const photos = state.photos.filter((ph) => resolveRecordSeason(ph) === targetSeason);

  const news = state.news.filter((n) => {
    const explicit = extractValidSeasonYear(n.temporada);
    if (explicit) return explicit === targetSeason;
    return targetSeason === LEGACY_DATA_SEASON;
  });

  return {
    ...state,
    temporada: targetSeason,
    teams,
    players,
    matches,
    transfers,
    mvpVotes,
    championshipMvpVotes,
    positionAwardVotes,
    totyBallots,
    photos,
    news,
  };
}
