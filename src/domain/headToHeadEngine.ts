import { resolveRecordSeason } from './seasonArchiveEngine.ts';
import type { Match, Team } from '../types/tournament.ts';

export interface HeadToHeadMeeting {
  matchId: string;
  season: string;
  fecha: string;
  fase: string;
  cancha: string;
  /** Score of the current match's home team in that historical duel. */
  currentHomeScore: number;
  /** Score of the current match's away team in that historical duel. */
  currentAwayScore: number;
  winner: 'home' | 'away' | 'draw';
}

export interface HeadToHeadScorer {
  playerName: string;
  teamSide: 'home' | 'away';
  value: number;
}

export interface CareerRivalrySummary {
  homeCareerName: string;
  awayCareerName: string;
  totalMatches: number;
  homeCareerWins: number;
  draws: number;
  awayCareerWins: number;
  disciplinesCount: number;
}

export interface HeadToHeadSummary {
  totalMatches: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  homeScored: number;
  awayScored: number;
  recentMeetings: HeadToHeadMeeting[];
  topScorers: HeadToHeadScorer[];
  streakLabel?: string;
  careerRivalry?: CareerRivalrySummary | null;
}

function normIdentity(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function teamsShareIdentity(a: Team | undefined, b: Team | undefined): boolean {
  if (!a || !b) return false;
  if (a.id === b.id) return true;
  if (a.disciplineId !== b.disciplineId) return false;
  const nameA = normIdentity(a.nombre);
  const nameB = normIdentity(b.nombre);
  if (nameA && nameA === nameB) return true;
  const careerA = normIdentity(a.carrera);
  const careerB = normIdentity(b.carrera);
  if (careerA && careerA === careerB) return true;
  return false;
}

function parseDateMs(fecha?: string, hora?: string): number {
  const raw = (fecha || '').trim();
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : raw;
  const ms = Date.parse(`${iso}T${(hora || '00:00').trim()}:00`);
  return Number.isFinite(ms) ? ms : 0;
}

function resolveDuelWinner(match: Match, flipped: boolean): 'home' | 'away' | 'draw' {
  const hScore = flipped ? match.awayScore : match.homeScore;
  const aScore = flipped ? match.homeScore : match.awayScore;
  if (hScore > aScore) return 'home';
  if (aScore > hScore) return 'away';
  if (match.penaltyScore) {
    const hPen = flipped ? match.penaltyScore.away : match.penaltyScore.home;
    const aPen = flipped ? match.penaltyScore.home : match.penaltyScore.away;
    if (hPen > aPen) return 'home';
    if (aPen > hPen) return 'away';
  }
  return 'draw';
}

function computeStreakLabel(
  orderedWinners: Array<'home' | 'away' | 'draw'>,
  homeName: string,
  awayName: string
): string | undefined {
  if (orderedWinners.length < 2) return undefined;
  const latest = orderedWinners[0];
  if (latest === 'draw') {
    let drawsInRow = 0;
    for (const w of orderedWinners) {
      if (w === 'draw') drawsInRow += 1;
      else break;
    }
    return drawsInRow >= 2 ? `${drawsInRow} empates consecutivos` : undefined;
  }

  let winsInRow = 0;
  for (const w of orderedWinners) {
    if (w === latest) winsInRow += 1;
    else break;
  }
  const leaderName = latest === 'home' ? homeName : awayName;
  if (winsInRow >= 2) {
    return `${leaderName} suma ${winsInRow} victorias al hilo`;
  }

  let unbeaten = 0;
  for (const w of orderedWinners) {
    if (w === latest || w === 'draw') unbeaten += 1;
    else break;
  }
  if (unbeaten >= 3) {
    return `${leaderName} invicto en los últimos ${unbeaten} cruces`;
  }
  return undefined;
}

/**
 * Computes multi-season Head-to-Head history between the two teams/careers of a target match,
 * plus cross-discipline career-vs-career rivalry when both teams represent distinct carreras.
 */
export function computeHeadToHead(params: {
  targetMatch: Match;
  allMatches: Match[];
  allTeams: Team[];
  fallbackSeason?: string;
}): HeadToHeadSummary {
  const { targetMatch, allMatches, allTeams, fallbackSeason = '2026' } = params;
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const currentHome = teamMap.get(targetMatch.homeTeamId);
  const currentAway = teamMap.get(targetMatch.awayTeamId);

  if (!currentHome || !currentAway) {
    return {
      totalMatches: 0,
      homeWins: 0,
      draws: 0,
      awayWins: 0,
      homeScored: 0,
      awayScored: 0,
      recentMeetings: [],
      topScorers: [],
      careerRivalry: null,
    };
  }

  const meetings: Array<{
    match: Match;
    flipped: boolean;
    ts: number;
  }> = [];

  const homeCareerNorm = normIdentity(currentHome.carrera);
  const awayCareerNorm = normIdentity(currentAway.carrera);
  const trackCareerRivalry = Boolean(
    homeCareerNorm && awayCareerNorm && homeCareerNorm !== awayCareerNorm
  );
  let careerTotal = 0;
  let careerHomeWins = 0;
  let careerDraws = 0;
  let careerAwayWins = 0;
  const careerDisciplines = new Set<string>();

  for (const m of allMatches) {
    if (m.id === targetMatch.id) continue;
    if (m.status !== 'FINALIZADO') continue;

    const mHome = teamMap.get(m.homeTeamId);
    const mAway = teamMap.get(m.awayTeamId);
    if (!mHome || !mAway) continue;

    if (m.disciplineId === targetMatch.disciplineId) {
      const sameOrder =
        teamsShareIdentity(mHome, currentHome) && teamsShareIdentity(mAway, currentAway);
      const flippedOrder =
        teamsShareIdentity(mHome, currentAway) && teamsShareIdentity(mAway, currentHome);

      if (sameOrder || flippedOrder) {
        meetings.push({
          match: m,
          flipped: !sameOrder && flippedOrder,
          ts: parseDateMs(m.fecha, m.hora),
        });
      }
    }

    if (trackCareerRivalry) {
      const mhCareer = normIdentity(mHome.carrera);
      const maCareer = normIdentity(mAway.carrera);
      const sameCareerOrder = mhCareer === homeCareerNorm && maCareer === awayCareerNorm;
      const flippedCareerOrder = mhCareer === awayCareerNorm && maCareer === homeCareerNorm;
      if (sameCareerOrder || flippedCareerOrder) {
        careerTotal += 1;
        careerDisciplines.add(m.disciplineId);
        const w = resolveDuelWinner(m, !sameCareerOrder && flippedCareerOrder);
        if (w === 'home') careerHomeWins += 1;
        else if (w === 'away') careerAwayWins += 1;
        else careerDraws += 1;
      }
    }
  }

  meetings.sort((a, b) => b.ts - a.ts);

  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let homeScored = 0;
  let awayScored = 0;

  const scorerCounts = new Map<string, HeadToHeadScorer>();
  const recentMeetings: HeadToHeadMeeting[] = [];
  const orderedWinners: Array<'home' | 'away' | 'draw'> = [];

  for (const item of meetings) {
    const { match, flipped } = item;
    const hScore = flipped ? match.awayScore : match.homeScore;
    const aScore = flipped ? match.homeScore : match.awayScore;
    homeScored += hScore;
    awayScored += aScore;

    const winner = resolveDuelWinner(match, flipped);
    orderedWinners.push(winner);
    if (winner === 'home') homeWins += 1;
    else if (winner === 'away') awayWins += 1;
    else draws += 1;

    if (recentMeetings.length < 5) {
      recentMeetings.push({
        matchId: match.id,
        season: resolveRecordSeason(match, fallbackSeason),
        fecha: match.fecha || 'Sin fecha',
        fase: match.fase,
        cancha: match.cancha,
        currentHomeScore: hScore,
        currentAwayScore: aScore,
        winner,
      });
    }

    for (const ev of match.events || []) {
      if (!ev.playerName) continue;
      let pts = 0;
      if (ev.type === 'GOL') pts = 1;
      else if (ev.type === 'PUNTO_1' || ev.type === 'PUNTO_VOLEY' || ev.type === 'ACE') pts = 1;
      else if (ev.type === 'PUNTO_2') pts = 2;
      else if (ev.type === 'PUNTO_3') pts = 3;
      if (pts <= 0) continue;

      const isMatchHome = ev.teamId === match.homeTeamId;
      const side: 'home' | 'away' = flipped ? (isMatchHome ? 'away' : 'home') : isMatchHome ? 'home' : 'away';
      const key = `${side}::${normIdentity(ev.playerName)}`;
      const existing = scorerCounts.get(key);
      if (existing) {
        existing.value += pts;
      } else {
        scorerCounts.set(key, {
          playerName: ev.playerName,
          teamSide: side,
          value: pts,
        });
      }
    }
  }

  const topScorers = Array.from(scorerCounts.values())
    .sort((a, b) => b.value - a.value)
    .slice(0, 4);

  const streakLabel = computeStreakLabel(orderedWinners, currentHome.nombre, currentAway.nombre);

  const careerRivalry: CareerRivalrySummary | null =
    trackCareerRivalry && careerTotal > 0 && (careerDisciplines.size > 1 || careerTotal > meetings.length)
      ? {
          homeCareerName: currentHome.carrera || currentHome.nombre,
          awayCareerName: currentAway.carrera || currentAway.nombre,
          totalMatches: careerTotal,
          homeCareerWins: careerHomeWins,
          draws: careerDraws,
          awayCareerWins: careerAwayWins,
          disciplinesCount: careerDisciplines.size,
        }
      : null;

  return {
    totalMatches: meetings.length,
    homeWins,
    draws,
    awayWins,
    homeScored,
    awayScored,
    recentMeetings,
    topScorers,
    streakLabel,
    careerRivalry,
  };
}
