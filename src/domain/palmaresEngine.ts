import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed.ts';
import { filterTournamentStateForSeason } from './seasonArchiveEngine.ts';
import { computeStandings } from './tournamentEngine.ts';
import type { DisciplineId, SportType, Team, TournamentState } from '../types/tournament.ts';

export interface DisciplineSeasonHonor {
  season: string;
  disciplineId: DisciplineId;
  disciplineName: string;
  sportType: SportType;
  champion: Team | null;
  runnerUp: Team | null;
  isOfficialFinal: boolean;
  finalScoreLabel?: string;
  topScorer: {
    playerId: string;
    name: string;
    teamName: string;
    value: number;
    metricLabel: string;
  } | null;
  totalTeams: number;
  finishedMatches: number;
}

export interface HistoricalScorerRow {
  key: string;
  playerName: string;
  carrera: string;
  sportType: SportType;
  seasons: string[];
  teams: string[];
  primaryValue: number;
  metricLabel: string;
  assists: number;
  matchesPlayed: number;
}

export interface CareerSeasonSnapshot {
  season: string;
  teamsCount: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  scored: number;
  conceded: number;
  titles: number;
}

export interface CareerHistoricalComparisonRow {
  carrera: string;
  totalTitles: number;
  totalWins: number;
  totalPlayed: number;
  winRatePct: number;
  bySeason: Record<string, CareerSeasonSnapshot>;
}

function normalizeKey(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getPrimaryMetric(sportType: SportType, stats: { goles: number; puntos: number }): {
  value: number;
  label: string;
} {
  if (sportType === 'futbol7') {
    return { value: stats.goles || 0, label: 'goles' };
  }
  return { value: stats.puntos || 0, label: 'pts' };
}

/**
 * Computes champions (or current table leaders), runners-up, and top scorers per discipline
 * for a given tournament season.
 */
export function computeSeasonHonors(
  state: TournamentState,
  season: string
): DisciplineSeasonHonor[] {
  const scoped = filterTournamentStateForSeason(state, season);
  const teamMap = new Map(scoped.teams.map((t) => [t.id, t]));
  const honors: DisciplineSeasonHonor[] = [];

  for (const disc of DISCIPLINES) {
    const teams = scoped.teams.filter((t) => t.disciplineId === disc.id);
    const matches = scoped.matches.filter((m) => m.disciplineId === disc.id);
    const finished = matches.filter((m) => m.status === 'FINALIZADO');
    if (teams.length === 0 && matches.length === 0) continue;

    let champion: Team | null = null;
    let runnerUp: Team | null = null;
    let isOfficialFinal = false;
    let finalScoreLabel: string | undefined;

    const finalMatch = finished.find((m) => m.fase === 'Final');
    if (finalMatch) {
      const home = teamMap.get(finalMatch.homeTeamId) ?? null;
      const away = teamMap.get(finalMatch.awayTeamId) ?? null;
      const homePen = finalMatch.penaltyScore?.home ?? 0;
      const awayPen = finalMatch.penaltyScore?.away ?? 0;
      const homeWon =
        finalMatch.homeScore > finalMatch.awayScore ||
        (finalMatch.homeScore === finalMatch.awayScore && homePen > awayPen);
      const awayWon =
        finalMatch.awayScore > finalMatch.homeScore ||
        (finalMatch.homeScore === finalMatch.awayScore && awayPen > homePen);

      if (homeWon) {
        champion = home;
        runnerUp = away;
        isOfficialFinal = true;
      } else if (awayWon) {
        champion = away;
        runnerUp = home;
        isOfficialFinal = true;
      }
      finalScoreLabel = `${finalMatch.homeScore}-${finalMatch.awayScore}${
        finalMatch.homeScore === finalMatch.awayScore && (homePen || awayPen)
          ? ` (${homePen}-${awayPen} pen.)`
          : ''
      }`;
    }

    if (!champion && teams.length > 0) {
      const standings = computeStandings(disc.sportType, teams, matches);
      if (standings.length > 0) {
        champion = teamMap.get(standings[0].teamId) ?? null;
        runnerUp = standings[1] ? (teamMap.get(standings[1].teamId) ?? null) : null;
      }
    }

    const discPlayers = scoped.players.filter((p) => p.disciplineId === disc.id);
    let topScorer: DisciplineSeasonHonor['topScorer'] = null;
    for (const p of discPlayers) {
      const metric = getPrimaryMetric(disc.sportType, p.stats);
      if (metric.value <= 0) continue;
      if (!topScorer || metric.value > topScorer.value) {
        topScorer = {
          playerId: p.id,
          name: `${p.nombre} ${p.apellidoPaterno}`.trim(),
          teamName: teamMap.get(p.teamId)?.nombre ?? p.carrera,
          value: metric.value,
          metricLabel: metric.label,
        };
      }
    }

    honors.push({
      season,
      disciplineId: disc.id,
      disciplineName: disc.nombre,
      sportType: disc.sportType,
      champion,
      runnerUp,
      isOfficialFinal,
      finalScoreLabel,
      topScorer,
      totalTeams: teams.length,
      finishedMatches: finished.length,
    });
  }

  return honors;
}

/**
 * Aggregates historical top scorers across all available seasons grouped by player identity & sport.
 */
export function computeHistoricalScorers(
  state: TournamentState,
  seasons: string[],
  sportFilter: SportType | 'ALL' = 'ALL'
): HistoricalScorerRow[] {
  const byKey = new Map<
    string,
    {
      playerName: string;
      carrera: string;
      sportType: SportType;
      seasons: Set<string>;
      teams: Set<string>;
      primaryValue: number;
      metricLabel: string;
      assists: number;
      matchesPlayed: number;
    }
  >();

  for (const season of seasons) {
    const scoped = filterTournamentStateForSeason(state, season);
    const teamMap = new Map(scoped.teams.map((t) => [t.id, t]));
    for (const p of scoped.players) {
      const disc = DISCIPLINE_MAP[p.disciplineId];
      if (!disc) continue;
      if (sportFilter !== 'ALL' && disc.sportType !== sportFilter) continue;
      const metric = getPrimaryMetric(disc.sportType, p.stats);
      if (metric.value <= 0) continue;

      const fullName = `${p.nombre} ${p.apellidoPaterno}`.trim();
      const key = `${disc.sportType}::${normalizeKey(fullName)}::${normalizeKey(p.carrera)}`;
      const existing = byKey.get(key);
      const teamName = teamMap.get(p.teamId)?.nombre ?? p.carrera;
      if (existing) {
        existing.primaryValue += metric.value;
        existing.assists += p.stats.asistencias || 0;
        existing.matchesPlayed += p.stats.partidosJugados || 0;
        existing.seasons.add(season);
        if (teamName) existing.teams.add(teamName);
      } else {
        byKey.set(key, {
          playerName: fullName,
          carrera: p.carrera || 'UFRO',
          sportType: disc.sportType,
          seasons: new Set([season]),
          teams: new Set(teamName ? [teamName] : []),
          primaryValue: metric.value,
          metricLabel: metric.label,
          assists: p.stats.asistencias || 0,
          matchesPlayed: p.stats.partidosJugados || 0,
        });
      }
    }
  }

  return Array.from(byKey.entries())
    .map(([key, row]) => ({
      key,
      playerName: row.playerName,
      carrera: row.carrera,
      sportType: row.sportType,
      seasons: Array.from(row.seasons).sort((a, b) => Number(b) - Number(a)),
      teams: Array.from(row.teams),
      primaryValue: row.primaryValue,
      metricLabel: row.metricLabel,
      assists: row.assists,
      matchesPlayed: row.matchesPlayed,
    }))
    .sort((a, b) => b.primaryValue - a.primaryValue || b.assists - a.assists)
    .slice(0, 24);
}

/**
 * Compares each UFRO career across multiple seasons (teams entered, wins, goals/points, titles).
 */
export function computeCareerMultiSeasonComparison(
  state: TournamentState,
  seasons: string[]
): CareerHistoricalComparisonRow[] {
  const careerMap = new Map<
    string,
    {
      displayName: string;
      bySeason: Record<string, CareerSeasonSnapshot>;
    }
  >();

  const ensureSnapshot = (carreraRaw: string, season: string): CareerSeasonSnapshot => {
    const clean = (carreraRaw || '').trim() || 'Carrera UFRO';
    const key = normalizeKey(clean);
    let entry = careerMap.get(key);
    if (!entry) {
      entry = { displayName: clean, bySeason: {} };
      careerMap.set(key, entry);
    }
    if (!entry.bySeason[season]) {
      entry.bySeason[season] = {
        season,
        teamsCount: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        scored: 0,
        conceded: 0,
        titles: 0,
      };
    }
    return entry.bySeason[season];
  };

  for (const season of seasons) {
    const scoped = filterTournamentStateForSeason(state, season);
    const teamById = new Map(scoped.teams.map((t) => [t.id, t]));

    for (const team of scoped.teams) {
      const snap = ensureSnapshot(team.carrera || team.nombre, season);
      snap.teamsCount += 1;
    }

    for (const m of scoped.matches) {
      if (m.status !== 'FINALIZADO') continue;
      const home = teamById.get(m.homeTeamId);
      const away = teamById.get(m.awayTeamId);
      if (home) {
        const snap = ensureSnapshot(home.carrera || home.nombre, season);
        snap.played += 1;
        snap.scored += m.homeScore;
        snap.conceded += m.awayScore;
        if (m.homeScore > m.awayScore) snap.wins += 1;
        else if (m.homeScore < m.awayScore) snap.losses += 1;
        else snap.draws += 1;
      }
      if (away) {
        const snap = ensureSnapshot(away.carrera || away.nombre, season);
        snap.played += 1;
        snap.scored += m.awayScore;
        snap.conceded += m.homeScore;
        if (m.awayScore > m.homeScore) snap.wins += 1;
        else if (m.awayScore < m.homeScore) snap.losses += 1;
        else snap.draws += 1;
      }
    }

    const honors = computeSeasonHonors(state, season);
    for (const h of honors) {
      if (h.champion && h.isOfficialFinal) {
        const snap = ensureSnapshot(h.champion.carrera || h.champion.nombre, season);
        snap.titles += 1;
      }
    }
  }

  return Array.from(careerMap.values())
    .map((entry) => {
      const snaps = Object.values(entry.bySeason);
      const totalTitles = snaps.reduce((acc, s) => acc + s.titles, 0);
      const totalWins = snaps.reduce((acc, s) => acc + s.wins, 0);
      const totalPlayed = snaps.reduce((acc, s) => acc + s.played, 0);
      const winRatePct = totalPlayed > 0 ? Math.round((totalWins / totalPlayed) * 100) : 0;
      return {
        carrera: entry.displayName,
        totalTitles,
        totalWins,
        totalPlayed,
        winRatePct,
        bySeason: entry.bySeason,
      };
    })
    .filter((r) => r.totalPlayed > 0 || Object.values(r.bySeason).some((s) => s.teamsCount > 0))
    .sort(
      (a, b) =>
        b.totalTitles - a.totalTitles ||
        b.totalWins - a.totalWins ||
        b.totalPlayed - a.totalPlayed
    );
}
